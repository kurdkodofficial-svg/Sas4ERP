import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  Download, CheckCircle2, Copy, Check, Package, Calendar,
  HardDrive, Fingerprint, ShieldCheck, History, ChevronDown, ExternalLink,
} from 'lucide-react';
import { PORTAL_CONFIG, RELEASES, ReleaseVersion } from './config';

const useCopied = () => {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(id);
    setTimeout(() => setCopied((c) => (c === id ? null : c)), 2000);
  };
  return { copied, copy };
};

const CopyChip: React.FC<{ id: string; value: string; label: string; mono?: boolean; theme: 'light' | 'dark' }> = ({
  id, value, label, mono, theme,
}) => {
  const { copied, copy } = useCopied();
  const isCopied = copied === id;
  return (
    <button
      type="button"
      onClick={() => copy(id, value)}
      title={`Copy ${label}`}
      className={`group inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
        theme === 'dark'
          ? 'border-slate-700 bg-slate-800/70 text-slate-300 hover:border-slate-500'
          : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-400'
      }`}
    >
      {isCopied ? (
        <Check className="h-3.5 w-3.5 text-emerald-500" />
      ) : (
        <Copy className="h-3.5 w-3.5 opacity-50 group-hover:opacity-100" />
      )}
      <span className={mono ? 'font-mono break-all' : ''}>{value}</span>
    </button>
  );
};

const ReleaseCard: React.FC<{ release: ReleaseVersion; theme: 'light' | 'dark'; isLatest: boolean }> = ({
  release, theme, isLatest,
}) => {
  const [open, setOpen] = useState(isLatest);
  const border = theme === 'dark' ? 'border-slate-700/60' : 'border-slate-200';
  return (
    <div className={`rounded-2xl border ${border} overflow-hidden ${theme === 'dark' ? 'bg-slate-900/60' : 'bg-white'}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`w-full flex items-center justify-between gap-4 px-5 py-4 text-left cursor-pointer ${
          theme === 'dark' ? 'hover:bg-slate-800/50' : 'hover:bg-slate-50'
        } transition-colors`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <Package className={`h-4.5 w-4.5 h-[18px] w-[18px] shrink-0 ${isLatest ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400'}`} />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">{release.version}</span>
              {isLatest && (
                <span className="rounded-full bg-emerald-100 dark:bg-emerald-900/40 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                  Latest
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {release.date} · {release.highlights[0]}
            </p>
          </div>
        </div>
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          className={`border-t ${border} px-5 py-4 space-y-3`}
        >
          <ul className="space-y-1.5">
            {release.notes.map((note, i) => (
              <li key={i} className="flex items-start gap-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                <CheckCircle2 className="h-3.5 w-3.5 mt-0.5 shrink-0 text-emerald-500" />
                {note}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <CopyChip id={`${release.version}-sha`} value={release.sha256} label="checksum" mono theme={theme} />
            <CopyChip id={`${release.version}-size`} value={release.size} label="size" theme={theme} />
          </div>
        </motion.div>
      )}
    </div>
  );
};

export const ReleaseDashboard: React.FC<{ theme: 'light' | 'dark' }> = ({ theme }) => {
  const latest = RELEASES[0];
  const hasUrl = Boolean(PORTAL_CONFIG.latestReleaseUrl);
  const [confirming, setConfirming] = useState(false);

  const surface = theme === 'dark' ? 'bg-slate-900/70 border-slate-700/60' : 'bg-white border-slate-200';

  return (
    <div className="space-y-6">
      {/* Latest release hero */}
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className={`rounded-3xl border p-6 sm:p-8 ${surface}`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-3 min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 dark:bg-emerald-900/40 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                <ShieldCheck className="h-3.5 w-3.5" /> Stable
              </span>
              <h2 className="font-mono text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                {latest.version}
              </h2>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-xl leading-relaxed">
              {latest.highlights.join(' ')}
            </p>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" /> {latest.date}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <HardDrive className="h-3.5 w-3.5" /> {latest.size}
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono">
                <Fingerprint className="h-3.5 w-3.5" /> SHA-256
              </span>
            </div>
          </div>

          <div className="shrink-0 space-y-3 lg:w-72">
            {hasUrl ? (
              <>
                <a
                  href={PORTAL_CONFIG.latestReleaseUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setConfirming(false)}
                  className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-600/25 transition-colors hover:bg-blue-700"
                >
                  <Download className="h-4.5 w-4.5 h-[18px] w-[18px]" />
                  Download Release Package
                </a>
                {!confirming ? (
                  <button
                    type="button"
                    onClick={() => setConfirming(true)}
                    className="w-full text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300 underline underline-offset-2 cursor-pointer"
                  >
                    Verify checksum first
                  </button>
                ) : (
                  <div className={`rounded-xl border p-3 ${theme === 'dark' ? 'border-slate-700 bg-slate-800/60' : 'border-slate-200 bg-slate-50'}`}>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1.5">
                      SHA-256 Checksum
                    </p>
                    <CopyChip id="latest-sha" value={latest.sha256} label="checksum" mono theme={theme} />
                    <p className="mt-2 text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
                      Compare against the downloaded file before installing.
                    </p>
                  </div>
                )}
              </>
            ) : (
              <div className={`rounded-xl border p-4 ${theme === 'dark' ? 'border-amber-700/50 bg-amber-900/20' : 'border-amber-300 bg-amber-50'}`}>
                <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">Download not configured</p>
                <p className="mt-1 text-[11px] leading-relaxed text-amber-700/90 dark:text-amber-400/80">
                  The platform owner has not set the release file address yet. Please check back
                  soon or contact support.
                </p>
              </div>
            )}
          </div>
        </div>
      </motion.section>

      {/* Integrity strip */}
      <section className={`rounded-2xl border p-5 ${surface}`}>
        <div className="flex items-start gap-3">
          <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Verify before you install</h3>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Every release is signed with a SHA-256 checksum. After downloading, run{' '}
              <code className={`px-1.5 py-0.5 rounded font-mono text-[11px] ${theme === 'dark' ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-700'}`}>
                sha256sum sas4erp-release.zip
              </code>{' '}
              and compare the result with the checksum above before deploying.
            </p>
          </div>
        </div>
      </section>

      {/* Changelog */}
      <section className="space-y-3">
        <div className="flex items-center gap-2 px-1">
          <History className="h-4 w-4 text-slate-400" />
          <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Previous Versions & Changelog
          </h3>
        </div>
        <div className="space-y-3">
          {RELEASES.map((release, i) => (
            <ReleaseCard key={release.version} release={release} theme={theme} isLatest={i === 0} />
          ))}
        </div>
      </section>

      <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400 dark:text-slate-500 pt-2">
        <ExternalLink className="h-3 w-3" />
        Files are hosted on the official release channel — nothing is stored on this portal.
      </p>
    </div>
  );
};
