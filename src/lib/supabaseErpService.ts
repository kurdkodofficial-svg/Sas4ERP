import { supabase } from './supabaseClient';
import type {
  CloudHoldingRecord,
  CloudTenantSummary,
  CloudTenantMember,
  CloudCompanyRecord,
  CloudProjectRecord,
  CloudPurchaseOrderRecord,
  WorkspaceSyncPayload,
} from '../context/FirebaseContext';

export interface SupabaseAuthIdentity {
  uid: string;
  email: string;
  displayName?: string | null;
  photoURL?: string | null;
}

export interface SupabaseWorkspaceResult {
  hasCloudHolding: boolean;
  holdingId: string | null;
  tenants: CloudTenantSummary[];
  activeTenant: CloudTenantSummary | null;
  members: CloudTenantMember[];
  holding: CloudHoldingRecord | null;
  companies: CloudCompanyRecord[];
  projects: CloudProjectRecord[];
  purchaseOrders: CloudPurchaseOrderRecord[];
  modules: Record<string, unknown[]>;
}

const ALLOWED_MODULE_KEYS = new Set<string>([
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
]);

function sanitizeId(raw: unknown, prefix: string): string {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 100);
  return cleaned.length > 0 ? cleaned : `${prefix}_${Date.now()}`;
}

function generateTenantCode(): string {
  const randA = Math.random().toString(36).slice(2, 6).toUpperCase();
  const randB = Math.floor(1000 + Math.random() * 9000);
  return `HLD-${randA}-${randB}`;
}

function scopeRecordId(holdingId: string, rawId: string, prefix: string): string {
  const cleanRaw = sanitizeId(rawId, prefix);
  const scopePrefix = `${holdingId}__`;
  if (cleanRaw.startsWith(scopePrefix)) return cleanRaw;
  return `${scopePrefix}${cleanRaw}`.slice(0, 160);
}

function unscopeRecordId(holdingId: string, storedId: string): string {
  const scopePrefix = `${holdingId}__`;
  return storedId.startsWith(scopePrefix) ? storedId.slice(scopePrefix.length) : storedId;
}

async function ensureUserRow(user: SupabaseAuthIdentity) {
  if (!supabase) throw new Error('Supabase is not configured');
  const now = new Date().toISOString();
  const { error } = await supabase.from('users').upsert(
    {
      uid: user.uid,
      email: user.email.toLowerCase(),
      display_name: user.displayName || user.email.split('@')[0] || 'Holding Owner',
      photo_url: user.photoURL || null,
      updated_at: now,
    },
    { onConflict: 'uid' }
  );
  if (error) throw new Error(error.message);

  // Auto-link any pending team invitations matching this email
  await supabase
    .from('tenant_members')
    .update({ user_uid: user.uid, updated_at: now })
    .ilike('email', user.email.toLowerCase())
    .is('user_uid', null);
}

function mapHoldingRow(row: any, role: string): CloudTenantSummary {
  return {
    id: row.id,
    tenantCode: row.tenant_code || 'HLD-CORE',
    isolationMode: row.isolation_mode || 'ISOLATED_TENANT',
    subscriptionPlan: row.subscription_plan || 'TRIAL_14D',
    ownerId: row.owner_uid,
    name: row.name,
    nameKu: row.name_ku || undefined,
    nameAr: row.name_ar || undefined,
    chairmanName: row.chairman_name || undefined,
    chairmanEmail: row.chairman_email || undefined,
    legalRegNo: row.legal_reg_no || undefined,
    currency: row.currency === 'IQD' ? 'IQD' : 'USD',
    totalRevenueUSD: Number(row.total_revenue_usd) || 0,
    totalExpensesUSD: Number(row.total_expenses_usd) || 0,
    logoUrl: row.logo_url || undefined,
    role,
  };
}

