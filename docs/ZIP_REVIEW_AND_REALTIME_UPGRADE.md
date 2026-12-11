# VSBIL ZIP review and business-suite upgrade

## Source reviewed

The uploaded archive contains 161 usable files (58 HTML pages, 87 JavaScript files, 12 CSS files, two JSON manifests, one image, and one audio asset). It is a static, browser-first Vsbil invoice/business application. It includes account flows, invoice pages, customer support/chat, admin tools, reports, showcase pages, PWA/offline assets, and two wardrobe/plywood calculators.

## What is already present in this repository

The current Vsbil application already has a Node.js/Express API, Supabase-backed authentication, business-suite APIs, GHS invoice records, inventory, landlord/property records, church offerings, funeral contributions, support, notifications, and a mobile-friendly business workspace. The uploaded ZIP should therefore be treated as a legacy UI/functionality reference and selectively integrated, not copied over the current application.

Relevant existing integration points:
- `public/business.html` and `public/js/business.js`: current business workspace.
- `src/routes/business.ts`: owner-scoped business and invoice API.
- `src/config/supabase.ts`: server-only Supabase service-role client.
- `src/app.ts`: API routing and static page delivery.

## Risks identified in the uploaded archive

- Several pages and scripts have numbered duplicate variants (for example `app.js`, `1app.js`, `script.js`, `scripts.js`, and numbered copies). These should not be loaded together without a deliberate merge.
- The archive's Supabase client clears several legacy auth-storage keys at module load, including a key also configured as its current Supabase storage key. That can invalidate an existing browser session.
- The legacy client enables verbose auth debugging and uses the implicit auth flow. The current platform's server-verified bearer-token flow should remain authoritative.
- Its realtime module subscribes directly to legacy table names and does not retain/unsubscribe channel handles. Those table names do not match the current Vsbil business schema in all cases.
- Chat/support AI configuration is not proof of a working AI provider. Provider credentials, backend calls, authorization, and actual persisted conversations must be verified before describing it as live AI.
- The ZIP contains an older independent application shell and root-relative assets. Copying it wholesale into `public/` would collide with current routes and assets.

## Upgrade added on this branch

- Server-side Supabase Realtime subscriptions for the current business tables.
- An authenticated Server-Sent Events endpoint at `GET /api/business/events`.
- Owner-scoped fan-out: each connected user receives only a small change notification for rows whose `user_id` matches their authenticated account. Database row contents are never sent over the event stream.
- A browser client with exponential reconnect, heartbeat-compatible streaming, and automatic business-workspace refresh.
- An additive SQL migration to add the business tables to the Supabase Realtime publication and use full replica identity so delete events can be attributed to the correct owner.

## Apply the database migration

After reviewing and backing up the Supabase database, run:

```sql
-- database/business_realtime_v1.sql
```

Run it after the business-suite schema has created the tables. The migration skips optional tables that do not exist, and fails clearly if the Supabase Realtime publication is unavailable.

## Verification checklist

1. Run `npm ci`, `npm run typecheck`, and `npm run build`.
2. Apply the migration in a staging Supabase project first.
3. Sign in as two different users in separate browsers.
4. Create/update an invoice as user A. User A's workspace should refresh without reloading; user B must not receive that event.
5. Repeat with inventory, landlord, church, and funeral records.
6. Close a browser tab and confirm the server removes its SSE listener.
7. Disable network briefly and confirm the browser reconnects without a page refresh.
8. Confirm no service-role key or full database row is exposed to the browser.

## Scope boundary

The legacy calculators, PDF/print templates, invoice branding, and report layouts are good candidates for a second integration pass. They need to be mapped to the current API and tested individually; they are not safe to drop in as-is. This branch does not claim that the external payment, email, AI, or PDF flows from the archive have been wired into the current backend.
