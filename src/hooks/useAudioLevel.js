/**
 * =========================================================================
 *  هوك قياس مستوى الصوت الحي الموفر للأداء (useAudioLevel Hook)
 * =========================================================================
 *  
 *  تم تحسين هذا الهوك لتفادي إعادة رسم الـ Component في كل Frame:
 *  - استخدام فحص دوري خفيف (100ms) بدلاً من requestAnimationFrame 60FPS
 *  - تحديث isSpeaking فقط عند تغير الحالة لتوفير المعالج والبطارية
 * =========================================================================
 */

import { useState, useEffect, useRef } from 'react';

export function useAudioLevel(stream, isMuted = false) {
  const [audioLevel, setAudioLevel] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const sourceRef = useRef(null);
  const intervalRef = useRef(null);
  const speakingTimeoutRef = useRef(null);

  useEffect(() => {
    // إذا كان البث غير موجود أو مكتوم أو لا يحتوي على مسار صوت
    if (!stream || isMuted || stream.getAudioTracks().length === 0) {
      setAudioLevel(0);
      setIsSpeaking(false);
      return;
    }

    const audioTrack = stream.getAudioTracks()[0];
    if (!audioTrack || !audioTrack.enabled) {
      setAudioLevel(0);
      setIsSpeaking(false);
      return;
    }

    let clonedTrack = null;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;

      clonedTrack = audioTrack.clone();
      const analysisStream = new MediaStream([clonedTrack]);

      const audioContext = new AudioContextClass();
      if (audioContext.state === 'suspended') {
        audioContext.resume().catch(() => {});
      }

      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 32;
      analyser.smoothingTimeConstant = 0.5;

      const source = audioContext.createMediaStreamSource(analysisStream);
      source.connect(analyser);

      audioContextRef.current = audioContext;
      analyserRef.current = analyser;
      sourceRef.current = source;

      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      // فحص خفيف كل 100ms لمنع اللاج واستهلاك المعالج
      intervalRef.current = setInterval(() => {
        if (!analyserRef.current) return;

        analyserRef.current.getByteFrequencyData(dataArray);

        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        const average = sum / dataArray.length;
        const normalizedLevel = Math.min(100, Math.round((average / 128) * 100));

        setAudioLevel((prev) => (Math.abs(prev - normalizedLevel) > 5 ? normalizedLevel : prev));

        // عتبة التحدث
        if (normalizedLevel > 15) {
          setIsSpeaking(true);
          if (speakingTimeoutRef.current) clearTimeout(speakingTimeoutRef.current);
          speakingTimeoutRef.current = setTimeout(() => {
            setIsSpeaking(false);
          }, 350);
        }
      }, 100);

      return () => {
        if (intervalRef.current) clearInterval(intervalRef.current);
        if (speakingTimeoutRef.current) clearTimeout(speakingTimeoutRef.current);
        if (sourceRef.current) {
          sourceRef.current.disconnect();
          sourceRef.current = null;
        }
        if (clonedTrack) {
          clonedTrack.stop();
          clonedTrack = null;
        }
        if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
          audioContextRef.current.close().catch(() => {});
          audioContextRef.current = null;
        }
      };
    } catch (err) {
      if (clonedTrack) {
        clonedTrack.stop();
      }
      console.warn('[AudioLevel Hook] تعذر تحليل الصوت:', err);
    }
  }, [stream, isMuted]);

  return { audioLevel, isSpeaking };
}
