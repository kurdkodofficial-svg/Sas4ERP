# Project memory

## Product intent & audience

- Enterprise Release & Download Portal for a multi-company ERP system; standalone front page of an existing larger ERP app (existing ERP remains reachable, unchanged).
- Audience: holding companies' clients and their IT teams who download and self-host the ERP package.
- Core flows: (1) access-code gate → (2) release dashboard with download → (3) self-hosting/database setup guide.
- Added 14-day free trial path so prospects can evaluate before purchasing with a code.

## Brand personality & voice

- Professional, trustworthy B2B enterprise tone; gentle, non-revealing error messaging (wrong access code never hints at valid codes).
- User communicates in Kurdish (Sorani); engineering updates delivered in Kurdish.

## Visual design & UX direction

- Clean, modern enterprise aesthetic; dark/light mode toggle persisted across visits; responsive layout with subtle animations.
- Copyable values throughout: SHA-256 checksums and code blocks in the deployment guide have one-click copy buttons.
- Expandable changelog entries; prominent "Download Release Package" CTA; clear "not configured" notice states instead of broken links when env vars are unset.
- Access screen now has a "Start 14-Day Free Trial" button below the code form; expired-trial users see a clear message to obtain a valid code.
- Tailwind v4: dark mode required explicit `class`-based selector configuration.

## Decisions, constraints & rationale

- Access control via `VITE_ACCESS_CODES` (comma-separated codes); code unlock lasts for the browser session only (no auth persistence).
- 14-day trial: no code needed; limited to one trial per browser (client-side marker, e.g. localStorage); after expiry a clear prompt directs the user to enter a valid code. Client-side only — not tamper-proof.
- Downloads link to external release URL via `VITE_LATEST_RELEASE_URL` (e.g., GitHub Release `.zip`); no heavy files hosted on the app server.
- `VITE_SUPPORT_EMAIL` for support; `VITE_ERP_APP_URL` points to the legacy ERP; env examples in `.env.example`.
- "Open ERP App" link at top of portal (visible only after login) so legacy ERP stays reachable.
- Stateless frontend; zero client business data stored.
- Build verified passing.

## Open questions & assumptions

- Trial enforcement is client-side (per-browser marker) — can be cleared by the user; server-side trial tracking unresolved if stricter limits are needed.
- Latest version assumed `v1.0.0` placeholder; release metadata (date, size, checksum, changelog) likely hardcoded until a real data source is defined.
- Changelog data source (env/config vs. static content) unresolved.
- Assumed default ERP app URL until the real `VITE_ERP_APP_URL` value is provided.