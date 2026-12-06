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
import crypto from 'node:crypto';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';

const DEFAULT_PORT = Number(process.env.PORT) || 3001;
const DEFAULT_MAX_PAYLOAD_BYTES = 512 * 1024;
const DEFAULT_MAX_PEERS_PER_ROOM = 4;
const MAX_ROOM_ID_LENGTH = 64;
const MAX_USER_NAME_LENGTH = 64;
const MAX_CHAT_MESSAGE_LENGTH = 2000;
const MAX_SYNC_HISTORY_ITEMS = 5000;
const RATE_LIMIT_WINDOW_MS = 1000;
const RATE_LIMIT_MAX_MESSAGES = 120;
const RATE_LIMIT_DISCONNECT_THRESHOLD = 400;
const HEARTBEAT_INTERVAL_MS = 30000;

const FORBIDDEN_ROOM_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function hasControlChars(str) {
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

function stripControlChars(str) {
  let result = '';
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    if (code > 0x1f && code !== 0x7f) {
      result += str[i];
    }
  }
  return result;
}

/**
 * تطبيع والتحقق من إعدادات الإشراف الخاصة بالغرفة
 */
export function sanitizeRoomConfig(rawConfig = {}) {
  const safeConfig = rawConfig && typeof rawConfig === 'object' ? rawConfig : {};
  const isSupervised = Boolean(safeConfig.isSupervised);
  return {
    isSupervised,
    mandatoryCamera: isSupervised ? Boolean(safeConfig.mandatoryCamera ?? true) : false,
    employeeFocusView: isSupervised ? Boolean(safeConfig.employeeFocusView ?? true) : false,
  };
}

/**
 * التحقق من صلاحية معرف الغرفة
 */
export function isValidRoomId(roomId) {
  if (typeof roomId !== 'string') return false;
  const trimmed = roomId.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_ROOM_ID_LENGTH) return false;
  if (hasControlChars(trimmed)) return false;
  if (FORBIDDEN_ROOM_KEYS.has(trimmed)) return false;
  return true;
}

/**
 * تنظيف اسم المستخدم من محارف التحكم وتحديد أقصى طول
 */
export function sanitizeUserName(rawName) {
  if (typeof rawName !== 'string') return 'Guest';
  const cleaned = stripControlChars(rawName).trim().slice(0, MAX_USER_NAME_LENGTH);
  return cleaned || 'Guest';
}

/**
 * تحليل رسالة العميل والتحقق من سلامة هيكلها قبل التمرير إلى المعالج
 */
export function parseClientMessage(rawMessage) {
  let parsed;
  try {
    parsed = JSON.parse(rawMessage.toString());
  } catch {
    return { ok: false, error: 'تنسيق الرسالة غير صالح (Invalid JSON)' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'هيكل الرسالة غير صالح (Expected JSON object)' };
  }

  if (typeof parsed.type !== 'string' || parsed.type.length === 0 || parsed.type.length > 64) {
    return { ok: false, error: 'نوع الرسالة مفقود أو غير صالح (Invalid message type)' };
  }

  if (
    parsed.payload !== undefined &&
    (parsed.payload === null || typeof parsed.payload !== 'object' || Array.isArray(parsed.payload))
  ) {
    return { ok: false, error: 'حقل payload يجب أن يكون كائناً صالحاً' };
  }

  return {
    ok: true,
    type: parsed.type,
    payload: parsed.payload ?? {},
  };
}

