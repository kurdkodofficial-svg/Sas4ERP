import React, { useState, useRef, useEffect } from 'react';
import {
  Cloud,
  CheckCircle2,
  RefreshCw,
  LogOut,
  AlertCircle,
  Loader2,
  Building2,
  Plus,
  UserPlus,
  ShieldCheck,
  Download,
  Upload
} from 'lucide-react';
import { useFirebase } from '../context/FirebaseContext';
import { useERP } from '../context/ERPContext';
import { useLanguage } from '../context/LanguageContext';
import { SkiperSpringPopover } from './ui/skiper';

interface FirebaseOneClickConnectProps {
  variant?: 'header' | 'card';
}

export const FirebaseOneClickConnect: React.FC<FirebaseOneClickConnectProps> = ({
  variant = 'header',
}) => {
  const {
    firebaseUser,
    authReady,
    isConnecting,
    syncState,
    lastSyncedAt,
    errorMessage,
    tenants,
    activeTenant,
    tenantMembers,
    cloudCounts,
    connectWithGoogle,
    disconnectFirebase,
    syncWorkspaceToCloud,
    switchTenant,
    provisionNewTenant,
    inviteTenantMember,
    clearError,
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
    applyFirebaseSnapshot,
  } = useERP();
  const { language, isRtl } = useLanguage();

  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const [manualSuccess, setManualSuccess] = useState<string | null>(null);
  const [isNewHoldingOpen, setIsNewHoldingOpen] = useState(false);
  const [newHoldingName, setNewHoldingName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('COMPANY_GM');
  const [isInviting, setIsInviting] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);
  const [pendingBackup, setPendingBackup] = useState<{
    fileName: string;
    exportedAt?: string;
    holdingName: string;
    companiesCount: number;
    projectsCount: number;
    poCount: number;
    moduleRecordsCount: number;
    raw: Record<string, any>;
  } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const restoreInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsPopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const flashSuccess = (msg: string) => {
    setManualSuccess(msg);
    setTimeout(() => {
      setManualSuccess((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const handleOneClickConnect = async () => {
    const ok = await connectWithGoogle();
    if (ok) {
      setIsPopoverOpen(false);
    }
  };

  const collectFullModules = () => ({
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
  });

  const handleManualSync = async () => {
    const ok = await syncWorkspaceToCloud(
      {
        holding,
        companies,
        projects,
        purchaseOrders,
        modules: collectFullModules(),
      },
      'MANUAL_FULL_ERP_SYNC'
    );
    if (ok) {
      flashSuccess(
        language === 'ku'
          ? 'هەموو ١٦ بەشی کارگێڕی و دارایی ئەم هۆڵدینگە بە سەربەخۆیی پاشەکەوت کران.'
          : language === 'ar'
            ? 'تم حفظ جميع أقسام هذه المجموعة الـ 16 بشكل معزول بنجاح.'
            : 'All 16 ERP operational modules saved cleanly in this isolated holding.'
      );
    }
  };

  const handleDownloadHoldingBackup = () => {
    try {
      const backupPayload = {
        exportedAt: new Date().toISOString(),
        tenantCode: activeTenant?.tenantCode || holding.code || 'LOCAL',
        holding,
        companies,
        projects,
        purchaseOrders,
        modules: collectFullModules(),
      };
      const blob = new Blob([JSON.stringify(backupPayload, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeName = (activeTenant?.tenantCode || holding.name || 'holding')
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 40);
      a.href = url;
      a.download = `SAS4ERP_Backup_${safeName}_${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      flashSuccess(
        language === 'ku'
          ? 'فایلی باکئەپی تەواوی هۆڵدینگەکە بە سەرکەوتوویی داگیرا.'
          : language === 'ar'
            ? 'تم تنزيل نسخة احتياطية كاملة للمجموعة بنجاح.'
            : 'Full isolated holding backup downloaded.'
      );
    } catch {
      // ignore download errors
    }
  };

  const handleSelectRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    setRestoreError(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setRestoreError(
        language === 'ku'
          ? 'قەبارەی فایلی باکئەپ نابێت لە 5MB زیاتر بێت.'
          : language === 'ar'
            ? 'يجب ألا يتجاوز حجم ملف النسخة الاحتياطية 5 ميجابايت.'
            : 'Backup file must be smaller than 5MB.'
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('INVALID_FORMAT');
        }
        const hasValidPayload =
          (parsed.holding && typeof parsed.holding === 'object') ||
          Array.isArray(parsed.companies) ||
          Array.isArray(parsed.projects) ||
          (parsed.modules && typeof parsed.modules === 'object');

        if (!hasValidPayload) {
          throw new Error('INVALID_SCHEMA');
        }

        const modObj = parsed.modules && typeof parsed.modules === 'object' ? parsed.modules : {};
        const modCount = Object.values(modObj).reduce<number>(
          (sum, val) => sum + (Array.isArray(val) ? val.length : 0),
          0
        );

        setPendingBackup({
          fileName: file.name,
          exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : undefined,
          holdingName:
            parsed.holding?.nameKu ||
            parsed.holding?.name ||
            parsed.tenantCode ||
            'SAS4ERP Backup',
          companiesCount: Array.isArray(parsed.companies) ? parsed.companies.length : 0,
          projectsCount: Array.isArray(parsed.projects) ? parsed.projects.length : 0,
          poCount: Array.isArray(parsed.purchaseOrders) ? parsed.purchaseOrders.length : 0,
          moduleRecordsCount: modCount,
          raw: parsed,
        });
      } catch {
        setRestoreError(
          language === 'ku'
            ? 'فایلەکە باکئەپێکی دروستی SAS4ERP نییە (JSON نادروستە).'
            : language === 'ar'
              ? 'الملف ليس نسخة احتياطية صالحة لنظام SAS4ERP.'
              : 'Selected file is not a valid SAS4ERP JSON backup.'
        );
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmRestoreBackup = async () => {
    if (!pendingBackup) return;
    setIsRestoring(true);
    setRestoreError(null);
    try {
      const raw = pendingBackup.raw;
      const normalizedCompanies = Array.isArray(raw.companies)
        ? raw.companies.map((c: any) => ({
            id: String(c.id || `comp-${Date.now()}`),
            code: String(c.code || 'CMP'),
            name: String(c.name || 'Company'),
            nameKu: c.nameKu,
            nameAr: c.nameAr,
            sector: c.industry || c.sector,
            generalManager: c.generalManager,
            gmPhone: c.gmPhone,
            annualBudgetUSD: Number(c.annualBudgetUSD) || 0,
            spentUSD: Number(c.spentUSD) || 0,
            employeeCount: Number(c.employeeCount) || 0,
          }))
        : undefined;

      const normalizedProjects = Array.isArray(raw.projects)
        ? raw.projects.map((p: any) => ({
            id: String(p.id || `proj-${Date.now()}`),
            companyId: String(p.companyId || 'comp-1'),
            code: String(p.code || 'PRJ'),
            name: String(p.name || 'Project'),
            nameKu: p.nameKu,
            nameAr: p.nameAr,
            location: p.location,
            manager: p.manager,
            budgetUSD: Number(p.budgetUSD) || 0,
            spentUSD: Number(p.spentUSD) || 0,
            progress: Number(p.progressPercentage ?? p.progress) || 0,
            status: (p.status || 'ACTIVE') as 'PLANNING' | 'ACTIVE' | 'ON_HOLD' | 'COMPLETED',
          }))
        : undefined;

      const normalizedPOs = Array.isArray(raw.purchaseOrders)
        ? raw.purchaseOrders.map((po: any) => ({
            id: String(po.id || `po-${Date.now()}`),
            companyId: String(po.companyId || 'comp-1'),
            poNumber: String(po.poNumber || 'PO-001'),
            supplierName: String(po.supplierName || 'Supplier'),
            purpose: po.purpose,
            totalAmountUSD: Number(po.totalAmountUSD) || 0,
            currency: (po.currency === 'IQD' ? 'IQD' : 'USD') as 'USD' | 'IQD',
            requestedBy: String(po.requestedBy || 'Manager'),
            status: String(po.status || 'PENDING_OWNER_APPROVAL'),
          }))
        : undefined;

      const normalizedHolding =
        raw.holding && typeof raw.holding === 'object'
          ? {
              name: raw.holding.name,
              nameKu: raw.holding.nameKu,
              nameAr: raw.holding.nameAr,
              chairmanName: raw.holding.chairmanName,
              legalRegNo: raw.holding.legalRegistration || raw.holding.legalRegNo,
              totalRevenueUSD: raw.holding.totalRevenueUSD,
              totalExpensesUSD: raw.holding.totalExpensesUSD,
              logoUrl: raw.holding.logoUrl,
            }
          : undefined;

      const normalizedModules =
        raw.modules && typeof raw.modules === 'object' && !Array.isArray(raw.modules)
          ? (raw.modules as Record<string, unknown[]>)
          : undefined;

      applyFirebaseSnapshot({
        holding: normalizedHolding,
        companies: normalizedCompanies,
        projects: normalizedProjects,
        purchaseOrders: normalizedPOs,
        modules: normalizedModules,
        replaceAll: true,
      });

      if (authReady && firebaseUser) {
        await syncWorkspaceToCloud(
          {
            holding: raw.holding || holding,
            companies: Array.isArray(raw.companies) ? raw.companies : companies,
            projects: Array.isArray(raw.projects) ? raw.projects : projects,
            purchaseOrders: Array.isArray(raw.purchaseOrders) ? raw.purchaseOrders : purchaseOrders,
            modules: normalizedModules || collectFullModules(),
          },
          'RESTORE_HOLDING_BACKUP_JSON'
        );
      }

      const restoredTitle = pendingBackup.holdingName;
      setPendingBackup(null);
      flashSuccess(
        language === 'ku'
          ? `باکئەپی «${restoredTitle}» بە سەرکەوتوویی گەڕێندرایەوە و پاشەکەوت کرا.`
          : language === 'ar'
            ? `تمت استعادة النسخة الاحتياطية لـ «${restoredTitle}» وحفظها بنجاح.`
            : `Backup "${restoredTitle}" restored and saved successfully.`
      );
    } catch {
      setRestoreError(
        language === 'ku'
          ? 'هەڵەیەک لە گەڕاندنەوەی باکئەپدا ڕوویدا.'
          : 'Failed to restore backup file.'
      );
    } finally {
      setIsRestoring(false);
    }
  };

  const handleCreateIsolatedHolding = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newHoldingName.trim();
    if (!cleanName) return;

    const ok = await provisionNewTenant({
      name: cleanName,
      nameKu: cleanName,
      subscriptionPlan: 'TRIAL_14D',
    });
    if (ok) {
      setNewHoldingName('');
      setIsNewHoldingOpen(false);
      flashSuccess(
        language === 'ku'
          ? `فەزای داتای سەربەخۆ بۆ «${cleanName}» بە خۆکارانە دروستکرا.`
          : language === 'ar'
            ? `تم إنشاء مساحة بيانات معزولة لـ «${cleanName}» تلقائياً.`
            : `Isolated workspace provisioned for "${cleanName}".`
      );
    }
  };

  const handleInviteMember = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = inviteEmail.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) return;
    setIsInviting(true);
    const ok = await inviteTenantMember(cleanEmail, inviteRole);
    setIsInviting(false);
    if (ok) {
      setInviteEmail('');
      flashSuccess(
        language === 'ku'
          ? `ئیمەیڵی ${cleanEmail} تەنها بۆ ئەم هۆڵدینگە زیادکرا.`
          : language === 'ar'
            ? `تمت إضافة ${cleanEmail} لهذه المجموعة فقط.`
            : `${cleanEmail} added exclusively to this holding.`
      );
    }
  };

  const isConnected = Boolean(authReady && firebaseUser);
  const isBusy = isConnecting || syncState === 'SYNCING';

  // Card variant for IT Settings Hub & Multi-Tenant Holding Control
  if (variant === 'card') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isConnected
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-slate-900 text-white'
              }`}
            >
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-slate-900">
                  {language === 'ku'
                    ? 'جیاکردنەوەی خۆکاری هەر هۆڵدینگێک (Multi-Tenant Isolation)'
                    : language === 'ar'
                      ? 'عزل تلقائي لبيانات كل مجموعة قابضة (Multi-Tenant)'
                      : 'Automatic Per-Holding Tenant Isolation'}
                </h3>
                {isConnected && activeTenant?.tenantCode && (
                  <span className="text-xs font-mono text-slate-500 tabular-nums">
                    · {activeTenant.tenantCode}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                {isConnected
                  ? language === 'ku'
                    ? `هەر هۆڵدینگێکی نوێ کە بەشداری بکات، بە شێوەی خۆکار کۆد و فەزای داتای سەربەخۆی خۆی بۆ دروست دەکرێت و هیچ کاتێک داتای هۆڵدینگەکان تێکەڵ نابن.`
                    : language === 'ar'
                      ? `كل مجموعة قابضة جديدة تحصل تلقائياً على مساحة بيانات معزولة تماماً، ولا يمكن اختلاط بيانات أي مجموعتين أبداً.`
                      : `Every subscribing holding automatically receives its own isolated workspace and tenant key. Records are strictly scoped per holding and never mix.`
                  : language === 'ku'
                    ? 'بە یەک کلیک بچۆرە ژوورەوە تا فەزای داتای سەربەخۆی هۆڵدینگەکەت بە خۆکارانە دروست بکرێت و بپارێزرێت.'
                    : language === 'ar'
                      ? 'سجّل الدخول بنقرة واحدة لإنشاء مساحة بيانات معزولة تلقائياً لمجموعتك القابضة.'
                      : 'Sign in with one click to automatically provision an isolated workspace for your holding.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {!isConnected ? (
              <button
                type="button"
                onClick={handleOneClickConnect}
                disabled={isBusy}
                id="it-hub-postgres-connect-btn"
                className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Cloud className="w-3.5 h-3.5" />}
                <span>
                  {language === 'ku'
                    ? 'چوونەژوورەوە و پاشەکەوتی هەوری'
                    : language === 'ar'
                      ? 'تفعيل الحفظ السحابي'
                      : 'Sign In & Enable Cloud Sync'}
                </span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setIsNewHoldingOpen((prev) => !prev)}
                  disabled={isBusy}
                  className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>
                    {language === 'ku'
                      ? 'هۆڵدینگی نوێی سەربەخۆ'
                      : language === 'ar'
                        ? 'مجموعة جديدة معزولة'
                        : 'New Isolated Holding'}
                  </span>
                </button>
                <input
                  ref={restoreInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleSelectRestoreFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={handleDownloadHoldingBackup}
                  className="px-3 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5 text-slate-500" />
                  <span>{language === 'ku' ? 'باکئەپ (JSON)' : language === 'ar' ? 'نسخة احتياطية' : 'Backup (.json)'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => restoreInputRef.current?.click()}
                  disabled={isRestoring}
                  className="px-3 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <Upload className="w-3.5 h-3.5 text-slate-500" />
                  <span>{language === 'ku' ? 'گەڕاندنەوە' : language === 'ar' ? 'استعادة' : 'Restore'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleManualSync}
                  disabled={isBusy}
                  className="px-3.5 py-2 rounded-lg bg-[#141416] hover:bg-[#27272A] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                  <span>
                    {language === 'ku' ? 'پاشەکەوتی هەموو بەشەکان' : language === 'ar' ? 'حفظ كافة الأقسام' : 'Sync All Modules'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={disconnectFirebase}
                  className="px-3 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5 text-slate-500" />
                  <span>{language === 'ku' ? 'چوونەدەرەوە' : language === 'ar' ? 'تسجيل الخروج' : 'Sign Out'}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Provision Brand-New Isolated Holding Form */}
        {isConnected && isNewHoldingOpen && (
          <form
            onSubmit={handleCreateIsolatedHolding}
            className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
          >
            <input
              type="text"
              value={newHoldingName}
              onChange={(e) => setNewHoldingName(e.target.value)}
              placeholder={
                language === 'ku'
                  ? 'ناوی هۆڵدینگە نوێیەکە بنووسە (داتابەیسی سەربەخۆی بۆ دروست دەکرێت)...'
                  : language === 'ar'
                    ? 'أدخل اسم المجموعة الجديدة (سيتم إنشاء مساحة معزولة تلقائياً)...'
                    : 'Enter new holding name (auto-provisions an empty isolated workspace)...'
              }
              className="flex-1 text-xs px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
              required
            />
            <button
              type="submit"
              disabled={isBusy || !newHoldingName.trim()}
              className="px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              {language === 'ku'
                ? 'دروستکردنی فەزای جیا'
                : language === 'ar'
                  ? 'إنشاء مساحة معزولة'
                  : 'Provision Workspace'}
            </button>
          </form>
        )}

        {/* Active Isolated Tenant Switcher & Summary */}
        {isConnected && (
          <div className="pt-4 border-t border-slate-100 space-y-4">
            {tenants.length > 0 && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-slate-600">
                  <Building2 className="w-4 h-4 text-slate-500 shrink-0" />
                  <span className="font-semibold text-slate-900">
                    {language === 'ku'
                      ? 'هۆڵدینگی چالاک:'
                      : language === 'ar'
                        ? 'المجموعة النشطة:'
                        : 'Active Holding Workspace:'}
                  </span>
                  <span className="text-slate-500 tabular-nums">
                    {tenants.length}{' '}
                    {language === 'ku' ? 'هۆڵدینگی سەربەخۆ' : language === 'ar' ? 'مجموعة معزولة' : 'isolated'}
                  </span>
                </div>
                <select
                  value={activeTenant?.id || ''}
                  onChange={(e) => {
                    if (e.target.value) void switchTenant(e.target.value);
                  }}
                  className="text-xs font-semibold px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900 cursor-pointer"
                >
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {language === 'ku' && t.nameKu ? t.nameKu : t.name} ({t.tenantCode})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2">
                <div className="text-[11px] text-slate-500">
                  {language === 'ku' ? 'کۆمپانیاکان' : language === 'ar' ? 'الشركات' : 'Companies'}
                </div>
                <div className="font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                  {cloudCounts.companies}
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2">
                <div className="text-[11px] text-slate-500">
                  {language === 'ku' ? 'پڕۆژەکان' : language === 'ar' ? 'المشاريع' : 'Projects'}
                </div>
                <div className="font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                  {cloudCounts.projects}
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2">
                <div className="text-[11px] text-slate-500">
                  {language === 'ku' ? 'داواکاری کڕین' : language === 'ar' ? 'طلبات الشراء' : 'Purchase Orders'}
                </div>
                <div className="font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                  {cloudCounts.purchaseOrders}
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2">
                <div className="text-[11px] text-slate-500">
                  {language === 'ku' ? 'تۆماری ١٦ بەشەکە' : language === 'ar' ? 'سجلات الأقسام' : 'ERP Records'}
                </div>
                <div className="font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                  {cloudCounts.moduleRecords}{' '}
                  <span className="text-[10px] font-normal text-slate-500">({cloudCounts.modulesSynced}/16)</span>
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2">
                <div className="text-[11px] text-slate-500">
                  {language === 'ku' ? 'دوایین پاشەکەوت' : language === 'ar' ? 'آخر حفظ' : 'Last Saved'}
                </div>
                <div className="font-semibold text-slate-900 font-mono tabular-nums mt-0.5">
                  {lastSyncedAt || '—'}
                </div>
              </div>
            </div>

            {/* Scoped Team Members for THIS Holding Only */}
            {activeTenant && (
              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">
                    {language === 'ku'
                      ? 'ئەندامانی ڕێگەپێدراوی تەنها ئەم هۆڵدینگە'
                      : language === 'ar'
                        ? 'الأعضاء المصرح لهم في هذه المجموعة فقط'
                        : 'Authorized Members (This Holding Only)'}
                  </span>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    {tenantMembers.length}
                  </span>
                </div>

                {tenantMembers.length > 0 && (
                  <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-lg overflow-hidden text-xs">
                    {tenantMembers.map((m) => (
                      <div key={m.id} className="px-3 py-2 flex items-center justify-between gap-2 bg-slate-50/50">
                        <span className="text-slate-800 font-medium truncate">{m.email}</span>
                        <span className="text-[11px] text-slate-500 whitespace-nowrap shrink-0">
                          {m.role} · {m.joined ? (language === 'ku' ? 'چالاک' : 'Active') : (language === 'ku' ? 'بانگهێشتکراو' : 'Invited')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <form onSubmit={handleInviteMember} className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="email"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder={
                      language === 'ku'
                        ? 'ئیمەیڵی بەڕێوەبەر بۆ ئەم هۆڵدینگە...'
                        : language === 'ar'
                          ? 'بريد المدير لإضافته لهذه المجموعة...'
                          : 'Invite manager email to this holding...'
                    }
                    className="flex-1 text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value)}
                    className="text-xs px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 cursor-pointer"
                  >
                    <option value="HOLDING_ADMIN">Holding Admin</option>
                    <option value="COMPANY_GM">Company GM</option>
                    <option value="PROJECT_MANAGER">Project Manager</option>
                    <option value="MEMBER">Staff Member</option>
                  </select>
                  <button
                    type="submit"
                    disabled={isInviting || !inviteEmail.trim()}
                    className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{language === 'ku' ? 'زیادکردن' : language === 'ar' ? 'إضافة' : 'Add Member'}</span>
                  </button>
                </form>
              </div>
            )}
          </div>
        )}

        {pendingBackup && (
          <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2.5 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-bold text-slate-900">
                  {language === 'ku'
                    ? `ئامادە بۆ گەڕاندنەوە: ${pendingBackup.holdingName}`
                    : language === 'ar'
                      ? `جاهز للاستعادة: ${pendingBackup.holdingName}`
                      : `Ready to restore: ${pendingBackup.holdingName}`}
                </div>
                <div className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
                  {pendingBackup.fileName} · {pendingBackup.companiesCount}{' '}
                  {language === 'ku' ? 'کۆمپانیا' : 'Cos'} · {pendingBackup.projectsCount}{' '}
                  {language === 'ku' ? 'پڕۆژە' : 'Projs'} · {pendingBackup.poCount}{' '}
                  {language === 'ku' ? 'داواکاری' : 'POs'} · {pendingBackup.moduleRecordsCount}{' '}
                  {language === 'ku' ? 'تۆماری بەشەکان' : 'records'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleConfirmRestoreBackup}
                disabled={isRestoring}
                className="px-3.5 py-1.5 rounded-lg bg-[#141416] hover:bg-[#27272A] text-white font-semibold cursor-pointer disabled:opacity-60"
              >
                {isRestoring
                  ? '...'
                  : language === 'ku'
                    ? 'دڵنیابوون و گەڕاندنەوە'
                    : language === 'ar'
                      ? 'تأكيد الاستعادة'
                      : 'Confirm & Restore'}
              </button>
              <button
                type="button"
                onClick={() => setPendingBackup(null)}
                className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 font-semibold cursor-pointer"
              >
                {language === 'ku' ? 'هەڵوەشاندنەوە' : language === 'ar' ? 'إلغاء' : 'Cancel'}
              </button>
            </div>
          </div>
        )}

        {restoreError && (
          <div className="flex items-center justify-between gap-2 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
            <span>{restoreError}</span>
            <button
              type="button"
              onClick={() => setRestoreError(null)}
              className="text-rose-600 font-semibold cursor-pointer"
            >
              ×
            </button>
          </div>
        )}

        {manualSuccess && (
          <div className="flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{manualSuccess}</span>
          </div>
        )}

        {errorMessage && (
          <div className="flex items-start justify-between gap-2 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div>{errorMessage}</div>
            </div>
            <button
              type="button"
              onClick={clearError}
              className="text-rose-600 hover:text-rose-900 font-semibold text-[11px] cursor-pointer"
            >
              ×
            </button>
          </div>
        )}
      </div>
    );
  }

  // Header variant: compact single-click workspace button & isolated tenant popover
  const dropdownAlign = isRtl ? 'left-0' : 'right-0';

  if (!isConnected) {
    return (
      <div className="relative" ref={containerRef}>
        <button
          type="button"
          onClick={handleOneClickConnect}
          disabled={isBusy}
          id="header-postgres-connect-btn"
          className="h-9 px-3.5 rounded-xl text-xs font-semibold bg-[#141416] hover:bg-[#27272A] text-white transition cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-[0.98] disabled:opacity-60"
          title={
            language === 'ku'
              ? 'چوونەژوورەوە و پاشەکەوتی سەربەخۆی هۆڵدینگ'
              : language === 'ar'
                ? 'تسجيل الدخول وحفظ المجموعة المعزولة'
                : 'Sign in & enable isolated cloud sync'
          }
        >
          {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Cloud className="w-3.5 h-3.5" />}
          <span className="hidden md:inline">
            {language === 'ku' ? 'پاشەکەوتی هەوری' : language === 'ar' ? 'الحفظ السحابي' : 'Cloud Sync'}
          </span>
        </button>

        {errorMessage && (
          <div
            className={`absolute ${dropdownAlign} mt-2 w-72 bg-white border border-rose-200 rounded-xl shadow-xl p-3 z-50 text-xs text-rose-800 space-y-2`}
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span className="leading-snug">{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={clearError}
              className="w-full py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px] cursor-pointer"
            >
              {language === 'ku' ? 'داخستن' : language === 'ar' ? 'إغلاق' : 'Dismiss'}
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsPopoverOpen((prev) => !prev)}
        id="header-postgres-status-btn"
        className="h-9 px-2.5 rounded-xl text-xs font-semibold bg-white hover:bg-neutral-50 text-neutral-800 border border-black/[0.08] transition cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-[0.98]"
        title={activeTenant?.tenantCode || firebaseUser?.email || 'Isolated Holding'}
      >
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
        <span className="hidden md:inline font-mono text-[11px] tabular-nums">
          {activeTenant?.tenantCode || (language === 'ku' ? 'هۆڵدینگ' : 'Workspace')}
        </span>
      </button>

      <SkiperSpringPopover
        isOpen={isPopoverOpen}
        className={`absolute ${dropdownAlign} mt-2 w-80 bg-white border border-black/[0.08] rounded-2xl shadow-[0_14px_40px_-14px_rgba(0,0,0,0.16)] p-3.5 z-50 space-y-3`}
      >
          <div className="flex items-center gap-2.5 pb-2.5 border-b border-slate-100">
            {firebaseUser?.photoURL ? (
              <img
                src={firebaseUser.photoURL}
                alt={firebaseUser.displayName || 'User'}
                className="w-8 h-8 rounded-lg object-cover border border-slate-200"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center font-bold text-xs">
                {(firebaseUser?.displayName || firebaseUser?.email || 'U').charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-slate-900 truncate">
                {activeTenant?.name || firebaseUser?.displayName || 'Isolated Holding'}
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {firebaseUser?.email}
                {activeTenant?.tenantCode ? ` · ${activeTenant.tenantCode}` : ''}
              </div>
            </div>
          </div>

          {tenants.length > 1 && (
            <div className="space-y-1">
              <label className="text-[10px] font-semibold text-slate-500 block">
                {language === 'ku' ? 'گۆڕینی هۆڵدینگی سەربەخۆ:' : 'Switch isolated holding:'}
              </label>
              <select
                value={activeTenant?.id || ''}
                onChange={(e) => {
                  if (e.target.value) void switchTenant(e.target.value);
                }}
                className="w-full text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-800 cursor-pointer"
              >
                {tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {language === 'ku' && t.nameKu ? t.nameKu : t.name} ({t.tenantCode})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-4 gap-1.5 text-center">
            <div className="bg-slate-50 border border-slate-200/70 rounded-lg py-1.5 px-1">
              <div className="text-[10px] text-slate-500">{language === 'ku' ? 'کۆمپانیا' : 'Cos'}</div>
              <div className="text-xs font-bold text-slate-900 font-mono tabular-nums">{cloudCounts.companies}</div>
            </div>
            <div className="bg-slate-50 border border-slate-200/70 rounded-lg py-1.5 px-1">
              <div className="text-[10px] text-slate-500">{language === 'ku' ? 'پڕۆژە' : 'Projs'}</div>
              <div className="text-xs font-bold text-slate-900 font-mono tabular-nums">{cloudCounts.projects}</div>
            </div>
            <div className="bg-slate-50 border border-slate-200/70 rounded-lg py-1.5 px-1">
              <div className="text-[10px] text-slate-500">{language === 'ku' ? 'داواکاری' : 'POs'}</div>
              <div className="text-xs font-bold text-slate-900 font-mono tabular-nums">{cloudCounts.purchaseOrders}</div>
            </div>
            <div className="bg-slate-50 border border-slate-200/70 rounded-lg py-1.5 px-1">
              <div className="text-[10px] text-slate-500">{language === 'ku' ? 'بەشەکان' : 'Mods'}</div>
              <div className="text-xs font-bold text-slate-900 font-mono tabular-nums">{cloudCounts.moduleRecords}</div>
            </div>
          </div>

          {lastSyncedAt && (
            <div className="text-[11px] text-slate-500 flex items-center justify-between">
              <span>{language === 'ku' ? 'دوایین پاشەکەوت (خۆکار):' : 'Auto-saved:'}</span>
              <span className="font-mono text-slate-700 tabular-nums">{lastSyncedAt}</span>
            </div>
          )}

          {manualSuccess && (
            <div className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{manualSuccess}</span>
            </div>
          )}

          {errorMessage && (
            <div className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
              {errorMessage}
            </div>
          )}

          {pendingBackup && (
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2 text-[11px]">
              <div className="font-semibold text-neutral-900 truncate">
                {pendingBackup.holdingName}
              </div>
              <div className="text-neutral-600 tabular-nums">
                {pendingBackup.companiesCount} Cos · {pendingBackup.projectsCount} Projs · {pendingBackup.moduleRecordsCount} Recs
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleConfirmRestoreBackup}
                  disabled={isRestoring}
                  className="flex-1 py-1.5 rounded-lg bg-[#141416] text-white font-semibold cursor-pointer disabled:opacity-60"
                >
                  {isRestoring ? '...' : language === 'ku' ? 'گەڕاندنەوە' : 'Restore'}
                </button>
                <button
                  type="button"
                  onClick={() => setPendingBackup(null)}
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-black/[0.08] text-neutral-700 font-semibold cursor-pointer"
                >
                  {language === 'ku' ? 'لابردن' : 'Cancel'}
                </button>
              </div>
            </div>
          )}

          {restoreError && (
            <div className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
              {restoreError}
            </div>
          )}

          <input
            ref={restoreInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleSelectRestoreFile}
            className="hidden"
          />

          <div className="flex items-center gap-1.5 pt-1">
            <button
              type="button"
              onClick={handleManualSync}
              disabled={isBusy}
              className="flex-1 py-2 rounded-xl bg-[#141416] hover:bg-[#27272A] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
              <span>{language === 'ku' ? 'پاشەکەوتی ئێستا' : 'Sync Now'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadHoldingBackup}
              className="px-2.5 py-2 rounded-xl bg-white hover:bg-neutral-50 text-neutral-700 border border-black/[0.08] text-xs font-semibold inline-flex items-center justify-center transition cursor-pointer"
              title={language === 'ku' ? 'داگرتنی باکئەپ (JSON)' : 'Download Full Backup (.json)'}
            >
              <Download className="w-3.5 h-3.5 text-neutral-600" />
            </button>
            <button
              type="button"
              onClick={() => restoreInputRef.current?.click()}
              disabled={isRestoring}
              className="px-2.5 py-2 rounded-xl bg-white hover:bg-neutral-50 text-neutral-700 border border-black/[0.08] text-xs font-semibold inline-flex items-center justify-center transition cursor-pointer disabled:opacity-60"
              title={language === 'ku' ? 'گەڕاندنەوەی باکئەپ (JSON)' : 'Restore Holding Backup (.json)'}
            >
              <Upload className="w-3.5 h-3.5 text-neutral-600" />
            </button>
            <button
              type="button"
              onClick={async () => {
                setIsPopoverOpen(false);
                await disconnectFirebase();
              }}
              className="px-2.5 py-2 rounded-xl bg-white hover:bg-neutral-50 text-neutral-700 border border-black/[0.08] text-xs font-semibold inline-flex items-center justify-center gap-1 transition cursor-pointer"
              title={language === 'ku' ? 'چوونەدەرەوە' : 'Sign Out'}
            >
              <LogOut className="w-3.5 h-3.5 text-neutral-500" />
            </button>
          </div>
      </SkiperSpringPopover>
    </div>
  );
};