export async function loadSupabaseWorkspace(
  user: SupabaseAuthIdentity,
  requestedHoldingId?: string | null
): Promise<SupabaseWorkspaceResult> {
  if (!supabase) throw new Error('Supabase is not configured');

  await ensureUserRow(user);

  const [{ data: holdingRows, error: holdingsErr }, { data: membershipRows }] = await Promise.all([
    supabase.from('holdings').select('*').order('created_at', { ascending: true }),
    supabase
      .from('tenant_members')
      .select('holding_id, role, user_uid, email')
      .or(`user_uid.eq.${user.uid},email.ilike.${user.email.toLowerCase()}`),
  ]);

  if (holdingsErr) throw new Error(holdingsErr.message);

  const memberRoleMap = new Map<string, string>();
  for (const m of membershipRows || []) {
    memberRoleMap.set(m.holding_id, m.role || 'MEMBER');
  }

  const tenants: CloudTenantSummary[] = (holdingRows || []).map((row) => {
    const role =
      row.owner_uid === user.uid ? 'HOLDING_OWNER' : memberRoleMap.get(row.id) || 'MEMBER';
    return mapHoldingRow(row, role);
  });

  if (tenants.length === 0) {
    return {
      hasCloudHolding: false,
      holdingId: null,
      tenants: [],
      activeTenant: null,
      members: [],
      holding: null,
      companies: [],
      projects: [],
      purchaseOrders: [],
      modules: {},
    };
  }

  const activeTenant =
    (requestedHoldingId ? tenants.find((t) => t.id === requestedHoldingId) : undefined) ||
    tenants[0];

  const hid = activeTenant.id;

  const [
    { data: compRows },
    { data: projRows },
    { data: poRows },
    { data: modRows },
    { data: teamRows },
  ] = await Promise.all([
    supabase.from('companies').select('*').eq('holding_id', hid).order('created_at', { ascending: true }),
    supabase.from('projects').select('*').eq('holding_id', hid).order('created_at', { ascending: true }),
    supabase.from('purchase_orders').select('*').eq('holding_id', hid).order('created_at', { ascending: false }),
    supabase.from('holding_module_records').select('*').eq('holding_id', hid),
    supabase.from('tenant_members').select('*').eq('holding_id', hid).order('created_at', { ascending: true }),
  ]);

  const companies: CloudCompanyRecord[] = (compRows || []).map((c) => ({
    id: unscopeRecordId(hid, c.id),
    code: c.code,
    name: c.name,
    nameKu: c.name_ku || undefined,
    nameAr: c.name_ar || undefined,
    sector: c.sector || undefined,
    generalManager: c.general_manager || undefined,
    gmPhone: c.gm_phone || undefined,
    annualBudgetUSD: Number(c.annual_budget_usd) || 0,
    spentUSD: Number(c.spent_usd) || 0,
    employeeCount: Number(c.employee_count) || 0,
    status: (c.status || 'ACTIVE') as CloudCompanyRecord['status'],
  }));

  const projects: CloudProjectRecord[] = (projRows || []).map((p) => ({
    id: unscopeRecordId(hid, p.id),
    companyId: unscopeRecordId(hid, p.company_id),
    code: p.code,
    name: p.name,
    nameKu: p.name_ku || undefined,
    nameAr: p.name_ar || undefined,
    location: p.location || undefined,
    manager: p.manager || undefined,
    budgetUSD: Number(p.budget_usd) || 0,
    spentUSD: Number(p.spent_usd) || 0,
    progress: Number(p.progress) || 0,
    status: (p.status || 'ACTIVE') as CloudProjectRecord['status'],
  }));

  const purchaseOrders: CloudPurchaseOrderRecord[] = (poRows || []).map((po) => ({
    id: unscopeRecordId(hid, po.id),
    companyId: unscopeRecordId(hid, po.company_id),
    poNumber: po.po_number,
    supplierName: po.supplier_name,
    purpose: po.purpose || undefined,
    totalAmountUSD: Number(po.total_amount_usd) || 0,
    currency: po.currency === 'IQD' ? 'IQD' : 'USD',
    requestedBy: po.requested_by,
    status: (po.status || 'PENDING_OWNER_APPROVAL') as CloudPurchaseOrderRecord['status'],
    ownerDecisionNote: po.owner_decision_note || undefined,
  }));

  const modules: Record<string, unknown[]> = {};
  for (const row of modRows || []) {
    if (ALLOWED_MODULE_KEYS.has(row.module_key) && Array.isArray(row.payload_json)) {
      modules[row.module_key] = row.payload_json;
    }
  }

  const members: CloudTenantMember[] = (teamRows || []).map((m) => ({
    id: m.id,
    email: m.email,
    role: m.role || 'MEMBER',
    joined: Boolean(m.user_uid),
  }));

  return {
    hasCloudHolding: true,
    holdingId: hid,
    tenants,
    activeTenant,
    members,
    holding: activeTenant,
    companies,
    projects,
    purchaseOrders,
    modules,
  };
}

