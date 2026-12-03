# Battlezone HQ v0.2 — verified gaming-account login

The public Pages site is a local demo until a database and HTTPS verification backend are configured. Never deploy a public community with the local preview roles. The right-hand list is currently community members, not a verified friends list.

## Steam
Steam OpenID 2.0 can confirm the SteamID without sharing the user's password, email or 2FA code with this site. A typed SteamID is public and is not a credential.

The starter gateway at auth/server.mjs is designed for Node.js 22+ and a separate HTTPS host. It checks Steam's signed response directly with Steam, uses short-lived single-use login state and a browser-bound code exchange, and obtains a Supabase session. No real email is requested. Supabase's internal auth record uses a deterministic, non-deliverable synthetic address derived from the verified SteamID using a server-only secret; no email is sent. There is no email/password form.

**Do not deploy as production-ready yet.** This gateway and the SQL from the original source ZIP have not been tested together on a real Supabase project. It uses process-local state, so run one instance for initial testing; use a shared atomic replay/state store and a proper rate limiter before scaling. Use a dedicated Supabase project; disable public signups, email delivery and unrelated auth methods where compatible with the server's admin link/verify calls. Confirm no alternative route can claim another user's account, and review email-change/recovery behavior. Test concurrent sessions, sign-in cancellation, replay prevention, expiration, bans, roles and private-room access. An independent security review is recommended.

Set these environment variables privately on the backend, not in GitHub:
- SITE_URL: https://bz2aggressor.github.io/Battlezone-forum.github.io/
- AUTH_URL: the HTTPS root URL of your separate Node service (no path)
- SUPABASE_URL: dedicated project URL
- SUPABASE_SERVICE_ROLE_KEY: private server-only service role key
- SUPABASE_PUBLISHABLE_KEY: public client key (test with the legacy anon key if needed for verify)
- IDENTITY_SECRET: at least 64 random characters; keep stable and securely backed up (e.g. openssl rand -hex 32)
- PORT: assigned by your host

Run node auth/server.mjs on the backend host. Apply the original schema.sql (from the source ZIP) in the dedicated Supabase project before login testing. Only after the server and database are verified, edit config.js with the Supabase project URL, publishable key, and auth service root URL as steamAuthUrl. Never place service-role keys or identity secrets in public code. Set the first owner role directly in the SQL editor after verifying the owner's auth UUID. Do not enable old email/password signup.

## GOG
GOG's official SDK OpenID documentation requires approved game/developer scope, client credentials, and signing-key information. No verified public website integration is configured. The GOG button is intentionally informational, not an authentication bypass. Do not collect GOG passwords or reuse credentials from the Galaxy client. Official docs: https://docs.gog.com/sdk-openid/

## Deployment
GitHub Pages hosts the interface only. The static source is public. Authentication remains unavailable until a separate HTTPS backend and Supabase project are set up and tested. A member's Steam or GOG credentials are entered only on that provider's own sign-in page, never on Battlezone HQ. Hosted service operators can see infrastructure logs, and the community's DMs are not end-to-end encrypted.
