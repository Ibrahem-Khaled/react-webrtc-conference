/**
 * =========================================================================
 *  هوك إدارة الوسائط المحلية (useMediaStream Hook) - النسخة المحسنة
 * =========================================================================
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { DEFAULT_MEDIA_CONSTRAINTS } from '../constants/webrtcConfig';

export function useMediaStream() {
  const [localStream, setLocalStream] = useState(null);
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [devices, setDevices] = useState({ audioInputs: [], videoInputs: [], audioOutputs: [] });
  const [selectedAudioDevice, setSelectedAudioDevice] = useState('');
  const [selectedVideoDevice, setSelectedVideoDevice] = useState('');
  const [selectedAudioOutput, setSelectedAudioOutput] = useState('');
  const [mediaError, setMediaError] = useState(null);
  const [audioLevel, setAudioLevel] = useState(0);

  // مراجع لتفادي الـ Stale Closures وحفظ المسارات الأصلية
  const isScreenSharingRef = useRef(false);
  const cameraVideoTrackRef = useRef(null);
  const screenVideoTrackRef = useRef(null);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const intervalRef = useRef(null);
  const localStreamRef = useRef(null);
  const onTrackReplacedCallbackRef = useRef(null);

  // مزامنة المراجع مع الحالة
  useEffect(() => {
    localStreamRef.current = localStream;
  }, [localStream]);

  useEffect(() => {
    isScreenSharingRef.current = isScreenSharing;
  }, [isScreenSharing]);

  /**
   * 1. استكشاف الأجهزة المتوفرة
   */
  const refreshDevices = useCallback(async () => {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
      const deviceList = await navigator.mediaDevices.enumerateDevices();

      const audioInputs = deviceList.filter((d) => d.kind === 'audioinput');
      const videoInputs = deviceList.filter((d) => d.kind === 'videoinput');
      const audioOutputs = deviceList.filter((d) => d.kind === 'audiooutput');

      setDevices({ audioInputs, videoInputs, audioOutputs });
    } catch (err) {
      console.warn('[Media] تعذر جلب قائمة الأجهزة:', err);
    }
  }, []);

  /**
   * 2. تشغيل محلل الصوت (Audio Analyser)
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
   * 3. تشغيل الكاميرا والمايكروفون الأوليين
   */
  const startMedia = useCallback(async (customAudioId, customVideoId) => {
    try {
      setMediaError(null);

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => track.stop());
      }

      const audioConstraints = customAudioId
        ? { ...DEFAULT_MEDIA_CONSTRAINTS.audio, deviceId: { exact: customAudioId } }
        : DEFAULT_MEDIA_CONSTRAINTS.audio;

      const videoConstraints = customVideoId
        ? { ...DEFAULT_MEDIA_CONSTRAINTS.video, deviceId: { exact: customVideoId } }
        : DEFAULT_MEDIA_CONSTRAINTS.video;

      let stream = null;

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: audioConstraints,
          video: videoConstraints,
        });
      } catch (initialErr) {
        console.warn('[Media] تعذر فتح الكاميرا والمايك معاً، جاري المحاولة بالمايكروفون فقط:', initialErr);
        try {
          // في حال كانت الكاميرا مشغولة في متصفح آخر أو غير متوفرة، نضمن تشغيل المايكروفون فوراً
          stream = await navigator.mediaDevices.getUserMedia({
            audio: audioConstraints,
            video: false,
          });
          setIsVideoOff(true);
        } catch {
          // محاولة أخيرة للكاميرا فقط إن لم يتوفر مايكروفون
          stream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: videoConstraints,
          });
          setIsAudioMuted(true);
        }
      }

      localStreamRef.current = stream;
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
   * 4. كتم / تشغيل المايكروفون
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
   * 5. إيقاف / تشغيل الكاميرا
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
   * 5.ب. فرض تشغيل الكاميرا تلقائياً (عند تفعيل سياسة إلزامية الكاميرا في وضع الإشراف)
   */
  const forceEnableVideo = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return false;
    const videoTracks = stream.getVideoTracks();
    if (videoTracks.length > 0) {
      videoTracks.forEach((track) => {
        track.enabled = true;
      });
      setIsVideoOff(false);
      return true;
    }
    return false;
  }, []);

  /**
   * 6. تفعيل / إيقاف مشاركة الشاشة (Screen Sharing)
   */
  const stopScreenShareInternal = useCallback(async (onTrackReplacedCallback) => {
    try {
      const stream = localStreamRef.current;
      const audioTracks = stream ? stream.getAudioTracks() : [];

      // إيقاف مسار الشاشة
      if (screenVideoTrackRef.current) {
        screenVideoTrackRef.current.stop();
        screenVideoTrackRef.current = null;
      }

      // استعادة مسار الكاميرا الأصلي
      let camTrack = cameraVideoTrackRef.current;
      if (!camTrack || camTrack.readyState !== 'live') {
        try {
          const newCamStream = await navigator.mediaDevices.getUserMedia({
            video: DEFAULT_MEDIA_CONSTRAINTS.video,
          });
          camTrack = newCamStream.getVideoTracks()[0];
          cameraVideoTrackRef.current = camTrack;
        } catch (camErr) {
          console.warn('[ScreenShare] تعذر فتح كاميرا بديلة:', camErr);
        }
      }

      const newTracks = [];
      if (camTrack && camTrack.readyState === 'live') {
        newTracks.push(camTrack);
      }
      newTracks.push(...audioTracks);

      const newLocalStream = new MediaStream(newTracks);
      setLocalStream(newLocalStream);
      setIsScreenSharing(false);
      isScreenSharingRef.current = false;

      if (onTrackReplacedCallback && camTrack) {
        onTrackReplacedCallback(camTrack, 'video');
      }

      return false;
    } catch (err) {
      console.error('[ScreenShare] خطأ أثناء إيقاف مشاركة الشاشة:', err);
      setIsScreenSharing(false);
      isScreenSharingRef.current = false;
      return false;
    }
  }, []);

  const toggleScreenShare = useCallback(async (onTrackReplacedCallback) => {
    onTrackReplacedCallbackRef.current = onTrackReplacedCallback;

    if (isScreenSharingRef.current) {
      return await stopScreenShareInternal(onTrackReplacedCallback);
    }

    try {
      // طلب مشاركة الشاشة بتوافقية تامة مع جميع المتصفحات
      const screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });

      const screenTrack = screenStream.getVideoTracks()[0];
      if (!screenTrack) {
        throw new Error('لم يتم التقاط مسار فيديو للشاشة.');
      }

      screenVideoTrackRef.current = screenTrack;

      // عند إيقاف المشاركة من واجهة المتصفح المدمجة
      screenTrack.onended = () => {
        stopScreenShareInternal(onTrackReplacedCallbackRef.current);
      };

      const stream = localStreamRef.current;
      const audioTracks = stream ? stream.getAudioTracks() : [];

      const newLocalStream = new MediaStream([screenTrack, ...audioTracks]);
      setLocalStream(newLocalStream);
      setIsScreenSharing(true);
      isScreenSharingRef.current = true;

      if (onTrackReplacedCallback) {
        onTrackReplacedCallback(screenTrack, 'video');
      }

      return true;
    } catch (err) {
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        console.log('[ScreenShare] تم إلغاء مشاركة الشاشة من قبل المستخدم.');
      } else {
        console.error('[ScreenShare] خطأ غير متوقع أثناء طلب مشاركة الشاشة:', err);
      }
      return false;
    }
  }, [stopScreenShareInternal]);

  /**
   * 7. تبديل جهاز الإدخال
   */
  const switchDevice = useCallback(async (kind, deviceId, onTrackReplacedCallback) => {
    const stream = localStreamRef.current;
    try {
      if (kind === 'audiooutput') {
        setSelectedAudioOutput(deviceId);
        return;
      }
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

        if (!isScreenSharingRef.current) {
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
  }, [setupAudioAnalyser]);

  useEffect(() => {
    const mediaDevices = navigator.mediaDevices;
    if (!mediaDevices?.addEventListener) return undefined;

    mediaDevices.addEventListener('devicechange', refreshDevices);
    return () => {
      mediaDevices.removeEventListener('devicechange', refreshDevices);
    };
  }, [refreshDevices]);

  /**
   * 8. تنظيف الموارد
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
      if (screenVideoTrackRef.current) {
        screenVideoTrackRef.current.stop();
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
    selectedAudioOutput,
    mediaError,
    audioLevel,
    startMedia,
    toggleAudio,
    toggleVideo,
    forceEnableVideo,
    toggleScreenShare,
    switchDevice,
    refreshDevices,
  };
}