export async function provisionSupabaseTenant(
  user: SupabaseAuthIdentity,
  input: { name: string; nameKu?: string; subscriptionPlan?: string }
): Promise<SupabaseWorkspaceResult> {
  if (!supabase) throw new Error('Supabase is not configured');

  await ensureUserRow(user);

  const now = new Date().toISOString();
  const holdingId = sanitizeId(`hld_${user.uid.slice(0, 12)}_${Date.now()}`, 'hld');
  const tenantCode = generateTenantCode();
  const cleanName = input.name.trim().slice(0, 120) || 'My Holding Group';

  const { error: insertErr } = await supabase.from('holdings').insert({
    id: holdingId,
    tenant_code: tenantCode,
    isolation_mode: 'ISOLATED_TENANT',
    subscription_plan: input.subscriptionPlan || 'TRIAL_14D',
    owner_uid: user.uid,
    name: cleanName,
    name_ku: (input.nameKu || cleanName).trim().slice(0, 120),
    chairman_email: user.email.toLowerCase(),
    currency: 'USD',
    created_at: now,
    updated_at: now,
  });

  if (insertErr) throw new Error(insertErr.message);

  await supabase.from('tenant_members').upsert(
    {
      id: `${holdingId}__owner`,
      holding_id: holdingId,
      user_uid: user.uid,
      email: user.email.toLowerCase(),
      role: 'HOLDING_OWNER',
      invited_by_uid: user.uid,
      created_at: now,
      updated_at: now,
    },
    { onConflict: 'id' }
  );

  await supabase.from('activity_logs').insert({
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    holding_id: holdingId,
    owner_uid: user.uid,
    actor_email: user.email.toLowerCase(),
    action: 'PROVISION_ISOLATED_HOLDING',
    summary: `Provisioned isolated Supabase holding "${cleanName}" (${tenantCode}).`,
    created_at: now,
  });

  return await loadSupabaseWorkspace(user, holdingId);
}

export async function inviteSupabaseMember(
  user: SupabaseAuthIdentity,
  holdingId: string,
  memberEmail: string,
  role = 'COMPANY_GM'
): Promise<CloudTenantMember[]> {
  if (!supabase) throw new Error('Supabase is not configured');
  const cleanEmail = memberEmail.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Valid email address is required');
  }

  const safeRoles = new Set(['HOLDING_ADMIN', 'COMPANY_GM', 'PROJECT_MANAGER', 'MEMBER']);
  const safeRole = safeRoles.has(role) ? role : 'MEMBER';
  const now = new Date().toISOString();
  const memberId = `${holdingId}__${cleanEmail.replace(/[^a-z0-9]/g, '_').slice(0, 48)}`;

  const { error } = await supabase.from('tenant_members').upsert(
    {
      id: memberId,
      holding_id: holdingId,
      email: cleanEmail,
      role: safeRole,
      invited_by_uid: user.uid,
      updated_at: now,
    },
    { onConflict: 'id' }
  );
  if (error) throw new Error(error.message);

  const { data: teamRows } = await supabase
    .from('tenant_members')
    .select('*')
    .eq('holding_id', holdingId)
    .order('created_at', { ascending: true });

  return (teamRows || []).map((m) => ({
    id: m.id,
    email: m.email,
    role: m.role || 'MEMBER',
    joined: Boolean(m.user_uid),
  }));
}

