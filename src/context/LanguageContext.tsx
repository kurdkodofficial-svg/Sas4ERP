import React, { createContext, useContext, useState, useEffect } from 'react';
import { Language } from '../types/erp';
import { translations, getTranslation } from '../i18n/translations';
import { getApiUrl } from '../utils/apiConfig';

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  userNativeLanguage: Language;
  setUserNativeLanguage: (lang: Language) => void;
  t: (key: string) => string;
  isRtl: boolean;
  translateText: (text: string, targetLang?: Language, sourceLang?: Language) => Promise<string>;
  translateCache: Record<string, string>;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

const SUPPORTED_LANGUAGES = new Set<Language>(['en', 'ku', 'ar']);

const LOCALIZED_SEO_META: Record<Language, { title: string; description: string; htmlLang: string; ogLocale: string }> = {
  en: {
    title: 'SAS4ERP – Multi-Company Holding ERP Platform',
    description:
      'Manage multiple companies, projects, finance, procurement, HR, and real-time operations in English, Kurdish, and Arabic with SAS4ERP.',
    htmlLang: 'en',
    ogLocale: 'en_US',
  },
  ku: {
    title: 'SAS4ERP – سیستەمی ERP بۆ کۆمپانیا و هۆڵدینگ',
    description:
      'بەڕێوەبردنی چەندین کۆمپانیا، پڕۆژە، دارایی، کڕین، سەرچاوەی مرۆیی و نامەبەری ڕاستەوخۆ بە زمانەکانی کوردی، عەرەبی و ئینگلیزی.',
    htmlLang: 'ckb',
    ogLocale: 'ckb_IQ',
  },
  ar: {
    title: 'SAS4ERP – نظام ERP متكامل للمجموعات القابضة',
    description:
      'إدارة عدة شركات ومشاريع ومالية ومشتريات وموارد بشرية ومراسلة فورية باللغات العربية والكردية والإنجليزية عبر منصة SAS4ERP.',
    htmlLang: 'ar',
    ogLocale: 'ar_IQ',
  },
};

function normalizeBrowserLangTag(tag?: string | null): Language | null {
  if (!tag) return null;
  const normalized = tag.trim().toLowerCase();
  if (
    normalized === 'ku' ||
    normalized.startsWith('ku-') ||
    normalized === 'ckb' ||
    normalized.startsWith('ckb-') ||
    normalized === 'kmr' ||
    normalized.startsWith('kmr-') ||
    normalized === 'sdh' ||
    normalized.startsWith('sdh-')
  ) {
    return 'ku';
  }
  if (normalized === 'ar' || normalized.startsWith('ar-')) {
    return 'ar';
  }
  if (normalized === 'en' || normalized.startsWith('en-')) {
    return 'en';
  }
  return null;
}

function detectInitialLanguage(): Language {
  if (typeof window === 'undefined') return 'en';

  // 1. Explicit URL parameter (?lang=en|ku|ar) — ideal for shared & hreflang links
  try {
    const paramLang = new URLSearchParams(window.location.search).get('lang')?.toLowerCase() as Language | undefined;
    if (paramLang && SUPPORTED_LANGUAGES.has(paramLang)) {
      return paramLang;
    }
  } catch {}

  // 2. Saved manual user preference
  try {
    const saved = localStorage.getItem('sas4erp_lang') as Language | null;
    if (saved && SUPPORTED_LANGUAGES.has(saved)) {
      return saved;
    }
  } catch {}

  // 3. Browser preferred language list
  try {
    const browserTags = Array.isArray(navigator.languages) && navigator.languages.length > 0
      ? navigator.languages
      : [navigator.language];
    for (const tag of browserTags) {
      const matched = normalizeBrowserLangTag(tag);
      if (matched) return matched;
    }
  } catch {}

  // 4. Universal international fallback
  return 'en';
}

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>(() => detectInitialLanguage());

  const [userNativeLanguage, setUserNativeLanguageState] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem('sas4erp_native_lang') as Language | null;
      if (saved && SUPPORTED_LANGUAGES.has(saved)) return saved;
    } catch {}
    return detectInitialLanguage();
  });

  const [translateCache, setTranslateCache] = useState<Record<string, string>>({});

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    try {
      localStorage.setItem('sas4erp_lang', lang);
    } catch {}
  };

  const setUserNativeLanguage = (lang: Language) => {
    setUserNativeLanguageState(lang);
    try {
      localStorage.setItem('sas4erp_native_lang', lang);
    } catch {}
  };

  const isRtl = language === 'ku' || language === 'ar';

  useEffect(() => {
    const meta = LOCALIZED_SEO_META[language] || LOCALIZED_SEO_META.en;
    document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
    document.documentElement.lang = meta.htmlLang;
    document.title = meta.title;

    const descMeta = document.querySelector('meta[name="description"]');
    if (descMeta) descMeta.setAttribute('content', meta.description);

    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute('content', meta.title);

    const ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc) ogDesc.setAttribute('content', meta.description);

    const ogLocale = document.querySelector('meta[property="og:locale"]');
    if (ogLocale) ogLocale.setAttribute('content', meta.ogLocale);

    const twTitle = document.querySelector('meta[name="twitter:title"]');
    if (twTitle) twTitle.setAttribute('content', meta.title);

    const twDesc = document.querySelector('meta[name="twitter:description"]');
    if (twDesc) twDesc.setAttribute('content', meta.description);
  }, [language, isRtl]);

  const t = (key: string): string => {
    return getTranslation(key, language);
  };

  const translateText = async (text: string, targetLang: Language = language, sourceLang?: Language): Promise<string> => {
    if (!text || text.trim() === '') return text;
    const cacheKey = `${sourceLang || 'auto'}_${targetLang}_${text}`;
    if (translateCache[cacheKey]) {
      return translateCache[cacheKey];
    }

    try {
      const response = await fetch(getApiUrl('/api/gemini/translate'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          fromLang: sourceLang,
          toLang: targetLang,
        }),
      });

      const contentType = response.headers.get('content-type') || '';
      if (response.ok && contentType.includes('application/json')) {
        const data = await response.json();
        if (data.translatedText) {
          setTranslateCache((prev) => ({ ...prev, [cacheKey]: data.translatedText }));
          return data.translatedText;
        }
      }
    } catch (err) {
      console.warn('API Translation request fallback', err);
    }

    return text;
  };

  return (
    <LanguageContext.Provider
      value={{
        language,
        setLanguage,
        userNativeLanguage,
        setUserNativeLanguage,
        t,
        isRtl,
        translateText,
        translateCache,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
};
