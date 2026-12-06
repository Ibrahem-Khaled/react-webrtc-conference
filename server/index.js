/**
 * =========================================================================
 *  سيرفر الإشارات الخاص بـ WebRTC (Custom Signaling Server)
 * =========================================================================
 *  
 *  ما هو دور هذا السيرفر؟
 *  - تقنية WebRTC تنقل الصوت والفيديو مباشرة بين الأجهزة (Peer-to-Peer).
 *  - لكن قبل أن تتصل الأجهزة ببعضها، تحتاج "وسيط" في البداية لتبادل:
 *      1. عروض وجلسات الاتصال (SDP Offer / SDP Answer).
 *      2. مسارات وعناوين الشبكة المكتشفة (ICE Candidates).
 *      3. أحداث الغرفة (انضمام مشترك جديد، مغادرة مشترك، كتم الصوت/إيقاف الكاميرا).
 *  - هذا السيرفر لا يمر من خلاله أي فيديو أو صوت على الإطلاق! لذلك لا يستهلك باندويث أو معالج عالي.
 * =========================================================================
 */

import http from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';

// منفذ السيرفر (تم اختيار 3001 لتفادي المنافذ المحجوزة في ويندوز مثل 5000)
const PORT = process.env.PORT || 3001;

// إنشاء سيرفر HTTP بسيط لدعم فحص الحالة (Health Check)
const server = http.createServer((req, res) => {
  // تفعيل CORS لجميع الطلبات
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');

  if (req.url === '/health' || req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({
      status: 'online',
      service: 'WebRTC Custom Signaling Server',
      activeRooms: rooms.size,
      uptime: process.uptime(),
      timestamp: new Date().toISOString()
    }));
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('Not Found');
});

// إنشاء سيرفر WebSockets فوق سيرفر الـ HTTP
const wss = new WebSocketServer({ server });

// منع انهيار WebSocketServer عند حدوث خطأ في منفذ HTTP الأساسي (مثل EADDRINUSE)
wss.on('error', () => {});

/**
 * هيكل إدارة الغرف في الذاكرة (In-Memory Room Store):
 * Map<roomId, Map<peerId, { ws, userName, isAudioMuted, isVideoOff, isScreenSharing, isHost }>>
 */
const rooms = new Map();

/**
 * إعدادات وسياسات الغرفة (Room Supervision & Policy Metadata):
 * Map<roomId, { hostPeerId: string, config: { isSupervised: boolean, mandatoryCamera: boolean, employeeFocusView: boolean } }>
 */
const roomMeta = new Map();

/**
 * تطبيع والتحقق من إعدادات الإشراف الخاصة بالغرفة
 */
function sanitizeRoomConfig(rawConfig = {}) {
  const isSupervised = Boolean(rawConfig?.isSupervised);
  return {
    isSupervised,
    mandatoryCamera: isSupervised ? Boolean(rawConfig?.mandatoryCamera ?? true) : false,
    employeeFocusView: isSupervised ? Boolean(rawConfig?.employeeFocusView ?? true) : false,
  };
}

/**
 * دالة مساعدة لإرسال رسالة بصيغة JSON بأمان
 */
function sendJson(ws, payload) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

/**
 * دالة لتوليد معرف فريد لكل متصل (Peer ID)
 */
function generatePeerId() {
  return 'peer_' + crypto.randomBytes(6).toString('hex');
}

