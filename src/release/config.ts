export interface ReleaseVersion {
  version: string;
  date: string;
  size: string;
  sha256: string;
  channel: 'stable' | 'maintenance';
  highlights: string[];
  notes: string[];
}

const env = import.meta.env as Record<string, string | undefined>;

const parseAccessCodes = (raw: string | undefined): string[] =>
  (raw || '')
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean);

export const PORTAL_CONFIG = {
  productName: 'SAS4ERP',
  productTagline: 'Enterprise Release & Download Portal',
  accessCodes: parseAccessCodes(env.VITE_ACCESS_CODES),
  latestReleaseUrl: env.VITE_LATEST_RELEASE_URL || '',
  supportEmail: env.VITE_SUPPORT_EMAIL || 'support@sas4erp.example',
  legacyAppUrl: env.VITE_ERP_APP_URL || '#/app',
};

export const RELEASES: ReleaseVersion[] = [
  {
    version: 'v1.0.0',
    date: '2026-12-01',
    size: '248 MB',
    sha256: '9f2c47b1a6d3e8051c4a7b2f86d01e93a5c7b4d2e8f61a03c9b5d7e2f4a8c610',
    channel: 'stable',
    highlights: [
      'First certified stable build of the multi-company Holding ERP.',
      'Recommended for all production subsidiaries and branch sites.',
    ],
    notes: [
      'Multi-tenant holding structure with unlimited subsidiaries and projects.',
      'Gate scanner, warehouse, procurement and finance modules unified in one ledger.',
      'Offline-first PWA shell with mesh sync for low-connectivity field sites.',
      'Trilingual interface: English, Kurdish (Sorani) and Arabic.',
    ],
  },
  {
    version: 'v0.9.4',
    date: '2026-11-12',
    size: '241 MB',
    sha256: 'c31e5a8d94b02f6e7a1c8d5b3f90e24a6d7c1b8e5f30a92d6c4b8e1f7a3d5902',
    channel: 'maintenance',
    highlights: ['Performance pass on the finance consolidation engine.'],
    notes: [
      'Intercompany consolidation engine reduced month-end close time by ~40%.',
      'Fixed pagination in the correspondence archive for large holdings.',
      'Hardened role-based access checks on approval workflows.',
    ],
  },
  {
    version: 'v0.9.0',
    date: '2026-10-20',
    size: '236 MB',
    sha256: 'ab57d0e93c1f6842b7d5e0a9c3f18b6d4e7a2c5f90b3d8e1a6c4f7d2e5b8a301',
    channel: 'maintenance',
    highlights: ['Beta of the live gate barcode scanner.'],
    notes: [
      'Introduced live gate scanner with delivery-invoice OCR.',
      'Added Kurdish Sorani translations across all modules.',
      'Known issue: dashboard charts flicker on Safari 16 (fixed in v0.9.4).',
    ],
  },
];
