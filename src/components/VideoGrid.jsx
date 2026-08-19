import React, { useState } from 'react';
import { VideoTile } from './VideoTile';
import { Copy, Check, Users } from 'lucide-react';

export function VideoGrid({
  localStream,
  userName,
  isAudioMuted,
  isVideoOff,
  isScreenSharing,
  audioLevel,
  remotePeers,
  statsMap,
  onCopyRoomLink,
  isCopied,
}) {
  const [pinnedPeerId, setPinnedPeerId] = useState(null);

  const remotePeerEntries = Object.entries(remotePeers);
  const totalParticipants = remotePeerEntries.length + 1;

  // تحديد كلاس التخطيط بناءً على عدد المشتركين
  let gridClass = 'grid-1';
  if (pinnedPeerId) {
    gridClass = 'grid-pinned-layout';
  } else if (totalParticipants === 2) {
    gridClass = 'grid-2';
  } else if (totalParticipants === 3) {
    gridClass = 'grid-3';
  } else if (totalParticipants >= 4) {
    gridClass = 'grid-4';
  }

  const handleTogglePin = (peerId) => {
    setPinnedPeerId((prev) => (prev === peerId ? null : peerId));
  };

  return (
    <div className="video-grid-container">
      {/* إشعار الانتظار إذا كان المستخدم بمفرده في الغرفة */}
      {remotePeerEntries.length === 0 && (
        <div className="alone-in-room-banner">
          <div className="banner-content">
            <div className="banner-icon-badge">
              <Users size={20} className="text-cyan-400" />
            </div>
            <div className="banner-text">
              <h4>أنت المشترك الوحيد في هذه الغرفة حالياً</h4>
              <p>شارك رابط الغرفة مع الطرف الآخر أو العميل للبدء فوراً في الاتصال المباشر P2P</p>
            </div>
          </div>
          <button className="btn btn-secondary btn-sm" onClick={onCopyRoomLink}>
            {isCopied ? <Check size={16} className="text-emerald-400" /> : <Copy size={16} />}
            <span>{isCopied ? 'تم نسخ الرابط' : 'نسخ رابط الدعوة'}</span>
          </button>
        </div>
      )}

      {/* شبكة الفيديو التفاعلية */}
      <div className={`video-grid ${gridClass}`}>
        {/* الفيديو المحلي (Local User) */}
        <VideoTile
          stream={localStream}
          userName={userName}
          isLocal={true}
          isAudioMuted={isAudioMuted}
          isVideoOff={isVideoOff}
          isScreenSharing={isScreenSharing}
          audioLevel={audioLevel}
          isPinned={pinnedPeerId === 'local'}
          onTogglePin={() => handleTogglePin('local')}
        />

        {/* فيديوهات المشتركين البعيدين (Remote Peers) */}
        {remotePeerEntries.map(([peerId, peer]) => (
          <VideoTile
            key={peerId}
            stream={peer.stream}
            userName={peer.userName}
            isLocal={false}
            isAudioMuted={peer.isAudioMuted}
            isVideoOff={peer.isVideoOff}
            isScreenSharing={peer.isScreenSharing}
            audioLevel={0}
            stats={statsMap[peerId]}
            isPinned={pinnedPeerId === peerId}
            onTogglePin={() => handleTogglePin(peerId)}
          />
        ))}
      </div>
    </div>
  );
}
