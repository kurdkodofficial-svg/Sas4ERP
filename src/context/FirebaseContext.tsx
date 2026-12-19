import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { User as FirebaseAuthUser, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import { auth, googleProvider, sanitizeWorkspaceId } from '../firebase';
import { getApiUrl } from '../utils/apiConfig';
import { HoldingGroup, Company, Project, PurchaseOrder } from '../types/erp';
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient';
import {
  loadSupabaseWorkspace,
  syncSupabaseWorkspace,
  provisionSupabaseTenant,
  inviteSupabaseMember,
  SupabaseAuthIdentity,
} from '../lib/supabaseErpService';

export interface CloudUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}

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
  cloudProvider: 'supabase' | 'cloudsql';
  firebaseUser: CloudUser | null;
  authReady: boolean;
  isConnecting: boolean;
  isSupabaseAuthModalOpen: boolean;
  setIsSupabaseAuthModalOpen: (open: boolean) => void;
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
  signInWithSupabaseEmail: (email: string, password: string) => Promise<{ ok: boolean; message?: string }>;
  signUpWithSupabaseEmail: (
    email: string,
    password: string,
    fullName: string,
    holdingName?: string
  ) => Promise<{ ok: boolean; needsConfirmation?: boolean; message?: string }>;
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
  holdingId?: string | null;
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

function toCloudUserFromFirebase(user: FirebaseAuthUser | null): CloudUser | null {
  if (!user) return null;
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
  };
}

function toCloudUserFromSupabase(user: SupabaseUser | null): CloudUser | null {
  if (!user) return null;
  const meta = (user.user_metadata || {}) as Record<string, unknown>;
  return {
    uid: user.id,
    email: user.email || null,
    displayName:
      typeof meta.full_name === 'string' && meta.full_name.trim()
        ? meta.full_name.trim()
        : user.email?.split('@')[0] || 'Holding User',
    photoURL: typeof meta.avatar_url === 'string' ? meta.avatar_url : null,
  };
}

