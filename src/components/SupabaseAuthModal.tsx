import React, { useState } from 'react';
import { X, ShieldCheck, Mail, Lock, User, Building2, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { useFirebase } from '../context/FirebaseContext';
import { useLanguage } from '../context/LanguageContext';
import { getUIText } from '../utils/langHelper';
import { SkiperSegmentedTabs } from './ui/skiper';

export const SupabaseAuthModal: React.FC = () => {
  const {
    isSupabaseAuthModalOpen,
    setIsSupabaseAuthModalOpen,
    isConnecting,
    signInWithSupabaseEmail,
    signUpWithSupabaseEmail,
  } = useFirebase();
  const { language } = useLanguage();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [holdingName, setHoldingName] = useState('');
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);

  if (!isSupabaseAuthModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackError(null);
    setFeedbackSuccess(null);

    if (!email.trim() || password.length < 6) {
      setFeedbackError(
        getUIText(language, {
          ku: 'تکایە ئیمەیلێکی دروست و وشەی نهێنییەک بنووسە کە لانی کەم ٦ پیت بێت.',
          ar: 'يرجى إدخال بريد إلكتروني صالح وكلمة مرور من 6 أحرف على الأقل.',
          en: 'Please enter a valid email and a password of at least 6 characters.',
        })
      );
      return;
    }

    if (mode === 'signin') {
      const res = await signInWithSupabaseEmail(email, password);
      if (!res.ok && res.message) {
        setFeedbackError(res.message);
      }
    } else {
      const res = await signUpWithSupabaseEmail(email, password, fullName, holdingName);
      if (!res.ok && res.message) {
        setFeedbackError(res.message);
      } else if (res.needsConfirmation && res.message) {
        setFeedbackSuccess(res.message);
        setMode('signin');
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Supabase Cloud Workspace Sign In"
    >
      <div className="bg-white border border-black/[0.08] rounded-2xl w-full max-w-md overflow-hidden shadow-[0_24px_60px_-20px_rgba(0,0,0,0.28)]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-black/[0.07] bg-[#FAF9F6] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#141416] text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-neutral-950 truncate">
                {getUIText(language, {
                  ku: 'هەژماری هەوری هۆڵدینگ (Supabase)',
                  ar: 'حساب المجموعة السحابي (Supabase)',
                  en: 'Holding Cloud Account (Supabase)',
                })}
              </h2>
              <p className="text-xs text-neutral-500 truncate">
                {getUIText(language, {
                  ku: 'هەر هۆڵدینگێک داتای سەربەخۆ و پارێزراوی خۆی هەیە',
                  ar: 'كل مجموعة قابضة لها قاعدة بيانات معزولة تماماً',
                  en: 'Every holding receives its own strictly isolated database space',
                })}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsSupabaseAuthModalOpen(false)}
            className="w-8 h-8 rounded-xl bg-white hover:bg-neutral-100 text-neutral-600 border border-black/[0.08] flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="flex justify-center">
            <SkiperSegmentedTabs
              layoutId="supabase-auth-mode-tabs"
              value={mode}
              onChange={(val) => {
                setMode(val);
                setFeedbackError(null);
              }}
              options={[
                {
                  id: 'signin',
                  label: getUIText(language, { ku: 'چوونەژوورەوە', ar: 'تسجيل الدخول', en: 'Sign In' }),
                },
                {
                  id: 'signup',
                  label: getUIText(language, {
                    ku: 'تۆمارکردنی هۆڵدینگی نوێ',
                    ar: 'تسجيل مجموعة جديدة',
                    en: 'Register New Holding',
                  }),
                },
              ]}
            />
          </div>

          {mode === 'signup' && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  {getUIText(language, {
                    ku: 'ناوی هۆڵدینگ یان کۆمپانیا',
                    ar: 'اسم المجموعة القابضة أو الشركة',
                    en: 'Holding / Company Name',
                  })}
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-neutral-400 absolute start-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={holdingName}
                    onChange={(e) => setHoldingName(e.target.value)}
                    placeholder={getUIText(language, {
                      ku: 'نموونە: هۆڵدینگی کوردستان...',
                      ar: 'مثال: مجموعة أربيل القابضة...',
                      en: 'e.g. Erbil Construction Holding',
                    })}
                    className="w-full h-10 ps-9 pe-3 text-xs rounded-xl border border-black/[0.1] bg-[#FAF9F6] focus:bg-white focus:outline-none focus:ring-2 focus:ring-neutral-900"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  {getUIText(language, { ku: 'ناوی تەواوی خاوەن / بەڕێوەبەر', ar: 'الاسم الكامل', en: 'Full Name' })}
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-neutral-400 absolute start-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={getUIText(language, { ku: 'ناوی بەڕێزتان...', ar: 'الاسم الكامل...', en: 'Your full name' })}
                    className="w-full h-10 ps-9 pe-3 text-xs rounded-xl border border-black/[0.1] bg-[#FAF9F6] focus:bg-white focus:outline-none focus:ring-2 focus:ring-neutral-900"
                  />
                </div>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              {getUIText(language, { ku: 'ئیمەیل', ar: 'البريد الإلكتروني', en: 'Email Address' })}
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-neutral-400 absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@company.com"
                className="w-full h-10 ps-9 pe-3 text-xs rounded-xl border border-black/[0.1] bg-[#FAF9F6] focus:bg-white focus:outline-none focus:ring-2 focus:ring-neutral-900"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              {getUIText(language, { ku: 'وشەی نهێنی', ar: 'كلمة المرور', en: 'Password' })}
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-neutral-400 absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                minLength={6}
                className="w-full h-10 ps-9 pe-3 text-xs rounded-xl border border-black/[0.1] bg-[#FAF9F6] focus:bg-white focus:outline-none focus:ring-2 focus:ring-neutral-900"
                required
              />
            </div>
          </div>

          {feedbackError && (
            <div className="flex items-start gap-2 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{feedbackError}</span>
            </div>
          )}

          {feedbackSuccess && (
            <div className="flex items-start gap-2 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{feedbackSuccess}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isConnecting}
            className="w-full h-10 rounded-xl bg-[#141416] hover:bg-[#27272A] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
          >
            {isConnecting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {mode === 'signin'
                ? getUIText(language, {
                    ku: 'چوونەژوورەوە و کردنەوەی هۆڵدینگ',
                    ar: 'تسجيل الدخول وفتح المجموعة',
                    en: 'Sign In & Open Workspace',
                  })
                : getUIText(language, {
                    ku: 'دروستکردنی هۆڵدینگی سەربەخۆ',
                    ar: 'إنشاء مساحة مجموعة معزولة',
                    en: 'Create Isolated Holding Workspace',
                  })}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
};