// الاستماع للاتصالات الجديدة عبر الـ WebSocket
wss.on('connection', (ws) => {
  // توليد معرف فريد لهذا العميل
  const peerId = generatePeerId();
  let currentRoomId = null;
  let currentUserName = 'Guest';

  // معالجة الرسائل القادمة من العميل
  ws.on('message', (rawMessage) => {
    let message;
    try {
      message = JSON.parse(rawMessage.toString());
    } catch {
      return sendJson(ws, { type: 'ERROR', message: 'تنسيق الرسالة غير صالح (Invalid JSON)' });
    }

    const { type, payload } = message;

    switch (type) {
      /**
       * 1. انضمام لغرفة (JOIN_ROOM)
       * العميل يرسل: { roomId, userName, roomConfig }
       */
      case 'JOIN_ROOM': {
        const { roomId, userName, roomConfig } = payload;
        currentRoomId = roomId;
        currentUserName = userName || 'Guest';

        if (!rooms.has(roomId)) {
          rooms.set(roomId, new Map());
        }

        const roomPeers = rooms.get(roomId);

        // الحد الأقصى للغرفة في الـ Mesh P2P للحفاظ على أعلى أداء هو 4 مشتركين
        if (roomPeers.size >= 4) {
          return sendJson(ws, {
            type: 'ROOM_FULL',
            payload: { message: 'الغرفة ممتلئة بالحد الأقصى (4 مشتركين) للحفاظ على كفاءة P2P Mesh.' }
          });
        }

        // إذا كانت الغرفة تُنشأ لأول مرة، يصبح المنشئ هو المشرف (Host) وتُعتمد إعداداته
        if (!roomMeta.has(roomId)) {
          roomMeta.set(roomId, {
            hostPeerId: peerId,
            config: sanitizeRoomConfig(roomConfig),
          });
        }

        const meta = roomMeta.get(roomId);
        const isHost = meta.hostPeerId === peerId;

        // تجميع قائمة المشتركين المتواجدين حالياً في الغرفة لإرسالها للوافد الجديد
        const existingPeers = [];
        roomPeers.forEach((peerData, existingPeerId) => {
          existingPeers.push({
            peerId: existingPeerId,
            userName: peerData.userName,
            isAudioMuted: peerData.isAudioMuted,
            isVideoOff: peerData.isVideoOff,
            isScreenSharing: peerData.isScreenSharing,
            isHost: Boolean(peerData.isHost),
          });
        });

        // حفظ بيانات المتصل الجديد داخل الغرفة
        roomPeers.set(peerId, {
          ws,
          userName: currentUserName,
          isAudioMuted: false,
          isVideoOff: false,
          isScreenSharing: false,
          isHost,
        });

        // 1) الرد على المتصل الجديد بقائمته ومعرفه الشخصي وإعدادات الإشراف
        sendJson(ws, {
          type: 'ROOM_JOINED',
          payload: {
            peerId,
            roomId,
            isHost,
            hostPeerId: meta.hostPeerId,
            roomConfig: meta.config,
            existingPeers,
          }
        });

        // 2) إشعار جميع المشتركين السابقين في الغرفة بانضمام هذا الشخص الجديد
        roomPeers.forEach((peerData, otherPeerId) => {
          if (otherPeerId !== peerId) {
            sendJson(peerData.ws, {
              type: 'PEER_JOINED',
              payload: {
                peerId,
                userName: currentUserName,
                isHost,
              }
            });
          }
        });

        console.log(
          `[Signaling] Peer ${peerId} (${currentUserName}) joined room ${roomId} as ${isHost ? 'HOST' : 'PARTICIPANT'}. (Total: ${roomPeers.size})`
        );
        break;
      }

      /**
       * 2. تمرير عرض الاتصال (OFFER)
       * العميل A ينشئ عرضاً ويطلب من السيرفر تمريره إلى العميل B حصراً
       */
      case 'OFFER': {
        const { targetPeerId, sdp } = payload;
        if (!currentRoomId || !rooms.has(currentRoomId)) return;

        const targetPeer = rooms.get(currentRoomId).get(targetPeerId);
        if (targetPeer) {
          sendJson(targetPeer.ws, {
            type: 'OFFER',
            payload: {
              fromPeerId: peerId,
              sdp,
            }
          });
        }
        break;
      }

      /**
       * 3. تمرير إجابة الاتصال (ANSWER)
       * العميل B يستلم العرض ويرد بالـ Answer إلى العميل A
       */
      case 'ANSWER': {
        const { targetPeerId, sdp } = payload;
        if (!currentRoomId || !rooms.has(currentRoomId)) return;

        const targetPeer = rooms.get(currentRoomId).get(targetPeerId);
        if (targetPeer) {
          sendJson(targetPeer.ws, {
            type: 'ANSWER',
            payload: {
              fromPeerId: peerId,
              sdp,
            }
          });
        }
        break;
      }

      /**
       * 4. تبادل مسارات الشبكة (ICE_CANDIDATE)
       * كلما يكتشف المتصفح مسار IP/Port، يرسله للطرف الآخر مباشرة
       */
      case 'ICE_CANDIDATE': {
        const { targetPeerId, candidate } = payload;
        if (!currentRoomId || !rooms.has(currentRoomId)) return;

        const targetPeer = rooms.get(currentRoomId).get(targetPeerId);
        if (targetPeer) {
          sendJson(targetPeer.ws, {
            type: 'ICE_CANDIDATE',
            payload: {
              fromPeerId: peerId,
              candidate,
            }
          });
        }
        break;
      }

      /**
       * 5. تحديث حالة المايك أو الكاميرا أو الشاشة (MEDIA_STATE)
       * لنقل التغييرات إلى جميع الأعضاء في الغرفة لتحديث شارات الـ UI
       */
      case 'MEDIA_STATE': {
        const { isAudioMuted, isVideoOff, isScreenSharing } = payload;
        if (!currentRoomId || !rooms.has(currentRoomId)) return;

        const roomPeers = rooms.get(currentRoomId);
        const meta = roomMeta.get(currentRoomId);
        const myData = roomPeers.get(peerId);
        if (myData) {
          if (typeof isAudioMuted === 'boolean') myData.isAudioMuted = isAudioMuted;

          // فرض سياسة إلزامية الكاميرا على غير المشرفين إذا كانت مفعلة في الغرفة
          if (!myData.isHost && meta?.config?.mandatoryCamera) {
            myData.isVideoOff = false;
          } else if (typeof isVideoOff === 'boolean') {
            myData.isVideoOff = isVideoOff;
          }

          if (typeof isScreenSharing === 'boolean') myData.isScreenSharing = isScreenSharing;

          // إعلام باقي المشاركين في الغرفة
          roomPeers.forEach((peerData, otherPeerId) => {
            if (otherPeerId !== peerId) {
              sendJson(peerData.ws, {
                type: 'PEER_MEDIA_STATE',
                payload: {
                  peerId,
                  isAudioMuted: myData.isAudioMuted,
                  isVideoOff: myData.isVideoOff,
                  isScreenSharing: myData.isScreenSharing,
                }
              });
            }
          });
        }
        break;
      }

      /**
       * 5.ب. تحديث إعدادات الإشراف الخاصة بالغرفة من قِبل المشرف (UPDATE_ROOM_CONFIG)
       */
      case 'UPDATE_ROOM_CONFIG': {
        if (!currentRoomId || !rooms.has(currentRoomId) || !roomMeta.has(currentRoomId)) return;
        const meta = roomMeta.get(currentRoomId);

        // التحقق من أن المرسل هو مشرف الغرفة فعلياً
        if (meta.hostPeerId !== peerId) {
          return sendJson(ws, {
            type: 'ERROR',
            message: 'غير مصرح: فقط مشرف الغرفة يمكنه تعديل سياسات الإشراف.'
          });
        }

        meta.config = sanitizeRoomConfig(payload?.roomConfig);
        const roomPeers = rooms.get(currentRoomId);

        // إذا تم تفعيل إلزامية الكاميرا، نحدّث حالة الكاميرا لجميع المشاركين غير المشرفين
        if (meta.config.mandatoryCamera) {
          roomPeers.forEach((peerData, pId) => {
            if (pId !== meta.hostPeerId && peerData.isVideoOff) {
              peerData.isVideoOff = false;
            }
          });
        }

        // بث الإعدادات الجديدة لجميع أعضاء الغرفة بما فيهم المشرف لتأكيد المزامنة
        roomPeers.forEach((peerData) => {
          sendJson(peerData.ws, {
            type: 'ROOM_CONFIG_UPDATED',
            payload: {
              roomConfig: meta.config,
              hostPeerId: meta.hostPeerId,
            }
          });
        });

        console.log(`[Signaling] Room ${currentRoomId} config updated by Host ${peerId}:`, meta.config);
        break;
      }

      /**
       * 6. تمرير رسالة دردشة كتابية (CHAT_MESSAGE)
       * يتم بثها لجميع الأعضاء في الغرفة ما عدا المرسل
       */
      case 'CHAT_MESSAGE': {
        const { message } = payload;
        if (!currentRoomId || !rooms.has(currentRoomId)) return;

        const roomPeers = rooms.get(currentRoomId);
        roomPeers.forEach((peerData, otherPeerId) => {
          if (otherPeerId !== peerId) {
            sendJson(peerData.ws, {
              type: 'CHAT_MESSAGE',
              payload: {
                fromPeerId: peerId,
                message,
              }
            });
          }
        });
        break;
      }

      /**
       * 7. أحداث السبورة الذكية التفاعلية (SMART WHITEBOARD EVENTS)
       */
      case 'WHITEBOARD_DRAW': {
        if (!currentRoomId || !rooms.has(currentRoomId)) return;
        const roomPeers = rooms.get(currentRoomId);
        roomPeers.forEach((peerData, otherPeerId) => {
          if (otherPeerId !== peerId) {
            sendJson(peerData.ws, {
              type: 'WHITEBOARD_DRAW',
              payload: {
                fromPeerId: peerId,
                action: payload,
              }
            });
          }
        });
        break;
      }

      case 'WHITEBOARD_CLEAR': {
        if (!currentRoomId || !rooms.has(currentRoomId)) return;
        const roomPeers = rooms.get(currentRoomId);
        roomPeers.forEach((peerData, otherPeerId) => {
          if (otherPeerId !== peerId) {
            sendJson(peerData.ws, {
              type: 'WHITEBOARD_CLEAR',
              payload: {
                fromPeerId: peerId,
              }
            });
          }
        });
        break;
      }

      case 'WHITEBOARD_CURSOR': {
        if (!currentRoomId || !rooms.has(currentRoomId)) return;
        const roomPeers = rooms.get(currentRoomId);
        roomPeers.forEach((peerData, otherPeerId) => {
          if (otherPeerId !== peerId) {
            sendJson(peerData.ws, {
              type: 'WHITEBOARD_CURSOR',
              payload: {
                fromPeerId: peerId,
                cursor: payload,
              }
            });
          }
        });
        break;
      }

      case 'WHITEBOARD_SYNC_REQUEST': {
        if (!currentRoomId || !rooms.has(currentRoomId)) return;
        const roomPeers = rooms.get(currentRoomId);
        // إرسال الطلب لأول عضو متاح غير الطالب نفسه
        for (const [otherPeerId, peerData] of roomPeers.entries()) {
          if (otherPeerId !== peerId) {
            sendJson(peerData.ws, {
              type: 'WHITEBOARD_SYNC_REQUEST',
              payload: {
                requesterPeerId: peerId,
              }
            });
            break;
          }
        }
        break;
      }

      case 'WHITEBOARD_SYNC_RESPONSE': {
        const { targetPeerId, history } = payload;
        if (!currentRoomId || !rooms.has(currentRoomId)) return;
        const targetPeer = rooms.get(currentRoomId).get(targetPeerId);
        if (targetPeer) {
          sendJson(targetPeer.ws, {
            type: 'WHITEBOARD_SYNC_RESPONSE',
            payload: {
              fromPeerId: peerId,
              history,
            }
          });
        }
        break;
      }

      /**
       * 8. مغادرة الغرفة يدوياً (LEAVE_ROOM)
       */
      case 'LEAVE_ROOM': {
        handleUserLeave(peerId, currentRoomId);
        currentRoomId = null;
        break;
      }

      default:
        console.warn(`[Signaling] نوع رسالة غير معروف: ${type}`);
    }
  });

  // معالجة انقطاع الاتصال المفاجئ أو إغلاق التبويب
  ws.on('close', () => {
    if (currentRoomId) {
      handleUserLeave(peerId, currentRoomId);
    }
  });

  ws.on('error', (err) => {
    console.error(`[Signaling Error] Peer ${peerId}:`, err.message);
  });
});

