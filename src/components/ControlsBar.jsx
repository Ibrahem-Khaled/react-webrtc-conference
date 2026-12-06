import React, { useState, useEffect, useRef } from 'react';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  Monitor,
  MonitorOff,
  Settings,
  PhoneOff,
  MessageSquare,
  PenTool,
  ChevronUp,
  Check,
  Headphones,
  Camera,
  Lock,
} from 'lucide-react';
import { useLanguage } from '../i18n/useLanguage';

export function ControlsBar({
  isAudioMuted,
  isVideoOff,
  isScreenSharing,
  onToggleAudio,
  onToggleVideo,
  onToggleScreenShare,
  onOpenSettings,
  onToggleChat,
  unreadCount = 0,
  onLeaveCall,
  isWhiteboardOpen,
  onToggleWhiteboard,
  devices,
  selectedAudioDevice,
  selectedVideoDevice,
  onDeviceChange,
  isCameraLocked = false,
}) {
  const { t } = useLanguage();
  const [activeFlyout, setActiveFlyout] = useState(null);
  const dockRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dockRef.current && !dockRef.current.contains(e.target)) {
        setActiveFlyout(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (key === 'm') {
        e.preventDefault();
        onToggleAudio();
      } else if (key === 'v') {
        e.preventDefault();
        onToggleVideo();
      } else if (key === 's') {
        e.preventDefault();
        onToggleScreenShare();
      } else if (key === 'w') {
        e.preventDefault();
        onToggleWhiteboard();
      } else if (key === 'c') {
        e.preventDefault();
        onToggleChat();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onToggleAudio, onToggleVideo, onToggleScreenShare, onToggleWhiteboard, onToggleChat]);

  const audioInputs = devices?.audioInputs || [];
  const videoInputs = devices?.videoInputs || [];

  return (
    <div className="call-dock" ref={dockRef}>
      <div className="call-dock__group">
        <div className="dock-slot">
          <button
            type="button"
            className={`dock-button ${isAudioMuted ? 'is-off' : ''}`}
            onClick={onToggleAudio}
            title={`${isAudioMuted ? t('controls.unmute') : t('controls.mute')} (M)`}
            aria-label={isAudioMuted ? t('controls.unmute') : t('controls.mute')}
          >
            {isAudioMuted ? <MicOff size={19} /> : <Mic size={19} />}
          </button>

          {audioInputs.length > 0 && (
            <button
              type="button"
              className="dock-caret"
              onClick={() => setActiveFlyout((prev) => (prev === 'audio' ? null : 'audio'))}
              aria-label={t('controls.chooseMic')}
              aria-expanded={activeFlyout === 'audio'}
            >
              <ChevronUp size={11} />
            </button>
          )}

          {activeFlyout === 'audio' && (
            <div className="dock-flyout">
              <div className="dock-flyout__head">
                <Headphones size={13} />
                <span>{t('common.mic')}</span>
              </div>
              {audioInputs.map((device, idx) => (
                <button
                  key={device.deviceId || idx}
                  type="button"
                  className={`dock-flyout__item ${
                    selectedAudioDevice === device.deviceId ? 'is-selected' : ''
                  }`}
                  onClick={() => {
                    if (onDeviceChange) onDeviceChange('audioinput', device.deviceId);
                    setActiveFlyout(null);
                  }}
                >
                  <span>{device.label || t('common.micNumber', { n: idx + 1 })}</span>
                  {selectedAudioDevice === device.deviceId && <Check size={13} />}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="dock-slot">
          <button
            type="button"
            className={`dock-button ${isVideoOff ? 'is-off' : ''} ${
              isCameraLocked ? 'is-locked' : ''
            }`}
            onClick={onToggleVideo}
            title={
              isCameraLocked
                ? t('controls.cameraRequired')
                : `${isVideoOff ? t('controls.cameraOn') : t('controls.cameraOff')} (V)`
            }
            aria-label={isVideoOff ? t('controls.cameraOn') : t('controls.cameraOff')}
          >
            {isVideoOff ? <VideoOff size={19} /> : <Video size={19} />}
            {isCameraLocked && (
              <span className="dock-button__lock" title={t('video.mandatoryCamera')}>
                <Lock size={8} />
              </span>
            )}
          </button>

          {videoInputs.length > 0 && (
            <button
              type="button"
              className="dock-caret"
              onClick={() => setActiveFlyout((prev) => (prev === 'video' ? null : 'video'))}
              aria-label={t('controls.chooseCamera')}
              aria-expanded={activeFlyout === 'video'}
            >
              <ChevronUp size={11} />
            </button>
          )}

          {activeFlyout === 'video' && (
            <div className="dock-flyout">
              <div className="dock-flyout__head">
                <Camera size={13} />
                <span>{t('common.camera')}</span>
              </div>
              {videoInputs.map((device, idx) => (
                <button
                  key={device.deviceId || idx}
                  type="button"
                  className={`dock-flyout__item ${
                    selectedVideoDevice === device.deviceId ? 'is-selected' : ''
                  }`}
                  onClick={() => {
                    if (onDeviceChange) onDeviceChange('videoinput', device.deviceId);
                    setActiveFlyout(null);
                  }}
                >
                  <span>{device.label || t('common.cameraNumber', { n: idx + 1 })}</span>
                  {selectedVideoDevice === device.deviceId && <Check size={13} />}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          className={`dock-button ${isScreenSharing ? 'is-active' : ''}`}
          onClick={onToggleScreenShare}
          title={`${isScreenSharing ? t('controls.stopShare') : t('controls.shareScreen')} (S)`}
          aria-label={isScreenSharing ? t('controls.stopShare') : t('controls.shareScreen')}
        >
          {isScreenSharing ? <MonitorOff size={19} /> : <Monitor size={19} />}
        </button>

        <button
          type="button"
          className={`dock-button ${isWhiteboardOpen ? 'is-active' : ''}`}
          onClick={onToggleWhiteboard}
          title={`${isWhiteboardOpen ? t('header.closeBoard') : t('header.openBoard')} (W)`}
          aria-label={isWhiteboardOpen ? t('header.closeBoard') : t('header.openBoard')}
        >
          <PenTool size={19} />
        </button>
      </div>

      <span className="call-dock__rule" aria-hidden="true" />

      <div className="call-dock__group">
        <button
          type="button"
          className="dock-button dock-button--chat"
          onClick={onToggleChat}
          title={`${t('controls.chatPeople')} (C)`}
          aria-label={t('controls.chatPeople')}
        >
          <MessageSquare size={19} />
          {unreadCount > 0 && (
            <span className="dock-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>
          )}
        </button>

        <button
          type="button"
          className="dock-button"
          onClick={onOpenSettings}
          title={t('controls.settings')}
          aria-label={t('controls.settings')}
        >
          <Settings size={19} />
        </button>
      </div>

      <span className="call-dock__rule" aria-hidden="true" />

      <button
        type="button"
        className="dock-leave"
        onClick={onLeaveCall}
        title={t('controls.leave')}
        aria-label={t('controls.leave')}
      >
        <PhoneOff size={18} />
      </button>
    </div>
  );
}
