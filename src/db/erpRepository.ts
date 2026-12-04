import { and, desc, eq, inArray, or } from 'drizzle-orm';
import { db } from './index.ts';
import {
  users,
  holdings,
  tenantMembers,
  companies,
  projects,
  purchaseOrders,
  activityLogs,
  holdingModuleRecords,
} from './schema.ts';

export const ERP_MODULE_KEYS = [
  'financeLedgers',
  'warehouseItems',
  'gateLogs',
  'foreignWorkers',
  'employees',
  'camps',
  'hseLogs',
  'technicalEquipments',
  'correspondence',
  'dispatchShipments',
  'projectReports',
  'virtualMeetings',
  'itAssets',
  'generalManagers',
  'intercompanyInvoices',
  'directMessages',
] as const;

export type ErpModuleKey = (typeof ERP_MODULE_KEYS)[number];
const ALLOWED_MODULE_KEY_SET = new Set<string>(ERP_MODULE_KEYS);
const MAX_RECORDS_PER_MODULE = 500;
const MAX_MODULE_JSON_BYTES = 1_500_000;

export class TenantAccessError extends Error {
  statusCode = 403;
  constructor(message = 'Forbidden: You do not have access to this holding workspace.') {
    super(message);
    this.name = 'TenantAccessError';
  }
}

export interface SyncHoldingInput {
  id?: string;
  name?: string;
  nameKu?: string;
  nameAr?: string;
  chairmanName?: string;
  chairmanEmail?: string;
  legalRegistration?: string;
  legalRegNo?: string;
  currency?: string;
  totalRevenueUSD?: number;
  totalExpensesUSD?: number;
  logoUrl?: string;
  subscriptionPlan?: string;
}

export interface SyncCompanyInput {
  id: string;
  code?: string;
  name?: string;
  nameKu?: string;
  nameAr?: string;
  industry?: string;
  sector?: string;
  generalManager?: string;
  gmPhone?: string;
  annualBudgetUSD?: number;
  spentUSD?: number;
  employeeCount?: number;
  status?: string;
}

export interface SyncProjectInput {
  id: string;
  companyId?: string;
  code?: string;
  name?: string;
  nameKu?: string;
  nameAr?: string;
  location?: string;
  manager?: string;
  budgetUSD?: number;
  spentUSD?: number;
  progressPercentage?: number;
  progress?: number;
  status?: string;
}

export interface SyncPurchaseOrderInput {
  id: string;
  companyId?: string;
  poNumber?: string;
  supplierName?: string;
  purpose?: string;
  totalAmountUSD?: number;
  currency?: string;
  requestedBy?: string;
  status?: string;
  ownerDecisionNote?: string;
  holdingApproval?: {
    comments?: string;
  };
}

export interface SyncWorkspaceInput {
  holding: SyncHoldingInput;
  companies: SyncCompanyInput[];
  projects: SyncProjectInput[];
  purchaseOrders: SyncPurchaseOrderInput[];
  modules?: Partial<Record<ErpModuleKey, unknown[]>>;
}

export interface ProvisionTenantInput {
  name: string;
  nameKu?: string;
  nameAr?: string;
  chairmanName?: string;
  legalRegNo?: string;
  subscriptionPlan?: string;
}

function sanitizeId(raw: unknown, prefix: string): string {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
  return cleaned.length > 0 ? cleaned : `${prefix}_${Date.now()}`;
}

function generateTenantCode(): string {
  const randA = Math.random().toString(36).slice(2, 6).toUpperCase();
  const randB = Math.floor(1000 + Math.random() * 9000);
  return `HLD-${randA}-${randB}`;
}

function clampString(raw: unknown, maxLen: number, fallback = ''): string {
  const value = typeof raw === 'string' ? raw.trim() : fallback;
  return value.slice(0, maxLen);
}

function clampNonNegative(raw: unknown, fallback = 0): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return num;
}

function clampPercent(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return 0;
  return Math.min(100, Math.max(0, Math.round(num)));
}

function mapProjectStatus(status?: string): 'PLANNING' | 'ACTIVE' | 'ON_HOLD' | 'COMPLETED' {
  if (status === 'PLANNING' || status === 'ACTIVE' || status === 'ON_HOLD' || status === 'COMPLETED') {
    return status;
  }
  if (status === 'IN_PROGRESS' || status === 'ON_TRACK') return 'ACTIVE';
  if (status === 'DELAYED' || status === 'AT_RISK') return 'ON_HOLD';
  return 'ACTIVE';
}

