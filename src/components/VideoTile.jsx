import React, { useEffect, useRef, useState } from 'react';
import { MicOff, VideoOff, ScreenShare, Maximize2, Minimize2, VolumeX } from 'lucide-react';
import { useAudioLevel } from '../hooks/useAudioLevel';

export function VideoTile({
  stream,
  userName,
  isLocal = false,
  isAudioMuted = false,
  isVideoOff = false,
  isScreenSharing = false,
  stats,
  isPinned = false,
  onTogglePin,
}) {
  const videoRef = useRef(null);
  const audioRef = useRef(null);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  // استخدام هوك قياس مستوى الصوت الخفيف الموفر للأداء
  const { audioLevel, isSpeaking } = useAudioLevel(stream, isAudioMuted);

  // ربط الـ MediaStream وتحديثه فوراً عند تغيره
  useEffect(() => {
    if (!stream) return;

    if (videoRef.current) {
      if (videoRef.current.srcObject !== stream) {
        videoRef.current.srcObject = stream;
      }
      const playPromise = videoRef.current.play();
      if (playPromise !== undefined) {
        playPromise.catch((err) => {
          if (!isLocal && (err.name === 'NotAllowedError' || err.name === 'AbortError')) {
            setAutoplayBlocked(true);
          }
        });
      }
    }

    // للمشتركين البعيدين: تشغيل الصوت
    if (audioRef.current && !isLocal) {
      if (audioRef.current.srcObject !== stream) {
        audioRef.current.srcObject = stream;
      }
      const audioPromise = audioRef.current.play();
      if (audioPromise !== undefined) {
        audioPromise.catch((err) => {
          if (err.name === 'NotAllowedError' || err.name === 'AbortError') {
            setAutoplayBlocked(true);
          }
        });
      }
    }
  }, [stream, isLocal]);

  // دالة لتجاوز حظر المتصفح للصوت/الفيديو عند النقر
  const handleEnableAudio = () => {
    if (audioRef.current) {
      audioRef.current.play().then(() => setAutoplayBlocked(false)).catch(() => {});
    }
    if (videoRef.current) {
      videoRef.current.play().then(() => setAutoplayBlocked(false)).catch(() => {});
    }
  };

  return (
    <div
      className={`video-tile ${isPinned ? 'is-pinned' : ''} ${
        isSpeaking ? 'is-speaking' : ''
      }`}
      style={{
        '--speaker-glow-intensity': `${Math.min(25, 8 + audioLevel * 0.25)}px`,
      }}
    >
      {/* مشغل الفيديو الفعلي */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={isLocal} // كتم الفيديو المحلي لتفادي صدى الصوت
        className={`video-element ${isVideoOff ? 'hidden' : ''} ${
          isLocal && !isScreenSharing ? 'mirrored' : ''
        }`}
      />

      {/* مشغل صوت مخصص للمشتركين البعيدين */}
      {!isLocal && (
        <audio
          ref={audioRef}
          autoPlay
          playsInline
        />
      )}

      {/* تنبيه في حال حظر المتصفح تشغيل الصوت أو الفيديو تلقائياً */}
      {autoplayBlocked && !isLocal && (
        <div className="autoplay-blocked-banner" onClick={handleEnableAudio}>
          <VolumeX size={18} className="text-amber-400" />
          <span>اضغط هنا لتفعيل الصوت والفيديو</span>
        </div>
      )}

      {/* واجهة بديلة عند إيقاف الكاميرا */}
      {isVideoOff && (
        <div className="video-off-placeholder">
          <div className={`avatar-circle ${isSpeaking ? 'avatar-speaking' : ''}`}>
            {isSpeaking && (
              <>
                <div className="avatar-pulse-ring ring-1" />
                <div className="avatar-pulse-ring ring-2" />
              </>
            )}
            <span className="avatar-letter">{userName ? userName.charAt(0).toUpperCase() : 'U'}</span>
          </div>
          <p className="avatar-name">{userName} {isLocal ? '(أنت)' : ''}</p>
          <span className="camera-off-pill">
            <VideoOff size={14} />
            <span>الكاميرا مغلقة</span>
          </span>
        </div>
      )}

      {/* شارات الحالة العلوية */}
      <div className="tile-top-overlay">
        <div className="tile-badges-left">
          {isScreenSharing && (
            <span className="badge badge-screen">
              <ScreenShare size={14} />
              <span>مشاركة الشاشة</span>
            </span>
          )}

          {stats && (
            <span className="badge badge-stats">
              {stats.rtt}ms • {stats.resolution}
            </span>
          )}
        </div>

        <div className="tile-actions-right">
          {onTogglePin && (
            <button
              className="tile-action-btn"
              onClick={onTogglePin}
              title={isPinned ? 'إلغاء التثبيت' : 'تثبيت في المنتصف'}
            >
              {isPinned ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
          )}
        </div>
      </div>

      {/* شريط الاسم وحالة المايك مع موازن الصوت التفاعلي */}
      <div className="tile-bottom-overlay">
        <div className={`user-label-group ${isSpeaking ? 'speaking-badge' : ''}`}>
          {!isAudioMuted ? (
            isSpeaking ? (
              <div className="live-equalizer-bars">
                <span className="eq-bar eq-1" />
                <span className="eq-bar eq-2" />
                <span className="eq-bar eq-3" />
              </div>
            ) : (
              <span className="audio-dot" />
            )
          ) : (
            <span className="mic-muted-mini-dot" />
          )}

          <span className="user-name-text">
            {userName} {isLocal ? '(أنت)' : ''}
          </span>
        </div>

        {isAudioMuted && (
          <span className="mic-muted-badge" title="المايكروفون مكتوم">
            <MicOff size={15} />
          </span>
        )}
      </div>
    </div>
  );
}
