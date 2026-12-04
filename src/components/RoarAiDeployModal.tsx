import React, { useState } from 'react';
import { X, Rocket, Download, Copy, Check, Database, Server, ShieldCheck } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { getUIText } from '../utils/langHelper';
import { getApiUrl } from '../utils/apiConfig';

interface RoarAiDeployModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const RoarAiDeployModal: React.FC<RoarAiDeployModalProps> = ({ isOpen, onClose }) => {
  const { language } = useLanguage();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!isOpen) return null;

  const copyValue = (key: string, text: string) => {
    try {
      void navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const deploySpecs = [
    {
      id: 'build',
      label: getUIText(language, { ku: 'فەرمانی Build', ar: 'أمر البناء (Build)', en: 'Build Command' }),
      value: 'npm run build',
    },
    {
      id: 'start',
      label: getUIText(language, { ku: 'فەرمانی Start', ar: 'أمر التشغيل (Start)', en: 'Start Command' }),
      value: 'npm start',
    },
    {
      id: 'health',
      label: getUIText(language, { ku: 'پشکنینی تەندروستی', ar: 'مسار الفحص', en: 'Health Check' }),
      value: '/api/health',
    },
    {
      id: 'port',
      label: getUIText(language, { ku: 'پۆرت (Port)', ar: 'المنفذ (Port)', en: 'Port' }),
      value: '3000',
    },
  ];

  const envBlock = `NODE_ENV=production\nPORT=3000\nDATABASE_URL=<PASTE_ROAR_AI_POSTGRES_URL>\nDATABASE_SSL=true\nGEMINI_API_KEY=<OPTIONAL_API_KEY>`;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Roar AI Deployment Package"
    >
      <div className="bg-white border border-black/[0.08] rounded-2xl w-full max-w-2xl overflow-hidden shadow-[0_24px_60px_-20px_rgba(0,0,0,0.28)]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-black/[0.07] bg-[#FAF9F6] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#141416] text-white flex items-center justify-center shrink-0">
              <Rocket className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-neutral-950 truncate">
                {getUIText(language, {
                  ku: 'بڵاوکردنەوەی SAS4ERP لەسەر Roar AI',
                  ar: 'نشر نظام SAS4ERP على منصة Roar AI',
                  en: 'Deploy SAS4ERP to Roar AI',
                })}
              </h2>
              <p className="text-xs text-neutral-500 truncate">
                {getUIText(language, {
                  ku: 'ئامادەکراوە بە Dockerfile و دروستکردنی خۆکاری هەموو ٨ خشتەی PostgreSQL',
                  ar: 'جاهز مع Dockerfile وإنشاء تلقائي لجميع جداول PostgreSQL الثمانية',
                  en: 'Includes production Dockerfile and automatic 8-table PostgreSQL setup',
                })}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white hover:bg-neutral-100 text-neutral-600 border border-black/[0.08] flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5 max-h-[78vh] overflow-y-auto">
          {/* Step 1: 1-Click Package Download */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-[#FAF9F6] border border-black/[0.07]">
            <div className="space-y-1">
              <div className="text-xs font-bold text-neutral-950">
                {getUIText(language, {
                  ku: '١. داگرتن یان گواستنەوە لە ڕێگەی GitHub',
                  ar: '١. تنزيل الحزمة الجاهزة أو الرفع عبر GitHub',
                  en: '1. Download Deploy-Ready Package or Push via GitHub',
                })}
              </div>
              <p className="text-xs text-neutral-600 leading-relaxed">
                {getUIText(language, {
                  ku: 'فایلەکە Dockerfile و .dockerignore و ROAR_AI_DEPLOY.md لەخۆدەگرێت و هیچ کلیلێکی نهێنی تێدا نییە.',
                  ar: 'تتضمن الحزمة Dockerfile وملف الدليل دون أي أسرار أو مفاتيح خاصة.',
                  en: 'Package includes Dockerfile, .dockerignore, and ROAR_AI_DEPLOY.md with secrets excluded.',
                })}
              </p>
            </div>
            <a
              href={getApiUrl('/api/export-codebase-zip?target=roar-ai')}
              download="SAS4ERP-RoarAI-Deploy-Ready.zip"
              className="h-9 px-4 rounded-xl bg-[#141416] hover:bg-[#27272A] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                {getUIText(language, {
                  ku: 'داگرتنی پاکێجی Roar AI',
                  ar: 'تنزيل حزمة Roar AI',
                  en: 'Download Roar AI ZIP',
                })}
              </span>
            </a>
          </div>

          {/* Step 2: Runtime Settings */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-neutral-900">
              <Server className="w-3.5 h-3.5 text-neutral-500" />
              <span>
                {getUIText(language, {
                  ku: '٢. ڕێکخستنی کارپێکردن لە Roar AI (یان Dockerfile خۆکارانە دەیخوێنێتەوە)',
                  ar: '٢. إعدادات التشغيل في Roar AI (أو عبر Dockerfile تلقائياً)',
                  en: '2. Roar AI Runtime Settings (auto-detected via Dockerfile)',
                })}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {deploySpecs.map((item) => (
                <div
                  key={item.id}
                  className="px-3 py-2.5 rounded-xl border border-black/[0.08] bg-white flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] text-neutral-500">{item.label}</div>
                    <div className="text-xs font-mono font-semibold text-neutral-950 truncate">
                      {item.value}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyValue(item.id, item.value)}
                    className="w-7 h-7 rounded-lg hover:bg-neutral-100 text-neutral-500 hover:text-neutral-900 flex items-center justify-center cursor-pointer shrink-0"
                    title="Copy"
                  >
                    {copiedKey === item.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Step 3: Environment Variables */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-neutral-900">
                <Database className="w-3.5 h-3.5 text-neutral-500" />
                <span>
                  {getUIText(language, {
                    ku: '٣. Environment Variables لە داشبۆردی Roar AI',
                    ar: '٣. متغيرات البيئة (Environment Variables) في Roar AI',
                    en: '3. Environment Variables in Roar AI',
                  })}
                </span>
              </div>
              <button
                type="button"
                onClick={() => copyValue('env', envBlock)}
                className="text-xs font-semibold text-neutral-700 hover:text-neutral-950 inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedKey === 'env' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{getUIText(language, { ku: 'کۆپیکردن', ar: 'نسخ', en: 'Copy' })}</span>
              </button>
            </div>
            <pre
              dir="ltr"
              className="p-3.5 rounded-xl bg-[#141416] text-neutral-100 text-[11px] font-mono leading-relaxed overflow-x-auto"
            >
              {envBlock}
            </pre>
            <div className="flex items-start gap-2 text-[11px] text-neutral-600 pt-1">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                {getUIText(language, {
                  ku: 'هەر کە DATABASE_URLـی PostgreSQLـی Roar AI دابنێیت، لە یەکەم کارپێکردندا هەموو ٨ خشتەی هۆڵدینگە سەربەخۆکان بە خۆکاری دروست دەبن بێ هیچ فەرمانێکی دەستی.',
                  ar: 'بمجرد إضافة DATABASE_URL الخاص بـ PostgreSQL في Roar AI، يتم إنشاء جميع الجداول الثمانية المعزولة تلقائياً عند أول تشغيل.',
                  en: 'As soon as you attach Roar AI PostgreSQL via DATABASE_URL, all 8 isolated multi-tenant tables initialize automatically on first boot.',
                })}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
