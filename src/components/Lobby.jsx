import React, { useState, useEffect, useRef } from 'react';
import {
  Video,
  VideoOff,
  Mic,
  MicOff,
  Sparkles,
  ArrowRight,
  Shield,
  Zap,
  Lock,
  Globe,
  Settings,
  RefreshCw,
  Sun,
  Moon,
} from 'lucide-react';

export function Lobby({
  localStream,
  isAudioMuted,
  isVideoOff,
  audioLevel,
  mediaError,
  onToggleAudio,
  onToggleVideo,
  onJoinRoom,
  onOpenSettings,
  onStartMedia,
  isDarkTheme,
  onToggleTheme,
}) {
  const [userName, setUserName] = useState(() => {
    return localStorage.getItem('webrtc_username') || 'مستخدم ' + Math.floor(100 + Math.random() * 900);
  });
  const [roomId, setRoomId] = useState('');
  const previewVideoRef = useRef(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roomFromUrl = params.get('room');
    if (roomFromUrl) {
      setRoomId(roomFromUrl);
    } else {
      setRoomId(generateRandomRoomId());
    }
  }, []);

  useEffect(() => {
    if (previewVideoRef.current && localStream) {
      previewVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  function generateRandomRoomId() {
    return 'room-' + Math.random().toString(36).substring(2, 8);
  }

  const handleCreateNewRoom = () => {
    setRoomId(generateRandomRoomId());
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!roomId.trim() || !userName.trim()) return;

    localStorage.setItem('webrtc_username', userName);
    onJoinRoom(roomId.trim(), userName.trim());
  };

  return (
    <div className="lobby-container">
      <div className="lobby-bg-glow" />
      <div className="lobby-bg-glow-2" />

      {/* زر تبديل الوضع الليلي / النهاري في شاشة الانتظار */}
      <button
        type="button"
        className="lobby-theme-toggle-btn"
        onClick={onToggleTheme}
        title={isDarkTheme ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي'}
      >
        {isDarkTheme ? <Sun size={18} className="text-amber-400" /> : <Moon size={18} className="text-violet-500" />}
        <span>{isDarkTheme ? 'الوضع النهاري' : 'الوضع الليلي'}</span>
      </button>

      <div className="lobby-content-grid">
        {/* معاينة الكاميرا والمايكروفون */}
        <div className="lobby-preview-column">
          <div className="preview-card">
            <div className="preview-video-box">
              {localStream && !isVideoOff ? (
                <video
                  ref={previewVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="preview-video-element mirrored"
                />
              ) : (
                <div className="preview-fallback">
                  <div className="preview-avatar">
                    <span>{userName ? userName.charAt(0).toUpperCase() : 'U'}</span>
                  </div>
                  <p className="text-secondary text-sm">
                    {isVideoOff ? 'الكاميرا مغلقة' : 'جاري فتح الكاميرا...'}
                  </p>
                </div>
              )}

              {/* أزرار التحكم في المعاينة */}
              <div className="preview-controls-overlay">
                <button
                  type="button"
                  className={`preview-btn ${isAudioMuted ? 'btn-danger' : ''}`}
                  onClick={onToggleAudio}
                  title={isAudioMuted ? 'تشغيل المايك' : 'كتم المايك'}
                >
                  {isAudioMuted ? <MicOff size={18} /> : <Mic size={18} />}
                </button>

                <button
                  type="button"
                  className={`preview-btn ${isVideoOff ? 'btn-danger' : ''}`}
                  onClick={onToggleVideo}
                  title={isVideoOff ? 'تشغيل الكاميرا' : 'إيقاف الكاميرا'}
                >
                  {isVideoOff ? <VideoOff size={18} /> : <Video size={18} />}
                </button>

                <button
                  type="button"
                  className="preview-btn"
                  onClick={onOpenSettings}
                  title="إعدادات الأجهزة"
                >
                  <Settings size={18} />
                </button>
              </div>

              {/* مؤشر الصوت */}
              <div className="mic-meter-wrapper">
                <div
                  className="mic-meter-bar"
                  style={{
                    width: `${isAudioMuted ? 0 : audioLevel}%`,
                  }}
                />
              </div>
            </div>

            {mediaError && (
              <div className="media-error-banner">
                <p>{mediaError}</p>
                <button type="button" className="btn btn-sm btn-secondary" onClick={onStartMedia}>
                  إعادة المحاولة
                </button>
              </div>
            )}
          </div>
        </div>

        {/* نموذج الدخول والمميزات */}
        <div className="lobby-form-column">
          <div className="lobby-header">
            <div className="brand-badge">
              <Sparkles size={15} />
              <span>Native WebRTC Engine</span>
            </div>
            <h1 className="lobby-title">غرفة الاتصال المرئي فائق السرعة</h1>
            <p className="lobby-desc">
              نظام اتصال P2P مشفر ومملوك لك بالكامل بدون أي وسيط سحابي خارجي
            </p>
          </div>

          <form onSubmit={handleSubmit} className="lobby-form">
            <div className="form-group">
              <label className="form-label">الاسم الظاهر في المكالمة</label>
              <input
                type="text"
                className="text-input"
                placeholder="أدخل اسمك..."
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <div className="form-label-row">
                <label className="form-label">معرف الغرفة (Room ID)</label>
                <button
                  type="button"
                  className="link-btn"
                  onClick={handleCreateNewRoom}
                >
                  <RefreshCw size={13} />
                  <span>توليد غرفة عشوائية</span>
                </button>
              </div>
              <input
                type="text"
                className="text-input font-mono"
                placeholder="room-xxxxxx"
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                required
              />
            </div>

            <button type="submit" className="btn btn-primary btn-lg w-full">
              <span>انضم الآن للمكالمة</span>
              <ArrowRight size={18} />
            </button>
          </form>

          <div className="trust-features-grid">
            <div className="trust-item">
              <Shield size={16} className="text-emerald-400" />
              <span>تشفير مباشر End-to-End</span>
            </div>
            <div className="trust-item">
              <Zap size={16} className="text-amber-400" />
              <span>أدنى معدل تأخير (Ultra-Low Latency)</span>
            </div>
            <div className="trust-item">
              <Lock size={16} className="text-cyan-400" />
              <span>ملكية كاملة 100% بدون اشتراكات</span>
            </div>
            <div className="trust-item">
              <Globe size={16} className="text-violet-400" />
              <span>P2P Mesh خفيف وعالي الأداء</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
