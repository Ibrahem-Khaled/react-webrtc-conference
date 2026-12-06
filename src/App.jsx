/**
 * =========================================================================
 *  لمّة / Lamma
 *  WebRTC calls, collaboration and a shared canvas for small teams.
 * =========================================================================
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useMediaStream } from './hooks/useMediaStream';
import { useWebRTC } from './hooks/useWebRTC';
import { useTheme } from './hooks/useTheme';
import { Lobby } from './components/Lobby';
import { StageHeader } from './components/StageHeader';
import { VideoGrid } from './components/VideoGrid';
import { ControlsBar } from './components/ControlsBar';
import { StatsModal } from './components/StatsModal';
import { DeviceSettingsModal } from './components/DeviceSettingsModal';
import { ChatPanel } from './components/ChatPanel';
import { Toast } from './components/Toast';
import { Whiteboard } from './components/Whiteboard/Whiteboard';
import { BrandMark } from './components/Brand';
import { useLanguage } from './i18n/useLanguage';
import './index.css';

/**
 * مشغل صوت مركزي ودائم لكل مشارك عن بُعد لضمان عدم انقطاع صوت المشرف أو الزملاء
 * عند إغلاق الكاميرا أو التبديل بين وضع التركيز والسبورة والشبكة.
 */
function RemotePeerAudio({ stream, sinkId }) {
  const audioRef = useRef(null);

  useEffect(() => {
    const audioEl = audioRef.current;
    if (!audioEl || !sinkId || typeof audioEl.setSinkId !== 'function') return;
    audioEl.setSinkId(sinkId).catch(() => {});
  }, [sinkId]);

  useEffect(() => {
    const audioEl = audioRef.current;
    if (!audioEl || !stream) return;

    if (audioEl.srcObject !== stream) {
      audioEl.srcObject = stream;
    }
    audioEl.muted = false;
    audioEl.volume = 1.0;

    const tryPlay = () => {
      audioEl.play().catch(() => {});
    };

    tryPlay();

    stream.addEventListener('addtrack', tryPlay);
    const audioTracks = stream.getAudioTracks();
    audioTracks.forEach((track) => track.addEventListener('unmute', tryPlay));

    window.addEventListener('click', tryPlay, { once: true });
    window.addEventListener('keydown', tryPlay, { once: true });

    return () => {
      stream.removeEventListener('addtrack', tryPlay);
      audioTracks.forEach((track) => track.removeEventListener('unmute', tryPlay));
      window.removeEventListener('click', tryPlay);
      window.removeEventListener('keydown', tryPlay);
    };
  }, [stream]);

  return <audio ref={audioRef} autoPlay playsInline style={{ display: 'none' }} />;
}

function RoomTransition({ mode }) {
  return (
    <div className={`room-veil room-veil--${mode}`} aria-hidden="true">
      <div className="room-veil__mark">
        <BrandMark size={56} />
      </div>
      <span className="room-veil__word">LAMMA</span>
      <span className="room-veil__line" />
    </div>
  );
}

