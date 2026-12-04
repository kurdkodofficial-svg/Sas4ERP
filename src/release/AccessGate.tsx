import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ShieldCheck, Lock, AlertCircle, ArrowRight } from 'lucide-react';
import { PORTAL_CONFIG } from './config';

interface AccessGateProps {
  onUnlock: () => void;
  onTrial: () => boolean;
  theme: 'light' | 'dark';
}

export const AccessGate: React.FC<AccessGateProps> = ({ onUnlock, onTrial, theme }) => {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(0);

  const card =
    theme === 'dark'
      ? 'bg-slate-900/80 border-slate-700/60 shadow-slate-950/50'
      : 'bg-white border-slate-200 shadow-slate-900/5';
  const inputCls =
    theme === 'dark'
      ? 'bg-slate-950/60 border-slate-700 text-slate-100 placeholder-slate-500 focus:border-blue-500'
      : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400 focus:border-blue-500';

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const attempt = code.trim().toUpperCase();
    if (!attempt) {
      setError('Please enter your access code.');
      return;
    }
    if (PORTAL_CONFIG.accessCodes.includes(attempt)) {
      setError(null);
      onUnlock();
    } else {
      setError('The access code was not recognized. Contact your account manager.');
      setShake((s) => s + 1);
    }
  };

  const [trialEnded, setTrialEnded] = useState(false);

  const startTrial = () => {
    if (onTrial()) {
      setError(null);
      onUnlock();
    } else {
      setTrialEnded(true);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6 relative overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            theme === 'dark'
              ? 'radial-gradient(ellipse 60% 45% at 50% 0%, rgba(37,99,235,0.25), transparent 70%)'
              : 'radial-gradient(ellipse 60% 45% at 50% 0%, rgba(37,99,235,0.10), transparent 70%)',
        }}
      />
      <motion.div
        key={shake}
        initial={shake ? { x: 0 } : false}
        animate={shake ? { x: [0, -8, 8, -6, 6, 0] } : undefined}
        transition={{ duration: 0.4 }}
        className={`relative w-full max-w-md rounded-3xl border p-8 sm:p-10 ${card}`}
      >
        <div className="flex flex-col items-center text-center gap-4">
          <div className="h-14 w-14 rounded-2xl bg-blue-600 flex items-center justify-center shadow-lg shadow-blue-600/25">
            <Lock className="h-7 w-7 text-white" strokeWidth={2.2} />
          </div>
          <div>
            <p className="text-[11px] font-bold tracking-[0.18em] uppercase text-blue-600 dark:text-blue-400">
              {PORTAL_CONFIG.productName}
            </p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">
              Client Access
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              This release portal is private. Enter the access code issued to your holding
              company to view downloads.
            </p>
          </div>
        </div>

        <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
          <label htmlFor="access-code" className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Access Code / License Key
          </label>
          <input
            id="access-code"
            type="text"
            value={code}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => {
              setCode(e.target.value);
              if (error) setError(null);
            }}
            placeholder="XXXX-XXXX-XXXX"
            className={`w-full rounded-xl border px-4 py-3 font-mono text-sm tracking-widest uppercase outline-none transition-colors ${inputCls}`}
          />

          {error && (
            <motion.p
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-start gap-2 text-xs font-medium text-red-600 dark:text-red-400"
              role="alert"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-px" />
              {error}
            </motion.p>
          )}

          {trialEnded && (
            <motion.p
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-start gap-2 text-xs font-medium text-red-600 dark:text-red-400"
              role="alert"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-px" />
              Your 14-day trial on this device has ended. Enter a valid access code to continue.
            </motion.p>
          )}

          <button
            type="submit"
            className="group w-full flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-blue-700 cursor-pointer"
          >
            Unlock Release Portal
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </button>
        </form>

        <div className="mt-4 text-center">
          <div className="flex items-center gap-3">
            <span className={`h-px flex-1 ${theme === 'dark' ? 'bg-slate-700' : 'bg-slate-200'}`} />
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">or</span>
            <span className={`h-px flex-1 ${theme === 'dark' ? 'bg-slate-700' : 'bg-slate-200'}`} />
          </div>
          <button
            type="button"
            onClick={startTrial}
            disabled={trialEnded}
            className={`mt-4 w-full rounded-xl border px-4 py-2.5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              theme === 'dark'
                ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                : 'border-slate-300 text-slate-600 hover:bg-slate-50'
            }`}
          >
            Start 14-Day Free Trial
          </button>
        </div>

        <div className="mt-8 flex items-start gap-2.5 rounded-xl border border-slate-200/70 dark:border-slate-700/60 bg-slate-50/60 dark:bg-slate-800/40 p-3.5">
          <ShieldCheck className="h-4 w-4 mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            This portal stores nothing about your business. It only checks your code against
            keys configured by the platform owner, then links you to the official release file.
          </p>
        </div>
      </motion.div>
    </div>
  );
};
