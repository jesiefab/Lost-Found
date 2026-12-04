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
      <span className="rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-500">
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
        <span className="hidden text-xs text-slate-600 sm:inline">{user.email}</span>
        <button
          type="button"
          onClick={() => {
            void postAuth("/api/auth/signout");
          }}
          className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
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
      className="rounded-md bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700"
    >
      Sign in with Google
    </button>
  );
}
