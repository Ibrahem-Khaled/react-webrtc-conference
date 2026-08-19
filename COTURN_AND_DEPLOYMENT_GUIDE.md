# دليل التشغيل والتجربة الميدانية مع العميل (WebRTC Deployment & Testing Guide)

هذا الدليل يوضح لك كـ **Senior Architect / Tech Co-Founder** كيف تشغل المشروع، وكيف تجربه مع العميل عبر الإنترنت مباشرة (عبر Ngrok)، وكيف تنشر سيرفر Coturn TURN الخاص بك 100% للإنتاج.

---

## 1. التشغيل المحلي السريع (Local Development)

للتشغيل على جهازك، ستحتاج تشغيل نافذتي Terminal:

### الخطوة 1: تشغيل سيرفر الإشارات (Signaling Server)
```bash
npm run server
```
> سيعمل السيرفر على المنفذ `ws://localhost:3001` ورابط الفحص: `http://localhost:3001/health`

### الخطوة 2: تشغيل تطبيق الواجهة (React Client)
```bash
npm run dev
```
> سيفتح التطبيق على الرابط المحلي: `http://localhost:5173`

---

## 2. كيفية التجربة مع العميل عبر الإنترنت مباشرة (عبر Ngrok)

بما أن متصفحات الهواتف والكروم تشترط **HTTPS** للوصول للكاميرا والمايكروفون، يمكنك استخدام أداة **Ngrok** المجانية لإنشاء رابط مشفر وتجربته فوراً مع العميل:

### الخطوة 1: عمل نفق للواجهة
```bash
ngrok http 5173
```
> سيعطيك Ngrok رابطاً بصيغة: `https://xxxx.ngrok-free.app`

### الخطوة 2: عمل نفق لسيرفر الإشارات
```bash
ngrok http 3001
```
> سيعطيك Ngrok رابطاً لسيرفر الإشارات بصيغة: `https://yyyy.ngrok-free.app` (وهو يدعم تلقائياً `wss://yyyy.ngrok-free.app`).

### الخطوة 3: ربط الواجهة برابط السيرفر
يمكنك إما:
1. وضع الرابط في ملف `.env.local`:
```env
VITE_SIGNALING_SERVER=wss://yyyy.ngrok-free.app
```
2. أو إرسال الرابط مباشرة للعميل وفتحه من أي متصفح هاتف (Safari على iPhone أو Chrome على Android) وسيعمل الاتصال فورا!

---

## 3. دليل نشر سيرفر COTURN الخاص بك للإنتاج (100% Self-Hosted TURN/STUN)

عند الانتقال للإنتاج الفعلي على سيرفر VPS (مثل Hetzner, DigitalOcean, AWS, OVH):

### الخطوة 1: تثبيت Coturn على Ubuntu
```bash
sudo apt update
sudo apt install coturn -y
```

### الخطوة 2: تفعيل الخدمة تلقائياً
افتح الملف `/etc/default/coturn` وقم بتعديل السطر التالي:
```ini
TURNSERVER_ENABLED=1
```

### الخطوة 3: إعداد ملف التكوين `/etc/turnserver.conf`
```ini
# المنفذ الافتراضي
listening-port=3478
tls-listening-port=5349

# الـ IP العام لسيرفرك
external-ip=YOUR_SERVER_PUBLIC_IP

# النطاق (Domain)
realm=yourdomain.com

# تفعيل المصادقة بكلمة مرور طويلة
lt-cred-mech
user=myuser:mypassword123

# الأمان ومنافذ البيانات المسموحة
min-port=49152
max-port=65535

# منع الوصول لشبكات الـ Loopback المحلية
no-loopback-peers
no-multicast-peers
```

### الخطوة 4: تشغيل وفتح منافذ الجدار الناري
```bash
sudo ufw allow 3478/tcp
sudo ufw allow 3478/udp
sudo ufw allow 49152:65535/udp
sudo systemctl restart coturn
```

### الخطوة 5: ربط سيرفر الـ TURN بتطبيقك في `src/constants/webrtcConfig.js`
```javascript
export const RTC_CONFIG = {
  iceServers: [
    { urls: 'stun:yourdomain.com:3478' },
    {
      urls: 'turn:yourdomain.com:3478',
      username: 'myuser',
      credential: 'mypassword123'
    }
  ]
};
```

---

## 4. ملخص المعمارية والمميزات المنجزة في الكود

1. **Native RTCPeerConnection:** لا توجد أي مكتبة وسيطة (Zero Third-Party SDKs).
2. **P2P Mesh Topology:** مكالمات جماعية حتى 4 أفراد بأقل استهلاك للسيرفر وتشفير كامل.
3. **Screen Sharing:** استبدال مسارات الفيديو لحظياً (`sender.replaceTrack`) دون قطع الاتصال.
4. **Live Diagnostics:** نافذة إحصائيات تقيس معدل التأخير (Latency/RTT)، الفريمات (FPS)، والدقة الحالية.
5. **Dynamic Video Grid:** توزيع ذكي 1-4 مشتركين مع دعم التثبيت (Pin) ومؤشر التحدث الأخضر الحي.