function mapPoStatus(
  status?: string
):
  | 'DRAFT'
  | 'PENDING_GM_APPROVAL'
  | 'PENDING_OWNER_APPROVAL'
  | 'APPROVED_BY_OWNER'
  | 'REJECTED_BY_OWNER'
  | 'CLOSED' {
  const raw = String(status || '');
  if (
    raw === 'DRAFT' ||
    raw === 'PENDING_GM_APPROVAL' ||
    raw === 'PENDING_OWNER_APPROVAL' ||
    raw === 'APPROVED_BY_OWNER' ||
    raw === 'REJECTED_BY_OWNER' ||
    raw === 'CLOSED'
  ) {
    return raw;
  }
  if (raw.includes('APPROVED') || raw === 'PAID' || raw === 'DELIVERED') {
    return 'APPROVED_BY_OWNER';
  }
  if (raw.includes('REJECTED')) {
    return 'REJECTED_BY_OWNER';
  }
  return 'PENDING_OWNER_APPROVAL';
}

function normalizeRole(role?: string): string {
  const allowed = new Set([
    'HOLDING_OWNER',
    'HOLDING_ADMIN',
    'COMPANY_GM',
    'PROJECT_MANAGER',
    'MEMBER',
  ]);
  const upper = String(role || 'MEMBER').trim().toUpperCase();
  return allowed.has(upper) ? upper : 'MEMBER';
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string | null,
  photoUrl?: string | null
) {
  try {
    const safeEmail = clampString(email, 160, 'user@holding.local').toLowerCase();
    const safeDisplayName = clampString(displayName || safeEmail.split('@')[0], 120, 'Executive User');
    const safePhoto = clampString(photoUrl || '', 500) || null;
    const now = new Date();

    const result = await db
      .insert(users)
      .values({
        uid,
        email: safeEmail,
        displayName: safeDisplayName,
        photoUrl: safePhoto,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: safeEmail,
          displayName: safeDisplayName,
          photoUrl: safePhoto,
          updatedAt: now,
        },
      })
      .returning();

    // Claim any pending team invitations matching this verified user's email
    await db
      .update(tenantMembers)
      .set({ userUid: uid, updatedAt: now })
      .where(eq(tenantMembers.email, safeEmail));

    return result[0];
  } catch (error) {
    console.error('Database query failed in getOrCreateUser:', error);
    throw new Error('Failed to synchronize user account in database.', { cause: error });
  }
}

export async function listTenantsForUser(uid: string, email: string) {
  try {
    const normalizedEmail = clampString(email, 160, '').toLowerCase();

    const memberships = await db
      .select()
      .from(tenantMembers)
      .where(
        normalizedEmail
          ? or(eq(tenantMembers.userUid, uid), eq(tenantMembers.email, normalizedEmail))
          : eq(tenantMembers.userUid, uid)
      );

    const memberHoldingIds = memberships.map((m) => m.holdingId);
    const roleByHoldingId = new Map<string, string>();
    for (const m of memberships) {
      roleByHoldingId.set(m.holdingId, m.role);
    }

    const holdingRows =
      memberHoldingIds.length > 0
        ? await db
            .select()
            .from(holdings)
            .where(or(eq(holdings.ownerUid, uid), inArray(holdings.id, memberHoldingIds)))
            .orderBy(desc(holdings.updatedAt))
        : await db
            .select()
            .from(holdings)
            .where(eq(holdings.ownerUid, uid))
            .orderBy(desc(holdings.updatedAt));

    return holdingRows.map((h) => ({
      id: h.id,
      tenantCode: h.tenantCode || `HLD-${h.id.slice(-6).toUpperCase()}`,
      isolationMode: h.isolationMode,
      subscriptionPlan: h.subscriptionPlan,
      ownerId: h.ownerUid,
      role: h.ownerUid === uid ? 'HOLDING_OWNER' : roleByHoldingId.get(h.id) || 'MEMBER',
      name: h.name,
      nameKu: h.nameKu ?? undefined,
      nameAr: h.nameAr ?? undefined,
      chairmanName: h.chairmanName ?? undefined,
      chairmanEmail: h.chairmanEmail ?? undefined,
      legalRegNo: h.legalRegNo ?? undefined,
      currency: h.currency === 'IQD' ? ('IQD' as const) : ('USD' as const),
      totalRevenueUSD: Number(h.totalRevenueUsd) || 0,
      totalExpensesUSD: Number(h.totalExpensesUsd) || 0,
      logoUrl: h.logoUrl ?? undefined,
    }));
  } catch (error) {
    console.error('Database query failed in listTenantsForUser:', error);
    throw new Error('Failed to list authorized holding workspaces.', { cause: error });
  }
}