export async function syncSupabaseWorkspace(
  user: SupabaseAuthIdentity,
  payload: WorkspaceSyncPayload,
  reason = 'SYNC_WORKSPACE',
  requestedHoldingId?: string | null
): Promise<SupabaseWorkspaceResult> {
  if (!supabase) throw new Error('Supabase is not configured');

  await ensureUserRow(user);
  const now = new Date().toISOString();

  // Check if holding exists; if first time, provision automatically!
  let targetHoldingId = requestedHoldingId || null;
  let ownerUid = user.uid;

  if (targetHoldingId) {
    const { data: existing } = await supabase
      .from('holdings')
      .select('id, owner_uid')
      .eq('id', targetHoldingId)
      .maybeSingle();
    if (existing) {
      ownerUid = existing.owner_uid;
    } else {
      targetHoldingId = null;
    }
  }

  if (!targetHoldingId) {
    const { data: firstHolding } = await supabase
      .from('holdings')
      .select('id, owner_uid')
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (firstHolding) {
      targetHoldingId = firstHolding.id;
      ownerUid = firstHolding.owner_uid;
    } else {
      targetHoldingId = sanitizeId(`hld_${user.uid.slice(0, 12)}_${Date.now()}`, 'hld');
      const tenantCode = generateTenantCode();
      const { error: createErr } = await supabase.from('holdings').insert({
        id: targetHoldingId,
        tenant_code: tenantCode,
        isolation_mode: 'ISOLATED_TENANT',
        subscription_plan: 'TRIAL_14D',
        owner_uid: user.uid,
        name: payload.holding?.name?.trim() || 'My Holding Group',
        name_ku: payload.holding?.nameKu || payload.holding?.name || null,
        name_ar: payload.holding?.nameAr || null,
        chairman_name: payload.holding?.chairmanName || null,
        chairman_email: user.email.toLowerCase(),
        legal_reg_no: payload.holding?.legalRegistration || null,
        currency: 'USD',
        total_revenue_usd: Number(payload.holding?.totalRevenueUSD) || 0,
        total_expenses_usd: Number(payload.holding?.totalExpensesUSD) || 0,
        logo_url: payload.holding?.logoUrl || null,
        created_at: now,
        updated_at: now,
      });
      if (createErr) throw new Error(createErr.message);

      await supabase.from('tenant_members').upsert(
        {
          id: `${targetHoldingId}__owner`,
          holding_id: targetHoldingId,
          user_uid: user.uid,
          email: user.email.toLowerCase(),
          role: 'HOLDING_OWNER',
          invited_by_uid: user.uid,
          created_at: now,
          updated_at: now,
        },
        { onConflict: 'id' }
      );
    }
  }

  const hid = targetHoldingId;

  // Update Holding profile (silently ignored by RLS if non-admin member syncs operational records)
  await supabase
    .from('holdings')
    .update({
      name: payload.holding?.name?.trim() || 'My Holding Group',
      name_ku: payload.holding?.nameKu || null,
      name_ar: payload.holding?.nameAr || null,
      chairman_name: payload.holding?.chairmanName || null,
      legal_reg_no: payload.holding?.legalRegistration || null,
      currency: 'USD',
      total_revenue_usd: Number(payload.holding?.totalRevenueUSD) || 0,
      total_expenses_usd: Number(payload.holding?.totalExpensesUSD) || 0,
      logo_url: payload.holding?.logoUrl || null,
      updated_at: now,
    })
    .eq('id', hid);

  // Sync Companies (replace cleanly scoped to holding_id)
  const scopedCompanies = (payload.companies || []).slice(0, 100).map((c) => ({
    id: scopeRecordId(hid, c.id, 'comp'),
    holding_id: hid,
    owner_uid: ownerUid,
    code: String(c.code || 'CMP').slice(0, 32),
    name: String(c.name || 'Company').slice(0, 140),
    name_ku: c.nameKu ? String(c.nameKu).slice(0, 140) : null,
    name_ar: c.nameAr ? String(c.nameAr).slice(0, 140) : null,
    sector: c.industry ? String(c.industry).slice(0, 100) : null,
    general_manager: c.generalManager ? String(c.generalManager).slice(0, 120) : null,
    gm_phone: c.gmPhone ? String(c.gmPhone).slice(0, 40) : null,
    annual_budget_usd: Math.max(0, Number(c.annualBudgetUSD) || 0),
    spent_usd: Math.max(0, Number(c.spentUSD) || 0),
    employee_count: Math.max(0, Math.round(Number(c.employeeCount) || 0)),
    status: 'ACTIVE',
    updated_at: now,
  }));

  const validCompanyIds = new Set(scopedCompanies.map((c) => c.id));
  if (scopedCompanies.length > 0) {
    const { error: compErr } = await supabase
      .from('companies')
      .upsert(scopedCompanies, { onConflict: 'id' });
    if (compErr) throw new Error(compErr.message);
  }

  // Sync Projects (only for existing companies in this holding)
  const scopedProjects = (payload.projects || [])
    .slice(0, 200)
    .map((p) => {
      const scopedCompId = scopeRecordId(hid, p.companyId, 'comp');
      if (!validCompanyIds.has(scopedCompId)) return null;
      return {
        id: scopeRecordId(hid, p.id, 'proj'),
        holding_id: hid,
        company_id: scopedCompId,
        owner_uid: ownerUid,
        code: String(p.code || 'PRJ').slice(0, 32),
        name: String(p.name || 'Project').slice(0, 160),
        name_ku: p.nameKu ? String(p.nameKu).slice(0, 160) : null,
        name_ar: p.nameAr ? String(p.nameAr).slice(0, 160) : null,
        location: p.location ? String(p.location).slice(0, 140) : null,
        manager: p.manager ? String(p.manager).slice(0, 120) : null,
        budget_usd: Math.max(0, Number(p.budgetUSD) || 0),
        spent_usd: Math.max(0, Number(p.spentUSD) || 0),
        progress: Math.min(100, Math.max(0, Math.round(Number(p.progressPercentage) || 0))),
        status: p.status || 'ACTIVE',
        updated_at: now,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  if (scopedProjects.length > 0) {
    const { error: projErr } = await supabase
      .from('projects')
      .upsert(scopedProjects, { onConflict: 'id' });
    if (projErr) throw new Error(projErr.message);
  }

  // Sync Purchase Orders
  const scopedPOs = (payload.purchaseOrders || [])
    .slice(0, 250)
    .map((po) => {
      const scopedCompId = scopeRecordId(hid, po.companyId, 'comp');
      if (!validCompanyIds.has(scopedCompId)) return null;
      return {
        id: scopeRecordId(hid, po.id, 'po'),
        holding_id: hid,
        company_id: scopedCompId,
        owner_uid: ownerUid,
        po_number: String(po.poNumber || 'PO-001').slice(0, 48),
        supplier_name: String(po.supplierName || 'Supplier').slice(0, 140),
        purpose: po.purpose ? String(po.purpose).slice(0, 300) : null,
        total_amount_usd: Math.max(0, Number(po.totalAmountUSD) || 0),
        currency: po.currency === 'IQD' ? 'IQD' : 'USD',
        requested_by: String(po.requestedBy || user.email).slice(0, 120),
        status: String(po.status || 'PENDING_OWNER_APPROVAL').slice(0, 48),
        owner_decision_note: po.holdingApproval?.comments
          ? String(po.holdingApproval.comments).slice(0, 400)
          : null,
        updated_at: now,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  if (scopedPOs.length > 0) {
    const { error: poErr } = await supabase
      .from('purchase_orders')
      .upsert(scopedPOs, { onConflict: 'id' });
    if (poErr) throw new Error(poErr.message);
  }

  // Sync all 16 ERP operational modules
  if (payload.modules && typeof payload.modules === 'object') {
    const moduleUpserts = Object.entries(payload.modules)
      .filter(([key, val]) => ALLOWED_MODULE_KEYS.has(key) && Array.isArray(val))
      .map(([key, val]) => {
        const sliced = (val as unknown[]).slice(0, 500);
        return {
          id: `${hid}__mod__${key}`,
          holding_id: hid,
          module_key: key,
          record_count: sliced.length,
          payload_json: sliced,
          updated_by_uid: user.uid,
          updated_at: now,
        };
      });

    if (moduleUpserts.length > 0) {
      const { error: modErr } = await supabase
        .from('holding_module_records')
        .upsert(moduleUpserts, { onConflict: 'id' });
      if (modErr) throw new Error(modErr.message);
    }
  }

  // Log sync audit record
  await supabase.from('activity_logs').insert({
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    holding_id: hid,
    owner_uid: ownerUid,
    actor_email: user.email.toLowerCase(),
    action: reason.slice(0, 64),
    summary: `Synced ${scopedCompanies.length} companies, ${scopedProjects.length} projects, ${scopedPOs.length} POs.`,
    created_at: now,
  });

  return await loadSupabaseWorkspace(user, hid);
}
