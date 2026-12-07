/**
 * Other people's pictures and bios.
 *
 * A session cookie only describes the browser holding it, so a visitor who
 * opens someone else's post cannot read that poster's profile from it. The
 * board keeps a small public registry instead: the names an account shows as,
 * its bio, and the 64px data-URL picture saved in Settings → Edit profile.
 *
 * The registry lives in this server process so a picture shows up immediately,
 * and is mirrored to the `profiles` table when a board has one
 * (supabase/add-profiles-table.sql) so a restart does not lose it. A board
 * without that table still works from memory.
 */

import { isConfigured, rest } from "./store/supabase";

export type PublicProfile = { bio: string; avatar: string };
export type ProfileMap = Record<string, PublicProfile>;

const TABLE = "profiles";
const STORE_KEY = "__lf_profile_registry__";
const MAX_NAMES = 20;

function registry(): Map<string, PublicProfile> {
  const holder = globalThis as unknown as Record<string, Map<string, PublicProfile> | undefined>;
  if (!holder[STORE_KEY]) holder[STORE_KEY] = new Map<string, PublicProfile>();
  return holder[STORE_KEY] as Map<string, PublicProfile>;
}

/** Profiles are looked up by the name a post shows, so the key is the name. */
function key(name: string): string {
  return name.trim().toLowerCase();
}

function safe(value: PublicProfile): PublicProfile {
  return {
    bio: value.bio.trim().slice(0, 240),
    avatar: value.avatar.startsWith("data:image/") ? value.avatar : "",
  };
}

/** Records the profile an account just saved, under every name it shows as. */
export async function rememberProfile(names: string[], profile: PublicProfile): Promise<void> {
  const wanted = Array.from(new Set(names.map(key).filter(Boolean)));
  if (wanted.length === 0) return;
  const value = safe(profile);
  const map = registry();
  // Profiles are also mirrored from the presence ping, which runs every ~30s:
  // skip the write when this process already holds exactly this profile.
  const unchanged = wanted.every((name) => {
    const current = map.get(name);
    return current !== undefined && current.bio === value.bio && current.avatar === value.avatar;
  });
  for (const name of wanted) {
    if (value.bio || value.avatar) map.set(name, value);
    else map.delete(name);
  }
  if (unchanged || !isConfigured()) return;
  // Best effort: without the profiles table the picture is still served from
  // memory, so a failed mirror must never fail the profile save.
  await Promise.all(
    wanted.map((name) =>
      rest(TABLE, {
        method: "POST",
        body: JSON.stringify([
          { name, bio: value.bio, avatar: value.avatar, updated_at: new Date().toISOString() },
        ]),
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      }).catch(() => undefined),
    ),
  );
}

/** The public profiles for these names, keyed by lowercased name. */
export async function readProfiles(names: string[]): Promise<ProfileMap> {
  const wanted = Array.from(new Set(names.map(key).filter(Boolean))).slice(0, MAX_NAMES);
  const out: ProfileMap = {};
  if (wanted.length === 0) return out;

  if (isConfigured()) {
    const rows = await Promise.all(
      wanted.map(async (name) => {
        try {
          const found = (await rest(
            `${TABLE}?select=name,bio,avatar&name=eq.${encodeURIComponent(name)}&limit=1`,
            {},
          )) as { name?: unknown; bio?: unknown; avatar?: unknown }[] | null;
          const row = found?.[0];
          return row ? safe({ bio: String(row.bio ?? ""), avatar: String(row.avatar ?? "") }) : null;
        } catch {
          return null; // no profiles table yet, or the database is away
        }
      }),
    );
    wanted.forEach((name, index) => {
      const value = rows[index];
      if (value && (value.bio || value.avatar)) {
        registry().set(name, value);
        out[name] = value;
      }
    });
  }

  for (const name of wanted) {
    if (out[name]) continue;
    const hit = registry().get(name);
    if (hit) out[name] = hit;
  }
  return out;
}
