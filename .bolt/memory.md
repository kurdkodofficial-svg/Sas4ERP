# Project memory

## Product intent & audience

- Enterprise Release & Download Portal for a multi-company ERP system; built as a new standalone front page of an existing larger ERP app (existing ERP remains reachable, unchanged).
- Audience: holding companies' clients and their IT teams who download and self-host the ERP package.
- Core flows: (1) access-code gate → (2) release dashboard with download → (3) self-hosting/database setup guide.

## Brand personality & voice

- Professional, trustworthy B2B enterprise tone; gentle, non-revealing error messaging (wrong access code never hints at valid codes).

## Visual design & UX direction

- Clean, modern enterprise aesthetic; dark/light mode toggle persisted across visits; responsive layout with subtle animations.
- Copyable values throughout: SHA-256 checksums and code blocks in the deployment guide have one-click copy buttons.
- Expandable changelog entries (Previous Versions & Changelog); prominent primary CTA for "Download Release Package"; clear "not configured" notice states instead of broken links when env vars are unset.

## Decisions, constraints & rationale

- Access control via `VITE_ACCESS_CODES` (comma-separated valid codes) — gate unlock lasts only for the browser session (no persistence of auth state).
- Downloads link to external release URL via `VITE_LATEST_RELEASE_URL` (e.g., GitHub Release `.zip`); no heavy files hosted on the app server.
- `VITE_SUPPORT_EMAIL` used for support contact; env var examples documented in `.env.example`.
- App is stateless on the frontend; zero client business data stored.
- Build verified passing; one pre-existing backend warning, unrelated.

## Open questions & assumptions

- Exact latest version assumed `v1.0.0` placeholder; release metadata (date, size, checksum, changelog) likely hardcoded until real release data source is defined.
- Changelog data source and whether it should come from env/config vs. static content is unresolved.
- Whether the portal should remain the app's landing page long-term or be a separate route/deployment is undecided.