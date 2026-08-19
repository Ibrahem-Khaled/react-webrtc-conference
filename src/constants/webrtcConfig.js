/**
 * =========================================================================
 *  إعدادات اتصال WebRTC (ICE Servers & Media Constraints)
 * =========================================================================
 * 
 *  1. ما هو الـ ICE Server؟
 *     - STUN (Session Traversal Utilities for NAT): يكتشف عنوان IP العام لجهازك
 *       والمنفذ المفتوح (Port) لتمكين الطرف الآخر من الاتصال بك مباشرة.
 *     - TURN (Traversal Using Relays around NAT): إذا كان هناك جدار حماية (Firewall)
 *       أو شبكة Symmetric NAT (مثل شبكات 4G/5G بالهاتف) تمنع الاتصال المباشر، يعمل سيرفر الـ TURN كوسيط
 *       لتمرير بيانات الصوت والصورة المشفرة لضمان نجاح الاتصال 100%.
 * =========================================================================
 */

export const RTC_CONFIG = {
  iceServers: [
    // خوادم STUN عالمية سريعة ومجانية لاكتشاف الـ Public IP
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun4.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
    { urls: 'stun:stun.services.mozilla.com' },

    // خادم TURN مجاني ومفتوح (Open Relay) لتجاوز حظر الـ Symmetric NAT وشبكات الموبايل 4G/5G
    {
      urls: 'turn:openrelay.metered.ca:80',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
    {
      urls: 'turn:openrelay.metered.ca:443',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
    {
      urls: 'turn:openrelay.metered.ca:443?transport=tcp',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
  ],
  iceCandidatePoolSize: 2,
};

/**
 * إعدادات الصوت والصورة المتوازنة لأفضل أداء بدون أي لاج
 */
export const DEFAULT_MEDIA_CONSTRAINTS = {
  audio: {
    echoCancellation: true, // مانع صدى الصوت
    noiseSuppression: true, // عزل الضوضاء المحيطة
    autoGainControl: true,  // الموازنة التلقائية لمستوى الصوت
  },
  video: {
    width: { ideal: 1280, max: 1920 },
    height: { ideal: 720, max: 1080 },
    frameRate: { ideal: 24, max: 30 }, // 24-30 إطار/ثانية لتوفير المعالج وسلاسة البث
    facingMode: 'user',
  },
};

/**
 * دالة ذكية لتحديد رابط سيرفر الإشارات تلقائياً:
 * - إذا كنت على localhost، سيتصل بـ ws://localhost:3001
 * - إذا كنت تفتح التطبيق عبر شبكة واي فاي محلية (مثل 192.168.1.X)، سيتصل بنفس الـ IP
 * - إذا تم استخدام Ngrok أو HTTPS خارجي، سيتصل تلقائياً عبر البروكسي /ws-signaling
 */
export function getSignalingServerUrl() {
  if (import.meta.env.VITE_SIGNALING_SERVER) {
    return import.meta.env.VITE_SIGNALING_SERVER;
  }

  const hostname = window.location.hostname;
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  
  // إذا كان التشغيل محلياً على localhost بدون بروكسي
  if (hostname === 'localhost' || hostname === '127.0.0.1') {
    return `${protocol}//${hostname}:3001`;
  }

  // عند التشغيل عبر Ngrok أو نطاق خارجي عبر HTTPS:
  const port = window.location.port ? `:${window.location.port}` : '';
  return `${protocol}//${hostname}${port}/ws-signaling`;
}
