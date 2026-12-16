# MSU-IIT Google Sign-In for the Lost & Found Board — Design

- Date: 2026-12-04
- Course: CCC121 (data structures & algorithms project)
- Status: implemented

## Intent and why

The board is public by design (no login), but reporting an item should be accountable to a real MSU-IIT student. MSU-IIT's `myiit` portal exposes no OAuth/SAML endpoint, so we cannot "sign in with myiit" directly. The student identity actually lives in Google Workspace on `g.msuiit.edu.ph`, which myiit provisions and activates. So we use **Sign in with Google**, restricted to that hosted domain. The myiit password is what unlocks the Google account; Google is the identity provider.

## Goals

- Only holders of a `@g.msuiit.edu.ph` Google account can report (POST) an item.
- Browsing, search, and the snapshot fallback remain public.
- Editing/deleting requires being the reporter (session user matches the row's owner).
- No new database table or column: reuse `items.owner_token` to store the Google `sub`.

## Non-goals

- No email/OTP flow, no myiit password proxy, no roles/admin, no image upload.
- No change to DSA, snapshot fallback, or store degradation behavior.

## Anti-goal reversal

The original design doc listed "accounts, sign-in, roles" as out of scope and "no login" as a demo property. This change reverses that for posting only, because accountability of reports is now a requirement. The public board and per-response degradation remain.

## Approach

Auth.js v5 (`next-auth@beta`) with the Google provider. Three layers of domain enforcement:

1. `hd=g.msuiit.edu.ph` authorization param — UI hint that pre-filters Google's account picker (not a security boundary).
2. Google consent screen set to Internal when the GCP project belongs to the `g.msuiit.edu.ph` org (enforced by Google's OAuth server).
3. Server-side `signIn` callback requiring `profile.email_verified === true` and `email.endsWith("@g.msuiit.edu.ph")` — the real security boundary, works regardless of GCP project ownership.

Session strategy: JWT (no DB session table). The token carries `sub`, `email`, `name`, `picture`.

## Gating

- `POST /api/items`: requires an authenticated session whose email is in domain; `ownerToken` is set to `session.user.id` (Google `sub`). Returns 401 otherwise.
- `PATCH`/`DELETE /api/items/[id]`: requires session; verifies `session.user.id === row.owner_token`; returns 401/403 otherwise. `X-Owner-Token` header is no longer used.
- Reads (`/api/search`, `/api/suggest`, `/api/audit`, `/api/health`) and `/api/samples` stay public.

## Client

- `SessionProvider` wraps the app; `AuthButton` shows sign-in/sign-out + email.
- Report button becomes "Sign in to report" when unauthenticated.
- `fetch` calls drop the `X-Owner-Token` header; the session cookie travels same-origin automatically.

## Setup (user action required)

1. Create a Google Cloud project; configure OAuth consent screen (Internal if possible, else External and publish).
2. Create an OAuth 2.0 client (Web application) with redirect URIs:
   - `http://localhost:3000/api/auth/callback/google`
   - the production URL + `/api/auth/callback/google`
3. Set `AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` in `.env` (and in the hosting environment).

## Risks

- If the GCP project is not in the `g.msuiit.edu.ph` org, the consent screen is External and any Google account can attempt sign-in; the server-side domain check remains the enforcing boundary.
- Students must have activated their Google Workspace account via myiit; otherwise sign-in fails at Google.
- Sample seed rows are no longer editable through the UI (they have synthetic owner tokens); real reported items are editable by their reporter.
