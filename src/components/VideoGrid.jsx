import React, { useState } from 'react';
import { VideoTile } from './VideoTile';
import { useLanguage } from '../i18n/useLanguage';
import { Users, Link2, Check, Eye, ShieldCheck, Video, Lock, ArrowUpRight } from 'lucide-react';

export function VideoGrid({
  localStream,
  userName = '',
  isAudioMuted = false,
  isVideoOff = false,
  isScreenSharing = false,
  audioLevel = 0,
  remotePeers = {},
  statsMap = {},
  stageLayout = 'grid',
  onCopyRoomLink,
  isCopied = false,
  onOpenScreenAnnotation,
  isHost = false,
  hostPeerId = null,
  roomConfig = {},
}) {
  const { t } = useLanguage();
  const [pinnedPeerId, setPinnedPeerId] = useState(null);

  const peerList = Object.values(remotePeers);
  const totalCount = peerList.length + 1;

  const isEmployeeInFocusMode =
    !isHost && Boolean(roomConfig?.isSupervised) && Boolean(roomConfig?.employeeFocusView);

  const hostPeer =
    (hostPeerId && remotePeers[hostPeerId]) ||
    peerList.find((p) => p.isHost) ||
    peerList[0] ||
    null;

  let spotlightParticipant = null;
  let filmstripParticipants = [];

  if (stageLayout === 'spotlight' && totalCount > 1) {
    if (pinnedPeerId === 'local') {
      spotlightParticipant = { isLocal: true };
      filmstripParticipants = peerList.map((p) => ({ isLocal: false, peer: p }));
    } else if (pinnedPeerId && remotePeers[pinnedPeerId]) {
      spotlightParticipant = { isLocal: false, peer: remotePeers[pinnedPeerId] };
      filmstripParticipants = [
        { isLocal: true },
        ...peerList.filter((p) => p.peerId !== pinnedPeerId).map((p) => ({ isLocal: false, peer: p })),
      ];
    } else {
      const activeScreenPeer = peerList.find((p) => p.isScreenSharing);
      if (activeScreenPeer) {
        spotlightParticipant = { isLocal: false, peer: activeScreenPeer };
        filmstripParticipants = [
          { isLocal: true },
          ...peerList.filter((p) => p.peerId !== activeScreenPeer.peerId).map((p) => ({ isLocal: false, peer: p })),
        ];
      } else if (peerList.length > 0) {
        spotlightParticipant = { isLocal: false, peer: peerList[0] };
        filmstripParticipants = [
          { isLocal: true },
          ...peerList.slice(1).map((p) => ({ isLocal: false, peer: p })),
        ];
      } else {
        spotlightParticipant = { isLocal: true };
        filmstripParticipants = [];
      }
    }
  }

  const isAlone = peerList.length === 0;

  if (isEmployeeInFocusMode) {
    return (
      <div className="focus-stage">
        <div className="focus-note">
          <span className="focus-note__live">
            <span />
            {t('video.focusMode')}
          </span>
          <span className="focus-note__text">
            <Eye size={14} />
            {t('video.connectedToHost')}
          </span>
          {roomConfig?.mandatoryCamera && (
            <span className="focus-note__tag">
              <Lock size={11} />
              {t('video.mandatoryCamera')}
            </span>
          )}
        </div>

        <div className="focus-view">
          {hostPeer ? (
            <VideoTile
              key={hostPeer.peerId}
              stream={hostPeer.stream}
              userName={hostPeer.userName || t('common.host')}
              isLocal={false}
              isAudioMuted={hostPeer.isAudioMuted}
              isVideoOff={hostPeer.isVideoOff}
              isScreenSharing={hostPeer.isScreenSharing}
              audioLevel={hostPeer.audioLevel || 0}
              stats={statsMap[hostPeer.peerId]}
              isHostTile={true}
              onOpenAnnotation={onOpenScreenAnnotation}
            />
          ) : (
            <div className="focus-waiting">
              <div className="focus-waiting__mark">
                <ShieldCheck size={28} />
              </div>
              <h2>{t('video.waitingTitle')}</h2>
              <p>{t('video.waitingDesc')}</p>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (isAlone) {
    return (
      <div className="solitude-stage">
        <div className="solitude-stage__media">
          <VideoTile
            stream={localStream}
            userName={userName}
            isLocal={true}
            isAudioMuted={isAudioMuted}
            isVideoOff={isVideoOff}
            isScreenSharing={isScreenSharing}
            audioLevel={audioLevel}
            onOpenAnnotation={onOpenScreenAnnotation}
            isHostTile={isHost}
          />
        </div>

        <div className="solitude-stage__copy">
          <span className="eyebrow">
            <span className="eyebrow__dot" />
            {t('video.aloneEyebrow')}
          </span>
          <h2>
            {t('video.aloneTitle1')}
            <br />
            {t('video.aloneTitle2')}
          </h2>
          <p>{t('video.aloneDesc')}</p>

          {onCopyRoomLink && (
            <button type="button" className="line-button" onClick={onCopyRoomLink}>
              {isCopied ? <Check size={16} /> : <Link2 size={16} />}
              <span>{isCopied ? t('video.copiedInvite') : t('video.copyInvite')}</span>
              <ArrowUpRight size={15} />
            </button>
          )}

          <div className="solitude-stage__meta">
            <span>
              <Video size={13} />
              {t('video.metaAv')}
            </span>
            <span>
              <Users size={13} />
              {t('video.metaOne')}
            </span>
            {isHost && roomConfig?.isSupervised && (
              <span className="is-accent">
                <Eye size={13} />
                {t('video.supervisedRoom')}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="stage-grid">
      {isHost && roomConfig?.isSupervised && (
        <div className="stage-note">
          <span className="stage-note__main">
            <Eye size={14} />
            {t('video.watchingAll', { count: peerList.length })}
          </span>
          <div className="stage-note__tags">
            {roomConfig?.mandatoryCamera && <span>{t('video.cameraTag')}</span>}
            {roomConfig?.employeeFocusView && <span>{t('video.focusTag')}</span>}
          </div>
        </div>
      )}

      {stageLayout === 'spotlight' && totalCount > 1 ? (
        <div className="spotlight-layout">
          <div className="spotlight-main">
            {spotlightParticipant.isLocal ? (
              <VideoTile
                stream={localStream}
                userName={userName}
                isLocal={true}
                isAudioMuted={isAudioMuted}
                isVideoOff={isVideoOff}
                isScreenSharing={isScreenSharing}
                audioLevel={audioLevel}
                isPinned={pinnedPeerId === 'local'}
                onTogglePin={() => setPinnedPeerId(pinnedPeerId === 'local' ? null : 'local')}
                onOpenAnnotation={onOpenScreenAnnotation}
                isHostTile={isHost}
              />
            ) : (
              <VideoTile
                key={spotlightParticipant.peer.peerId}
                stream={spotlightParticipant.peer.stream}
                userName={spotlightParticipant.peer.userName || t('common.participant')}
                isLocal={false}
                isAudioMuted={spotlightParticipant.peer.isAudioMuted}
                isVideoOff={spotlightParticipant.peer.isVideoOff}
                isScreenSharing={spotlightParticipant.peer.isScreenSharing}
                audioLevel={spotlightParticipant.peer.audioLevel || 0}
                stats={statsMap[spotlightParticipant.peer.peerId]}
                isPinned={pinnedPeerId === spotlightParticipant.peer.peerId}
                onTogglePin={() =>
                  setPinnedPeerId(
                    pinnedPeerId === spotlightParticipant.peer.peerId
                      ? null
                      : spotlightParticipant.peer.peerId
                  )
                }
                onOpenAnnotation={onOpenScreenAnnotation}
                isHostTile={Boolean(spotlightParticipant.peer.isHost)}
              />
            )}
          </div>

          <div className="spotlight-rail">
            {filmstripParticipants.map((item, idx) =>
              item.isLocal ? (
                <div key="local-filmstrip" className="rail-slot">
                  <VideoTile
                    stream={localStream}
                    userName={userName}
                    isLocal={true}
                    isAudioMuted={isAudioMuted}
                    isVideoOff={isVideoOff}
                    isScreenSharing={isScreenSharing}
                    audioLevel={audioLevel}
                    isPinned={pinnedPeerId === 'local'}
                    onTogglePin={() => setPinnedPeerId('local')}
                    onOpenAnnotation={onOpenScreenAnnotation}
                    isHostTile={isHost}
                  />
                </div>
              ) : (
                <div key={item.peer.peerId || idx} className="rail-slot">
                  <VideoTile
                    stream={item.peer.stream}
                    userName={item.peer.userName || t('common.participant')}
                    isLocal={false}
                    isAudioMuted={item.peer.isAudioMuted}
                    isVideoOff={item.peer.isVideoOff}
                    isScreenSharing={item.peer.isScreenSharing}
                    audioLevel={item.peer.audioLevel || 0}
                    stats={statsMap[item.peer.peerId]}
                    isPinned={pinnedPeerId === item.peer.peerId}
                    onTogglePin={() => setPinnedPeerId(item.peer.peerId)}
                    onOpenAnnotation={onOpenScreenAnnotation}
                    isHostTile={Boolean(item.peer.isHost)}
                  />
                </div>
              )
            )}
          </div>
        </div>
      ) : (
        <div className={`video-matrix count-${Math.min(totalCount, 6)}`}>
          <div className="tile-slot">
            <VideoTile
              stream={localStream}
              userName={userName}
              isLocal={true}
              isAudioMuted={isAudioMuted}
              isVideoOff={isVideoOff}
              isScreenSharing={isScreenSharing}
              audioLevel={audioLevel}
              isPinned={pinnedPeerId === 'local'}
              onTogglePin={() => setPinnedPeerId(pinnedPeerId === 'local' ? null : 'local')}
              onOpenAnnotation={onOpenScreenAnnotation}
              isHostTile={isHost}
            />
          </div>

          {peerList.map((peer) => (
            <div key={peer.peerId} className="tile-slot">
              <VideoTile
                stream={peer.stream}
                userName={peer.userName || t('common.participant')}
                isLocal={false}
                isAudioMuted={peer.isAudioMuted}
                isVideoOff={peer.isVideoOff}
                isScreenSharing={peer.isScreenSharing}
                audioLevel={peer.audioLevel || 0}
                stats={statsMap[peer.peerId]}
                isPinned={pinnedPeerId === peer.peerId}
                onTogglePin={() => setPinnedPeerId(pinnedPeerId === peer.peerId ? null : peer.peerId)}
                onOpenAnnotation={onOpenScreenAnnotation}
                isHostTile={Boolean(peer.isHost)}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
