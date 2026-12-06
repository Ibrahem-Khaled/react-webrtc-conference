import React, { useState, useRef, useEffect } from 'react';
import {
  MessageSquare,
  Users,
  Send,
  X,
  Mic,
  MicOff,
  Video,
  VideoOff,
  Smile,
  ShieldCheck,
} from 'lucide-react';
import { useLanguage } from '../i18n/useLanguage';
import { getAvatarTone, getInitial } from '../utils/avatar';

export function ChatPanel({
  isOpen,
  onClose,
  chatMessages = [],
  onSendMessage,
  userName = 'أنت',
  remotePeers = {},
  isAudioMuted = false,
  isVideoOff = false,
  isHost = false,
}) {
  const { t, locale } = useLanguage();
  const [activeTab, setActiveTab] = useState('chat');
  const [text, setText] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const messagesEndRef = useRef(null);

  const quickEmojis = ['👍', '❤️', '👏', '🎉', '🔥', '💡', '🚀', '🙌'];

  useEffect(() => {
    if (activeTab === 'chat' && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages, activeTab]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    onSendMessage(text.trim());
    setText('');
    setShowEmojiPicker(false);
  };

  const handleSendEmoji = (emoji) => {
    onSendMessage(emoji);
    setShowEmojiPicker(false);
  };

  if (!isOpen) return null;

  const peerList = Object.values(remotePeers);
  const totalParticipants = peerList.length + 1;

  return (
    <aside className="side-sheet" aria-label={`${t('common.chat')} · ${t('common.people')}`}>
      <header className="side-sheet__head">
        <div className="side-tabs" role="tablist" aria-label={`${t('common.chat')} · ${t('common.people')}`}>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'chat'}
            className={`side-tab ${activeTab === 'chat' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('chat')}
          >
            <MessageSquare size={15} />
            <span>{t('common.chat')}</span>
            {chatMessages.length > 0 && <em>{chatMessages.length}</em>}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'participants'}
            className={`side-tab ${activeTab === 'participants' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('participants')}
          >
            <Users size={15} />
            <span>{t('common.people')}</span>
            <em>{totalParticipants}</em>
          </button>
        </div>

        <button type="button" className="round-button round-button--small" onClick={onClose} aria-label={t('common.close')}>
          <X size={16} />
        </button>
      </header>

      {activeTab === 'chat' ? (
        <>
          <div className="chat-scroll">
            {chatMessages.length === 0 ? (
              <div className="chat-empty">
                <div className="chat-empty__mark">
                  <MessageSquare size={24} />
                </div>
                <h3>{t('chat.emptyTitle')}</h3>
                <p>{t('chat.emptyDesc')}</p>
              </div>
            ) : (
              chatMessages.map((msg) => {
                const isMine = msg.isLocal;
                const tone = getAvatarTone(msg.userName || userName);
                return (
                  <div key={msg.id} className={`chat-line ${isMine ? 'is-mine' : ''}`}>
                    {!isMine && (
                      <span
                        className="chat-line__avatar"
                        style={{ background: tone.background, color: tone.foreground }}
                      >
                        {getInitial(msg.userName || t('common.participant'))}
                      </span>
                    )}
                    <div className="chat-line__body">
                      <div className="chat-line__meta">
                        <strong>{isMine ? t('common.you') : msg.userName}</strong>
                        <time>
                          {new Date(msg.timestamp).toLocaleTimeString(locale, {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </time>
                      </div>
                      <p className="chat-line__text">{msg.message}</p>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {showEmojiPicker && (
            <div className="emoji-row">
              {quickEmojis.map((emoji) => (
                <button key={emoji} type="button" onClick={() => handleSendEmoji(emoji)}>
                  {emoji}
                </button>
              ))}
            </div>
          )}

          <form className="chat-composer" onSubmit={handleSubmit}>
            <button
              type="button"
              className="composer-icon"
              onClick={() => setShowEmojiPicker((prev) => !prev)}
              aria-label={t('chat.emoji')}
            >
              <Smile size={18} />
            </button>

            <input
              type="text"
              className="composer-input"
              placeholder={t('chat.placeholder')}
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-label={t('chat.placeholder')}
            />

            <button
              type="submit"
              className="composer-send"
              disabled={!text.trim()}
              aria-label={t('chat.send')}
            >
              <Send size={16} />
            </button>
          </form>
        </>
      ) : (
        <div className="people-list">
          <div className="person-row">
            <span
              className="person-row__avatar"
              style={{
                background: getAvatarTone(userName).background,
                color: getAvatarTone(userName).foreground,
              }}
            >
              {getInitial(userName)}
            </span>
            <div className="person-row__main">
              <strong>
                {userName} <em>{t('common.you')}</em>
              </strong>
              <span>
                {isHost ? (
                  <>
                    <ShieldCheck size={11} /> {t('chat.hostRole')}
                  </>
                ) : (
                  t('chat.personRole')
                )}
              </span>
            </div>
            <div className="person-row__media">
              {isAudioMuted ? <MicOff size={15} /> : <Mic size={15} />}
              {isVideoOff ? <VideoOff size={15} /> : <Video size={15} />}
            </div>
          </div>

          {peerList.map((peer) => (
            <div key={peer.peerId} className="person-row">
              <span
                className="person-row__avatar"
                style={{
                  background: getAvatarTone(peer.userName || '').background,
                  color: getAvatarTone(peer.userName || '').foreground,
                }}
              >
                {getInitial(peer.userName || t('common.participant'))}
              </span>
              <div className="person-row__main">
                <strong>{peer.userName || t('common.participant')}</strong>
                <span>
                  {peer.isHost ? (
                    <>
                      <ShieldCheck size={11} /> {t('chat.hostRole')}
                    </>
                  ) : (
                    t('chat.p2pRole')
                  )}
                </span>
              </div>
              <div className="person-row__media">
                {peer.isAudioMuted ? <MicOff size={15} /> : <Mic size={15} />}
                {peer.isVideoOff ? <VideoOff size={15} /> : <Video size={15} />}
              </div>
            </div>
          ))}
        </div>
      )}
    </aside>
  );
}