function parseAllowedOrigins(rawOrigins) {
  if (Array.isArray(rawOrigins)) {
    return rawOrigins.map((origin) => String(origin).trim()).filter(Boolean);
  }
  if (typeof rawOrigins !== 'string' || !rawOrigins.trim()) {
    return [];
  }
  return rawOrigins
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function createSocketRateLimiter(
  windowMs = RATE_LIMIT_WINDOW_MS,
  maxMessages = RATE_LIMIT_MAX_MESSAGES,
  disconnectThreshold = RATE_LIMIT_DISCONNECT_THRESHOLD
) {
  let windowStart = Date.now();
  let count = 0;
  let warnedInWindow = false;

  return {
    consume() {
      const now = Date.now();
      if (now - windowStart >= windowMs) {
        windowStart = now;
        count = 0;
        warnedInWindow = false;
      }
      count += 1;

      if (count > disconnectThreshold) {
        return 'disconnect';
      }
      if (count > maxMessages) {
        const shouldWarn = !warnedInWindow;
        warnedInWindow = true;
        return shouldWarn ? 'warn' : 'drop';
      }
      return 'allow';
    },
  };
}

function sendJson(ws, payload) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function generatePeerId() {
  return 'peer_' + crypto.randomBytes(6).toString('hex');
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * إنشاء مثيل سيرفر الإشارات مع عزل الحالة الداخلية لتسهيل التشغيل والاختبار
 */
export function createSignalingServer(options = {}) {
  const port = options.port ?? DEFAULT_PORT;
  const maxPayload = options.maxPayload ?? DEFAULT_MAX_PAYLOAD_BYTES;
  const maxPeersPerRoom = options.maxPeersPerRoom ?? DEFAULT_MAX_PEERS_PER_ROOM;
  const allowedOrigins = parseAllowedOrigins(options.allowedOrigins ?? process.env.ALLOWED_ORIGINS);
  const enableHeartbeat = options.enableHeartbeat ?? true;
  const enableLogging = options.enableLogging ?? true;
  const rateLimitConfig = {
    windowMs: options.rateLimitWindowMs ?? RATE_LIMIT_WINDOW_MS,
    maxMessages: options.rateLimitMaxMessages ?? RATE_LIMIT_MAX_MESSAGES,
    disconnectThreshold: options.rateLimitDisconnectThreshold ?? RATE_LIMIT_DISCONNECT_THRESHOLD,
  };

  /** @type {Map<string, Map<string, { ws: WebSocket, userName: string, isAudioMuted: boolean, isVideoOff: boolean, isScreenSharing: boolean, isHost: boolean }>>} */
  const rooms = new Map();

  /** @type {Map<string, { hostPeerId: string, config: { isSupervised: boolean, mandatoryCamera: boolean, employeeFocusView: boolean } }>} */
  const roomMeta = new Map();

  function log(...args) {
    if (enableLogging) {
      console.log(...args);
    }
  }

  function warn(...args) {
    if (enableLogging) {
      console.warn(...args);
    }
  }

  function relayToPeer(roomId, targetPeerId, type, payload) {
    if (!roomId || typeof targetPeerId !== 'string' || targetPeerId.length > 64) return;
    const roomPeers = rooms.get(roomId);
    if (!roomPeers) return;
    const targetPeer = roomPeers.get(targetPeerId);
    if (targetPeer) {
      sendJson(targetPeer.ws, { type, payload });
    }
  }

  function broadcastToRoom(roomId, senderPeerId, type, payload, includeSender = false) {
    if (!roomId) return;
    const roomPeers = rooms.get(roomId);
    if (!roomPeers) return;
    roomPeers.forEach((peerData, otherPeerId) => {
      if (includeSender || otherPeerId !== senderPeerId) {
        sendJson(peerData.ws, { type, payload });
      }
    });
  }

  function handleUserLeave(peerId, roomId) {
    if (!roomId || !rooms.has(roomId)) return;

    const roomPeers = rooms.get(roomId);
    if (!roomPeers.has(peerId)) return;

    const peerData = roomPeers.get(peerId);
    roomPeers.delete(peerId);
    log(`[Signaling] Peer ${peerId} (${peerData.userName}) left room ${roomId}. (Remaining: ${roomPeers.size})`);

    broadcastToRoom(roomId, peerId, 'PEER_LEFT', { peerId }, false);

    if (roomPeers.size === 0) {
      rooms.delete(roomId);
      roomMeta.delete(roomId);
      log(`[Signaling] Room ${roomId} deleted as it is now empty.`);
      return;
    }

    // عند مغادرة المشرف وبقاء مشاركين: نرقّي أقدم مشارك متبقٍ ونعطّل الإشراف تلقائياً حمايةً للخصوصية
    const meta = roomMeta.get(roomId);
    if (meta && meta.hostPeerId === peerId) {
      const [nextHostId, nextHostData] = roomPeers.entries().next().value;
      nextHostData.isHost = true;
      meta.hostPeerId = nextHostId;
      meta.config = sanitizeRoomConfig({ isSupervised: false });

      broadcastToRoom(
        roomId,
        peerId,
        'ROOM_CONFIG_UPDATED',
        {
          roomConfig: meta.config,
          hostPeerId: meta.hostPeerId,
          hostChanged: true,
        },
        true
      );
      log(`[Signaling] Host left room ${roomId}; promoted ${nextHostId} and reset supervision mode.`);
    }
  }

  const server = http.createServer((req, res) => {
    const requestOrigin = req.headers.origin;
    if (allowedOrigins.length > 0) {
      if (requestOrigin && allowedOrigins.includes(requestOrigin)) {
        res.setHeader('Access-Control-Allow-Origin', requestOrigin);
        res.setHeader('Vary', 'Origin');
      }
    } else {
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (req.url === '/health' || req.url === '/') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          status: 'online',
          service: 'WebRTC Custom Signaling Server',
          activeRooms: rooms.size,
          uptime: process.uptime(),
          timestamp: new Date().toISOString(),
        })
      );
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
  });

  server.requestTimeout = 10000;
  server.headersTimeout = 10000;

  const wss = new WebSocketServer({
    server,
    maxPayload,
    verifyClient:
      allowedOrigins.length > 0
        ? (info, callback) => {
            const origin = info.origin || info.req.headers.origin;
            if (!origin || !allowedOrigins.includes(origin)) {
              callback(false, 403, 'Origin not allowed');
              return;
            }
            callback(true);
          }
        : undefined,
  });

  wss.on('error', () => {});

  let heartbeatTimer = null;
  if (enableHeartbeat) {
    heartbeatTimer = setInterval(() => {
      wss.clients.forEach((client) => {
        if (client.isAlive === false) {
          client.terminate();
          return;
        }
        client.isAlive = false;
        client.ping();
      });
    }, HEARTBEAT_INTERVAL_MS);
    heartbeatTimer.unref?.();
  }

  wss.on('connection', (ws) => {
    const peerId = generatePeerId();
    const rateLimiter = createSocketRateLimiter(
      rateLimitConfig.windowMs,
      rateLimitConfig.maxMessages,
      rateLimitConfig.disconnectThreshold
    );

    let currentRoomId = null;
    let currentUserName = 'Guest';

    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('message', (rawMessage) => {
      const rateDecision = rateLimiter.consume();
      if (rateDecision === 'disconnect') {
        ws.close(1008, 'Rate limit exceeded');
        return;
      }
      if (rateDecision === 'warn') {
        sendJson(ws, { type: 'ERROR', message: 'تم تجاوز الحد المسموح للرسائل مؤقتاً.' });
        return;
      }
      if (rateDecision === 'drop') {
        return;
      }

      const parsed = parseClientMessage(rawMessage);
      if (!parsed.ok) {
        sendJson(ws, { type: 'ERROR', message: parsed.error });
        return;
      }

      const { type, payload } = parsed;

      try {
        switch (type) {
          case 'JOIN_ROOM': {
            if (!isValidRoomId(payload.roomId)) {
              sendJson(ws, { type: 'ERROR', message: 'معرّف الغرفة غير صالح.' });
              return;
            }

            const roomId = payload.roomId.trim();
            if (currentRoomId && currentRoomId !== roomId) {
              handleUserLeave(peerId, currentRoomId);
              currentRoomId = null;
            }
            if (currentRoomId === roomId) {
              return;
            }

            currentUserName = sanitizeUserName(payload.userName);

            if (!rooms.has(roomId)) {
              rooms.set(roomId, new Map());
            }

            const roomPeers = rooms.get(roomId);
            if (roomPeers.size >= maxPeersPerRoom) {
              if (roomPeers.size === 0) rooms.delete(roomId);
              sendJson(ws, {
                type: 'ROOM_FULL',
                payload: {
                  message: `الغرفة ممتلئة بالحد الأقصى (${maxPeersPerRoom} مشتركين) للحفاظ على كفاءة P2P Mesh.`,
                },
              });
              return;
            }

            currentRoomId = roomId;

            if (!roomMeta.has(roomId)) {
              roomMeta.set(roomId, {
                hostPeerId: peerId,
                config: sanitizeRoomConfig(payload.roomConfig),
              });
            }

            const meta = roomMeta.get(roomId);
            const isHost = meta.hostPeerId === peerId;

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

            roomPeers.set(peerId, {
              ws,
              userName: currentUserName,
              isAudioMuted: false,
              isVideoOff: false,
              isScreenSharing: false,
              isHost,
            });

            sendJson(ws, {
              type: 'ROOM_JOINED',
              payload: {
                peerId,
                roomId,
                isHost,
                hostPeerId: meta.hostPeerId,
                roomConfig: meta.config,
                existingPeers,
              },
            });

            broadcastToRoom(
              roomId,
              peerId,
              'PEER_JOINED',
              {
                peerId,
                userName: currentUserName,
                isHost,
              },
              false
            );

            log(
              `[Signaling] Peer ${peerId} (${currentUserName}) joined room ${roomId} as ${isHost ? 'HOST' : 'PARTICIPANT'}. (Total: ${roomPeers.size})`
            );
            break;
          }

          case 'OFFER':
          case 'ANSWER': {
            if (!currentRoomId || !isPlainObject(payload.sdp)) return;
            relayToPeer(currentRoomId, payload.targetPeerId, type, {
              fromPeerId: peerId,
              sdp: payload.sdp,
            });
            break;
          }

          case 'ICE_CANDIDATE': {
            if (!currentRoomId || !isPlainObject(payload.candidate)) return;
            relayToPeer(currentRoomId, payload.targetPeerId, 'ICE_CANDIDATE', {
              fromPeerId: peerId,
              candidate: payload.candidate,
            });
            break;
          }

          case 'MEDIA_STATE': {
            if (!currentRoomId || !rooms.has(currentRoomId)) return;
            const roomPeers = rooms.get(currentRoomId);
            const meta = roomMeta.get(currentRoomId);
            const myData = roomPeers.get(peerId);
            if (!myData) return;

            if (typeof payload.isAudioMuted === 'boolean') myData.isAudioMuted = payload.isAudioMuted;
            if (!myData.isHost && meta?.config?.mandatoryCamera) {
              myData.isVideoOff = false;
            } else if (typeof payload.isVideoOff === 'boolean') {
              myData.isVideoOff = payload.isVideoOff;
            }
            if (typeof payload.isScreenSharing === 'boolean') {
              myData.isScreenSharing = payload.isScreenSharing;
            }

            broadcastToRoom(
              currentRoomId,
              peerId,
              'PEER_MEDIA_STATE',
              {
                peerId,
                isAudioMuted: myData.isAudioMuted,
                isVideoOff: myData.isVideoOff,
                isScreenSharing: myData.isScreenSharing,
              },
              false
            );
            break;
          }

          case 'UPDATE_ROOM_CONFIG': {
            if (!currentRoomId || !rooms.has(currentRoomId) || !roomMeta.has(currentRoomId)) return;
            const meta = roomMeta.get(currentRoomId);

            if (meta.hostPeerId !== peerId) {
              sendJson(ws, {
                type: 'ERROR',
                message: 'غير مصرح: فقط مشرف الغرفة يمكنه تعديل سياسات الإشراف.',
              });
              return;
            }

            meta.config = sanitizeRoomConfig(payload.roomConfig);
            const roomPeers = rooms.get(currentRoomId);

            if (meta.config.mandatoryCamera) {
              roomPeers.forEach((peerData, pId) => {
                if (pId !== meta.hostPeerId && peerData.isVideoOff) {
                  peerData.isVideoOff = false;
                }
              });
            }

            broadcastToRoom(
              currentRoomId,
              peerId,
              'ROOM_CONFIG_UPDATED',
              {
                roomConfig: meta.config,
                hostPeerId: meta.hostPeerId,
              },
              true
            );

            log(`[Signaling] Room ${currentRoomId} config updated by Host ${peerId}:`, meta.config);
            break;
          }

          case 'CHAT_MESSAGE': {
            if (!currentRoomId || typeof payload.message !== 'string') return;
            const trimmed = stripControlChars(payload.message).trim();
            if (!trimmed || trimmed.length > MAX_CHAT_MESSAGE_LENGTH) return;

            broadcastToRoom(
              currentRoomId,
              peerId,
              'CHAT_MESSAGE',
              {
                fromPeerId: peerId,
                message: trimmed,
              },
              false
            );
            break;
          }

          case 'WHITEBOARD_DRAW': {
            if (!currentRoomId || typeof payload.type !== 'string') return;
            broadcastToRoom(
              currentRoomId,
              peerId,
              'WHITEBOARD_DRAW',
              {
                fromPeerId: peerId,
                action: payload,
              },
              false
            );
            break;
          }

          case 'WHITEBOARD_CLEAR': {
            if (!currentRoomId) return;
            broadcastToRoom(
              currentRoomId,
              peerId,
              'WHITEBOARD_CLEAR',
              {
                fromPeerId: peerId,
              },
              false
            );
            break;
          }

          case 'WHITEBOARD_CURSOR': {
            if (!currentRoomId || !Number.isFinite(payload.x) || !Number.isFinite(payload.y)) return;
            broadcastToRoom(
              currentRoomId,
              peerId,
              'WHITEBOARD_CURSOR',
              {
                fromPeerId: peerId,
                cursor: payload,
              },
              false
            );
            break;
          }

          case 'WHITEBOARD_SYNC_REQUEST': {
            if (!currentRoomId || !rooms.has(currentRoomId)) return;
            const roomPeers = rooms.get(currentRoomId);
            for (const [otherPeerId, peerData] of roomPeers.entries()) {
              if (otherPeerId !== peerId) {
                sendJson(peerData.ws, {
                  type: 'WHITEBOARD_SYNC_REQUEST',
                  payload: {
                    requesterPeerId: peerId,
                  },
                });
                break;
              }
            }
            break;
          }

          case 'WHITEBOARD_SYNC_RESPONSE': {
            if (
              !currentRoomId ||
              !Array.isArray(payload.history) ||
              payload.history.length > MAX_SYNC_HISTORY_ITEMS
            ) {
              return;
            }
            relayToPeer(currentRoomId, payload.targetPeerId, 'WHITEBOARD_SYNC_RESPONSE', {
              fromPeerId: peerId,
              history: payload.history,
            });
            break;
          }

          case 'LEAVE_ROOM': {
            handleUserLeave(peerId, currentRoomId);
            currentRoomId = null;
            break;
          }

          default:
            warn(`[Signaling] نوع رسالة غير معروف: ${type}`);
        }
      } catch (err) {
        warn(`[Signaling] تعذر معالجة الرسالة (${type}) من ${peerId}:`, err?.message || err);
        sendJson(ws, { type: 'ERROR', message: 'حدث خطأ أثناء معالجة الطلب.' });
      }
    });

    ws.on('close', () => {
      if (currentRoomId) {
        handleUserLeave(peerId, currentRoomId);
        currentRoomId = null;
      }
    });

    ws.on('error', (err) => {
      if (enableLogging) {
        console.error(`[Signaling Error] Peer ${peerId}:`, err.message);
      }
    });
  });

  function close() {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
    wss.clients.forEach((client) => client.terminate());
    return new Promise((resolve) => {
      wss.close(() => {
        server.close(() => resolve());
      });
    });
  }

  return {
    server,
    wss,
    rooms,
    roomMeta,
    port,
    close,
  };
}

