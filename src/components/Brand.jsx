import React from 'react';

/**
 * علامة «لمّة»: حلقتان مفتوحتان تعبران عن الصوت والحضور،
 * ونقطة دافئة في المركز تمثل الشخص الآخر على الخط.
 */
export function BrandMark({ size = 36, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 44 44"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M36.4 16.7A15 15 0 1 0 37 24"
        stroke="currentColor"
        strokeWidth="3.1"
        strokeLinecap="round"
      />
      <path
        d="M29 19.1A8 8 0 1 0 29.4 24"
        stroke="currentColor"
        strokeWidth="3.1"
        strokeLinecap="round"
      />
      <circle cx="23" cy="24" r="2.7" fill="var(--accent)" />
    </svg>
  );
}

export function Brand({ compact = false, className = '' }) {
  return (
    <div className={`brand-lockup ${compact ? 'brand-lockup--compact' : ''} ${className}`}>
      <BrandMark size={compact ? 30 : 38} className="brand-lockup__mark" />
      <div className="brand-lockup__type">
        <span className="brand-lockup__ar">لمّة</span>
        {!compact && <span className="brand-lockup__en">Lamma</span>}
      </div>
    </div>
  );
}
