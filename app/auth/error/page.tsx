"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

const MESSAGES: Record<string, string> = {
  Configuration: "There is a problem with the server configuration. Contact the developer.",
  AccessDenied: "Access denied. Only @g.msuiit.edu.ph Google accounts can sign in.",
  Verification: "The sign-in link is invalid or has expired.",
  OAuthSignin: "Could not start sign-in with Google. Try again.",
  OAuthCallback: "Google sign-in failed. The redirect URI may not match.",
  OAuthCreateAccount: "Could not create your account. Try again.",
  EmailCreateAccount: "Could not create your account. Try again.",
  Callback: "Sign-in callback failed. Try again.",
  OAuthAccountNotLinked: "This account is already linked to another sign-in method.",
  SessionRequired: "You must be signed in to do that.",
  Default: "An unexpected error occurred during sign-in. Try again.",
};

function ErrorContent() {
  const params = useSearchParams();
  const error = params.get("error") ?? "Default";
  const message = MESSAGES[error] ?? MESSAGES.Default;

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-3xl font-bold tracking-tight text-slate-900">Sign-in error</h1>
      <p className="text-slate-600">{message}</p>
      {error && error !== "Default" && (
        <p className="font-mono text-xs text-slate-400">code: {error}</p>
      )}
      <div className="flex gap-3">
        <Link
          href="/"
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700"
        >
          Back to board
        </Link>
      </div>
    </main>
  );
}

export default function AuthErrorPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-500">Loading…</div>}>
      <ErrorContent />
    </Suspense>
  );
}
