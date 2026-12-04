import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleProvider, sanitizeWorkspaceId } from '../firebase';
import { getApiUrl } from '../utils/apiConfig';
import { HoldingGroup, Company, Project, PurchaseOrder } from '../types/erp';

export interface WorkspaceSyncPayload {
  holding: HoldingGroup;
  companies: Company[];
  projects: Project[];
  purchaseOrders: PurchaseOrder[];
  modules?: Record<string, unknown[]>;
}

export interface CloudHoldingRecord {
  id: string;
  tenantCode?: string;
  ownerId: string;
  name: string;
  nameKu?: string;
  nameAr?: string;
  chairmanName?: string;
  chairmanEmail?: string;
  legalRegNo?: string;
  currency: 'USD' | 'IQD';
  totalRevenueUSD: number;
  totalExpensesUSD: number;
  logoUrl?: string;
}

export interface CloudTenantSummary extends CloudHoldingRecord {
  tenantCode: string;
  isolationMode: string;
  subscriptionPlan: string;
  role: string;
}

export interface CloudTenantMember {
  id: string;
  email: string;
  role: string;
  joined: boolean;
}

export interface CloudCompanyRecord {
  id: string;
  code: string;
  name: string;
  nameKu?: string;
  nameAr?: string;
  sector?: string;
  generalManager?: string;
  gmPhone?: string;
  annualBudgetUSD: number;
  spentUSD: number;
  employeeCount: number;
  status: 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
}

export interface CloudProjectRecord {
  id: string;
  companyId: string;
  code: string;
  name: string;
  nameKu?: string;
  nameAr?: string;
  location?: string;
  manager?: string;
  budgetUSD: number;
  spentUSD: number;
  progress: number;
  status: 'PLANNING' | 'ACTIVE' | 'ON_HOLD' | 'COMPLETED';
}

export interface CloudPurchaseOrderRecord {
  id: string;
  companyId: string;
  poNumber: string;
  supplierName: string;
  purpose?: string;
  totalAmountUSD: number;
  currency: 'USD' | 'IQD';
  requestedBy: string;
  status:
    | 'DRAFT'
    | 'PENDING_GM_APPROVAL'
    | 'PENDING_OWNER_APPROVAL'
    | 'APPROVED_BY_OWNER'
    | 'REJECTED_BY_OWNER'
    | 'CLOSED';
  ownerDecisionNote?: string;
}

export type FirebaseSyncState = 'DISCONNECTED' | 'SYNCING' | 'CONNECTED' | 'ERROR';

interface FirebaseContextType {
  firebaseUser: User | null;
  authReady: boolean;
  isConnecting: boolean;
  syncState: FirebaseSyncState;
  lastSyncedAt: string | null;
  errorMessage: string | null;
  quotaUpgradeUrl: string | null;
  holdingDocId: string | null;
  hasCloudHolding: boolean | null;
  tenants: CloudTenantSummary[];
  activeTenant: CloudTenantSummary | null;
  tenantMembers: CloudTenantMember[];
  cloudCounts: {
    companies: number;
    projects: number;
    purchaseOrders: number;
    moduleRecords: number;
    modulesSynced: number;
  };
  cloudHolding: CloudHoldingRecord | null;
  cloudCompanies: CloudCompanyRecord[];
  cloudProjects: CloudProjectRecord[];
  cloudPurchaseOrders: CloudPurchaseOrderRecord[];
  cloudModules: Record<string, unknown[]>;
  connectWithGoogle: () => Promise<boolean>;
  disconnectFirebase: () => Promise<void>;
  syncWorkspaceToCloud: (payload: WorkspaceSyncPayload, reason?: string) => Promise<boolean>;
  refreshFromCloud: () => Promise<boolean>;
  switchTenant: (holdingId: string) => Promise<boolean>;
  provisionNewTenant: (input: {
    name: string;
    nameKu?: string;
    subscriptionPlan?: string;
  }) => Promise<boolean>;
  inviteTenantMember: (memberEmail: string, role?: string) => Promise<boolean>;
  clearError: () => void;
}

const FirebaseContext = createContext<FirebaseContextType | undefined>(undefined);