function tryReclaimLocalPort(port) {
  if (process.platform === 'win32') {
    const output = execSync(`netstat -ano | findstr :${port}`, { encoding: 'utf8' });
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
    execSync(`fuser -k ${port}/tcp`, { stdio: 'ignore' });
  }
}

function startCliServer() {
  const instance = createSignalingServer({ port: DEFAULT_PORT });
  let hasRetriedListen = false;

  const listen = () => {
    instance.server.listen(DEFAULT_PORT, () => {
      console.log('=======================================================');
      console.log('🚀 WebRTC Custom Signaling Server is running!');
      console.log(`📡 WebSocket URL: ws://localhost:${DEFAULT_PORT}`);
      console.log(`🩺 Health check:  http://localhost:${DEFAULT_PORT}/health`);
      console.log('=======================================================');
    });
  };

  instance.server.on('error', (err) => {
    const isDev = process.env.NODE_ENV !== 'production';
    if (err.code === 'EADDRINUSE' && isDev && !hasRetriedListen) {
      hasRetriedListen = true;
      try {
        tryReclaimLocalPort(DEFAULT_PORT);
        console.log(`🔄 تم إيقاف النسخة السابقة على المنفذ ${DEFAULT_PORT}، جاري تشغيل السيرفر الجديد...`);
        setTimeout(listen, 350);
        return;
      } catch {
        console.log('=======================================================');
        console.log(`ℹ️ سيرفر الإشارات يعمل بالفعل في الخلفية على المنفذ ${DEFAULT_PORT}!`);
        console.log(`📡 WebSocket URL: ws://localhost:${DEFAULT_PORT}`);
        console.log('=======================================================');
        process.exit(0);
      }
    }

    console.error('[Signaling Server Error]:', err.message || err);
    process.exit(1);
  });

  listen();
}

const isMainModule =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMainModule) {
  startCliServer();
}
