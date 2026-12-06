import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { DEFAULT_LANGUAGE, LANGUAGES, translations } from './translations';
import { LanguageContext } from './language-context';

const STORAGE_KEY = 'lamma_language';

function getByPath(source, path) {
  return path.split('.').reduce((value, part) => (value == null ? value : value[part]), source);
}

function interpolate(value, vars) {
  if (typeof value !== 'string') return value;
  return value.replace(/\{(\w+)\}/g, (_, key) => (vars[key] != null ? String(vars[key]) : `{${key}}`));
}

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return LANGUAGES.some((item) => item.code === saved) ? saved : DEFAULT_LANGUAGE;
  });

  const languageMeta = LANGUAGES.find((item) => item.code === language) || LANGUAGES[0];

  useEffect(() => {
    const root = document.documentElement;
    root.lang = language;
    root.dir = languageMeta.dir;
    localStorage.setItem(STORAGE_KEY, language);
    localStorage.setItem('lamma_direction', languageMeta.dir);

    const title = getByPath(translations[language], 'meta.title');
    if (title) document.title = title;
    const description = getByPath(translations[language], 'meta.description');
    const metaDescription = document.querySelector('meta[name="description"]');
    if (description && metaDescription) metaDescription.setAttribute('content', description);
  }, [language, languageMeta.dir]);

  const setLanguage = useCallback((code) => {
    if (LANGUAGES.some((item) => item.code === code)) {
      setLanguageState(code);
    }
  }, []);

  const t = useCallback(
    (key, vars = {}) => {
      const primary = getByPath(translations[language], key);
      const fallback = getByPath(translations.en, key);
      const arabic = getByPath(translations.ar, key);
      return interpolate(primary ?? fallback ?? arabic ?? key, vars);
    },
    [language]
  );

  const locale = language === 'ar' ? 'ar-EG' : language === 'fr' ? 'fr-FR' : 'en-US';

  const value = useMemo(
    () => ({
      language,
      locale,
      dir: languageMeta.dir,
      isRTL: languageMeta.dir === 'rtl',
      languages: LANGUAGES,
      setLanguage,
      t,
    }),
    [language, locale, languageMeta.dir, setLanguage, t]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