/**
 * دالة مركزية لتنظيف بيانات العميل وإشعار باقي المشتركين بمغادرته
 */
function handleUserLeave(peerId, roomId) {
  if (!roomId || !rooms.has(roomId)) return;

  const roomPeers = rooms.get(roomId);
  if (roomPeers.has(peerId)) {
    const peerData = roomPeers.get(peerId);
    roomPeers.delete(peerId);
    console.log(`[Signaling] Peer ${peerId} (${peerData.userName}) left room ${roomId}. (Remaining: ${roomPeers.size})`);

    // إشعار باقي المشتركين لإغلاق RTCPeerConnection الخاص بهذا العضو وحذف الفيديو من الشاشة
    roomPeers.forEach((otherPeer) => {
      sendJson(otherPeer.ws, {
        type: 'PEER_LEFT',
        payload: { peerId }
      });
    });

    // إذا أصبحت الغرفة فارغة، نحذفها من الذاكرة تماماً مع إعداداتها
    if (roomPeers.size === 0) {
      rooms.delete(roomId);
      roomMeta.delete(roomId);
      console.log(`[Signaling] Room ${roomId} deleted as it is now empty.`);
    }
  }
}

let hasRetriedListen = false;

function startServer() {
  server.listen(PORT, () => {
    console.log(`=======================================================`);
    console.log(`🚀 WebRTC Custom Signaling Server is running!`);
    console.log(`📡 WebSocket URL: ws://localhost:${PORT}`);
    console.log(`🩺 Health check:  http://localhost:${PORT}/health`);
    console.log(`=======================================================`);
  });
}