function App() {
  const { t } = useLanguage();
  const [userName, setUserName] = useState('');
  const [isInRoom, setIsInRoom] = useState(false);
  const [isStatsOpen, setIsStatsOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [toast, setToast] = useState({ message: '', type: 'info' });
  const [isCopied, setIsCopied] = useState(false);
  const [roomTransition, setRoomTransition] = useState(null);

  // 1. هوك الوضع الليلي / النهاري
  const { theme, isDark, toggleTheme } = useTheme();

  // 2. حالة السبورة الذكية وأنماط المسرح
  const [isWhiteboardOpen, setIsWhiteboardOpen] = useState(false);
  const [whiteboardLayoutMode, setWhiteboardLayoutMode] = useState('stage'); // 'stage' | 'split'
  const [stageLayout, setStageLayout] = useState('grid'); // 'grid' | 'spotlight'

  // 3. هوك الوسائط المحلية
  const {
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
  } = useMediaStream();

  // 4. هوك WebRTC وسيرفر الإشارات والدردشة والسبورة والإشراف
  const {
    myPeerId,
    roomId,
    isHost,
    hostPeerId,
    roomConfig,
    isConnectedToSignaling,
    signalingError,
    remotePeers,
    statsMap,
    chatMessages,
    joinRoom: joinWebRTCRoom,
    leaveRoom: leaveWebRTCRoom,
    replaceTrackInAllPeers,
    broadcastMediaState,
    updateRoomConfig,
    sendChatMessage,
    registerWhiteboardListener,
    sendWhiteboardDraw,
    sendWhiteboardClear,
    sendWhiteboardCursor,
    sendWhiteboardSyncRequest,
    sendWhiteboardSyncResponse,
  } = useWebRTC(localStream, userName);

  // تشغيل الكاميرا والمايك عند التحميل
  useEffect(() => {
    startMedia().catch(() => { });
  }, [startMedia]);

  useEffect(() => {
    if (signalingError) {
      setToast({ message: signalingError, type: 'error' });
    }
  }, [signalingError]);

  useEffect(() => {
    if (!roomTransition) return undefined;
    const timer = setTimeout(() => setRoomTransition(null), 1150);
    return () => clearTimeout(timer);
  }, [roomTransition]);

  // فرض تشغيل الكاميرا للمشاركين إذا فعل المشرف سياسة الكاميرا الإلزامية
  useEffect(() => {
    if (isInRoom && !isHost && roomConfig?.mandatoryCamera && isVideoOff) {
      const enabled = forceEnableVideo();
      if (enabled) {
        broadcastMediaState(isAudioMuted, false, isScreenSharing);
        setToast({
          message: t('app.cameraForced'),
          type: 'info',
        });
      }
    }
  }, [
    isInRoom,
    isHost,
    roomConfig?.mandatoryCamera,
    isVideoOff,
    forceEnableVideo,
    broadcastMediaState,
    isAudioMuted,
    isScreenSharing,
    t,
  ]);

  const handleJoinRoom = async (selectedRoomId, userDisplayName, initialRoomConfig) => {
    setUserName(userDisplayName);

    let stream = localStream;
    if (!stream) {
      try {
        stream = await startMedia();
      } catch {
        setToast({ message: t('app.permissionNeeded'), type: 'error' });
        return;
      }
    }

    const url = new URL(window.location);
    url.searchParams.set('room', selectedRoomId);
    window.history.pushState({}, '', url);

    const hasActiveAudio = stream.getAudioTracks().some((t) => t.enabled);
    const hasActiveVideo = stream.getVideoTracks().some((t) => t.enabled);

    joinWebRTCRoom(selectedRoomId, userDisplayName, initialRoomConfig, stream, {
      isAudioMuted: !hasActiveAudio,
      isVideoOff: !hasActiveVideo,
      isScreenSharing: false,
    });
    setIsInRoom(true);
    setRoomTransition({ mode: 'enter', token: Date.now() });
    setToast({
      message: initialRoomConfig?.isSupervised
        ? t('app.joinedSupervised', { room: selectedRoomId })
        : t('app.joined', { room: selectedRoomId }),
      type: 'success',
    });
  };

  const handleToggleAudio = () => {
    const nextMuted = toggleAudio();
    if (isInRoom) broadcastMediaState(nextMuted, isVideoOff, isScreenSharing);
  };

  const handleToggleVideo = () => {
    if (isInRoom && !isHost && roomConfig?.mandatoryCamera) {
      setToast({
        message: t('app.cameraMandatory'),
        type: 'info',
      });
      return;
    }
    const nextOff = toggleVideo();
    if (isInRoom) broadcastMediaState(isAudioMuted, nextOff, isScreenSharing);
  };

  const handleUpdateRoomConfig = useCallback(
    (nextConfig) => {
      updateRoomConfig(nextConfig);
      setToast({
        message: nextConfig.isSupervised ? t('app.supervisionEnabled') : t('app.supervisionDisabled'),
        type: 'info',
      });
    },
    [updateRoomConfig, t]
  );

  const handleToggleScreenShare = async () => {
    try {
      const willShare = !isScreenSharing;
      const success = await toggleScreenShare((newVideoTrack) => {
        replaceTrackInAllPeers(newVideoTrack, 'video');
        broadcastMediaState(isAudioMuted, isVideoOff, willShare);
      });
      if (success) {
        setToast({
          message: t('app.screenShareStarted'),
          type: 'success',
        });
      }
    } catch (err) {
      console.error('[ScreenShare] Error:', err);
      setToast({ message: t('app.screenShareError'), type: 'error' });
    }
  };

  const handleOpenScreenAnnotation = useCallback(() => {
    setIsWhiteboardOpen(true);
    setToast({
      message: t('app.annotationReady'),
      type: 'info',
    });
  }, [t]);

  const handleDeviceChange = async (kind, deviceId) => {
    await switchDevice(kind, deviceId, (newTrack, trackKind) => {
      replaceTrackInAllPeers(newTrack, trackKind);
    });
    setToast({ message: t('app.deviceSwitched'), type: 'info' });
  };

  const handleCopyRoomLink = useCallback(() => {
    const inviteUrl = window.location.href;
    navigator.clipboard
      .writeText(inviteUrl)
      .then(() => {
        setIsCopied(true);
        setToast({ message: t('app.linkCopied'), type: 'success' });
        setTimeout(() => setIsCopied(false), 2500);
      })
      .catch(() => {
        setToast({ message: t('app.linkCopyFailed'), type: 'error' });
      });
  }, [t]);

  const handleLeaveCall = () => {
    leaveWebRTCRoom();
    setIsInRoom(false);
    setIsChatOpen(false);
    setIsWhiteboardOpen(false);
    setRoomTransition({ mode: 'leave', token: Date.now() });

    const url = new URL(window.location);
    url.searchParams.delete('room');
    window.history.pushState({}, '', url);

    setToast({ message: t('app.left'), type: 'info' });
  };

  const [lastSeenCount, setLastSeenCount] = useState(0);
  const unreadCount = isChatOpen ? 0 : Math.max(0, chatMessages.length - lastSeenCount);

  const handleToggleChat = () => {
    setIsChatOpen((prev) => {
      if (!prev) setLastSeenCount(chatMessages.length);
      return !prev;
    });
  };

  const handleToggleWhiteboard = () => {
    setIsWhiteboardOpen((prev) => !prev);
  };

  const handleToggleWhiteboardLayout = (mode) => {
    if (mode) {
      setWhiteboardLayoutMode(mode);
    } else {
      setWhiteboardLayoutMode((prev) => (prev === 'stage' ? 'split' : 'stage'));
    }
  };

  const participantCount = Object.keys(remotePeers).length + 1;

  return (
    <div className="app-root" data-theme={theme}>
      <Toast
        message={toast.message}
        type={toast.type}
        onClose={() => setToast({ message: '', type: 'info' })}
      />

      {roomTransition && (
        <RoomTransition key={roomTransition.token} mode={roomTransition.mode} />
      )}

      {!isInRoom ? (
        <Lobby
          localStream={localStream}
          isAudioMuted={isAudioMuted}
          isVideoOff={isVideoOff}
          audioLevel={audioLevel}
          mediaError={mediaError}
          devices={devices}
          selectedAudioDevice={selectedAudioDevice}
          selectedVideoDevice={selectedVideoDevice}
          onSwitchDevice={handleDeviceChange}
          onToggleAudio={handleToggleAudio}
          onToggleVideo={handleToggleVideo}
          onJoinRoom={handleJoinRoom}
          onOpenSettings={() => setIsSettingsOpen(true)}
          onStartMedia={startMedia}
          isDarkTheme={isDark}
          onToggleTheme={toggleTheme}
        />
      ) : (
        <div className={`call-screen-container ${isChatOpen ? 'has-side-sheet' : ''}`}>
          {/* طبقة الصوت المركزية الدائمة لجميع الأطراف البعيدة (بما في ذلك المشرف) */}
          {Object.values(remotePeers).map((peer) =>
            peer.stream ? (
              <RemotePeerAudio
                key={peer.peerId}
                stream={peer.stream}
                sinkId={selectedAudioOutput}
              />
            ) : null
          )}

          {/* شريط المسرح العلوي المطور */}
          <StageHeader
            roomId={roomId}
            isConnectedToSignaling={isConnectedToSignaling}
            participantCount={participantCount}
            isWhiteboardOpen={isWhiteboardOpen}
            onToggleWhiteboard={handleToggleWhiteboard}
            whiteboardLayoutMode={whiteboardLayoutMode}
            onToggleWhiteboardLayout={handleToggleWhiteboardLayout}
            stageLayout={stageLayout}
            onChangeStageLayout={setStageLayout}
            isDarkTheme={isDark}
            onToggleTheme={toggleTheme}
            onOpenStats={() => setIsStatsOpen(true)}
            onCopyRoomLink={handleCopyRoomLink}
            isCopied={isCopied}
            statsMap={statsMap}
            isHost={isHost}
            roomConfig={roomConfig}
            onUpdateRoomConfig={handleUpdateRoomConfig}
            remotePeers={remotePeers}
            localUserName={userName}
          />

          {/* مساحة العرض الرئيسية */}
          <div className="call-stage-area">
            <main className="call-main-content">
              {isWhiteboardOpen ? (
                whiteboardLayoutMode === 'split' ? (
                  <div className="split-stage-container">
                    <div className="split-whiteboard-pane">
                      <Whiteboard
                        isOpen={isWhiteboardOpen}
                        onClose={() => setIsWhiteboardOpen(false)}
                        layoutMode="split"
                        onToggleLayoutMode={handleToggleWhiteboardLayout}
                        localStream={localStream}
                        userName={userName}
                        isAudioMuted={isAudioMuted}
                        isVideoOff={isVideoOff}
                        isScreenSharing={isScreenSharing}
                        audioLevel={audioLevel}
                        remotePeers={remotePeers}
                        statsMap={statsMap}
                        isDarkTheme={isDark}
                        isHost={isHost}
                        roomConfig={roomConfig}
                        registerWhiteboardListener={registerWhiteboardListener}
                        sendWhiteboardDraw={sendWhiteboardDraw}
                        sendWhiteboardClear={sendWhiteboardClear}
                        sendWhiteboardCursor={sendWhiteboardCursor}
                        sendWhiteboardSyncRequest={sendWhiteboardSyncRequest}
                        sendWhiteboardSyncResponse={sendWhiteboardSyncResponse}
                      />
                    </div>
                    <div className="split-video-pane">
                      <VideoGrid
                        localStream={localStream}
                        userName={userName}
                        isAudioMuted={isAudioMuted}
                        isVideoOff={isVideoOff}
                        isScreenSharing={isScreenSharing}
                        audioLevel={audioLevel}
                        remotePeers={remotePeers}
                        statsMap={statsMap}
                        stageLayout={stageLayout}
                        roomId={roomId}
                        onCopyRoomLink={handleCopyRoomLink}
                        isCopied={isCopied}
                        onOpenScreenAnnotation={handleOpenScreenAnnotation}
                        isHost={isHost}
                        hostPeerId={hostPeerId}
                        roomConfig={roomConfig}
                      />
                    </div>
                  </div>
                ) : (
                  <Whiteboard
                    isOpen={isWhiteboardOpen}
                    onClose={() => setIsWhiteboardOpen(false)}
                    layoutMode="stage"
                    onToggleLayoutMode={handleToggleWhiteboardLayout}
                    localStream={localStream}
                    userName={userName}
                    isAudioMuted={isAudioMuted}
                    isVideoOff={isVideoOff}
                    isScreenSharing={isScreenSharing}
                    audioLevel={audioLevel}
                    remotePeers={remotePeers}
                    statsMap={statsMap}
                    isDarkTheme={isDark}
                    isHost={isHost}
                    roomConfig={roomConfig}
                    registerWhiteboardListener={registerWhiteboardListener}
                    sendWhiteboardDraw={sendWhiteboardDraw}
                    sendWhiteboardClear={sendWhiteboardClear}
                    sendWhiteboardCursor={sendWhiteboardCursor}
                    sendWhiteboardSyncRequest={sendWhiteboardSyncRequest}
                    sendWhiteboardSyncResponse={sendWhiteboardSyncResponse}
                  />
                )
              ) : (
                <VideoGrid
                  localStream={localStream}
                  userName={userName}
                  isAudioMuted={isAudioMuted}
                  isVideoOff={isVideoOff}
                  isScreenSharing={isScreenSharing}
                  audioLevel={audioLevel}
                  remotePeers={remotePeers}
                  statsMap={statsMap}
                  stageLayout={stageLayout}
                  roomId={roomId}
                  onCopyRoomLink={handleCopyRoomLink}
                  isCopied={isCopied}
                  onOpenScreenAnnotation={handleOpenScreenAnnotation}
                  isHost={isHost}
                  hostPeerId={hostPeerId}
                  roomConfig={roomConfig}
                />
              )}
            </main>

            {/* درج الدردشة وقائمة المشاركين الموحد */}
            {isChatOpen && (
              <ChatPanel
                isOpen={isChatOpen}
                onClose={() => setIsChatOpen(false)}
                chatMessages={chatMessages}
                onSendMessage={sendChatMessage}
                userName={userName}
                remotePeers={remotePeers}
                isAudioMuted={isAudioMuted}
                isVideoOff={isVideoOff}
                isHost={isHost}
              />
            )}
          </div>

          {/* شريط التحكم العائم السفلي المطور */}
          <ControlsBar
            isAudioMuted={isAudioMuted}
            isVideoOff={isVideoOff}
            isScreenSharing={isScreenSharing}
            onToggleAudio={handleToggleAudio}
            onToggleVideo={handleToggleVideo}
            onToggleScreenShare={handleToggleScreenShare}
            onOpenSettings={() => setIsSettingsOpen(true)}
            onToggleChat={handleToggleChat}
            unreadCount={unreadCount}
            onLeaveCall={handleLeaveCall}
            isWhiteboardOpen={isWhiteboardOpen}
            onToggleWhiteboard={handleToggleWhiteboard}
            devices={devices}
            selectedAudioDevice={selectedAudioDevice}
            selectedVideoDevice={selectedVideoDevice}
            onDeviceChange={handleDeviceChange}
            isCameraLocked={!isHost && Boolean(roomConfig?.mandatoryCamera)}
          />
        </div>
      )}

      {/* النوافذ المنبثقة */}
      <StatsModal
        isOpen={isStatsOpen}
        onClose={() => setIsStatsOpen(false)}
        statsMap={statsMap}
        remotePeers={remotePeers}
        myPeerId={myPeerId}
        roomId={roomId}
      />

      <DeviceSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        devices={devices}
        selectedAudioDevice={selectedAudioDevice}
        selectedVideoDevice={selectedVideoDevice}
        selectedAudioOutput={selectedAudioOutput}
        onDeviceChange={handleDeviceChange}
      />
    </div>
  );
}

export default App;
