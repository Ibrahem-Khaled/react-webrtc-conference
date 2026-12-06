import React, { useRef, useEffect, useState } from 'react';
import {
  MicOff,
  VideoOff,
  Monitor,
  Pin,
  PinOff,
  Maximize2,
  Minimize2,
  PenTool,
  ShieldCheck,
} from 'lucide-react';
import { useAudioLevel } from '../hooks/useAudioLevel';
import { useLanguage } from '../i18n/useLanguage';
import { getAvatarTone, getInitial } from '../utils/avatar';

export function VideoTile({
  stream,
  userName = '',
  isLocal = false,
  isAudioMuted = false,
  isVideoOff = false,
  isScreenSharing = false,
  audioLevel = 0,
  stats,
  isPinned = false,
  onTogglePin,
  onOpenAnnotation,
  isHostTile = false,
}) {
  const { t } = useLanguage();
  const videoRef = useRef(null);
  const containerRef = useRef(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const { audioLevel: remoteAudioLevel } = useAudioLevel(!isLocal ? stream : null, isAudioMuted);
  const effectiveAudioLevel = isLocal ? audioLevel : remoteAudioLevel;

  useEffect(() => {
    if (videoRef.current && stream && !isVideoOff) {
      if (videoRef.current.srcObject !== stream) {
        videoRef.current.srcObject = stream;
      }
      videoRef.current.play().catch(() => {});
    }
  }, [stream, isVideoOff]);

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current
        .requestFullscreen()
        .then(() => setIsFullscreen(true))
        .catch(() => {});
    } else {
      document
        .exitFullscreen()
        .then(() => setIsFullscreen(false))
        .catch(() => {});
    }
  };

  useEffect(() => {
    const handleFsChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const isSpeaking = !isAudioMuted && effectiveAudioLevel > 15;
  const displayName = userName || t('common.participant');
  const tone = getAvatarTone(displayName);

  let qualityText = null;
  if (stats) {
    if (stats.frameWidth && stats.frameHeight) {
      qualityText = `${stats.frameHeight}p`;
    } else if (stats.framesPerSecond) {
      qualityText = `${stats.framesPerSecond}fps`;
    }
  }

  return (
    <article
      ref={containerRef}
      className={`video-tile ${isSpeaking ? 'is-speaking' : ''} ${isPinned ? 'is-pinned' : ''} ${
        isScreenSharing ? 'is-sharing' : ''
      }`}
      aria-label={`${t('video.aria', { name: displayName })}${isLocal ? ` (${t('common.you')})` : ''}`}
    >
      {stream && !isVideoOff ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`video-tile__video ${isLocal && !isScreenSharing ? 'is-mirrored' : ''}`}
        />
      ) : (
        <div className="video-tile__fallback">
          <div
            className="tile-avatar"
            style={{ background: tone.background, color: tone.foreground }}
          >
            <span>{getInitial(displayName)}</span>
            <span className="tile-avatar__ring tile-avatar__ring--one" />
            <span className="tile-avatar__ring tile-avatar__ring--two" />
          </div>
        </div>
      )}

      <div className="video-tile__shade" aria-hidden="true" />

      <div className="video-tile__top">
        {qualityText && <span className="tile-quality">{qualityText}</span>}
        <span className="tile-spacer" />
        <div className="tile-tools">
          {isScreenSharing && onOpenAnnotation && (
            <button
              type="button"
              className="tile-tool tile-tool--accent"
              onClick={onOpenAnnotation}
              title={t('video.drawOnScreen')}
              aria-label={t('video.drawOnScreen')}
            >
              <PenTool size={14} />
            </button>
          )}
          {onTogglePin && (
            <button
              type="button"
              className="tile-tool"
              onClick={onTogglePin}
              title={isPinned ? t('video.unpin') : t('video.pin')}
              aria-label={isPinned ? t('video.unpin') : t('video.pin')}
            >
              {isPinned ? <PinOff size={14} /> : <Pin size={14} />}
            </button>
          )}
          <button
            type="button"
            className="tile-tool"
            onClick={toggleFullscreen}
            title={isFullscreen ? t('video.exitFullscreen') : t('video.fullscreen')}
            aria-label={isFullscreen ? t('video.exitFullscreen') : t('video.fullscreen')}
          >
            {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
        </div>
      </div>

      <div className="video-tile__bottom">
        <div className="tile-identity">
          <span className={`tile-voice ${isSpeaking ? 'is-live' : ''}`} aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span className="tile-name">
            {displayName}
            {isLocal && <em>{t('common.you')}</em>}
          </span>
          {isHostTile && (
            <span className="tile-role" title={t('video.hostTitle')}>
              <ShieldCheck size={12} />
            </span>
          )}
          {isScreenSharing && (
            <span className="tile-role tile-role--share" title={t('video.shareTitle')}>
              <Monitor size={12} />
            </span>
          )}
        </div>

        <div className="tile-status">
          {isAudioMuted && (
            <span className="tile-status__item is-muted" title={t('video.micMuted')}>
              <MicOff size={14} />
            </span>
          )}
          {isVideoOff && (
            <span className="tile-status__item" title={t('video.cameraOff')}>
              <VideoOff size={14} />
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
