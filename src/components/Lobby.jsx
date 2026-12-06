import React, { useState, useEffect, useRef } from 'react';
import {
  Video,
  VideoOff,
  Mic,
  MicOff,
  ArrowUpRight,
  ShieldCheck,
  Lock,
  Settings,
  RefreshCw,
  Sun,
  Moon,
  Link2,
  Check,
  Headphones,
  Camera,
  Eye,
  ChevronDown,
  Sparkles,
} from 'lucide-react';
import { Brand } from './Brand';
import { LanguagePicker } from './LanguagePicker';
import { useLanguage } from '../i18n/useLanguage';

export function Lobby({
  localStream,
  isAudioMuted,
  isVideoOff,
  audioLevel,
  mediaError,
  devices,
  selectedAudioDevice,
  selectedVideoDevice,
  onSwitchDevice,
  onToggleAudio,
  onToggleVideo,
  onJoinRoom,
  onOpenSettings,
  onStartMedia,
  isDarkTheme,
  onToggleTheme,
}) {
  const { t } = useLanguage();
  const [userName, setUserName] = useState(() => {
    return (
      localStorage.getItem('webrtc_username') ||
      t('lobby.guest', { n: Math.floor(100 + Math.random() * 900) })
    );
  });
  const [roomId, setRoomId] = useState('');
  const [isCopied, setIsCopied] = useState(false);
  const [roomConfig, setRoomConfig] = useState({
    isSupervised: false,
    mandatoryCamera: false,
    employeeFocusView: false,
  });
  const previewVideoRef = useRef(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roomFromUrl = params.get('room');
    setRoomId(roomFromUrl || generateRandomRoomId());
  }, []);

  useEffect(() => {
    if (previewVideoRef.current && localStream) {
      previewVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  function generateRandomRoomId() {
    return 'room-' + Math.random().toString(36).substring(2, 8);
  }

  const handleCopyLink = () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}?room=${roomId}`;
    navigator.clipboard
      .writeText(shareUrl)
      .then(() => {
        setIsCopied(true);
        setTimeout(() => setIsCopied(false), 2000);
      })
      .catch(() => {});
  };

  const handleToggleSupervised = () => {
    setRoomConfig((prev) => {
      const nextSupervised = !prev.isSupervised;
      return {
        isSupervised: nextSupervised,
        mandatoryCamera: nextSupervised,
        employeeFocusView: nextSupervised,
      };
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!roomId.trim() || !userName.trim()) return;

    localStorage.setItem('webrtc_username', userName.trim());
    onJoinRoom(roomId.trim(), userName.trim(), roomConfig);
  };

  const audioInputs = devices?.audioInputs || [];
  const videoInputs = devices?.videoInputs || [];
  const initial = userName?.trim()?.charAt(0)?.toUpperCase() || 'ل';
  const level = isAudioMuted ? 0 : Math.min(100, Math.max(0, audioLevel * 1.6));

  return (
    <div className="lobby-shell">
      <div className="lobby-grain" aria-hidden="true" />
      <div className="lobby-orbit lobby-orbit--one" aria-hidden="true" />
      <div className="lobby-orbit lobby-orbit--two" aria-hidden="true" />

      <header className="lobby-bar">
        <Brand />
        <div className="lobby-bar__side">
          <span className="lobby-bar__note">{t('lobby.openSourceNote')}</span>
          <LanguagePicker />
          <button
            type="button"
            className="round-button"
            onClick={onToggleTheme}
            aria-label={isDarkTheme ? t('common.switchToLight') : t('common.switchToDark')}
            title={isDarkTheme ? t('common.switchToLight') : t('common.switchToDark')}
          >
            {isDarkTheme ? <Sun size={17} /> : <Moon size={17} />}
          </button>
        </div>
      </header>

      <main className="lobby-layout">
        <section className="lobby-copy" aria-labelledby="lobby-title">
          <p className="eyebrow">
            <span className="eyebrow__dot" />
            {t('lobby.kicker')}
          </p>

          <h1 className="lobby-headline" id="lobby-title">
            <span>{t('lobby.headline1')}</span>
            <span className="lobby-headline__accent">{t('lobby.headline2')}</span>
            <span>{t('lobby.headline3')}</span>
          </h1>

          <p className="lobby-lede">{t('lobby.lede')}</p>

          <div className="lobby-facts">
            <div className="lobby-fact">
              <span className="lobby-fact__index">01</span>
              <span>{t('lobby.fact1')}</span>
            </div>
            <div className="lobby-fact">
              <span className="lobby-fact__index">02</span>
              <span>{t('lobby.fact2')}</span>
            </div>
            <div className="lobby-fact">
              <span className="lobby-fact__index">03</span>
              <span>{t('lobby.fact3')}</span>
            </div>
          </div>
        </section>

        <section className="lobby-join" aria-label={t('lobby.joinRoom')}>
          <div className="portal">
            <div className="portal__media">
              {localStream && !isVideoOff ? (
                <video
                  ref={previewVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="portal__video portal__video--mirrored"
                />
              ) : (
                <div className="portal__fallback">
                  <div className={`portal__avatar ${!isAudioMuted && level > 18 ? 'is-speaking' : ''}`}>
                    <span>{initial}</span>
                    <i />
                    <i />
                  </div>
                  <p>{isVideoOff ? t('lobby.cameraOff') : t('lobby.cameraStarting')}</p>
                </div>
              )}

              <div className="portal__topline">
                <span className="portal__live">
                  <span className="portal__live-dot" />
                  {t('lobby.preview')}
                </span>
                <span className="portal__name">{userName}</span>
              </div>

            </div>

            <div className="portal__bar">
              <div className="portal__controls">
                <button
                  type="button"
                  className={`portal__control ${isAudioMuted ? 'is-off' : ''}`}
                  onClick={onToggleAudio}
                  aria-label={isAudioMuted ? t('controls.unmute') : t('controls.mute')}
                  title={isAudioMuted ? t('controls.unmute') : t('controls.mute')}
                >
                  {isAudioMuted ? <MicOff size={18} /> : <Mic size={18} />}
                </button>
                <button
                  type="button"
                  className={`portal__control ${isVideoOff ? 'is-off' : ''}`}
                  onClick={onToggleVideo}
                  aria-label={isVideoOff ? t('controls.cameraOn') : t('controls.cameraOff')}
                  title={isVideoOff ? t('controls.cameraOn') : t('controls.cameraOff')}
                >
                  {isVideoOff ? <VideoOff size={18} /> : <Video size={18} />}
                </button>
                <button
                  type="button"
                  className="portal__control"
                  onClick={onOpenSettings}
                  aria-label={t('common.settings')}
                  title={t('common.settings')}
                >
                  <Settings size={18} />
                </button>
              </div>

              <div className="portal__level" aria-hidden="true">
                <span style={{ width: `${level}%` }} />
              </div>
            </div>

            <div className="portal__devices">
              <label className="device-line">
                <Headphones size={14} />
                <span>{t('common.mic')}</span>
                <select
                  value={selectedAudioDevice || ''}
                  onChange={(e) => onSwitchDevice && onSwitchDevice('audioinput', e.target.value)}
                >
                  {audioInputs.map((device, idx) => (
                    <option key={device.deviceId || idx} value={device.deviceId}>
                      {device.label || t('common.micNumber', { n: idx + 1 })}
                    </option>
                  ))}
                  {audioInputs.length === 0 && <option value="">{t('common.searching')}</option>}
                </select>
              </label>

              <label className="device-line">
                <Camera size={14} />
                <span>{t('common.camera')}</span>
                <select
                  value={selectedVideoDevice || ''}
                  onChange={(e) => onSwitchDevice && onSwitchDevice('videoinput', e.target.value)}
                >
                  {videoInputs.map((device, idx) => (
                    <option key={device.deviceId || idx} value={device.deviceId}>
                      {device.label || t('common.cameraNumber', { n: idx + 1 })}
                    </option>
                  ))}
                  {videoInputs.length === 0 && <option value="">{t('common.searching')}</option>}
                </select>
              </label>
            </div>
          </div>

          {mediaError && (
            <div className="media-note" role="alert">
              <div>
                <strong>{t('lobby.mediaErrorTitle')}</strong>
                <span>{mediaError}</span>
              </div>
              <button type="button" className="text-button" onClick={onStartMedia}>
                {t('common.retry')}
                <RefreshCw size={13} />
              </button>
            </div>
          )}

          <form className="join-form" onSubmit={handleSubmit}>
            <label className="field">
              <span className="field__label">{t('lobby.nameLabel')}</span>
              <input
                type="text"
                className="field__input"
                placeholder={t('lobby.namePlaceholder')}
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                required
              />
            </label>

            <div className="field">
              <span className="field__label">{t('lobby.roomLabel')}</span>
              <div className="field__inline">
                <input
                  type="text"
                  className="field__input field__input--mono"
                  placeholder={t('lobby.roomPlaceholder')}
                  value={roomId}
                  onChange={(e) => setRoomId(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="field__action"
                  onClick={handleCopyLink}
                  aria-label={t('lobby.copyRoomLink')}
                  title={t('lobby.copyRoomLink')}
                >
                  {isCopied ? <Check size={16} /> : <Link2 size={16} />}
                </button>
                <button
                  type="button"
                  className="field__action"
                  onClick={() => setRoomId(generateRandomRoomId())}
                  aria-label={t('lobby.newRoom')}
                  title={t('lobby.newRoom')}
                >
                  <RefreshCw size={16} />
                </button>
              </div>
            </div>

            <details className={`join-more ${roomConfig.isSupervised ? 'is-active' : ''}`}>
              <summary className="join-more__summary">
                <span className="join-more__title">
                  <Eye size={15} />
                  {t('lobby.roomSettings')}
                </span>
                <span className="join-more__hint">
                  {roomConfig.isSupervised ? t('lobby.supervisionOn') : t('common.optional')}
                  <ChevronDown size={14} />
                </span>
              </summary>

              <div className="join-more__body">
                <button
                  type="button"
                  className="join-more__toggle"
                  onClick={handleToggleSupervised}
                  aria-pressed={roomConfig.isSupervised}
                >
                  <span>
                    <strong>{t('lobby.supervisionRoom')}</strong>
                    <small>{t('lobby.supervisionRoomDesc')}</small>
                  </span>
                  <span className={`toggle ${roomConfig.isSupervised ? 'is-on' : ''}`} aria-hidden="true">
                    <span />
                  </span>
                </button>

                {roomConfig.isSupervised && (
                  <div className="join-more__options">
                    <label className="check-row">
                      <input
                        type="checkbox"
                        checked={roomConfig.mandatoryCamera}
                        onChange={(e) =>
                          setRoomConfig((prev) => ({ ...prev, mandatoryCamera: e.target.checked }))
                        }
                      />
                      <span>
                        <strong>{t('lobby.cameraRequired')}</strong>
                        <small>{t('lobby.cameraRequiredDesc')}</small>
                      </span>
                    </label>

                    <label className="check-row">
                      <input
                        type="checkbox"
                        checked={roomConfig.employeeFocusView}
                        onChange={(e) =>
                          setRoomConfig((prev) => ({ ...prev, employeeFocusView: e.target.checked }))
                        }
                      />
                      <span>
                        <strong>{t('lobby.focusMode')}</strong>
                        <small>{t('lobby.focusModeDesc')}</small>
                      </span>
                    </label>

                    <p className="join-more__policy">
                      <ShieldCheck size={14} />
                      {t('lobby.supervisionNotice')}
                    </p>
                  </div>
                )}
              </div>
            </details>

            <button type="submit" className="join-submit">
              <span>{roomConfig.isSupervised ? t('lobby.startSupervised') : t('lobby.joinRoom')}</span>
              <span className="join-submit__icon">
                <ArrowUpRight size={19} />
              </span>
            </button>

            <p className="join-form__privacy">
              <Lock size={12} />
              {t('lobby.privacy')}
            </p>
          </form>
        </section>
      </main>

      <footer className="lobby-footer">
        <span>{t('lobby.footer')}</span>
        <span className="lobby-footer__meta">
          <Sparkles size={12} />
          React · WebRTC · Node
        </span>
      </footer>
    </div>
  );
}
