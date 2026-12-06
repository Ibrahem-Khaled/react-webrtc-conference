/**
 * =========================================================================
 *  هوك إدارة شبكة WebRTC المتعددة الفائق (useWebRTC Multi-Peer Mesh Hook)
 * =========================================================================
 * 
 *  المميزات المعمارية:
 *  1. Transceiver Support: يضمن وجود قنوات الصوت والفيديو دائماً في الـ SDP
 *     حتى لو انضم المستخدم بدون كاميرا أو تأخر تشغيلها.
 *  2. Ref-based Dispatching: يلغي تماماً مشاكل الـ Stale Closures.
 *  3. Dynamic Track Sync: يحدث الـ senders في جميع الاتصالات فور توفر البث المحلي.
 *  4. ICE Candidate Safe Queueing: يضمن معالجة جميع المرشحين بدون أي ضياع.
 * =========================================================================
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { RTC_CONFIG, getSignalingServerUrl } from '../constants/webrtcConfig';

export const DEFAULT_ROOM_CONFIG = {
  isSupervised: false,
  mandatoryCamera: false,
  employeeFocusView: false,
};

export function useWebRTC(localStream, userName = 'Guest') {
  const [myPeerId, setMyPeerId] = useState(null);
  const [roomId, setRoomId] = useState(null);
  const [isHost, setIsHost] = useState(false);
  const [hostPeerId, setHostPeerId] = useState(null);
  const [roomConfig, setRoomConfig] = useState(DEFAULT_ROOM_CONFIG);
  const [isConnectedToSignaling, setIsConnectedToSignaling] = useState(false);
  const [signalingError, setSignalingError] = useState(null);
  const [remotePeers, setRemotePeers] = useState({});
  const [statsMap, setStatsMap] = useState({});
  const [chatMessages, setChatMessages] = useState([]);

  // مراجع ثابتة (Refs) لإدارة الاتصالات خارج الـ React Render Cycle
  const wsRef = useRef(null);
  const myPeerIdRef = useRef(null);
  const peerConnectionsRef = useRef(new Map()); // Map<peerId, RTCPeerConnection>
  const pendingIceCandidatesRef = useRef(new Map()); // Map<peerId, RTCIceCandidateInit[]>
  const remoteStreamsMapRef = useRef(new Map()); // Map<peerId, MediaStream>
  const localStreamRef = useRef(localStream);
  const statsIntervalRef = useRef(null);
  const peerNamesRef = useRef(new Map());
  const whiteboardListenersRef = useRef(new Set());

  // تحديث مرجع localStream ومزامنة المسارات مع جميع الـ PeerConnections المفتوحة
  useEffect(() => {
    localStreamRef.current = localStream;
    if (localStream) {
      peerConnectionsRef.current.forEach((pc) => {
        localStream.getTracks().forEach((track) => {
          const transceiver = pc
            .getTransceivers()
            .find(
              (t) =>
                t.sender?.track?.kind === track.kind ||
                t.receiver?.track?.kind === track.kind
            );

          if (transceiver && transceiver.sender) {
            if (transceiver.direction === 'recvonly' || transceiver.direction === 'inactive') {
              try {
                transceiver.direction = 'sendrecv';
              } catch {}
            }
            if (transceiver.sender.track !== track) {
              transceiver.sender.replaceTrack(track).catch(() => {});
            }
          } else {
            const sender = pc.getSenders().find((s) => s.track && s.track.kind === track.kind);
            if (sender) {
              if (sender.track !== track) {
                sender.replaceTrack(track).catch(() => {});
              }
            } else {
              try {
                pc.addTrack(track, localStream);
              } catch {
                // مسار مضاف بالفعل
              }
            }
          }
        });
      });
    }
  }, [localStream]);

  /**
   * إرسال رسالة إلى سيرفر الإشارات
   */
  const sendSignalingMessage = useCallback((type, payload) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type, payload }));
    }
  }, []);

  /**
   * إنشاء وتجهيز اتصال RTCPeerConnection
   */
  const createPeerConnection = useCallback((targetPeerId, isOfferer = true) => {
    // إغلاق أي اتصال قديم لنفس الـ peer إن وجد
    if (peerConnectionsRef.current.has(targetPeerId)) {
      try {
        peerConnectionsRef.current.get(targetPeerId).close();
      } catch {}
      peerConnectionsRef.current.delete(targetPeerId);
    }

    const peerName = peerNamesRef.current.get(targetPeerId) || 'Guest';
    console.log(`[WebRTC] 🛠️ إنشاء اتصال جديد مع: ${targetPeerId} (${peerName})`);

    const pc = new RTCPeerConnection(RTC_CONFIG);

    // إضافة المسارات المحلية المتاحة حالياً (يربطها المتصفح تلقائياً عند التفاوض)
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        try {
          pc.addTrack(track, localStreamRef.current);
        } catch (err) {
          console.warn(`[WebRTC] تعذر إضافة المسار ${track.kind}:`, err);
        }
      });
    }

    // عند إنشاء Offer فقط: إضافة Transceivers لضمان وجود قنوات الصوت والصورة في الـ SDP
    // (أما في حالة الـ Answerer فإن setRemoteDescription ينشئ الـ Transceivers المطابقة للـ Offer)
    if (isOfferer) {
      const hasAudioSender = pc.getSenders().some((s) => s.track && s.track.kind === 'audio');
      const hasVideoSender = pc.getSenders().some((s) => s.track && s.track.kind === 'video');

      if (!hasAudioSender) {
        try {
          pc.addTransceiver('audio', { direction: 'sendrecv' });
        } catch {}
      }
      if (!hasVideoSender) {
        try {
          pc.addTransceiver('video', { direction: 'sendrecv' });
        } catch {}
      }
    }

    // إرسال مرشحي الـ ICE فور اكتشافهم
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        sendSignalingMessage('ICE_CANDIDATE', {
          targetPeerId,
          candidate: event.candidate,
        });
      }
    };

    // استقبال مسارات الصوت والصورة من الطرف البعيد
    pc.ontrack = (event) => {
      console.log(`[WebRTC] 📺 تم استلام مسار (${event.track.kind}) من: ${targetPeerId}`);

      let stream = remoteStreamsMapRef.current.get(targetPeerId);
      if (!stream) {
        stream = new MediaStream();
        remoteStreamsMapRef.current.set(targetPeerId, stream);
      }

      // إضافة المسار إذا لم يكن موجوداً
      if (!stream.getTracks().some((t) => t.id === event.track.id)) {
        stream.addTrack(event.track);
      }

      // إنشاء نسخة MediaStream جديدة لإجبار React وعنصر الفيديو على التحديث الفوري
      const freshStream = new MediaStream(stream.getTracks());
      remoteStreamsMapRef.current.set(targetPeerId, freshStream);

      const name = peerNamesRef.current.get(targetPeerId) || 'Guest';
      setRemotePeers((prev) => ({
        ...prev,
        [targetPeerId]: {
          ...(prev[targetPeerId] || {}),
          peerId: targetPeerId,
          userName: name,
          stream: freshStream,
        },
      }));
    };

    // مراقبة حالة اتصال ICE
    pc.oniceconnectionstatechange = () => {
      console.log(`[WebRTC] حالة ICE مع ${targetPeerId}: ${pc.iceConnectionState}`);
      if (pc.iceConnectionState === 'failed') {
        console.warn(`[WebRTC] ⚠️ محاولة إعادة تشغيل ICE مع ${targetPeerId}...`);
        try {
          pc.restartIce();
        } catch {}
      }
    };

    peerConnectionsRef.current.set(targetPeerId, pc);
    return pc;
  }, [sendSignalingMessage]);

  /**
   * تفريغ الـ ICE Candidates المعلقة بأمان
   */
  const flushPendingCandidates = async (peerId, pc) => {
    const queue = pendingIceCandidatesRef.current.get(peerId);
    if (queue && queue.length > 0) {
      for (const c of queue) {
        try {
          await pc.addIceCandidate(c);
        } catch (err) {
          console.warn('[WebRTC] تعذر إضافة ICE candidate معلق:', err);
        }
      }
      pendingIceCandidatesRef.current.delete(peerId);
    }
  };

  /**
   * الانضمام إلى الغرفة
   */
  const joinRoom = useCallback(
    (
      targetRoomId,
      userDisplayName,
      initialRoomConfig = DEFAULT_ROOM_CONFIG,
      initialStream = null,
      initialMediaState = null
    ) => {
      if (initialStream) {
        localStreamRef.current = initialStream;
      }

      setSignalingError(null);
      const serverUrl = getSignalingServerUrl();

      if (wsRef.current) {
        wsRef.current.close();
      }

      console.log(`[Signaling] 🔌 الاتصال بسيرفر الإشارات: ${serverUrl}`);
      const ws = new WebSocket(serverUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log(`[Signaling] ✅ تم الاتصال بسيرفر الإشارات بنجاح!`);
        setIsConnectedToSignaling(true);
        setRoomId(targetRoomId);

        ws.send(
          JSON.stringify({
            type: 'JOIN_ROOM',
            payload: {
              roomId: targetRoomId,
              userName: userDisplayName || userName,
              roomConfig: initialRoomConfig,
            },
          })
        );
      };

      ws.onmessage = async (event) => {
        try {
          const { type, payload, message } = JSON.parse(event.data);

          switch (type) {
            // تأكيد الانضمام وقائمة الأعضاء وإعدادات الإشراف
            case 'ROOM_JOINED': {
              myPeerIdRef.current = payload.peerId;
              setMyPeerId(payload.peerId);
              setIsHost(Boolean(payload.isHost));
              setHostPeerId(payload.hostPeerId || null);
              if (payload.roomConfig) {
                setRoomConfig(payload.roomConfig);
              }
              console.log(
                `[Signaling] ✅ تم الانضمام. معرفي: ${payload.peerId} (${payload.isHost ? 'مشرف الغرفة' : 'مشارك'})`
              );

              if (initialMediaState) {
                sendSignalingMessage('MEDIA_STATE', initialMediaState);
              }

              const peersObj = {};
              for (const p of payload.existingPeers) {
                peerNamesRef.current.set(p.peerId, p.userName);
                peersObj[p.peerId] = {
                  peerId: p.peerId,
                  userName: p.userName,
                  isAudioMuted: p.isAudioMuted,
                  isVideoOff: p.isVideoOff,
                  isScreenSharing: p.isScreenSharing,
                  isHost: Boolean(p.isHost),
                  stream: null,
                };
              }
              setRemotePeers(peersObj);

              // إرسال Offer لجميع الأعضاء الحاليين
              for (const p of payload.existingPeers) {
                try {
                  const pc = createPeerConnection(p.peerId, true);
                  const offer = await pc.createOffer({
                    offerToReceiveAudio: true,
                    offerToReceiveVideo: true,
                  });
                  await pc.setLocalDescription(offer);
                  sendSignalingMessage('OFFER', {
                    targetPeerId: p.peerId,
                    sdp: pc.localDescription,
                  });
                  console.log(`[WebRTC] 📤 تم إرسال Offer إلى: ${p.peerId}`);
                } catch (err) {
                  console.error(`[WebRTC] خطأ إنشاء Offer لـ ${p.peerId}:`, err);
                }
              }
              break;
            }

            // انضمام عضو جديد للغرفة
            case 'PEER_JOINED': {
              console.log(`[Signaling] 👋 انضم عضو جديد: ${payload.userName} (${payload.peerId})`);
              peerNamesRef.current.set(payload.peerId, payload.userName);
              setRemotePeers((prev) => ({
                ...prev,
                [payload.peerId]: {
                  peerId: payload.peerId,
                  userName: payload.userName,
                  isAudioMuted: false,
                  isVideoOff: false,
                  isScreenSharing: false,
                  isHost: Boolean(payload.isHost),
                  stream: null,
                },
              }));
              break;
            }

            // استلام SDP Offer (يتم تنفيذه عند المشرف Host عند دخول الموظفين)
            case 'OFFER': {
              const fromId = payload.fromPeerId;
              console.log(`[WebRTC] 📥 استلام Offer من: ${fromId}`);

              const pc = createPeerConnection(fromId, false);
              await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));

              // ضمان ربط مسارات المشرف (الصوت والصورة) بالـ Transceivers وتفعيل sendrecv قبل إنشاء الـ Answer
              for (const transceiver of pc.getTransceivers()) {
                const kind = transceiver.receiver?.track?.kind || transceiver.sender?.track?.kind;
                if (kind && localStreamRef.current && !transceiver.sender?.track) {
                  const matchingTrack = localStreamRef.current
                    .getTracks()
                    .find((t) => t.kind === kind);
                  if (matchingTrack) {
                    try {
                      await transceiver.sender.replaceTrack(matchingTrack);
                    } catch {}
                  }
                }
                if (transceiver.direction === 'recvonly' || transceiver.direction === 'inactive') {
                  try {
                    transceiver.direction = 'sendrecv';
                  } catch {}
                }
              }

              await flushPendingCandidates(fromId, pc);

              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              sendSignalingMessage('ANSWER', {
                targetPeerId: fromId,
                sdp: pc.localDescription,
              });
              console.log(`[WebRTC] 📤 تم إرسال Answer إلى: ${fromId}`);
              break;
            }

          // استلام SDP Answer
          case 'ANSWER': {
            const fromId = payload.fromPeerId;
            console.log(`[WebRTC] 📥 استلام Answer من: ${fromId}`);
            const pc = peerConnectionsRef.current.get(fromId);
            if (pc) {
              await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
              await flushPendingCandidates(fromId, pc);
            }
            break;
          }

          // استلام ICE Candidate
          case 'ICE_CANDIDATE': {
            const fromId = payload.fromPeerId;
            const pc = peerConnectionsRef.current.get(fromId);
            if (payload.candidate) {
              if (pc && pc.remoteDescription && pc.remoteDescription.type) {
                try {
                  await pc.addIceCandidate(payload.candidate);
                } catch (err) {
                  console.warn('[ICE] خطأ إضافة candidate:', err);
                }
              } else {
                if (!pendingIceCandidatesRef.current.has(fromId)) {
                  pendingIceCandidatesRef.current.set(fromId, []);
                }
                pendingIceCandidatesRef.current.get(fromId).push(payload.candidate);
              }
            }
            break;
          }

          // تحديث حالة المايك والكاميرا والشاشة
          case 'PEER_MEDIA_STATE': {
            setRemotePeers((prev) => {
              if (!prev[payload.peerId]) return prev;
              return {
                ...prev,
                [payload.peerId]: {
                  ...prev[payload.peerId],
                  isAudioMuted: payload.isAudioMuted,
                  isVideoOff: payload.isVideoOff,
                  isScreenSharing: payload.isScreenSharing,
                },
              };
            });
            break;
          }

          // تحديث إعدادات الإشراف في الغرفة أو نقل صلاحية المشرف عند مغادرته
          case 'ROOM_CONFIG_UPDATED': {
            const nextHostPeerId = payload?.hostPeerId;
            if (nextHostPeerId) {
              setHostPeerId(nextHostPeerId);
              setIsHost(nextHostPeerId === myPeerIdRef.current);
            }
            if (payload?.roomConfig) {
              setRoomConfig(payload.roomConfig);
            }
            setRemotePeers((prev) => {
              const next = { ...prev };
              let changed = false;
              Object.keys(next).forEach((pId) => {
                const currentPeer = next[pId];
                if (!currentPeer) return;
                const nextIsHost = nextHostPeerId ? pId === nextHostPeerId : currentPeer.isHost;
                const nextIsVideoOff =
                  payload?.roomConfig?.mandatoryCamera && pId !== nextHostPeerId
                    ? false
                    : currentPeer.isVideoOff;
                if (currentPeer.isHost !== nextIsHost || currentPeer.isVideoOff !== nextIsVideoOff) {
                  next[pId] = { ...currentPeer, isHost: nextIsHost, isVideoOff: nextIsVideoOff };
                  changed = true;
                }
              });
              return changed ? next : prev;
            });
            break;
          }

          // رسائل الدردشة الكتابية
          case 'CHAT_MESSAGE': {
            setChatMessages((prev) => [...prev, {
              id: Date.now() + Math.random(),
              fromPeerId: payload.fromPeerId,
              userName: peerNamesRef.current.get(payload.fromPeerId) || 'Guest',
              message: payload.message,
              timestamp: new Date(),
              isLocal: false,
            }]);
            break;
          }

          // أحداث السبورة الذكية التفاعلية (Whiteboard Events)
          case 'WHITEBOARD_DRAW':
          case 'WHITEBOARD_CLEAR':
          case 'WHITEBOARD_CURSOR':
          case 'WHITEBOARD_SYNC_REQUEST':
          case 'WHITEBOARD_SYNC_RESPONSE': {
            whiteboardListenersRef.current.forEach((listener) => {
              try {
                listener({ type, payload });
              } catch (err) {
                console.error('[WebRTC] Whiteboard listener error:', err);
              }
            });
            break;
          }

          // مغادرة أحد الأعضاء
          case 'PEER_LEFT': {
            console.log(`[Signaling] 👋 غادر العضو: ${payload.peerId}`);
            if (peerConnectionsRef.current.has(payload.peerId)) {
              peerConnectionsRef.current.get(payload.peerId).close();
              peerConnectionsRef.current.delete(payload.peerId);
            }
            remoteStreamsMapRef.current.delete(payload.peerId);
            peerNamesRef.current.delete(payload.peerId);
            setRemotePeers((prev) => {
              const updated = { ...prev };
              delete updated[payload.peerId];
              return updated;
            });
            break;
          }

          case 'ROOM_FULL': {
            setSignalingError(payload.message);
            ws.close();
            break;
          }

          case 'ERROR': {
            if (message || payload?.message) {
              setSignalingError(message || payload.message);
            }
            break;
          }

          default:
            break;
        }
      } catch (err) {
        console.error('[Signaling Message Error]:', err);
      }
    };

    ws.onerror = () => {
      setSignalingError('تعذر الاتصال بسيرفر الإشارات. تأكد من تشغيل السيرفر.');
    };

    ws.onclose = () => {
      console.log('[Signaling] انقطع الاتصال بسيرفر الإشارات.');
      setIsConnectedToSignaling(false);
    };
  }, [userName, createPeerConnection, sendSignalingMessage]);

  /**
   * استبدال المسار في جميع اتصالات المشتركين (Screen Sharing / Switch Device)
   */
  const replaceTrackInAllPeers = useCallback((newTrack, kind = 'video') => {
    peerConnectionsRef.current.forEach((pc, peerId) => {
      const transceiver = pc
        .getTransceivers()
        .find(
          (t) =>
            t.sender?.track?.kind === kind ||
            t.receiver?.track?.kind === kind
        );
      const sender =
        transceiver?.sender ||
        pc.getSenders().find((s) => (s.track && s.track.kind === kind) || (!s.track && kind === 'video'));

      if (sender) {
        sender.replaceTrack(newTrack).catch((err) => {
          console.error(`[WebRTC] فشل استبدال المسار للمتصل ${peerId}:`, err);
        });
      } else if (localStreamRef.current) {
        try {
          pc.addTrack(newTrack, localStreamRef.current);
        } catch {}
      }
    });
  }, []);

  /**
   * بث حالة الوسائط لجميع المشتركين
   */
  const broadcastMediaState = useCallback((isAudioMuted, isVideoOff, isScreenSharing) => {
    sendSignalingMessage('MEDIA_STATE', { isAudioMuted, isVideoOff, isScreenSharing });
  }, [sendSignalingMessage]);

  /**
   * تحديث إعدادات الإشراف الخاصة بالغرفة (للمشرف Host فقط)
   */
  const updateRoomConfig = useCallback((nextConfig) => {
    setRoomConfig(nextConfig);
    sendSignalingMessage('UPDATE_ROOM_CONFIG', { roomConfig: nextConfig });
  }, [sendSignalingMessage]);

  /**
   * إرسال رسالة دردشة
   */
  const sendChatMessage = useCallback((message) => {
    if (!message.trim()) return;
    sendSignalingMessage('CHAT_MESSAGE', { message: message.trim() });
    setChatMessages((prev) => [...prev, {
      id: Date.now() + Math.random(),
      fromPeerId: 'local',
      userName: userName,
      message: message.trim(),
      timestamp: new Date(),
      isLocal: true,
    }]);
  }, [sendSignalingMessage, userName]);

  /**
   * مغادرة الغرفة
   */
  const leaveRoom = useCallback(() => {
    sendSignalingMessage('LEAVE_ROOM', {});

    peerConnectionsRef.current.forEach((pc) => pc.close());
    peerConnectionsRef.current.clear();
    pendingIceCandidatesRef.current.clear();
    remoteStreamsMapRef.current.clear();
    peerNamesRef.current.clear();

    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    setRemotePeers({});
    setStatsMap({});
    setChatMessages([]);
    setRoomId(null);
    myPeerIdRef.current = null;
    setMyPeerId(null);
    setIsHost(false);
    setHostPeerId(null);
    setRoomConfig(DEFAULT_ROOM_CONFIG);
    setIsConnectedToSignaling(false);
  }, [sendSignalingMessage]);

  /**
   * قياس جودة الاتصال دورياً
   */
  const fetchConnectionStats = useCallback(async () => {
    const newStats = {};
    for (const [peerId, pc] of peerConnectionsRef.current.entries()) {
      if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
        try {
          const report = await pc.getStats(null);
          let rtt = null;
          let packetsLost = null;
          let frameWidth = 0;
          let frameHeight = 0;
          let fps = null;

          report.forEach((r) => {
            if (
              r.type === 'candidate-pair' &&
              r.state === 'succeeded' &&
              r.nominated !== false &&
              typeof r.currentRoundTripTime === 'number'
            ) {
              rtt = Math.round(r.currentRoundTripTime * 1000);
            }
            if (r.type === 'inbound-rtp' && r.kind === 'video') {
              packetsLost = typeof r.packetsLost === 'number' ? r.packetsLost : 0;
              frameWidth = r.frameWidth || 0;
              frameHeight = r.frameHeight || 0;
              if (typeof r.framesPerSecond === 'number') {
                fps = Math.round(r.framesPerSecond);
              }
            }
          });

          newStats[peerId] = {
            rtt,
            packetsLost,
            frameWidth,
            frameHeight,
            framesPerSecond: fps,
            resolution: frameWidth && frameHeight ? `${frameWidth}x${frameHeight}` : null,
            fps,
          };
        } catch {}
      }
    }
    setStatsMap(newStats);
  }, []);

  const hasRemotePeers = Object.keys(remotePeers).length > 0;

  useEffect(() => {
    if (isConnectedToSignaling && hasRemotePeers) {
      statsIntervalRef.current = setInterval(fetchConnectionStats, 2000);
    }
    return () => {
      if (statsIntervalRef.current) clearInterval(statsIntervalRef.current);
    };
  }, [isConnectedToSignaling, hasRemotePeers, fetchConnectionStats]);

  useEffect(() => {
    return () => {
      leaveRoom();
    };
  }, [leaveRoom]);

  /**
   * تسجيل مستمع لأحداث السبورة الذكية
   */
  const registerWhiteboardListener = useCallback((listener) => {
    whiteboardListenersRef.current.add(listener);
    return () => {
      whiteboardListenersRef.current.delete(listener);
    };
  }, []);

  /**
   * إرسال حركة رسم في السبورة لجميع المشتركين
   */
  const sendWhiteboardDraw = useCallback((actionData) => {
    sendSignalingMessage('WHITEBOARD_DRAW', actionData);
  }, [sendSignalingMessage]);

  /**
   * إرسال أمر مسح السبورة
   */
  const sendWhiteboardClear = useCallback(() => {
    sendSignalingMessage('WHITEBOARD_CLEAR', {});
  }, [sendSignalingMessage]);

  /**
   * إرسال حركة مؤشر الليزر أو الفأرة التفاعلي
   */
  const sendWhiteboardCursor = useCallback((cursorData) => {
    sendSignalingMessage('WHITEBOARD_CURSOR', cursorData);
  }, [sendSignalingMessage]);

  /**
   * طلب مزامنة حالة السبورة للأعضاء الجدد
   */
  const sendWhiteboardSyncRequest = useCallback(() => {
    sendSignalingMessage('WHITEBOARD_SYNC_REQUEST', {});
  }, [sendSignalingMessage]);

  /**
   * الرد على طلب المزامنة وإرسال سجل السبورة الكامل
   */
  const sendWhiteboardSyncResponse = useCallback((targetPeerId, history) => {
    sendSignalingMessage('WHITEBOARD_SYNC_RESPONSE', { targetPeerId, history });
  }, [sendSignalingMessage]);

  return {
    myPeerId,
    roomId,
    isHost,
    hostPeerId,
    roomConfig,
    isConnectedToSignaling,
    signalingError,
    remotePeers,
    statsMap,
    chatMessages,
    joinRoom,
    leaveRoom,
    replaceTrackInAllPeers,
    broadcastMediaState,
    updateRoomConfig,
    sendChatMessage,
    registerWhiteboardListener,
    sendWhiteboardDraw,
    sendWhiteboardClear,
    sendWhiteboardCursor,
    sendWhiteboardSyncRequest,
    sendWhiteboardSyncResponse,
  };
}
