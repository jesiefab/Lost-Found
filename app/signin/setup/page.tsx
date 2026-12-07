import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Google sign-in setup — MSU-IIT Lost & Found",
};

export default function Page() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f4f6f2] px-4 py-10">
      <div className="w-full max-w-xl rounded-xl border border-black/10 bg-white p-7 shadow-sm">
        <h1 className="text-lg font-semibold text-[#6b1414]">Google sign-in is not configured</h1>
        <p className="mt-2 text-sm leading-6 text-slate-700">
          The board redirects to Google for real, but it needs an OAuth client from your own Google
          Cloud project. Add these two values to <code className="rounded bg-slate-100 px-1">.env</code>{" "}
          and restart the dev server:
        </p>
        <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-900 px-3 py-2.5 text-[12px] leading-6 text-slate-100">
{`GOOGLE_CLIENT_ID=...apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=...`}
        </pre>
        <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-6 text-slate-700">
          <li>
            In Google Cloud Console create an <strong>OAuth client ID</strong> of type{" "}
            <em>Web application</em>.
          </li>
          <li>
            Add <code className="rounded bg-slate-100 px-1">http://localhost:3000/auth/google/callback</code>{" "}
            as an <strong>Authorized redirect URI</strong> (use your own port if it differs).
          </li>
          <li>Paste the client ID and secret above, then restart the server.</li>
        </ol>
        <Link
          href="/browse"
          className="mt-6 inline-flex rounded-md bg-[#5d1414] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#4a0f0f]"
        >
          Back to the board
        </Link>
      </div>
    </div>
  );
}