interface PostgresWorkspaceResponse {
  success?: boolean;
  hasCloudHolding?: boolean;
  holdingId?: string;
  tenants?: CloudTenantSummary[];
  activeTenant?: CloudTenantSummary | null;
  members?: CloudTenantMember[];
  holding?: CloudHoldingRecord | null;
  companies?: CloudCompanyRecord[];
  projects?: CloudProjectRecord[];
  purchaseOrders?: CloudPurchaseOrderRecord[];
  modules?: Record<string, unknown[]>;
  moduleCounts?: Record<string, number>;
  error?: string;
}

const ACTIVE_TENANT_STORAGE_KEY = 'sas4erp_active_tenant_id_v1';

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [isConnecting, setIsConnecting] = useState<boolean>(false);
  const [syncState, setSyncState] = useState<FirebaseSyncState>('DISCONNECTED');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hasCloudHolding, setHasCloudHolding] = useState<boolean | null>(null);

  const [tenants, setTenants] = useState<CloudTenantSummary[]>([]);
  const [activeTenant, setActiveTenant] = useState<CloudTenantSummary | null>(null);
  const [tenantMembers, setTenantMembers] = useState<CloudTenantMember[]>([]);

  const [cloudHolding, setCloudHolding] = useState<CloudHoldingRecord | null>(null);
  const [cloudCompanies, setCloudCompanies] = useState<CloudCompanyRecord[]>([]);
  const [cloudProjects, setCloudProjects] = useState<CloudProjectRecord[]>([]);
  const [cloudPurchaseOrders, setCloudPurchaseOrders] = useState<CloudPurchaseOrderRecord[]>([]);
  const [cloudModules, setCloudModules] = useState<Record<string, unknown[]>>({});

  const isSyncingRef = useRef<boolean>(false);

  const holdingDocId =
    activeTenant?.id ||
    (firebaseUser ? sanitizeWorkspaceId(`holding_${firebaseUser.uid.slice(0, 32)}`, 'holding') : null);

  const parseFriendlyError = useCallback((err: unknown): string => {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('popup-closed-by-user') || msg.includes('cancelled-popup-request')) {
      return 'پەنجەرەی چوونەژوورەوە داخرا پێش تەواوبوون.';
    }
    if (msg.includes('popup-blocked')) {
      return 'بڕاوزەرەکە پەنجەرەی چوونەژوورەوەی بلۆک کرد. تکایە ڕێگە بە Popup بدە و دووبارە کلیک بکە.';
    }
    if (msg.includes('unauthorized-domain')) {
      return 'ئەم دۆمەینە ڕێگەپێنەدراوە بۆ چوونەژوورەوە.';
    }
    if (msg.includes('Forbidden') || msg.includes('403')) {
      return 'دەسەڵاتت نییە بۆ چوونە ناو داتاکانی ئەم هۆڵدینگە.';
    }
    if (msg.includes('Unauthorized') || msg.includes('401')) {
      return 'تکایە دووبارە بچۆرە ژوورەوە بۆ نوێکردنەوەی دانیشتنەکەت.';
    }
    return 'پەیوەندیکردن سەرکەوتوو نەبوو، تکایە دووبارە هەوڵبدەرەوە.';
  }, []);

  const applyWorkspaceResponse = useCallback((data: PostgresWorkspaceResponse) => {
    const nextTenants = Array.isArray(data.tenants) ? data.tenants : [];
    setTenants(nextTenants);
    setTenantMembers(Array.isArray(data.members) ? data.members : []);

    if (data.hasCloudHolding && data.holding) {
      setHasCloudHolding(true);
      setActiveTenant(data.activeTenant || null);
      if (data.activeTenant?.id) {
        try {
          localStorage.setItem(ACTIVE_TENANT_STORAGE_KEY, data.activeTenant.id);
        } catch {}
      }
      setCloudHolding(data.holding);
      setCloudCompanies(Array.isArray(data.companies) ? data.companies : []);
      setCloudProjects(Array.isArray(data.projects) ? data.projects : []);
      setCloudPurchaseOrders(Array.isArray(data.purchaseOrders) ? data.purchaseOrders : []);
      setCloudModules(
        data.modules && typeof data.modules === 'object' && !Array.isArray(data.modules)
          ? data.modules
          : {}
      );
      setSyncState('CONNECTED');
      setLastSyncedAt(new Date().toLocaleTimeString());
    } else {
      setHasCloudHolding(false);
      setActiveTenant(null);
      setCloudHolding(null);
      setCloudCompanies([]);
      setCloudProjects([]);
      setCloudPurchaseOrders([]);
      setCloudModules({});
      setSyncState('CONNECTED');
    }
  }, []);

  const fetchWorkspaceForUser = useCallback(
    async (user: User, targetHoldingId?: string | null): Promise<boolean> => {
      try {
        setSyncState('SYNCING');
        const idToken = await user.getIdToken();
        const savedTenantId =
          targetHoldingId !== undefined
            ? targetHoldingId
            : (() => {
                try {
                  return localStorage.getItem(ACTIVE_TENANT_STORAGE_KEY);
                } catch {
                  return null;
                }
              })();

        const querySuffix = savedTenantId
          ? `?holdingId=${encodeURIComponent(savedTenantId)}`
          : '';
        const response = await fetch(getApiUrl(`/api/postgres/workspace${querySuffix}`), {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${idToken}`,
          },
        });

        // If previously saved tenant ID belongs to another account (403), retry default tenant automatically
        if (response.status === 403 && savedTenantId && targetHoldingId === undefined) {
          try {
            localStorage.removeItem(ACTIVE_TENANT_STORAGE_KEY);
          } catch {}
          return await fetchWorkspaceForUser(user, null);
        }

        const data: PostgresWorkspaceResponse = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(data.error || `HTTP ${response.status}`);
        }

        applyWorkspaceResponse(data);
        return true;
      } catch (err) {
        setSyncState('ERROR');
        setErrorMessage(parseFriendlyError(err));
        return false;
      }
    },
    [applyWorkspaceResponse, parseFriendlyError]
  );

  // Track Auth state and fetch user's isolated PostgreSQL tenant workspace
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setSyncState('DISCONNECTED');
        setHasCloudHolding(null);
        setTenants([]);
        setActiveTenant(null);
        setTenantMembers([]);
        setCloudHolding(null);
        setCloudCompanies([]);
        setCloudProjects([]);
        setCloudPurchaseOrders([]);
        setCloudModules({});
        setLastSyncedAt(null);
      }
    });
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    void fetchWorkspaceForUser(firebaseUser);
  }, [authReady, firebaseUser, fetchWorkspaceForUser]);

  const connectWithGoogle = useCallback(async (): Promise<boolean> => {
    setErrorMessage(null);
    setIsConnecting(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const user = result.user;
      if (!user || !user.email) {
        setErrorMessage('ئیمەیڵی هەژمار پێویستە بۆ چوونەژوورەوە.');
        return false;
      }
      return await fetchWorkspaceForUser(user);
    } catch (err) {
      setSyncState('ERROR');
      setErrorMessage(parseFriendlyError(err));
      return false;
    } finally {
      setIsConnecting(false);
    }
  }, [fetchWorkspaceForUser, parseFriendlyError]);

  const disconnectFirebase = useCallback(async () => {
    try {
      await signOut(auth);
      try {
        localStorage.removeItem(ACTIVE_TENANT_STORAGE_KEY);
      } catch {}
      setSyncState('DISCONNECTED');
      setLastSyncedAt(null);
      setErrorMessage(null);
    } catch (err) {
      setErrorMessage(parseFriendlyError(err));
    }
  }, [parseFriendlyError]);

  const refreshFromCloud = useCallback(async (): Promise<boolean> => {
    if (!firebaseUser) return false;
    return await fetchWorkspaceForUser(firebaseUser, activeTenant?.id ?? null);
  }, [firebaseUser, activeTenant, fetchWorkspaceForUser]);

  const switchTenant = useCallback(
    async (targetHoldingId: string): Promise<boolean> => {
      if (!firebaseUser || !targetHoldingId) return false;
      setErrorMessage(null);
      return await fetchWorkspaceForUser(firebaseUser, targetHoldingId);
    },
    [firebaseUser, fetchWorkspaceForUser]
  );

  const provisionNewTenant = useCallback(
    async (input: { name: string; nameKu?: string; subscriptionPlan?: string }): Promise<boolean> => {
      if (!firebaseUser || isSyncingRef.current) return false;
      isSyncingRef.current = true;
      setSyncState('SYNCING');
      setErrorMessage(null);

      try {
        const idToken = await firebaseUser.getIdToken();
        const response = await fetch(getApiUrl('/api/postgres/tenants/provision'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify(input),
        });

        const data: PostgresWorkspaceResponse = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(data.error || `HTTP ${response.status}`);
        }

        applyWorkspaceResponse(data);
        return true;
      } catch (err) {
        setSyncState('ERROR');
        setErrorMessage(parseFriendlyError(err));
        return false;
      } finally {
        isSyncingRef.current = false;
      }
    },
    [firebaseUser, applyWorkspaceResponse, parseFriendlyError]
  );

  const inviteTenantMember = useCallback(
    async (memberEmail: string, role = 'COMPANY_GM'): Promise<boolean> => {
      if (!firebaseUser || !activeTenant?.id) return false;
      setErrorMessage(null);

      try {
        const idToken = await firebaseUser.getIdToken();
        const response = await fetch(
          getApiUrl(`/api/postgres/tenants/${encodeURIComponent(activeTenant.id)}/members`),
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({ memberEmail, role }),
          }
        );

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(data.error || `HTTP ${response.status}`);
        }

        if (Array.isArray(data.members)) {
          setTenantMembers(data.members);
        }
        return true;
      } catch (err) {
        setErrorMessage(parseFriendlyError(err));
        return false;
      }
    },
    [firebaseUser, activeTenant, parseFriendlyError]
  );

  const syncWorkspaceToCloud = useCallback(
    async (payload: WorkspaceSyncPayload, reason = 'SYNC_WORKSPACE'): Promise<boolean> => {
      if (!firebaseUser || isSyncingRef.current) {
        return false;
      }

      isSyncingRef.current = true;
      setSyncState('SYNCING');
      setErrorMessage(null);

      try {
        const idToken = await firebaseUser.getIdToken();
        const response = await fetch(getApiUrl('/api/postgres/workspace/sync'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            holdingId: activeTenant?.id || undefined,
            holding: payload.holding,
            companies: payload.companies,
            projects: payload.projects,
            purchaseOrders: payload.purchaseOrders,
            modules: payload.modules,
            reason,
          }),
        });

        const data: PostgresWorkspaceResponse = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(data.error || `HTTP ${response.status}`);
        }

        applyWorkspaceResponse(data);
        return true;
      } catch (err) {
        setSyncState('ERROR');
        setErrorMessage(parseFriendlyError(err));
        return false;
      } finally {
        isSyncingRef.current = false;
      }
    },
    [firebaseUser, activeTenant, applyWorkspaceResponse, parseFriendlyError]
  );

  return (
    <FirebaseContext.Provider
      value={{
        firebaseUser,
        authReady,
        isConnecting,
        syncState,
        lastSyncedAt,
        errorMessage,
        quotaUpgradeUrl: null,
        holdingDocId,
        hasCloudHolding,
        tenants,
        activeTenant,
        tenantMembers,
        cloudCounts: {
          companies: cloudCompanies.length,
          projects: cloudProjects.length,
          purchaseOrders: cloudPurchaseOrders.length,
          moduleRecords: Object.values(cloudModules).reduce<number>(
            (sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0),
            0
          ),
          modulesSynced: Object.keys(cloudModules).length,
        },
        cloudHolding,
        cloudCompanies,
        cloudProjects,
        cloudPurchaseOrders,
        cloudModules,
        connectWithGoogle,
        disconnectFirebase,
        syncWorkspaceToCloud,
        refreshFromCloud,
        switchTenant,
        provisionNewTenant,
        inviteTenantMember,
        clearError: () => setErrorMessage(null),
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

export const useFirebase = () => {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used within a FirebaseProvider');
  }
  return ctx;
};