// معالجة خطأ المنفذ المشغول (EADDRINUSE) بإغلاق النسخة القديمة تلقائياً وإعادة التشغيل
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE' && !hasRetriedListen) {
    hasRetriedListen = true;
    try {
      if (process.platform === 'win32') {
        const output = execSync(`netstat -ano | findstr :${PORT}`, { encoding: 'utf8' });
        const lines = output.split(/\r?\n/).filter((l) => l.includes('LISTENING'));
        for (const line of lines) {
          const parts = line.trim().split(/\s+/);
          const pid = Number(parts[parts.length - 1]);
          if (pid && pid !== process.pid) {
            try {
              process.kill(pid, 'SIGKILL');
            } catch {}
          }
        }
      } else {
        execSync(`fuser -k ${PORT}/tcp`, { stdio: 'ignore' });
      }
      console.log(`🔄 تم إيقاف النسخة السابقة على المنفذ ${PORT}، جاري تشغيل السيرفر الجديد...`);
      setTimeout(() => {
        startServer();
      }, 350);
      return;
    } catch {
      console.log(`=======================================================`);
      console.log(`ℹ️ سيرفر الإشارات يعمل بالفعل في الخلفية على المنفذ ${PORT}!`);
      console.log(`📡 WebSocket URL: ws://localhost:${PORT}`);
      console.log(`=======================================================`);
      process.exit(0);
    }
  }
  console.error('[Signaling Server Error]:', err.message || err);
});

// تشغيل السيرفر
startServer();
