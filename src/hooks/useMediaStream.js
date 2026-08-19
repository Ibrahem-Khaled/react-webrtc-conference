/**
 * =========================================================================
 *  هوك إدارة الوسائط المحلية (useMediaStream Hook)
 * =========================================================================
 *  
 *  هذا الهوك مسؤول عن:
 *  1. طلب الإذن والتقاط كاميرا ومايكروفون المستخدم عبر navigator.mediaDevices.getUserMedia
 *  2. التحكم في كتم الصوت (Mute Audio) وإغلاق الكاميرا (Disable Video) عبر خاصية track.enabled
 *  3. مشاركة الشاشة (Screen Sharing) مع إنشاء MediaStream جديد ليظهر فوراً في واجهة المستخدم
 *  4. استبدال مسارات الفيديو (Track Replacement) لجميع المشتركين
 *  5. قياس مستوى الصوت بشكل مخفف (Throttled) لتفادي أي لاج أو استهلاك للمعالج
 * =========================================================================
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { DEFAULT_MEDIA_CONSTRAINTS } from '../constants/webrtcConfig';

export function useMediaStream() {
  const [localStream, setLocalStream] = useState(null);
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [devices, setDevices] = useState({ audioInputs: [], videoInputs: [] });
  const [selectedAudioDevice, setSelectedAudioDevice] = useState('');
  const [selectedVideoDevice, setSelectedVideoDevice] = useState('');
  const [mediaError, setMediaError] = useState(null);
  const [audioLevel, setAudioLevel] = useState(0);

  // مراجع لحفظ المسارات الأصلية للكاميرا والأوديو
  const cameraVideoTrackRef = useRef(null);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const intervalRef = useRef(null);
  const localStreamRef = useRef(null);

  // تحديث المرجع المباشر للـ stream
  useEffect(() => {
    localStreamRef.current = localStream;
  }, [localStream]);

  /**
   * 1. استكشاف الأجهزة المتوفرة في جهاز المستخدم
   */
  const refreshDevices = useCallback(async () => {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
      const deviceList = await navigator.mediaDevices.enumerateDevices();

      const audioInputs = deviceList.filter((d) => d.kind === 'audioinput');
      const videoInputs = deviceList.filter((d) => d.kind === 'videoinput');

      setDevices({ audioInputs, videoInputs });
    } catch (err) {
      console.warn('[Media] تعذر جلب قائمة الأجهزة:', err);
    }
  }, []);

  /**
   * 2. تشغيل محلل الصوت (Audio Analyser) بمعدل مخفف (10 FPS) لتفادي أي لاج
   */
  const setupAudioAnalyser = useCallback((stream) => {
    try {
      if (intervalRef.current) clearInterval(intervalRef.current);

      const audioTrack = stream.getAudioTracks()[0];
      if (!audioTrack) return;

      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close().catch(() => {});
      }

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      const audioContext = new AudioCtx();
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 32;
      analyser.smoothingTimeConstant = 0.5;

      const source = audioContext.createMediaStreamSource(stream);
      source.connect(analyser);

      audioContextRef.current = audioContext;
      analyserRef.current = analyser;

      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      // فحص مستوى الصوت كل 100ms (10 مرات في الثانية) فقط بدلاً من 60FPS
      // هذا يقضي تماماً على اللاج واستهلاك المعالج
      intervalRef.current = setInterval(() => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(dataArray);

        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        const average = sum / dataArray.length;
        const level = Math.min(100, Math.round((average / 128) * 100));
        setAudioLevel((prev) => (Math.abs(prev - level) > 5 ? level : prev));
      }, 100);
    } catch (err) {
      console.warn('[Audio Analyser] تعذر تفعيل قياس الصوت:', err);
    }
  }, []);

  /**
   * 3. تشغيل الكاميرا والمايكروفون الأوليين (Initialize Media)
   */
  const startMedia = useCallback(async (customAudioId, customVideoId) => {
    try {
      setMediaError(null);

      // إيقاف أي بث سابق
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => track.stop());
      }

      const constraints = {
        audio: customAudioId
          ? { ...DEFAULT_MEDIA_CONSTRAINTS.audio, deviceId: { exact: customAudioId } }
          : DEFAULT_MEDIA_CONSTRAINTS.audio,
        video: customVideoId
          ? { ...DEFAULT_MEDIA_CONSTRAINTS.video, deviceId: { exact: customVideoId } }
          : DEFAULT_MEDIA_CONSTRAINTS.video,
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      setLocalStream(stream);

      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        cameraVideoTrackRef.current = videoTrack;
      }

      setupAudioAnalyser(stream);
      await refreshDevices();

      return stream;
    } catch (err) {
      console.error('[Media] خطأ أثناء فتح الكاميرا/المايكروفون:', err);
      let errorMsg = 'تعذر الوصول إلى الكاميرا أو الميكروفون.';
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        errorMsg = 'تم رفض الإذن للوصول للكاميرا/الميكروفون من المتصفح.';
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        errorMsg = 'لم يتم العثور على كاميرا أو ميكروفون متصل بالجهاز.';
      }
      setMediaError(errorMsg);
      throw err;
    }
  }, [refreshDevices, setupAudioAnalyser]);

  /**
   * 4. كتم / تشغيل المايكروفون (Toggle Audio)
   */
  const toggleAudio = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length > 0) {
      const willMute = !isAudioMuted;
      audioTracks.forEach((track) => {
        track.enabled = !willMute;
      });
      setIsAudioMuted(willMute);
      return willMute;
    }
    return isAudioMuted;
  }, [isAudioMuted]);

  /**
   * 5. إيقاف / تشغيل الكاميرا (Toggle Video)
   */
  const toggleVideo = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const videoTracks = stream.getVideoTracks();
    if (videoTracks.length > 0) {
      const willTurnOff = !isVideoOff;
      videoTracks.forEach((track) => {
        track.enabled = !willTurnOff;
      });
      setIsVideoOff(willTurnOff);
      return willTurnOff;
    }
    return isVideoOff;
  }, [isVideoOff]);

  /**
   * 6. تفعيل / إيقاف مشاركة الشاشة (Screen Sharing)
   * ننشئ MediaStream جديد تماماً ليتعرف React وعنصر الـ <video> فوراً على التغيير محلياً ولدى الجميع
   */
  const toggleScreenShare = useCallback(async (onTrackReplacedCallback) => {
    const stream = localStreamRef.current;
    if (!stream) return;

    const audioTracks = stream.getAudioTracks();

    if (isScreenSharing) {
      // إيقاف مشاركة الشاشة والعودة إلى الكاميرا
      try {
        let camTrack = cameraVideoTrackRef.current;
        if (!camTrack || camTrack.readyState !== 'live') {
          const newCamStream = await navigator.mediaDevices.getUserMedia({
            video: DEFAULT_MEDIA_CONSTRAINTS.video,
          });
          camTrack = newCamStream.getVideoTracks()[0];
          cameraVideoTrackRef.current = camTrack;
        }

        // إيقاف مسار الشاشة
        const currentVideo = stream.getVideoTracks()[0];
        if (currentVideo) currentVideo.stop();

        // إنشاء كائن MediaStream جديد تماماً لتحديث الـ React State
        const newLocalStream = new MediaStream([camTrack, ...audioTracks]);
        setLocalStream(newLocalStream);
        setIsScreenSharing(false);

        // إشعار WebRTC لاستبدال المسار لدى جميع المتصلين
        if (onTrackReplacedCallback) {
          onTrackReplacedCallback(camTrack);
        }
      } catch (err) {
        console.error('[ScreenShare] خطأ أثناء استعادة الكاميرا:', err);
      }
    } else {
      // بدء مشاركة الشاشة
      try {
        const screenStream = await navigator.mediaDevices.getDisplayMedia({
          video: {
            cursor: 'always',
            displaySurface: 'monitor',
          },
          audio: false,
        });

        const screenTrack = screenStream.getVideoTracks()[0];

        // عند الضغط على زر المتصفح المدمج "Stop sharing"
        screenTrack.onended = () => {
          toggleScreenShare(onTrackReplacedCallback);
        };

        // إنشاء كائن MediaStream جديد فوراً يحتوي على مسار الشاشة ومسار الصوت
        const newLocalStream = new MediaStream([screenTrack, ...audioTracks]);
        setLocalStream(newLocalStream);
        setIsScreenSharing(true);

        // إشعار WebRTC لاستبدال المسار لدى جميع المتصلين
        if (onTrackReplacedCallback) {
          onTrackReplacedCallback(screenTrack);
        }
      } catch (err) {
        if (err.name !== 'NotAllowedError') {
          console.error('[ScreenShare] خطأ أثناء طلب مشاركة الشاشة:', err);
        }
      }
    }
  }, [isScreenSharing]);

  /**
   * 7. تبديل جهاز الإدخال (كاميرا أو مايك مختلف)
   */
  const switchDevice = useCallback(async (kind, deviceId, onTrackReplacedCallback) => {
    const stream = localStreamRef.current;
    try {
      if (kind === 'audioinput') {
        setSelectedAudioDevice(deviceId);
        const newStream = await navigator.mediaDevices.getUserMedia({
          audio: { ...DEFAULT_MEDIA_CONSTRAINTS.audio, deviceId: { exact: deviceId } },
          video: false,
        });
        const newAudioTrack = newStream.getAudioTracks()[0];

        const oldAudioTrack = stream?.getAudioTracks()[0];
        if (oldAudioTrack) oldAudioTrack.stop();

        const videoTracks = stream ? stream.getVideoTracks() : [];
        const newCombined = new MediaStream([newAudioTrack, ...videoTracks]);
        setLocalStream(newCombined);

        if (onTrackReplacedCallback) {
          onTrackReplacedCallback(newAudioTrack, 'audio');
        }
        setupAudioAnalyser(newCombined);
      } else if (kind === 'videoinput') {
        setSelectedVideoDevice(deviceId);
        const newStream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { ...DEFAULT_MEDIA_CONSTRAINTS.video, deviceId: { exact: deviceId } },
        });
        const newVideoTrack = newStream.getVideoTracks()[0];
        cameraVideoTrackRef.current = newVideoTrack;

        if (!isScreenSharing) {
          const oldVideoTrack = stream?.getVideoTracks()[0];
          if (oldVideoTrack) oldVideoTrack.stop();

          const audioTracks = stream ? stream.getAudioTracks() : [];
          const newCombined = new MediaStream([newVideoTrack, ...audioTracks]);
          setLocalStream(newCombined);

          if (onTrackReplacedCallback) {
            onTrackReplacedCallback(newVideoTrack, 'video');
          }
        }
      }
    } catch (err) {
      console.error('[Media] تعذر تبديل الجهاز:', err);
    }
  }, [isScreenSharing, setupAudioAnalyser]);

  /**
   * 8. تنظيف الموارد عند مغادرة الصفحة
   */
  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close().catch(() => {});
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  return {
    localStream,
    isAudioMuted,
    isVideoOff,
    isScreenSharing,
    devices,
    selectedAudioDevice,
    selectedVideoDevice,
    mediaError,
    audioLevel,
    startMedia,
    toggleAudio,
    toggleVideo,
    toggleScreenShare,
    switchDevice,
    refreshDevices,
  };
}
