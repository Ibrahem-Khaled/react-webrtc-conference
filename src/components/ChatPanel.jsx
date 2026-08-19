import React, { useState, useRef, useEffect } from 'react';
import { MessageCircle, Send, X } from 'lucide-react';

export function ChatPanel({ isOpen, onClose, chatMessages, onSendMessage }) {
  const [text, setText] = useState('');
  const messagesEndRef = useRef(null);

  // تمرير تلقائي عند وصول رسالة جديدة
  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    onSendMessage(text);
    setText('');
  };

  if (!isOpen) return null;

  return (
    <div className="chat-panel">
      <div className="chat-header">
        <div className="chat-title-group">
          <MessageCircle size={18} className="text-cyan-400" />
          <span className="chat-title">الدردشة الكتابية</span>
          <span className="chat-count">{chatMessages.length}</span>
        </div>
        <button className="chat-close-btn" onClick={onClose}>
          <X size={18} />
        </button>
      </div>

      <div className="chat-messages-area">
        {chatMessages.length === 0 ? (
          <div className="chat-empty">
            <MessageCircle size={28} className="text-cyan-400" />
            <p>لم يتم إرسال أي رسائل بعد</p>
            <p className="text-muted">أرسل رسالة للبدء في المحادثة الكتابية</p>
          </div>
        ) : (
          chatMessages.map((msg) => (
            <div
              key={msg.id}
              className={`chat-message ${msg.isLocal ? 'chat-msg-local' : 'chat-msg-remote'}`}
            >
              <div className="chat-msg-header">
                <span className="chat-msg-sender">{msg.isLocal ? 'أنت' : msg.userName}</span>
                <span className="chat-msg-time">
                  {msg.timestamp.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
              <p className="chat-msg-text">{msg.message}</p>
            </div>
          ))
        )}
        <div ref={messagesEndRef} />
      </div>

      <form className="chat-input-area" onSubmit={handleSubmit}>
        <input
          type="text"
          className="chat-input"
          placeholder="اكتب رسالة..."
          value={text}
          onChange={(e) => setText(e.target.value)}
          autoFocus
        />
        <button type="submit" className="chat-send-btn" disabled={!text.trim()}>
          <Send size={18} />
        </button>
      </form>
    </div>
  );
}
