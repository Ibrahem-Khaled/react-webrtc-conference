import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Globe2 } from 'lucide-react';
import { useLanguage } from '../i18n/useLanguage';

export function LanguagePicker({ compact = false, className = '' }) {
  const { language, languages, setLanguage, t } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef(null);
  const current = languages.find((item) => item.code === language) || languages[0];

  useEffect(() => {
    if (!isOpen) return undefined;

    const handlePointerDown = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setIsOpen(false);
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div
      className={`language-picker ${compact ? 'language-picker--compact' : ''} ${className}`}
      ref={rootRef}
    >
      <button
        type="button"
        className="language-picker__trigger"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={t('common.language')}
        title={t('common.language')}
      >
        <Globe2 size={compact ? 13 : 15} />
        <span>{compact ? current.short : current.native}</span>
        <ChevronDown size={12} className={isOpen ? 'is-open' : ''} />
      </button>

      {isOpen && (
        <div className="language-picker__menu" role="listbox" aria-label={t('common.language')}>
          {languages.map((item) => (
            <button
              key={item.code}
              type="button"
              role="option"
              aria-selected={item.code === language}
              className={`language-picker__option ${item.code === language ? 'is-active' : ''}`}
              onClick={() => {
                setLanguage(item.code);
                setIsOpen(false);
              }}
            >
              <span className="language-picker__name">{item.native}</span>
              <span className="language-picker__code">{item.short}</span>
              {item.code === language && <Check size={14} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