function toSupabaseIdentity(user: CloudUser): SupabaseAuthIdentity {
  return {
    uid: user.uid,
    email: user.email || `${user.uid}@holding.local`,
    displayName: user.displayName,
    photoURL: user.photoURL,
  };
}

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const cloudProvider: 'supabase' | 'cloudsql' = isSupabaseConfigured ? 'supabase' : 'cloudsql';

  const [rawFirebaseUser, setRawFirebaseUser] = useState<FirebaseAuthUser | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<CloudUser | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [isConnecting, setIsConnecting] = useState<boolean>(false);
  const [isSupabaseAuthModalOpen, setIsSupabaseAuthModalOpen] = useState<boolean>(false);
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
    if (msg.includes('Invalid login credentials')) {
      return 'ئیمەیل یان وشەی نهێنی هەڵەیە. تکایە دووبارە دڵنیابەرەوە.';
    }
    if (msg.includes('User already registered')) {
      return 'ئەم ئیمەیلە پێشتر تۆمار کراوە. تکایە بچۆرە ژوورەوە.';
    }
    if (msg.includes('Email not confirmed')) {
      return 'تکایە سەرەتا ئیمەیلەکەت پشتڕاست بکەرەوە لە نامەی نێردراو بۆ سندوقی ئیمەیلەکەت.';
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
    if (msg.includes('relation') && msg.includes('does not exist')) {
      return 'خشتەکانی داتابەیس لە Supabase دروست نەکراون. تکایە فایلی supabase_setup.sql لە SQL Editor کارپێبکە.';
    }
    return 'پەیوەندیکردن سەرکەوتوو نەبوو، تکایە دووبارە هەوڵبدەرەوە.';
  }, []);

  const resetCloudState = useCallback(() => {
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

  const fetchSupabaseWorkspace = useCallback(
    async (user: CloudUser, targetHoldingId?: string | null): Promise<boolean> => {
      try {
        setSyncState('SYNCING');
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

        const result = await loadSupabaseWorkspace(toSupabaseIdentity(user), savedTenantId);
        applyWorkspaceResponse({
          success: true,
          ...result,
        });
        return true;
      } catch (err) {
        setSyncState('ERROR');
        setErrorMessage(parseFriendlyError(err));
        return false;
      }
    },
    [applyWorkspaceResponse, parseFriendlyError]
  );

  const fetchCloudSqlWorkspace = useCallback(
    async (user: FirebaseAuthUser, targetHoldingId?: string | null): Promise<boolean> => {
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

        if (response.status === 403 && savedTenantId && targetHoldingId === undefined) {
          try {
            localStorage.removeItem(ACTIVE_TENANT_STORAGE_KEY);
          } catch {}
          return await fetchCloudSqlWorkspace(user, null);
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

  // Track Auth state (Supabase Direct Mode OR AI Studio Cloud SQL Mode)
  useEffect(() => {
    if (isSupabaseConfigured && supabase) {
      let mounted = true;
      void supabase.auth.getSession().then(({ data }) => {
        if (!mounted) return;
        const mapped = toCloudUserFromSupabase(data.session?.user ?? null);
        setFirebaseUser(mapped);
        setAuthReady(true);
        if (!mapped) resetCloudState();
      });

      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange((_event, session) => {
        const mapped = toCloudUserFromSupabase(session?.user ?? null);
        setFirebaseUser(mapped);
        setAuthReady(true);
        if (!mapped) resetCloudState();
      });

      return () => {
        mounted = false;
        subscription.unsubscribe();
      };
    }

    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setRawFirebaseUser(user);
      setFirebaseUser(toCloudUserFromFirebase(user));
      setAuthReady(true);
      if (!user) resetCloudState();
    });
    return () => unsubAuth();
  }, [resetCloudState]);

  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    if (isSupabaseConfigured) {
      void fetchSupabaseWorkspace(firebaseUser);
    } else if (rawFirebaseUser) {
      void fetchCloudSqlWorkspace(rawFirebaseUser);
    }
  }, [authReady, firebaseUser, rawFirebaseUser, fetchSupabaseWorkspace, fetchCloudSqlWorkspace]);

  const signInWithSupabaseEmail = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; message?: string }> => {
      if (!supabase) return { ok: false, message: 'Supabase is not configured.' };
      setErrorMessage(null);
      setIsConnecting(true);
      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });
        if (error) throw new Error(error.message);
        const mapped = toCloudUserFromSupabase(data.user);
        if (!mapped) throw new Error('Unable to read account session');
        setFirebaseUser(mapped);
        setIsSupabaseAuthModalOpen(false);
        await fetchSupabaseWorkspace(mapped);
        return { ok: true };
      } catch (err) {
        const friendly = parseFriendlyError(err);
        setSyncState('ERROR');
        setErrorMessage(friendly);
        return { ok: false, message: friendly };
      } finally {
        setIsConnecting(false);
      }
    },
    [fetchSupabaseWorkspace, parseFriendlyError]
  );

  const signUpWithSupabaseEmail = useCallback(
    async (
      email: string,
      password: string,
      fullName: string,
      holdingName?: string
    ): Promise<{ ok: boolean; needsConfirmation?: boolean; message?: string }> => {
      if (!supabase) return { ok: false, message: 'Supabase is not configured.' };
      setErrorMessage(null);
      setIsConnecting(true);
      try {
        const cleanEmail = email.trim().toLowerCase();
        const cleanName = fullName.trim() || cleanEmail.split('@')[0];
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: { full_name: cleanName },
          },
        });
        if (error) throw new Error(error.message);

        // If Supabase has "Confirm email" enabled, session is null until verified
        if (!data.session || !data.user) {
          return {
            ok: true,
            needsConfirmation: true,
            message:
              'هەژمارەکە دروستکرا! تکایە بەستەری پشتڕاستکردنەوە لە سندوقی ئیمەیلەکەت بکەرەوە، پاشان بچۆرە ژوورەوە.',
          };
        }

        const mapped = toCloudUserFromSupabase(data.user)!;
        setFirebaseUser(mapped);
        setIsSupabaseAuthModalOpen(false);

        if (holdingName && holdingName.trim()) {
          const provisioned = await provisionSupabaseTenant(toSupabaseIdentity(mapped), {
            name: holdingName.trim(),
            nameKu: holdingName.trim(),
            subscriptionPlan: 'TRIAL_14D',
          });
          applyWorkspaceResponse({ success: true, ...provisioned });
        } else {
          await fetchSupabaseWorkspace(mapped);
        }

        return { ok: true };
      } catch (err) {
        const friendly = parseFriendlyError(err);
        setSyncState('ERROR');
        setErrorMessage(friendly);
        return { ok: false, message: friendly };
      } finally {
        setIsConnecting(false);
      }
    },
    [applyWorkspaceResponse, fetchSupabaseWorkspace, parseFriendlyError]
  );

  const connectWithGoogle = useCallback(async (): Promise<boolean> => {
    setErrorMessage(null);

    if (isSupabaseConfigured) {
      setIsSupabaseAuthModalOpen(true);
      return false;
    }

    setIsConnecting(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const user = result.user;
      if (!user || !user.email) {
        setErrorMessage('ئیمەیڵی هەژمار پێویستە بۆ چوونەژوورەوە.');
        return false;
      }
      setRawFirebaseUser(user);
      setFirebaseUser(toCloudUserFromFirebase(user));
      return await fetchCloudSqlWorkspace(user);
    } catch (err) {
      setSyncState('ERROR');
      setErrorMessage(parseFriendlyError(err));
      return false;
    } finally {
      setIsConnecting(false);
    }
  }, [fetchCloudSqlWorkspace, parseFriendlyError]);

  const disconnectFirebase = useCallback(async () => {
    try {
      if (isSupabaseConfigured && supabase) {
        await supabase.auth.signOut();
      } else {
        await signOut(auth);
      }
      try {
        localStorage.removeItem(ACTIVE_TENANT_STORAGE_KEY);
      } catch {}
      setFirebaseUser(null);
      setRawFirebaseUser(null);
      resetCloudState();
      setErrorMessage(null);
    } catch (err) {
      setErrorMessage(parseFriendlyError(err));
    }
  }, [parseFriendlyError, resetCloudState]);

  const refreshFromCloud = useCallback(async (): Promise<boolean> => {
    if (!firebaseUser) return false;
    if (isSupabaseConfigured) {
      return await fetchSupabaseWorkspace(firebaseUser, activeTenant?.id ?? null);
    }
    if (!rawFirebaseUser) return false;
    return await fetchCloudSqlWorkspace(rawFirebaseUser, activeTenant?.id ?? null);
  }, [firebaseUser, rawFirebaseUser, activeTenant, fetchSupabaseWorkspace, fetchCloudSqlWorkspace]);

  const switchTenant = useCallback(
    async (targetHoldingId: string): Promise<boolean> => {
      if (!firebaseUser || !targetHoldingId) return false;
      setErrorMessage(null);
      if (isSupabaseConfigured) {
        return await fetchSupabaseWorkspace(firebaseUser, targetHoldingId);
      }
      if (!rawFirebaseUser) return false;
      return await fetchCloudSqlWorkspace(rawFirebaseUser, targetHoldingId);
    },
    [firebaseUser, rawFirebaseUser, fetchSupabaseWorkspace, fetchCloudSqlWorkspace]
  );

  const provisionNewTenant = useCallback(
    async (input: { name: string; nameKu?: string; subscriptionPlan?: string }): Promise<boolean> => {
      if (!firebaseUser || isSyncingRef.current) return false;
      isSyncingRef.current = true;
      setSyncState('SYNCING');
      setErrorMessage(null);

      try {
        if (isSupabaseConfigured) {
          const result = await provisionSupabaseTenant(toSupabaseIdentity(firebaseUser), input);
          applyWorkspaceResponse({ success: true, ...result });
          return true;
        }

        if (!rawFirebaseUser) return false;
        const idToken = await rawFirebaseUser.getIdToken();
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
    [firebaseUser, rawFirebaseUser, applyWorkspaceResponse, parseFriendlyError]
  );

  const inviteTenantMember = useCallback(
    async (memberEmail: string, role = 'COMPANY_GM'): Promise<boolean> => {
      if (!firebaseUser || !activeTenant?.id) return false;
      setErrorMessage(null);

      try {
        if (isSupabaseConfigured) {
          const members = await inviteSupabaseMember(
            toSupabaseIdentity(firebaseUser),
            activeTenant.id,
            memberEmail,
            role
          );
          setTenantMembers(members);
          return true;
        }

        if (!rawFirebaseUser) return false;
        const idToken = await rawFirebaseUser.getIdToken();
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
    [firebaseUser, rawFirebaseUser, activeTenant, parseFriendlyError]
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
        if (isSupabaseConfigured) {
          const result = await syncSupabaseWorkspace(
            toSupabaseIdentity(firebaseUser),
            payload,
            reason,
            activeTenant?.id || null
          );
          applyWorkspaceResponse({ success: true, ...result });
          return true;
        }

        if (!rawFirebaseUser) return false;
        const idToken = await rawFirebaseUser.getIdToken();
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
    [firebaseUser, rawFirebaseUser, activeTenant, applyWorkspaceResponse, parseFriendlyError]
  );

  return (
    <FirebaseContext.Provider
      value={{
        cloudProvider,
        firebaseUser,
        authReady,
        isConnecting,
        isSupabaseAuthModalOpen,
        setIsSupabaseAuthModalOpen,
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
        signInWithSupabaseEmail,
        signUpWithSupabaseEmail,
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
