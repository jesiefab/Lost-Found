"use client";

import { useEffect, useState } from "react";

type SessionUser = { id?: string; email?: string | null; name?: string | null } | null;

export default function AuthButton() {
  const [user, setUser] = useState<SessionUser>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/session")
      .then((r) => r.json())
      .then((data: { user?: SessionUser } | null) => {
        if (cancelled) return;
        setUser(data?.user ?? null);
      })
      .catch(() => {
        if (cancelled) return;
        setUser(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <span className="rounded-md border border-olive/25 px-2.5 py-1 text-xs text-ink/55">
        …
      </span>
    );
  }

  async function postAuth(path: string) {
    const csrfRes = await fetch("/api/auth/csrf");
    const { csrfToken } = (await csrfRes.json()) as { csrfToken: string };
    const form = document.createElement("form");
    form.method = "POST";
    form.action = path;
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = "csrfToken";
    input.value = csrfToken;
    form.appendChild(input);
    document.body.appendChild(form);
    form.submit();
  }

  if (user) {
    return (
      <div className="flex items-center gap-2">
        <span className="hidden text-xs text-ink/65 sm:inline">{user.email}</span>
        <button
          type="button"
          onClick={() => {
            void postAuth("/api/auth/signout");
          }}
          className="rounded-md border border-olive/25 px-2.5 py-1 text-xs font-medium text-ink/75 hover:bg-cream"
        >
          Sign out
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        void postAuth("/api/auth/signin/google");
      }}
      className="rounded-md bg-accent px-2.5 py-1 text-xs font-semibold text-paper hover:brightness-110"
    >
      Sign in with Google
    </button>
  );
}