async function assertHoldingAccess(uid: string, email: string, holdingId: string) {
  const normalizedEmail = clampString(email, 160, '').toLowerCase();

  const holdingRows = await db
    .select()
    .from(holdings)
    .where(eq(holdings.id, holdingId))
    .limit(1);

  const holdingRow = holdingRows[0];
  if (!holdingRow) {
    return { exists: false as const, holdingRow: null, role: null };
  }

  if (holdingRow.ownerUid === uid) {
    return { exists: true as const, holdingRow, role: 'HOLDING_OWNER' };
  }

  const membershipRows = await db
    .select()
    .from(tenantMembers)
    .where(
      and(
        eq(tenantMembers.holdingId, holdingId),
        normalizedEmail
          ? or(eq(tenantMembers.userUid, uid), eq(tenantMembers.email, normalizedEmail))
          : eq(tenantMembers.userUid, uid)
      )
    )
    .limit(1);

  if (membershipRows.length === 0) {
    throw new TenantAccessError();
  }

  return { exists: true as const, holdingRow, role: membershipRows[0].role };
}

export async function provisionHoldingTenant(
  uid: string,
  email: string,
  displayName: string | null | undefined,
  photoUrl: string | null | undefined,
  input: ProvisionTenantInput
) {
  try {
    await getOrCreateUser(uid, email, displayName, photoUrl);

    const safeEmail = clampString(email, 160, 'user@holding.local').toLowerCase();
    const safeName = clampString(input.name || input.nameKu, 160, 'New Holding Group');
    const safeNameKu = clampString(input.nameKu || safeName, 160);
    const safeNameAr = clampString(input.nameAr || safeName, 160);
    const holdingId = sanitizeId(
      `tenant_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      'tenant'
    );
    const tenantCode = generateTenantCode();
    const now = new Date();

    await db.insert(holdings).values({
      id: holdingId,
      tenantCode,
      isolationMode: 'ISOLATED_TENANT',
      subscriptionPlan: clampString(input.subscriptionPlan || 'TRIAL_14D', 40, 'TRIAL_14D'),
      ownerUid: uid,
      name: safeName,
      nameKu: safeNameKu,
      nameAr: safeNameAr,
      chairmanName: clampString(input.chairmanName || displayName || '', 120),
      chairmanEmail: safeEmail,
      legalRegNo: clampString(input.legalRegNo || '', 80),
      currency: 'USD',
      totalRevenueUsd: 0,
      totalExpensesUsd: 0,
      logoUrl: null,
      createdAt: now,
      updatedAt: now,
    });

    const ownerMemberId = sanitizeId(`${holdingId}__${safeEmail}`, 'member');
    await db
      .insert(tenantMembers)
      .values({
        id: ownerMemberId,
        holdingId,
        userUid: uid,
        email: safeEmail,
        role: 'HOLDING_OWNER',
        invitedByUid: uid,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing();

    const logId = sanitizeId(`${holdingId}__log_${Date.now()}`, 'log');
    await db.insert(activityLogs).values({
      id: logId,
      holdingId,
      ownerUid: uid,
      actorEmail: safeEmail,
      action: 'TENANT_PROVISIONED',
      summary: clampString(
        `Provisioned isolated tenant workspace ${tenantCode} for ${safeName}.`,
        400
      ),
      createdAt: now,
    });

    return await getWorkspaceForOwner(uid, safeEmail, holdingId);
  } catch (error) {
    if (error instanceof TenantAccessError) throw error;
    console.error('Database query failed in provisionHoldingTenant:', error);
    throw new Error('Failed to provision isolated holding tenant.', { cause: error });
  }
}

export async function inviteMemberToTenant(
  uid: string,
  actorEmail: string,
  holdingId: string,
  targetEmail: string,
  role = 'COMPANY_GM'
) {
  try {
    const access = await assertHoldingAccess(uid, actorEmail, holdingId);
    if (!access.exists || !access.holdingRow) {
      throw new TenantAccessError('Holding workspace not found.');
    }
    if (access.role !== 'HOLDING_OWNER' && access.role !== 'HOLDING_ADMIN') {
      throw new TenantAccessError('Only the Holding Owner or Admin can invite team members.');
    }

    const cleanTargetEmail = clampString(targetEmail, 160, '').toLowerCase();
    if (!cleanTargetEmail || !cleanTargetEmail.includes('@')) {
      throw new Error('A valid member email address is required.');
    }

    const memberRole = normalizeRole(role);
    const memberId = sanitizeId(`${holdingId}__${cleanTargetEmail}`, 'member');
    const now = new Date();

    const existingUser = await db
      .select()
      .from(users)
      .where(eq(users.email, cleanTargetEmail))
      .limit(1);

    await db
      .insert(tenantMembers)
      .values({
        id: memberId,
        holdingId,
        userUid: existingUser[0]?.uid ?? null,
        email: cleanTargetEmail,
        role: memberRole,
        invitedByUid: uid,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: tenantMembers.id,
        set: {
          role: memberRole,
          userUid: existingUser[0]?.uid ?? null,
          updatedAt: now,
        },
      });

    const members = await db
      .select()
      .from(tenantMembers)
      .where(eq(tenantMembers.holdingId, holdingId))
      .orderBy(desc(tenantMembers.createdAt));

    return members.map((m) => ({
      id: m.id,
      email: m.email,
      role: m.role,
      joined: Boolean(m.userUid),
    }));
  } catch (error) {
    if (error instanceof TenantAccessError) throw error;
    console.error('Database query failed in inviteMemberToTenant:', error);
    throw new Error('Failed to add member to holding workspace.', { cause: error });
  }
}

export async function getWorkspaceForOwner(
  uid: string,
  email = '',
  requestedHoldingId?: string | null
) {
  try {
    const authorizedTenants = await listTenantsForUser(uid, email);

    let activeHoldingId: string | null = null;
    if (requestedHoldingId && requestedHoldingId.trim().length > 0) {
      const cleanReqId = sanitizeId(requestedHoldingId, 'holding');
      const access = await assertHoldingAccess(uid, email, cleanReqId);
      if (access.exists && access.holdingRow) {
        activeHoldingId = access.holdingRow.id;
      } else {
        // Not created yet; fall back to default tenant list if any
        activeHoldingId = authorizedTenants[0]?.id ?? null;
      }
    } else {
      activeHoldingId = authorizedTenants[0]?.id ?? null;
    }

    if (!activeHoldingId) {
      const defaultHoldingId = sanitizeId(`holding_${uid.slice(0, 32)}`, 'holding');
      return {
        hasCloudHolding: false,
        holdingId: defaultHoldingId,
        tenants: authorizedTenants,
        activeTenant: null,
        members: [],
        holding: null,
        companies: [],
        projects: [],
        purchaseOrders: [],
        modules: {} as Record<string, unknown[]>,
        moduleCounts: {} as Record<string, number>,
      };
    }

    const activeTenant = authorizedTenants.find((t) => t.id === activeHoldingId) || null;

    const [companyRows, projectRows, poRows, memberRows, moduleRows] = await Promise.all([
      db
        .select()
        .from(companies)
        .where(eq(companies.holdingId, activeHoldingId))
        .orderBy(desc(companies.updatedAt)),
      db
        .select()
        .from(projects)
        .where(eq(projects.holdingId, activeHoldingId))
        .orderBy(desc(projects.updatedAt)),
      db
        .select()
        .from(purchaseOrders)
        .where(eq(purchaseOrders.holdingId, activeHoldingId))
        .orderBy(desc(purchaseOrders.updatedAt)),
      db
        .select()
        .from(tenantMembers)
        .where(eq(tenantMembers.holdingId, activeHoldingId))
        .orderBy(desc(tenantMembers.createdAt)),
      db
        .select()
        .from(holdingModuleRecords)
        .where(eq(holdingModuleRecords.holdingId, activeHoldingId)),
    ]);

    const modulesMap: Record<string, unknown[]> = {};
    const moduleCounts: Record<string, number> = {};
    for (const row of moduleRows) {
      if (!ALLOWED_MODULE_KEY_SET.has(row.moduleKey)) continue;
      const list = Array.isArray(row.payloadJson) ? row.payloadJson : [];
      modulesMap[row.moduleKey] = list;
      moduleCounts[row.moduleKey] = list.length;
    }

    return {
      hasCloudHolding: true,
      holdingId: activeHoldingId,
      tenants: authorizedTenants,
      activeTenant,
      members: memberRows.map((m) => ({
        id: m.id,
        email: m.email,
        role: m.role,
        joined: Boolean(m.userUid),
      })),
      holding: activeTenant
        ? {
            id: activeTenant.id,
            tenantCode: activeTenant.tenantCode,
            ownerId: activeTenant.ownerId,
            name: activeTenant.name,
            nameKu: activeTenant.nameKu,
            nameAr: activeTenant.nameAr,
            chairmanName: activeTenant.chairmanName,
            chairmanEmail: activeTenant.chairmanEmail,
            legalRegNo: activeTenant.legalRegNo,
            currency: activeTenant.currency,
            totalRevenueUSD: activeTenant.totalRevenueUSD,
            totalExpensesUSD: activeTenant.totalExpensesUSD,
            logoUrl: activeTenant.logoUrl,
          }
        : null,
      companies: companyRows.map((c) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        nameKu: c.nameKu ?? undefined,
        nameAr: c.nameAr ?? undefined,
        sector: c.sector ?? undefined,
        generalManager: c.generalManager ?? undefined,
        gmPhone: c.gmPhone ?? undefined,
        annualBudgetUSD: Number(c.annualBudgetUsd) || 0,
        spentUSD: Number(c.spentUsd) || 0,
        employeeCount: Number(c.employeeCount) || 0,
        status:
          c.status === 'INACTIVE' || c.status === 'ARCHIVED'
            ? (c.status as 'INACTIVE' | 'ARCHIVED')
            : ('ACTIVE' as const),
      })),
      projects: projectRows.map((p) => ({
        id: p.id,
        companyId: p.companyId,
        code: p.code,
        name: p.name,
        nameKu: p.nameKu ?? undefined,
        nameAr: p.nameAr ?? undefined,
        location: p.location ?? undefined,
        manager: p.manager ?? undefined,
        budgetUSD: Number(p.budgetUsd) || 0,
        spentUSD: Number(p.spentUsd) || 0,
        progress: Number(p.progress) || 0,
        status: mapProjectStatus(p.status),
      })),
      purchaseOrders: poRows.map((po) => ({
        id: po.id,
        companyId: po.companyId,
        poNumber: po.poNumber,
        supplierName: po.supplierName,
        purpose: po.purpose ?? undefined,
        totalAmountUSD: Number(po.totalAmountUsd) || 0,
        currency: po.currency === 'IQD' ? ('IQD' as const) : ('USD' as const),
        requestedBy: po.requestedBy,
        status: mapPoStatus(po.status),
        ownerDecisionNote: po.ownerDecisionNote ?? undefined,
      })),
      modules: modulesMap,
      moduleCounts,
    };
  } catch (error) {
    if (error instanceof TenantAccessError) throw error;
    console.error('Database query failed in getWorkspaceForOwner:', error);
    throw new Error('Failed to load workspace data from PostgreSQL.', { cause: error });
  }
}

export async function syncWorkspaceForOwner(
  uid: string,
  email: string,
  displayName: string | null | undefined,
  photoUrl: string | null | undefined,
  payload: SyncWorkspaceInput,
  reason = 'SYNC_WORKSPACE',
  requestedHoldingId?: string | null
) {
  try {
    await getOrCreateUser(uid, email, displayName, photoUrl);

    const safeEmail = clampString(email, 160, 'user@holding.local').toLowerCase();
    const now = new Date();

    // Determine and authorize the isolated target holdingId
    let holdingId: string;
    let tenantOwnerUid = uid;
    let existingTenantCode: string | null = null;

    if (requestedHoldingId && requestedHoldingId.trim().length > 0) {
      const cleanReqId = sanitizeId(requestedHoldingId, 'holding');
      const access = await assertHoldingAccess(uid, safeEmail, cleanReqId);
      if (access.exists && access.holdingRow) {
        holdingId = access.holdingRow.id;
        tenantOwnerUid = access.holdingRow.ownerUid;
        existingTenantCode = access.holdingRow.tenantCode;
      } else {
        holdingId = cleanReqId;
      }
    } else {
      const existingTenants = await listTenantsForUser(uid, safeEmail);
      if (existingTenants.length > 0) {
        holdingId = existingTenants[0].id;
        tenantOwnerUid = existingTenants[0].ownerId;
        existingTenantCode = existingTenants[0].tenantCode;
      } else {
        holdingId = sanitizeId(`holding_${uid.slice(0, 32)}`, 'holding');
      }
    }

    const safeHoldingName = clampString(
      payload.holding?.name || payload.holding?.nameKu || 'SAS Holding Group',
      160,
      'SAS Holding Group'
    );
    const rawLogo = payload.holding?.logoUrl;
    const safeLogo = rawLogo && !rawLogo.startsWith('data:') ? clampString(rawLogo, 600) : null;
    const tenantCode = existingTenantCode || generateTenantCode();

    await db
      .insert(holdings)
      .values({
        id: holdingId,
        tenantCode,
        isolationMode: 'ISOLATED_TENANT',
        subscriptionPlan: clampString(payload.holding?.subscriptionPlan || 'TRIAL_14D', 40, 'TRIAL_14D'),
        ownerUid: tenantOwnerUid,
        name: safeHoldingName,
        nameKu: clampString(payload.holding?.nameKu || safeHoldingName, 160),
        nameAr: clampString(payload.holding?.nameAr || safeHoldingName, 160),
        chairmanName: clampString(payload.holding?.chairmanName || displayName || '', 120),
        chairmanEmail: safeEmail,
        legalRegNo: clampString(
          payload.holding?.legalRegistration || payload.holding?.legalRegNo || '',
          80
        ),
        currency: payload.holding?.currency === 'IQD' ? 'IQD' : 'USD',
        totalRevenueUsd: clampNonNegative(payload.holding?.totalRevenueUSD, 0),
        totalExpensesUsd: clampNonNegative(payload.holding?.totalExpensesUSD, 0),
        logoUrl: safeLogo,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: holdings.id,
        set: {
          name: safeHoldingName,
          nameKu: clampString(payload.holding?.nameKu || safeHoldingName, 160),
          nameAr: clampString(payload.holding?.nameAr || safeHoldingName, 160),
          chairmanName: clampString(payload.holding?.chairmanName || displayName || '', 120),
          legalRegNo: clampString(
            payload.holding?.legalRegistration || payload.holding?.legalRegNo || '',
            80
          ),
          currency: payload.holding?.currency === 'IQD' ? 'IQD' : 'USD',
          totalRevenueUsd: clampNonNegative(payload.holding?.totalRevenueUSD, 0),
          totalExpensesUsd: clampNonNegative(payload.holding?.totalExpensesUSD, 0),
          logoUrl: safeLogo,
          updatedAt: now,
        },
      });

    // Guarantee owner membership row exists for this isolated tenant
    const ownerMemberId = sanitizeId(`${holdingId}__${safeEmail}`, 'member');
    await db
      .insert(tenantMembers)
      .values({
        id: ownerMemberId,
        holdingId,
        userUid: uid,
        email: safeEmail,
        role: tenantOwnerUid === uid ? 'HOLDING_OWNER' : 'MEMBER',
        invitedByUid: tenantOwnerUid,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing();

    // Helper: namespace every child row ID by holdingId so two Holdings can NEVER collide
    const namespaceId = (rawId: string, prefix: string) => {
      const cleaned = sanitizeId(rawId, prefix);
      if (cleaned.startsWith(`${holdingId}__`)) return cleaned;
      return sanitizeId(`${holdingId}__${cleaned}`, prefix);
    };

    const inputCompanies = Array.isArray(payload.companies) ? payload.companies.slice(0, 50) : [];
    const companyIdMap = new Map<string, string>();
    let fallbackCompanyDbId: string | null = null;

    for (const comp of inputCompanies) {
      const scopedCompId = namespaceId(comp.id, 'comp');
      companyIdMap.set(comp.id, scopedCompId);
      companyIdMap.set(sanitizeId(comp.id, 'comp'), scopedCompId);
      if (!fallbackCompanyDbId) fallbackCompanyDbId = scopedCompId;

      await db
        .insert(companies)
        .values({
          id: scopedCompId,
          holdingId,
          ownerUid: tenantOwnerUid,
          code: clampString(comp.code || 'CMP', 40, 'CMP'),
          name: clampString(comp.name || comp.nameKu || 'Subsidiary', 160, 'Subsidiary'),
          nameKu: clampString(comp.nameKu || comp.name || '', 160),
          nameAr: clampString(comp.nameAr || comp.name || '', 160),
          sector: clampString(comp.industry || comp.sector || 'General', 100),
          generalManager: clampString(comp.generalManager || '', 120),
          gmPhone: clampString(comp.gmPhone || '', 40),
          annualBudgetUsd: clampNonNegative(comp.annualBudgetUSD, 0),
          spentUsd: clampNonNegative(comp.spentUSD, 0),
          employeeCount: Math.round(clampNonNegative(comp.employeeCount, 0)),
          status: comp.status === 'INACTIVE' || comp.status === 'ARCHIVED' ? comp.status : 'ACTIVE',
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: companies.id,
          set: {
            code: clampString(comp.code || 'CMP', 40, 'CMP'),
            name: clampString(comp.name || comp.nameKu || 'Subsidiary', 160, 'Subsidiary'),
            nameKu: clampString(comp.nameKu || comp.name || '', 160),
            nameAr: clampString(comp.nameAr || comp.name || '', 160),
            sector: clampString(comp.industry || comp.sector || 'General', 100),
            generalManager: clampString(comp.generalManager || '', 120),
            gmPhone: clampString(comp.gmPhone || '', 40),
            annualBudgetUsd: clampNonNegative(comp.annualBudgetUSD, 0),
            spentUsd: clampNonNegative(comp.spentUSD, 0),
            employeeCount: Math.round(clampNonNegative(comp.employeeCount, 0)),
            status: comp.status === 'INACTIVE' || comp.status === 'ARCHIVED' ? comp.status : 'ACTIVE',
            updatedAt: now,
          },
        });
    }

    const inputProjects = Array.isArray(payload.projects) ? payload.projects.slice(0, 80) : [];
    const inputPos = Array.isArray(payload.purchaseOrders) ? payload.purchaseOrders.slice(0, 80) : [];

    if (!fallbackCompanyDbId && (inputProjects.length > 0 || inputPos.length > 0)) {
      const defaultCompId = namespaceId('comp_hq', 'comp');
      fallbackCompanyDbId = defaultCompId;
      await db
        .insert(companies)
        .values({
          id: defaultCompId,
          holdingId,
          ownerUid: tenantOwnerUid,
          code: 'HQ',
          name: safeHoldingName,
          nameKu: safeHoldingName,
          nameAr: safeHoldingName,
          sector: 'Holding HQ',
          annualBudgetUsd: 0,
          spentUsd: 0,
          employeeCount: 0,
          status: 'ACTIVE',
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing();
    }

    if (fallbackCompanyDbId) {
      for (const proj of inputProjects) {
        const scopedProjId = namespaceId(proj.id, 'proj');
        const resolvedCompanyId =
          (proj.companyId && companyIdMap.get(proj.companyId)) ||
          (proj.companyId && companyIdMap.get(sanitizeId(proj.companyId, 'comp'))) ||
          fallbackCompanyDbId;

        await db
          .insert(projects)
          .values({
            id: scopedProjId,
            holdingId,
            companyId: resolvedCompanyId,
            ownerUid: tenantOwnerUid,
            code: clampString(proj.code || 'PRJ', 40, 'PRJ'),
            name: clampString(proj.name || proj.nameKu || 'Project', 160, 'Project'),
            nameKu: clampString(proj.nameKu || proj.name || '', 160),
            nameAr: clampString(proj.nameAr || proj.name || '', 160),
            location: clampString(proj.location || '', 160),
            manager: clampString(proj.manager || '', 120),
            budgetUsd: clampNonNegative(proj.budgetUSD, 0),
            spentUsd: clampNonNegative(proj.spentUSD, 0),
            progress: clampPercent(proj.progressPercentage ?? proj.progress ?? 0),
            status: mapProjectStatus(proj.status),
            createdAt: now,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: projects.id,
            set: {
              companyId: resolvedCompanyId,
              code: clampString(proj.code || 'PRJ', 40, 'PRJ'),
              name: clampString(proj.name || proj.nameKu || 'Project', 160, 'Project'),
              nameKu: clampString(proj.nameKu || proj.name || '', 160),
              nameAr: clampString(proj.nameAr || proj.name || '', 160),
              location: clampString(proj.location || '', 160),
              manager: clampString(proj.manager || '', 120),
              budgetUsd: clampNonNegative(proj.budgetUSD, 0),
              spentUsd: clampNonNegative(proj.spentUSD, 0),
              progress: clampPercent(proj.progressPercentage ?? proj.progress ?? 0),
              status: mapProjectStatus(proj.status),
              updatedAt: now,
            },
          });
      }

      for (const po of inputPos) {
        const scopedPoId = namespaceId(po.id, 'po');
        const resolvedCompanyId =
          (po.companyId && companyIdMap.get(po.companyId)) ||
          (po.companyId && companyIdMap.get(sanitizeId(po.companyId, 'comp'))) ||
          fallbackCompanyDbId;
        const mappedStatus = mapPoStatus(po.status);
        const decisionNote = clampString(
          po.ownerDecisionNote || po.holdingApproval?.comments || '',
          400
        );

        await db
          .insert(purchaseOrders)
          .values({
            id: scopedPoId,
            holdingId,
            companyId: resolvedCompanyId,
            ownerUid: tenantOwnerUid,
            poNumber: clampString(po.poNumber || 'PO-001', 60, 'PO-001'),
            supplierName: clampString(po.supplierName || 'Vendor', 160, 'Vendor'),
            purpose: clampString(po.purpose || '', 500),
            totalAmountUsd: clampNonNegative(po.totalAmountUSD, 0),
            currency: po.currency === 'IQD' ? 'IQD' : 'USD',
            requestedBy: clampString(po.requestedBy || 'Staff', 120, 'Staff'),
            status: mappedStatus,
            ownerDecisionNote: decisionNote,
            createdAt: now,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: purchaseOrders.id,
            set: {
              companyId: resolvedCompanyId,
              poNumber: clampString(po.poNumber || 'PO-001', 60, 'PO-001'),
              supplierName: clampString(po.supplierName || 'Vendor', 160, 'Vendor'),
              purpose: clampString(po.purpose || '', 500),
              totalAmountUsd: clampNonNegative(po.totalAmountUSD, 0),
              currency: po.currency === 'IQD' ? 'IQD' : 'USD',
              requestedBy: clampString(po.requestedBy || 'Staff', 120, 'Staff'),
              status: mappedStatus,
              ownerDecisionNote: decisionNote,
              updatedAt: now,
            },
          });
      }
    }

    // Persist all allowlisted operational ERP modules strictly scoped by holding_id
    let syncedModulesCount = 0;
    let syncedModuleRecordsTotal = 0;
    if (payload.modules && typeof payload.modules === 'object') {
      for (const [moduleKey, rawList] of Object.entries(payload.modules)) {
        if (!ALLOWED_MODULE_KEY_SET.has(moduleKey) || !Array.isArray(rawList)) {
          continue;
        }
        const boundedList = rawList.slice(0, MAX_RECORDS_PER_MODULE);
        let serialized = '';
        try {
          serialized = JSON.stringify(boundedList);
        } catch {
          continue;
        }
        if (serialized.length > MAX_MODULE_JSON_BYTES) {
          continue;
        }
        const cleanJson = JSON.parse(serialized);
        const modRowId = sanitizeId(`${holdingId}__mod__${moduleKey}`, 'mod');
        await db
          .insert(holdingModuleRecords)
          .values({
            id: modRowId,
            holdingId,
            moduleKey,
            recordCount: boundedList.length,
            payloadJson: cleanJson,
            updatedByUid: uid,
            createdAt: now,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: holdingModuleRecords.id,
            set: {
              recordCount: boundedList.length,
              payloadJson: cleanJson,
              updatedByUid: uid,
              updatedAt: now,
            },
          });
        syncedModulesCount += 1;
        syncedModuleRecordsTotal += boundedList.length;
      }
    }

    const logId = sanitizeId(
      `${holdingId}__log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      'log'
    );
    await db.insert(activityLogs).values({
      id: logId,
      holdingId,
      ownerUid: tenantOwnerUid,
      actorEmail: safeEmail,
      action: clampString(reason, 80, 'SYNC_WORKSPACE'),
      summary: clampString(
        `Synced ${inputCompanies.length} companies, ${inputProjects.length} projects, ${inputPos.length} POs, and ${syncedModuleRecordsTotal} records across ${syncedModulesCount} ERP modules in ${tenantCode}.`,
        400
      ),
      createdAt: now,
    });

    return await getWorkspaceForOwner(uid, safeEmail, holdingId);
  } catch (error) {
    if (error instanceof TenantAccessError) throw error;
    console.error('Database query failed in syncWorkspaceForOwner:', error);
    throw new Error('Failed to save workspace data to PostgreSQL.', { cause: error });
  }
}
