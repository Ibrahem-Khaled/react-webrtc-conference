const TONES = [
  { background: '#e7a07b', foreground: '#35160b' },
  { background: '#b9c8a4', foreground: '#1b2914' },
  { background: '#e8c46b', foreground: '#2d2208' },
  { background: '#a9bfd9', foreground: '#12212e' },
  { background: '#d8a8b5', foreground: '#30131b' },
  { background: '#c5b4e2', foreground: '#221735' },
  { background: '#e6b7a3', foreground: '#31180e' },
  { background: '#a7c9c2', foreground: '#102723' },
];

export function getAvatarTone(name = '') {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return TONES[hash % TONES.length];
}

export function getInitial(name = '') {
  const trimmed = name.trim();
  return trimmed ? trimmed.charAt(0).toUpperCase() : '؟';
}

export function getInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '؟';
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
}
