import React from 'react';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  ScreenShare,
  PhoneOff,
  Settings,
  Activity,
  Copy,
  Check,
  MessageCircle,
  PenTool,
  Sun,
  Moon,
} from 'lucide-react';

export function ControlsBar({
  isAudioMuted,
  isVideoOff,
  isScreenSharing,
  onToggleAudio,
  onToggleVideo,
  onToggleScreenShare,
  onOpenSettings,
  onOpenStats,
  onCopyRoomLink,
  onToggleChat,
  unreadCount = 0,
  onLeaveCall,
  isCopied,
  isWhiteboardOpen,
  onToggleWhiteboard,
  isDarkTheme,
  onToggleTheme,
}) {
  return (
    <div className="controls-wrapper">
      <div className="controls-bar">
        {/* كتم / تشغيل المايك */}
        <button
          type="button"
          className={`control-btn ${isAudioMuted ? 'btn-danger' : ''}`}
          onClick={onToggleAudio}
          title={isAudioMuted ? 'تشغيل المايك' : 'كتم المايك'}
        >
          {isAudioMuted ? <MicOff size={20} /> : <Mic size={20} />}
          <span className="control-tooltip">{isAudioMuted ? 'تشغيل المايك' : 'كتم المايك'}</span>
        </button>

        {/* إيقاف / تشغيل الكاميرا */}
        <button
          type="button"
          className={`control-btn ${isVideoOff ? 'btn-danger' : ''}`}
          onClick={onToggleVideo}
          title={isVideoOff ? 'تشغيل الكاميرا' : 'إيقاف الكاميرا'}
        >
          {isVideoOff ? <VideoOff size={20} /> : <Video size={20} />}
          <span className="control-tooltip">{isVideoOff ? 'تشغيل الكاميرا' : 'إيقاف الكاميرا'}</span>
        </button>

        {/* مشاركة الشاشة */}
        <button
          type="button"
          className={`control-btn ${isScreenSharing ? 'btn-active-screen' : ''}`}
          onClick={onToggleScreenShare}
          title={isScreenSharing ? 'إيقاف مشاركة الشاشة' : 'مشاركة الشاشة'}
        >
          <ScreenShare size={20} />
          <span className="control-tooltip">
            {isScreenSharing ? 'إيقاف المشاركة' : 'مشاركة الشاشة'}
          </span>
        </button>

        {/* السبورة الذكية التفاعلية */}
        <button
          type="button"
          className={`control-btn ${isWhiteboardOpen ? 'btn-active-whiteboard' : ''}`}
          onClick={onToggleWhiteboard}
          title={isWhiteboardOpen ? 'إغلاق السبورة الذكية' : 'فتح السبورة الذكية'}
        >
          <PenTool size={20} />
          {isWhiteboardOpen && <span className="active-dot-badge" />}
          <span className="control-tooltip">
            {isWhiteboardOpen ? 'إغلاق السبورة' : 'السبورة الذكية'}
          </span>
        </button>

        <div className="controls-divider" />

        {/* نسخ رابط الدعوة */}
        <button
          type="button"
          className="control-btn"
          onClick={onCopyRoomLink}
          title="نسخ رابط دعوة الغرفة"
        >
          {isCopied ? <Check size={20} className="text-emerald-400" /> : <Copy size={20} />}
          <span className="control-tooltip">{isCopied ? 'تم النسخ!' : 'نسخ رابط الغرفة'}</span>
        </button>

        {/* الدردشة الكتابية */}
        <button
          type="button"
          className="control-btn"
          onClick={onToggleChat}
          title="الدردشة الكتابية"
        >
          <MessageCircle size={20} />
          {unreadCount > 0 && (
            <span className="chat-unread-badge">{unreadCount}</span>
          )}
          <span className="control-tooltip">الدردشة الكتابية</span>
        </button>

        {/* تبديل الوضع الليلي / النهاري */}
        <button
          type="button"
          className="control-btn"
          onClick={onToggleTheme}
          title={isDarkTheme ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي'}
        >
          {isDarkTheme ? <Sun size={20} className="text-amber-400" /> : <Moon size={20} className="text-violet-500" />}
          <span className="control-tooltip">{isDarkTheme ? 'الوضع النهاري' : 'الوضع الليلي'}</span>
        </button>

        {/* إعدادات الأجهزة */}
        <button
          type="button"
          className="control-btn"
          onClick={onOpenSettings}
          title="إعدادات الكاميرا والمايك"
        >
          <Settings size={20} />
          <span className="control-tooltip">إعدادات الأجهزة</span>
        </button>

        {/* الإحصائيات وتشخيص الاتصال */}
        <button
          type="button"
          className="control-btn"
          onClick={onOpenStats}
          title="إحصائيات وتشخيص الاتصال WebRTC"
        >
          <Activity size={20} />
          <span className="control-tooltip">تشخيص الاتصال</span>
        </button>

        <div className="controls-divider" />

        {/* مغادرة المكالمة */}
        <button
          type="button"
          className="control-btn btn-leave"
          onClick={onLeaveCall}
          title="مغادرة الغرفة"
        >
          <PhoneOff size={22} />
          <span className="control-tooltip">إنهاء المكالمة</span>
        </button>
      </div>
    </div>
  );
}

