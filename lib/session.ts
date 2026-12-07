/**
 * The board's sign-in session: a small, HTTP-only cookie that carries the
 * Google account the visitor signed in with. There is no server-side user
 * table — the cookie is the whole session, so the profile settings edited in
 * Settings → Edit profile live in it too.
 */

export type SessionUser = {
  email: string;
  /** The name Google reports for the account; what sign-in first shows. */
  name: string;
  /** What the account chose to be shown as. Falls back to the Google name. */
  displayName?: string;
  bio?: string;
  /** A tiny data URL (64×64) so it fits in the cookie. */
  avatar?: string;
};

export const SESSION_COOKIE = "lf-user";
export const OAUTH_STATE_COOKIE = "lf-oauth-state";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7;
/**
 * The account's profile choices, kept apart from the session so signing out
 * (which drops lf-user) does not throw them away: signing back in on this
 * browser restores the display name, bio and picture.
 */
export const PROFILE_COOKIE = "lf-profile";
export const PROFILE_MAX_AGE = 60 * 60 * 24 * 180;

export const MAX_DISPLAY_NAME = 40;
export const MAX_BIO = 240;
/** Browsers drop a cookie past 4096 bytes; leave room for the other fields. */
export const MAX_SESSION_COOKIE = 3800;

/** "juan.delacruz21@gmail.com" → "Juan Delacruz" (only used when Google gives no name). */
export function nameFromEmail(email: string): string {
  const local = email.split("@")[0] ?? "";
  const words = local
    .replace(/[._\-+]+/g, " ")
    .replace(/[^a-zA-Z ]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "Student";
  return words
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

/** The name to show for an account: their chosen display name, else Google's. */
export function displayNameOf(user: SessionUser): string {
  const chosen = user.displayName?.trim();
  return chosen || user.name;
}

/** Every name this account's posts may be stored under (they can be renamed). */
export function ownerNames(user: SessionUser): string[] {
  return Array.from(
    new Set([user.name, displayNameOf(user)].map((name) => name.trim().toLowerCase()).filter(Boolean)),
  );
}

export function encodeSession(user: SessionUser): string {
  return Buffer.from(JSON.stringify(user), "utf8").toString("base64url");
}

export function decodeSession(raw: string | undefined): SessionUser | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as Partial<SessionUser>;
    if (typeof parsed.email !== "string" || !parsed.email.includes("@")) return null;
    const name =
      typeof parsed.name === "string" && parsed.name.trim()
        ? parsed.name.trim()
        : nameFromEmail(parsed.email);
    const user: SessionUser = { email: parsed.email, name };
    if (typeof parsed.displayName === "string" && parsed.displayName.trim())
      user.displayName = parsed.displayName.trim();
    if (typeof parsed.bio === "string" && parsed.bio.trim()) user.bio = parsed.bio.trim();
    if (typeof parsed.avatar === "string" && parsed.avatar.startsWith("data:image/"))
      user.avatar = parsed.avatar;
    return user;
  } catch {
    return null;
  }
}

export type StoredProfile = {
  email: string;
  displayName: string;
  bio: string;
  avatar: string;
};

export function encodeProfile(profile: StoredProfile): string {
  return Buffer.from(JSON.stringify(profile), "utf8").toString("base64url");
}

export function decodeProfile(raw: string | undefined): StoredProfile | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as Partial<StoredProfile>;
    if (typeof parsed.email !== "string" || !parsed.email.includes("@")) return null;
    return {
      email: parsed.email,
      displayName: typeof parsed.displayName === "string" ? parsed.displayName : "",
      bio: typeof parsed.bio === "string" ? parsed.bio : "",
      avatar:
        typeof parsed.avatar === "string" && parsed.avatar.startsWith("data:image/")
          ? parsed.avatar
          : "",
    };
  } catch {
    return null;
  }
}

/**
 * Puts the saved profile back on a freshly signed-in account. A profile saved
 * for a different Google account in the same browser is ignored.
 */
export function withProfile(user: SessionUser, profile: StoredProfile | null): SessionUser {
  if (!profile || profile.email.toLowerCase() !== user.email.toLowerCase()) return user;
  const next: SessionUser = { ...user };
  if (profile.displayName.trim()) next.displayName = profile.displayName.trim();
  next.bio = profile.bio;
  next.avatar = profile.avatar;
  return next;
}

/** Only same-site paths are allowed as a post-sign-in destination. */
export function safeNext(value: string | null | undefined): string {
  if (value && value.startsWith("/") && !value.startsWith("//")) return value;
  return "/browse";
}
