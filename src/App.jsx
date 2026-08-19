/**
 * =========================================================================
 *  التطبيق الرئيسي - WebRTC Enterprise Video Conference Engine
 * =========================================================================
 */

import React, { useState, useEffect, useCallback } from 'react';
import { useMediaStream } from './hooks/useMediaStream';
import { useWebRTC } from './hooks/useWebRTC';
import { useTheme } from './hooks/useTheme';
import { Lobby } from './components/Lobby';
import { VideoGrid } from './components/VideoGrid';
import { ControlsBar } from './components/ControlsBar';
import { StatsModal } from './components/StatsModal';
import { DeviceSettingsModal } from './components/DeviceSettingsModal';
import { ChatPanel } from './components/ChatPanel';
import { Toast } from './components/Toast';
import { Whiteboard } from './components/Whiteboard/Whiteboard';
import { ShieldCheck, Activity, Users, PenTool, Sun, Moon } from 'lucide-react';
import './index.css';

function App() {
  const [userName, setUserName] = useState('');
  const [isInRoom, setIsInRoom] = useState(false);
  const [isStatsOpen, setIsStatsOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [toast, setToast] = useState({ message: '', type: 'info' });
  const [isCopied, setIsCopied] = useState(false);

  // 1. هوك الوضع الليلي / النهاري
  const { theme, isDark, toggleTheme } = useTheme();

  // 2. حالة السبورة الذكية التفاعلية
  const [isWhiteboardOpen, setIsWhiteboardOpen] = useState(false);
  const [whiteboardLayoutMode, setWhiteboardLayoutMode] = useState('stage'); // 'stage' | 'split'

  // 3. هوك الوسائط المحلية
  const {
    localStream,
    isAudioMuted,
    isVideoOff,
    isScreenSharing,
    devices,
    selectedAudioDevice,
    selectedVideoDevice,
    mediaError,
    audioLevel,
    startMedia,
    toggleAudio,
    toggleVideo,
    toggleScreenShare,
    switchDevice,
  } = useMediaStream();

  // 4. هوك WebRTC وسيرفر الإشارات والدردشة والسبورة
  const {
    myPeerId,
    roomId,
    isConnectedToSignaling,
    signalingError,
    remotePeers,
    statsMap,
    chatMessages,
    joinRoom: joinWebRTCRoom,
    leaveRoom: leaveWebRTCRoom,
    replaceTrackInAllPeers,
    broadcastMediaState,
    sendChatMessage,
    registerWhiteboardListener,
    sendWhiteboardDraw,
    sendWhiteboardClear,
    sendWhiteboardCursor,
    sendWhiteboardSyncRequest,
    sendWhiteboardSyncResponse,
  } = useWebRTC(localStream, userName);

  // تشغيل الكاميرا والمايكروفون عند فتح الصفحة
  useEffect(() => {
    startMedia().catch(() => {});
  }, [startMedia]);

  useEffect(() => {
    if (signalingError) {
      setToast({ message: signalingError, type: 'error' });
    }
  }, [signalingError]);

  const handleJoinRoom = async (selectedRoomId, userDisplayName) => {
    setUserName(userDisplayName);

    let stream = localStream;
    if (!stream) {
      try {
        stream = await startMedia();
      } catch {
        setToast({ message: 'يرجى السماح بالوصول للكاميرا أو المايك أولاً.', type: 'error' });
        return;
      }
    }

    const url = new URL(window.location);
    url.searchParams.set('room', selectedRoomId);
    window.history.pushState({}, '', url);

    joinWebRTCRoom(selectedRoomId, userDisplayName);
    setIsInRoom(true);
    setToast({ message: `تم الانضمام للغرفة: ${selectedRoomId}`, type: 'success' });
  };

  const handleToggleAudio = () => {
    const nextMuted = toggleAudio();
    if (isInRoom) broadcastMediaState(nextMuted, isVideoOff, isScreenSharing);
  };

  const handleToggleVideo = () => {
    const nextOff = toggleVideo();
    if (isInRoom) broadcastMediaState(isAudioMuted, nextOff, isScreenSharing);
  };

  const handleToggleScreenShare = async () => {
    await toggleScreenShare((newVideoTrack) => {
      replaceTrackInAllPeers(newVideoTrack, 'video');
      broadcastMediaState(isAudioMuted, isVideoOff, !isScreenSharing);
    });
  };

  const handleDeviceChange = async (kind, deviceId) => {
    await switchDevice(kind, deviceId, (newTrack, trackKind) => {
      replaceTrackInAllPeers(newTrack, trackKind);
    });
  };

  const handleCopyRoomLink = useCallback(() => {
    const inviteUrl = window.location.href;
    navigator.clipboard.writeText(inviteUrl).then(() => {
      setIsCopied(true);
      setToast({ message: 'تم نسخ رابط الغرفة إلى الحافظة بنجاح!', type: 'success' });
      setTimeout(() => setIsCopied(false), 2500);
    }).catch(() => {
      setToast({ message: 'تعذر نسخ الرابط تلقائياً', type: 'error' });
    });
  }, []);

  const handleLeaveCall = () => {
    leaveWebRTCRoom();
    setIsInRoom(false);
    setIsChatOpen(false);
    setIsWhiteboardOpen(false);

    const url = new URL(window.location);
    url.searchParams.delete('room');
    window.history.pushState({}, '', url);

    setToast({ message: 'تمت مغادرة المكالمة.', type: 'info' });
  };

  const [lastSeenCount, setLastSeenCount] = useState(0);
  const unreadCount = isChatOpen ? 0 : chatMessages.length - lastSeenCount;

  const handleToggleChat = () => {
    setIsChatOpen((prev) => {
      if (!prev) setLastSeenCount(chatMessages.length);
      return !prev;
    });
  };

  const handleToggleWhiteboard = () => {
    setIsWhiteboardOpen((prev) => !prev);
  };

  const handleToggleWhiteboardLayout = () => {
    setWhiteboardLayoutMode((prev) => (prev === 'stage' ? 'split' : 'stage'));
  };

  const participantCount = Object.keys(remotePeers).length + 1;

  return (
    <div className="app-root" data-theme={theme}>
      <Toast
        message={toast.message}
        type={toast.type}
        onClose={() => setToast({ message: '', type: 'info' })}
      />

      {!isInRoom ? (
        <Lobby
          localStream={localStream}
          isAudioMuted={isAudioMuted}
          isVideoOff={isVideoOff}
          audioLevel={audioLevel}
          mediaError={mediaError}
          onToggleAudio={handleToggleAudio}
          onToggleVideo={handleToggleVideo}
          onJoinRoom={handleJoinRoom}
          onOpenSettings={() => setIsSettingsOpen(true)}
          onStartMedia={startMedia}
          isDarkTheme={isDark}
          onToggleTheme={toggleTheme}
        />
      ) : (
        <div className="call-screen-container">
          {/* الشريط العلوي */}
          <header className="call-top-header">
            <div className="call-header-left">
              <div className="live-status-pill">
                <span className="live-indicator-dot" />
                <span className="live-status-text">
                  {isConnectedToSignaling ? 'مباشر (P2P Mesh)' : 'جاري الاتصال...'}
                </span>
              </div>
              <div className="room-id-pill font-mono">
                <ShieldCheck size={15} className="text-emerald-400" />
                <span>{roomId}</span>
              </div>
            </div>

            <div className="call-header-right">
              {/* زر السبورة الذكية في الهيدر */}
              <button
                className={`header-btn ${isWhiteboardOpen ? 'header-btn-active' : ''}`}
                onClick={handleToggleWhiteboard}
                title={isWhiteboardOpen ? 'إغلاق السبورة الذكية' : 'فتح السبورة الذكية'}
              >
                <PenTool size={16} className="text-cyan-400" />
                <span>{isWhiteboardOpen ? 'السبورة نشطة' : 'السبورة الذكية'}</span>
              </button>

              <div className="room-id-pill">
                <Users size={15} className="text-cyan-400" />
                <span>{participantCount} مشارك</span>
              </div>

              {/* زر تبديل الثيم في الهيدر */}
              <button
                className="header-btn"
                onClick={toggleTheme}
                title={isDark ? 'التبديل للوضع النهاري' : 'التبديل للوضع الليلي'}
              >
                {isDark ? <Sun size={16} className="text-amber-400" /> : <Moon size={16} className="text-violet-500" />}
              </button>

              <button
                className="header-btn"
                onClick={() => setIsStatsOpen(true)}
                title="إحصائيات الاتصال WebRTC"
              >
                <Activity size={16} className="text-cyan-400" />
                <span>تشخيص WebRTC</span>
              </button>
            </div>
          </header>

          {/* مساحة العرض الرئيسية */}
          <div className="call-stage-area">
            <main className={`call-main-content ${isWhiteboardOpen && whiteboardLayoutMode === 'split' ? 'split-layout-active' : ''}`}>
              {/* وضع السبورة الذكية */}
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
                        roomId={roomId}
                        onCopyRoomLink={handleCopyRoomLink}
                        isCopied={isCopied}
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
                  roomId={roomId}
                  onCopyRoomLink={handleCopyRoomLink}
                  isCopied={isCopied}
                />
              )}
            </main>

            {/* درج الدردشة الجانبي */}
            {isChatOpen && (
              <aside className="call-sidebar-drawer">
                <ChatPanel
                  isOpen={isChatOpen}
                  onClose={() => setIsChatOpen(false)}
                  chatMessages={chatMessages}
                  onSendMessage={sendChatMessage}
                  userName={userName}
                />
              </aside>
            )}
          </div>

          {/* شريط التحكم العائم السفلي */}
          <ControlsBar
            isAudioMuted={isAudioMuted}
            isVideoOff={isVideoOff}
            isScreenSharing={isScreenSharing}
            onToggleAudio={handleToggleAudio}
            onToggleVideo={handleToggleVideo}
            onToggleScreenShare={handleToggleScreenShare}
            onOpenSettings={() => setIsSettingsOpen(true)}
            onOpenStats={() => setIsStatsOpen(true)}
            onCopyRoomLink={handleCopyRoomLink}
            onToggleChat={handleToggleChat}
            unreadCount={unreadCount}
            onLeaveCall={handleLeaveCall}
            isCopied={isCopied}
            isWhiteboardOpen={isWhiteboardOpen}
            onToggleWhiteboard={handleToggleWhiteboard}
            isDarkTheme={isDark}
            onToggleTheme={toggleTheme}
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
        onDeviceChange={handleDeviceChange}
      />
    </div>
  );
}

export default App;
