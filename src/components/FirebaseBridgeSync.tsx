import React, { useEffect, useMemo, useRef } from 'react';
import { useFirebase } from '../context/FirebaseContext';
import { useERP } from '../context/ERPContext';

/**
 * Silent full-ERP bridge synchronizing ALL ERPContext state (Holding, Companies,
 * Projects, Purchase Orders + all 16 operational ERP modules) with the user's
 * strictly isolated PostgreSQL (Cloud SQL) tenant workspace.
 *
 * Safeguards:
 * - First-time subscriber: automatically provisions their isolated tenant with full ERP snapshot.
 * - Tenant switch: cleanly replaces ALL 16 operational modules in memory with ONLY the target tenant's data.
 * - Debounced auto-save (2.2s): persists edits across Finance, Warehouse, HR, Foreign Workers, HSE,
 *   Camps, Technical, Correspondence, Logistics, Reports, Meetings, IT Assets, Intercompany & Messages
 *   strictly to the verified active tenant, with signature guards preventing write-back loops or cross-tenant writes.
 */
export const FirebaseBridgeSync: React.FC = () => {
  const {
    firebaseUser,
    authReady,
    hasCloudHolding,
    activeTenant,
    cloudHolding,
    cloudCompanies,
    cloudProjects,
    cloudPurchaseOrders,
    cloudModules,
    syncWorkspaceToCloud,
  } = useFirebase();

  const {
    holding,
    companies,
    projects,
    purchaseOrders,
    financeLedgers,
    warehouseItems,
    gateLogs,
    foreignWorkers,
    employees,
    camps,
    hseLogs,
    technicalEquipments,
    correspondence,
    dispatchShipments,
    projectReports,
    virtualMeetings,
    itAssets,
    generalManagers,
    intercompanyInvoices,
    directMessages,
    currentUser,
    userProfiles,
    setCurrentUser,
    applyFirebaseSnapshot,
  } = useERP();

  const seededRef = useRef<string | null>(null);
  const lastAppliedSigRef = useRef<string>('');
  const lastTenantIdRef = useRef<string | null>(null);
  const hydratedTenantIdRef = useRef<string | null>(null);
  const lastAutoSyncedSigRef = useRef<string>('');
  const suppressNextAutoSyncRef = useRef<boolean>(false);

  const fullModulesPayload = useMemo(
    () => ({
      financeLedgers,
      warehouseItems,
      gateLogs,
      foreignWorkers,
      employees,
      camps,
      hseLogs,
      technicalEquipments,
      correspondence,
      dispatchShipments,
      projectReports,
      virtualMeetings,
      itAssets,
      generalManagers,
      intercompanyInvoices,
      directMessages,
    }),
    [
      financeLedgers,
      warehouseItems,
      gateLogs,
      foreignWorkers,
      employees,
      camps,
      hseLogs,
      technicalEquipments,
      correspondence,
      dispatchShipments,
      projectReports,
      virtualMeetings,
      itAssets,
      generalManagers,
      intercompanyInvoices,
      directMessages,
    ]
  );

  // Compact deterministic fingerprint of local ERP state to trigger auto-sync ONLY on real user edits
  const localStateSignature = useMemo(() => {
    const modSummary = Object.entries(fullModulesPayload)
      .map(([k, list]) => {
        const arr = Array.isArray(list) ? list : [];
        const tail = arr.length > 0 ? JSON.stringify(arr[0]).slice(0, 80) : '';
        return `${k}:${arr.length}:${tail}`;
      })
      .join('|');
    return JSON.stringify({
      h: `${holding.name}|${holding.nameKu || ''}|${holding.chairmanName || ''}|${holding.currency}`,
      c: companies.map((x) => `${x.id}:${x.name}:${x.annualBudgetUSD}:${x.spentUSD}`),
      p: projects.map((x) => `${x.id}:${x.name}:${x.progressPercentage}:${x.spentUSD}`),
      po: purchaseOrders.map((x) => `${x.id}:${x.status}:${x.totalAmountUSD}`),
      m: modSummary,
    });
  }, [holding, companies, projects, purchaseOrders, fullModulesPayload]);

  // Reset tenant tracking on sign-out
  useEffect(() => {
    if (!firebaseUser) {
      seededRef.current = null;
      lastAppliedSigRef.current = '';
      lastTenantIdRef.current = null;
      hydratedTenantIdRef.current = null;
      lastAutoSyncedSigRef.current = '';
    }
  }, [firebaseUser]);

  // 1. Auto-provision a dedicated isolated tenant on first 1-click sign-in
  useEffect(() => {
    if (!authReady || !firebaseUser || hasCloudHolding !== false) return;
    if (seededRef.current === firebaseUser.uid) return;

    seededRef.current = firebaseUser.uid;
    lastAutoSyncedSigRef.current = localStateSignature;
    void syncWorkspaceToCloud(
      {
        holding,
        companies,
        projects,
        purchaseOrders,
        modules: fullModulesPayload,
      },
      'INITIAL_FULL_ERP_PROVISION'
    );
  }, [
    authReady,
    firebaseUser,
    hasCloudHolding,
    holding,
    companies,
    projects,
    purchaseOrders,
    fullModulesPayload,
    localStateSignature,
    syncWorkspaceToCloud,
  ]);

  // 2. Apply isolated PostgreSQL tenant snapshots into ERPContext cleanly
  useEffect(() => {
    if (!authReady || !firebaseUser || !hasCloudHolding || !cloudHolding) return;

    const tenantId = activeTenant?.id || cloudHolding.id;
    const tenantChanged = lastTenantIdRef.current !== null && lastTenantIdRef.current !== tenantId;
    lastTenantIdRef.current = tenantId;

    const cloudModSig = Object.entries(cloudModules)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, arr]) => `${k}:${Array.isArray(arr) ? arr.length : 0}`)
      .join('|');

    const sig = JSON.stringify({
      tid: tenantId,
      h: cloudHolding.name,
      hk: cloudHolding.nameKu,
      hc: cloudHolding.chairmanName,
      c: cloudCompanies.map((x) => `${x.id}:${x.name}:${x.annualBudgetUSD}:${x.spentUSD}`),
      p: cloudProjects.map((x) => `${x.id}:${x.name}:${x.progress}:${x.spentUSD}`),
      po: cloudPurchaseOrders.map((x) => `${x.id}:${x.status}:${x.totalAmountUSD}`),
      m: cloudModSig,
    });

    if (sig === lastAppliedSigRef.current) return;
    lastAppliedSigRef.current = sig;
    hydratedTenantIdRef.current = tenantId;
    suppressNextAutoSyncRef.current = true;

    const hasRemoteModules = Object.keys(cloudModules).length > 0;
    applyFirebaseSnapshot({
      holding: cloudHolding,
      companies: cloudCompanies,
      projects: cloudProjects,
      purchaseOrders: cloudPurchaseOrders,
      modules: hasRemoteModules ? cloudModules : undefined,
      replaceAll: tenantChanged || cloudCompanies.length === 0,
    });

    // Enforce server-verified PostgreSQL tenant role for invited team members (prevent client-side role escalation)
    if (activeTenant?.role && activeTenant.role !== 'HOLDING_OWNER' && activeTenant.role !== 'HOLDING_ADMIN') {
      const targetRole =
        activeTenant.role === 'COMPANY_GM' || activeTenant.role === 'PROJECT_MANAGER'
          ? activeTenant.role
          : 'PROJECT_MANAGER';
      if (currentUser.role !== targetRole) {
        const matchedProfile = userProfiles.find((p) => p.role === targetRole);
        if (matchedProfile) {
          setCurrentUser({
            ...matchedProfile,
            name: firebaseUser.displayName || matchedProfile.name,
            email: firebaseUser.email || matchedProfile.email,
          });
        }
      }
    }
  }, [
    authReady,
    firebaseUser,
    hasCloudHolding,
    activeTenant,
    cloudHolding,
    cloudCompanies,
    cloudProjects,
    cloudPurchaseOrders,
    cloudModules,
    currentUser.role,
    userProfiles,
    setCurrentUser,
    applyFirebaseSnapshot,
  ]);

  // 3. Smart debounced auto-save to PostgreSQL (2.2s after edits) strictly for the hydrated active tenant
  useEffect(() => {
    if (!authReady || !firebaseUser || !hasCloudHolding || !activeTenant?.id) return;
    if (hydratedTenantIdRef.current !== activeTenant.id) return;

    if (suppressNextAutoSyncRef.current) {
      suppressNextAutoSyncRef.current = false;
      lastAutoSyncedSigRef.current = localStateSignature;
      return;
    }

    if (!lastAutoSyncedSigRef.current) {
      lastAutoSyncedSigRef.current = localStateSignature;
      return;
    }

    if (localStateSignature === lastAutoSyncedSigRef.current) return;

    const targetTenantId = activeTenant.id;
    const timer = window.setTimeout(() => {
      if (hydratedTenantIdRef.current !== targetTenantId) return;
      lastAutoSyncedSigRef.current = localStateSignature;
      void syncWorkspaceToCloud(
        {
          holding,
          companies,
          projects,
          purchaseOrders,
          modules: fullModulesPayload,
        },
        'AUTO_SYNC_FULL_ERP'
      );
    }, 2200);

    return () => window.clearTimeout(timer);
  }, [
    authReady,
    firebaseUser,
    hasCloudHolding,
    activeTenant,
    holding,
    companies,
    projects,
    purchaseOrders,
    fullModulesPayload,
    localStateSignature,
    syncWorkspaceToCloud,
  ]);

  return null;
};
