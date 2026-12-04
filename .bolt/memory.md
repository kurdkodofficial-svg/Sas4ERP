# Project memory

## Product intent & audience

- Enterprise Release & Download Portal for a multi-company ERP system; built as a new standalone front page of an existing larger ERP app (existing ERP remains reachable, unchanged).
- Audience: holding companies' clients and their IT teams who download and self-host the ERP package.
- Core flows: (1) access-code gate → (2) release dashboard with download → (3) self-hosting/database setup guide.

## Brand personality & voice

- Professional, trustworthy B2B enterprise tone; gentle, non-revealing error messaging (wrong access code never hints at valid codes).
- User communicates in Kurdish (Sorani); engineering updates delivered in Kurdish.

## Visual design & UX direction

- Clean, modern enterprise aesthetic; dark/light mode toggle persisted across visits; responsive layout with subtle animations.
- Copyable values throughout: SHA-256 checksums and code blocks in the deployment guide have one-click copy buttons.
- Expandable changelog entries (Previous Versions & Changelog); prominent primary CTA for "Download Release Package"; clear "not configured" notice states instead of broken links when env vars are unset.
- Tailwind v4: dark mode required explicit `class`-based selector configuration (default doesn't work with a toggle).

## Decisions, constraints & rationale

- Access control via `VITE_ACCESS_CODES` (comma-separated valid codes) — gate unlock lasts only for the browser session (no persistence of auth state).
- Downloads link to external release URL via `VITE_LATEST_RELEASE_URL` (e.g., GitHub Release `.zip`); no heavy files hosted on the app server.
- `VITE_SUPPORT_EMAIL` for support contact; `VITE_ERP_APP_URL` points to the existing ERP app; env examples in `.env.example`.
- "Open ERP App" link added at top of portal (visible only after login) so the legacy ERP remains reachable — resolves the earlier risk of the portal replacing it as landing page.
- App is stateless on the frontend; zero client business data stored.
- Build verified passing; one pre-existing backend warning, unrelated.

## Open questions & assumptions

- Exact latest version assumed `v1.0.0` placeholder; release metadata (date, size, checksum, changelog) likely hardcoded until real release data source is defined.
- Changelog data source (env/config vs. static content) unresolved.
- Assumed default ERP app URL until user provides the real `VITE_ERP_APP_URL` value.