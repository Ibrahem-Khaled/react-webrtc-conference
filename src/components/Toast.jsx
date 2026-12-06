import React, { useEffect } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { useLanguage } from '../i18n/useLanguage';

export function Toast({ message, type = 'info', onClose, duration = 3000 }) {
  const { t } = useLanguage();

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => {
      onClose();
    }, duration);
    return () => clearTimeout(timer);
  }, [message, duration, onClose]);

  if (!message) return null;

  const icons = {
    success: <CheckCircle2 className="toast-icon text-emerald-400" size={20} />,
    error: <AlertCircle className="toast-icon text-rose-400" size={20} />,
    info: <Info className="toast-icon text-cyan-400" size={20} />,
  };

  return (
    <div
      className={`toast-container toast-${type}`}
      role={type === 'error' ? 'alert' : 'status'}
      aria-live={type === 'error' ? 'assertive' : 'polite'}
    >
      <div className="toast-content">
        {icons[type] || icons.info}
        <span className="toast-message">{message}</span>
      </div>
      <button onClick={onClose} className="toast-close-btn" aria-label={t('common.close')}>
        <X size={16} />
      </button>
    </div>
  );
}
