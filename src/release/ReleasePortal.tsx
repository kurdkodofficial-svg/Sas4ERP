import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Sun, Moon, LogOut, LayoutDashboard, BookOpen, ShieldCheck, ExternalLink } from 'lucide-react';
import { PORTAL_CONFIG } from './config';
import { AccessGate } from './AccessGate';
import { ReleaseDashboard } from './ReleaseDashboard';
import { DeploymentGuide } from './DeploymentGuide';

type Theme = 'light' | 'dark';
type Tab = 'releases' | 'guide';

const STORAGE_KEY = 'sas4erp-release-portal-session';
const THEME_KEY = 'sas4erp-release-portal-theme';
const TRIAL_KEY = 'sas4erp-release-portal-trial-end';
const TRIAL_DURATION_MS = 14 * 24 * 60 * 60 * 1000;

const applyTheme = (theme: Theme) => {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  document.documentElement.style.colorScheme = theme;
};

export const ReleasePortal: React.FC = () => {
  const [unlocked, setUnlocked] = useState(() => {
    try {
      if (sessionStorage.getItem(STORAGE_KEY) === 'unlocked') return true;
      const trialEnd = Number(localStorage.getItem(TRIAL_KEY) || '0');
      return Boolean(trialEnd) && Date.now() < trialEnd;
    } catch {
      return false;
    }
  });
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch { /* ignore */ }
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });
  const [tab, setTab] = useState<Tab>('releases');

  useEffect(() => {
    applyTheme(theme);
    try { localStorage.setItem(THEME_KEY, theme); } catch { /* ignore */ }
  }, [theme]);

  const startTrialIfNeeded = () => {
    try {
      if (!localStorage.getItem(TRIAL_KEY)) {
        localStorage.setItem(TRIAL_KEY, String(Date.now() + TRIAL_DURATION_MS));
        return true;
      }
      return Date.now() < Number(localStorage.getItem(TRIAL_KEY) || '0');
    } catch {
      return false;
    }
  };

  const unlock = () => {
    try { sessionStorage.setItem(STORAGE_KEY, 'unlocked'); } catch { /* ignore */ }
    setUnlocked(true);
  };

  const lock = () => {
    try { sessionStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    setUnlocked(false);
  };

  const dark = theme === 'dark';
  const shellBg = dark ? 'bg-slate-950 text-slate-100' : 'bg-[#F8FAFC] text-slate-900';

  return (
    <div className={`min-h-screen font-sans antialiased ${shellBg} transition-colors`}>
      {/* Header */}
      <header
        className={`sticky top-0 z-20 border-b backdrop-blur-md ${
          dark ? 'border-slate-800 bg-slate-950/80' : 'border-slate-200 bg-white/80'
        }`}
      >
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 sm:px-6 h-16">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 shadow-md shadow-blue-600/25">
              <ShieldCheck className="h-5 w-5 text-white" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold tracking-tight">{PORTAL_CONFIG.productName}</p>
              <p className="truncate text-[10px] font-medium uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                {PORTAL_CONFIG.productTagline}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTheme(dark ? 'light' : 'dark')}
              aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-colors cursor-pointer ${
                dark
                  ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            {unlocked && (
              <>
                <a
                  href={PORTAL_CONFIG.legacyAppUrl}
                  className={`hidden md:flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                    dark
                      ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open ERP App
                </a>
                <button
                  type="button"
                  onClick={lock}
                  className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    dark
                      ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Lock</span>
                </button>
              </>
            )}
          </div>
        </div>

        {unlocked && (
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <nav className="flex gap-1 -mb-px">
              {(
                [
                  { id: 'releases', label: 'Releases', icon: LayoutDashboard },
                  { id: 'guide', label: 'Deployment Guide', icon: BookOpen },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`flex items-center gap-1.5 border-b-2 px-3 sm:px-4 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                    tab === id
                      ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                      : `border-transparent ${dark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-500 hover:text-slate-800'}`
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              ))}
            </nav>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-5xl px-4 sm:px-6 py-8 sm:py-10">
        <AnimatePresence mode="wait">
          {!unlocked ? (
            <motion.div key="gate" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <AccessGate onUnlock={unlock} theme={theme} onTrial={startTrialIfNeeded} />
            </motion.div>
          ) : (
            <motion.div
              key="portal"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
            >
              {tab === 'releases' ? <ReleaseDashboard theme={theme} /> : <DeploymentGuide theme={theme} />}
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <footer
        className={`border-t py-6 ${dark ? 'border-slate-800' : 'border-slate-200'}`}
      >
        <div className="mx-auto flex max-w-5xl flex-col sm:flex-row items-center justify-between gap-2 px-4 sm:px-6 text-[11px] text-slate-400 dark:text-slate-500">
          <p>
            {PORTAL_CONFIG.productName} · Enterprise Release Portal — stateless, no business data stored.
          </p>
          <p>
            Support: <a className="font-medium text-blue-600 dark:text-blue-400 hover:underline" href={`mailto:${PORTAL_CONFIG.supportEmail}`}>{PORTAL_CONFIG.supportEmail}</a>
          </p>
        </div>
      </footer>
    </div>
  );
};
