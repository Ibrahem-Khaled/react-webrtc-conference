import React, { useState, useEffect, useRef } from 'react';
import {
  Activity,
  PenTool,
  Sun,
  Moon,
  Copy,
  Check,
  LayoutGrid,
  Maximize2,
  Columns2,
  Wifi,
  Clock,
  Eye,
  Lock,
  ChevronDown,
} from 'lucide-react';
import { Brand } from './Brand';
import { LanguagePicker } from './LanguagePicker';
import { useLanguage } from '../i18n/useLanguage';
import { getAvatarTone, getInitial } from '../utils/avatar';

export function StageHeader({
  roomId,
  isConnectedToSignaling,
  participantCount,
  isWhiteboardOpen,
  onToggleWhiteboard,
  whiteboardLayoutMode,
  onToggleWhiteboardLayout,
  stageLayout,
  onChangeStageLayout,
  isDarkTheme,
  onToggleTheme,
  onOpenStats,
  onCopyRoomLink,
  isCopied,
  statsMap,
  isHost = false,
  roomConfig = {},
  onUpdateRoomConfig,
  remotePeers = {},
  localUserName = '',
}) {
  const { t } = useLanguage();
  const [callDuration, setCallDuration] = useState(0);
  const [isSupervisionMenuOpen, setIsSupervisionMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    const timer = setInterval(() => setCallDuration((prev) => prev + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setIsSupervisionMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    const hrs = Math.floor(mins / 60);
    if (hrs > 0) {
      return `${hrs.toString().padStart(2, '0')}:${(mins % 60).toString().padStart(2, '0')}:${secs
        .toString()
        .padStart(2, '0')}`;
    }
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  let averageRtt = null;
  if (statsMap && Object.keys(statsMap).length > 0) {
    const rtts = Object.values(statsMap)
      .map((s) => s?.rtt)
      .filter((v) => typeof v === 'number');
    if (rtts.length > 0) {
      averageRtt = Math.round(rtts.reduce((a, b) => a + b, 0) / rtts.length);
    }
  }

  const handleToggleHostSupervision = () => {
    if (!onUpdateRoomConfig) return;
    const nextSupervised = !roomConfig?.isSupervised;
    onUpdateRoomConfig({
      isSupervised: nextSupervised,
      mandatoryCamera: nextSupervised,
      employeeFocusView: nextSupervised,
    });
  };

  const people = [
    { id: 'local', name: localUserName || t('common.you') },
    ...Object.values(remotePeers).map((peer) => ({
      id: peer.peerId,
      name: peer.userName || t('common.participant'),
    })),
  ];
  const visiblePeople = people.slice(0, 3);
  const hiddenPeople = Math.max(0, people.length - visiblePeople.length);

  return (
    <header className="call-header">
      <div className="call-header__start">
        <Brand compact />
        <span className="header-slash" aria-hidden="true" />
        <button
          type="button"
          className="room-button"
          onClick={onCopyRoomLink}
          title={t('header.copyRoom')}
        >
          <span className="room-button__label">{t('common.room')}</span>
          <span className="room-button__id">{roomId}</span>
          {isCopied ? <Check size={13} /> : <Copy size={13} />}
        </button>

        <span className="call-clock" title={t('header.callDuration')}>
          <Clock size={12} />
          {formatTime(callDuration)}
        </span>

        <span className={`call-status ${isConnectedToSignaling ? 'is-live' : ''}`}>
          <span className="call-status__dot" />
          {isConnectedToSignaling ? t('common.live') : t('common.connecting')}
        </span>
      </div>

      <div className="call-header__center">
        {!isWhiteboardOpen ? (
          isHost || !roomConfig?.isSupervised || !roomConfig?.employeeFocusView ? (
            <div className="header-segment" role="group" aria-label={t('header.layoutVideo')}>
              <button
                type="button"
                className={stageLayout === 'grid' ? 'is-active' : ''}
                onClick={() => onChangeStageLayout('grid')}
                aria-pressed={stageLayout === 'grid'}
              >
                <LayoutGrid size={13} />
                <span>{t('header.grid')}</span>
              </button>
              <button
                type="button"
                className={stageLayout === 'spotlight' ? 'is-active' : ''}
                onClick={() => onChangeStageLayout('spotlight')}
                aria-pressed={stageLayout === 'spotlight'}
              >
                <Maximize2 size={13} />
                <span>{t('header.spotlight')}</span>
              </button>
            </div>
          ) : null
        ) : (
          <div className="header-segment" role="group" aria-label={t('header.layoutBoard')}>
            <button
              type="button"
              className={whiteboardLayoutMode === 'stage' ? 'is-active' : ''}
              onClick={() => onToggleWhiteboardLayout('stage')}
              aria-pressed={whiteboardLayoutMode === 'stage'}
            >
              <Maximize2 size={13} />
              <span>{t('header.full')}</span>
            </button>
            <button
              type="button"
              className={whiteboardLayoutMode === 'split' ? 'is-active' : ''}
              onClick={() => onToggleWhiteboardLayout('split')}
              aria-pressed={whiteboardLayoutMode === 'split'}
            >
              <Columns2 size={13} />
              <span>{t('header.withVideo')}</span>
            </button>
          </div>
        )}
      </div>

      <div className="call-header__end">
        {averageRtt !== null && (
          <span className="header-metric" title={t('header.avgLatency', { ms: averageRtt })}>
            <Wifi size={12} />
            {averageRtt}ms
          </span>
        )}

        {isHost && (
          <div className="supervision-wrap" ref={menuRef}>
            <button
              type="button"
              className={`header-action header-action--text ${roomConfig?.isSupervised ? 'is-on' : ''}`}
              onClick={() => setIsSupervisionMenuOpen((prev) => !prev)}
              aria-expanded={isSupervisionMenuOpen}
            >
              <Eye size={14} />
              <span>{roomConfig?.isSupervised ? t('header.supervisionOn') : t('header.manageRoom')}</span>
              <ChevronDown size={12} />
            </button>

            {isSupervisionMenuOpen && (
              <div className="supervision-popover">
                <div className="supervision-popover__head">
                  <div>
                    <span className="supervision-popover__eyebrow">{t('header.hostTools')}</span>
                    <strong>{t('header.sessionControl')}</strong>
                  </div>
                  <button
                    type="button"
                    className={`toggle ${roomConfig?.isSupervised ? 'is-on' : ''}`}
                    role="switch"
                    aria-checked={Boolean(roomConfig?.isSupervised)}
                    onClick={handleToggleHostSupervision}
                    aria-label={t('header.activateSupervision')}
                  >
                    <span />
                  </button>
                </div>

                <p className="supervision-popover__desc">{t('header.supervisionDesc')}</p>

                {roomConfig?.isSupervised && (
                  <div className="supervision-popover__options">
                    <label className="check-row">
                      <input
                        type="checkbox"
                        checked={Boolean(roomConfig?.mandatoryCamera)}
                        onChange={(e) =>
                          onUpdateRoomConfig?.({ ...roomConfig, mandatoryCamera: e.target.checked })
                        }
                      />
                      <span>
                        <strong>{t('header.cameraRequiredShort')}</strong>
                        <small>{t('header.cameraRequiredDesc')}</small>
                      </span>
                    </label>
                    <label className="check-row">
                      <input
                        type="checkbox"
                        checked={Boolean(roomConfig?.employeeFocusView)}
                        onChange={(e) =>
                          onUpdateRoomConfig?.({ ...roomConfig, employeeFocusView: e.target.checked })
                        }
                      />
                      <span>
                        <strong>{t('header.focusMode')}</strong>
                        <small>{t('header.focusModeDesc')}</small>
                      </span>
                    </label>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {!isHost && roomConfig?.isSupervised && (
          <span className="supervision-note" title={t('header.supervisionTitle')}>
            <span className="supervision-note__dot" />
            <Eye size={13} />
            <span>{t('header.supervisedSession')}</span>
            {roomConfig?.mandatoryCamera && <Lock size={11} />}
          </span>
        )}

        <div className="people-stack" title={t('header.participantsCount', { count: participantCount })}>
          {visiblePeople.map((person) => {
            const tone = getAvatarTone(person.name);
            return (
              <span
                key={person.id}
                className="people-stack__avatar"
                style={{ background: tone.background, color: tone.foreground }}
              >
                {getInitial(person.name)}
              </span>
            );
          })}
          {hiddenPeople > 0 && <span className="people-stack__more">+{hiddenPeople}</span>}
        </div>

        <button
          type="button"
          className={`header-action ${isWhiteboardOpen ? 'is-on' : ''}`}
          onClick={onToggleWhiteboard}
          title={isWhiteboardOpen ? t('header.closeBoard') : t('header.openBoard')}
          aria-label={isWhiteboardOpen ? t('header.closeBoard') : t('header.openBoard')}
        >
          <PenTool size={15} />
        </button>

        <button
          type="button"
          className="header-action"
          onClick={onOpenStats}
          title={t('header.connectionStatus')}
          aria-label={t('header.connectionStatus')}
        >
          <Activity size={15} />
        </button>

        <LanguagePicker compact />

        <button
          type="button"
          className="header-action"
          onClick={onToggleTheme}
          title={isDarkTheme ? t('common.switchToLight') : t('common.switchToDark')}
          aria-label={isDarkTheme ? t('common.switchToLight') : t('common.switchToDark')}
        >
          {isDarkTheme ? <Sun size={15} /> : <Moon size={15} />}
        </button>

      </div>
    </header>
  );
}
