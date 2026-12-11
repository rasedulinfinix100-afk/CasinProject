'use client';

import { useEffect, useRef, useState } from 'react';

type ChatMessage = { id: number; user: string; time: string; text: string; avatar: string; likes: number; mine?: boolean };

const initialMessages: ChatMessage[] = [
  { id: 1, user: 'x***3', time: '15:15:02', text: 'Sure sot inbxxx\n🙂', avatar: '👤', likes: 0 },
  { id: 2, user: 'x***3', time: '15:15:18', text: 'Good luck everyone! 🚀', avatar: '👤', likes: 0 },
  { id: 3, user: 'x***3', time: '15:15:34', text: 'Sure sot inbxxx\n🙂', avatar: '👤', likes: 0 },
  { id: 4, user: 'x***3', time: '15:15:50', text: 'Good round 🔥', avatar: '👤', likes: 0 },
  { id: 5, user: 'x***3', time: '15:16:05', text: 'Let’s go! ✈️', avatar: '👤', likes: 0 },
  { id: 6, user: 'captain', time: '15:16:36', text: 'Awesome! 🌟', avatar: '🧑‍✈️', likes: 0 },
];

export default function AviatorChat({ onClose }: { onClose: () => void }) {
  const [messages, setMessages] = useState(initialMessages);
  const [draft, setDraft] = useState('');
  const [liked, setLiked] = useState<number[]>([]);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, []);

  const send = () => {
    const text = draft.trim();
    if (!text) return;
    const now = new Date();
    const time = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    setMessages(current => [...current, { id: Date.now(), user: 'You', time, text, avatar: '🙂', likes: 0, mine: true }]);
    setDraft('');
    requestAnimationFrame(() => { if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight; });
  };

  const toggleLike = (id: number) => setLiked(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);

  return (
    <section className="aviator-chat-overlay" role="dialog" aria-modal="true" aria-label="Game chat">
      <div className="aviator-chat-topbar">
        <button className="aviator-chat-info" type="button" aria-label="Chat information" title="Public game chat">i</button>
        <div className="aviator-chat-online">Online: <strong>1,944</strong></div>
        <button className="aviator-chat-close" type="button" aria-label="Close chat" onClick={onClose}>×</button>
      </div>
      <div className="aviator-chat-messages" ref={listRef}>
        {messages.map(message => (
          <article className={message.mine ? 'aviator-chat-row is-mine' : 'aviator-chat-row'} key={message.id}>
            <div className="aviator-chat-avatar">{message.avatar}</div>
            <div className="aviator-chat-bubble">
              <div className="aviator-chat-meta"><strong>{message.user}</strong><time>{message.time}</time></div>
              <p>{message.text}</p>
            </div>
            <button className={liked.includes(message.id) ? 'aviator-chat-like is-liked' : 'aviator-chat-like'} type="button" aria-label="Like message" onClick={() => toggleLike(message.id)}>
              ♥{message.likes + (liked.includes(message.id) ? 1 : 0) > 0 && <small>{message.likes + (liked.includes(message.id) ? 1 : 0)}</small>}
            </button>
          </article>
        ))}
      </div>
      <form className="aviator-chat-composer" onSubmit={event => { event.preventDefault(); send(); }}>
        <textarea value={draft} maxLength={160} rows={2} placeholder="Your message..." onChange={event => setDraft(event.target.value)} aria-label="Your message" />
        <div className="aviator-chat-compose-bottom">
          <span>Aa {draft.length}/160</span>
          <button type="submit" disabled={!draft.trim()} aria-label="Send message">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11.2 20.4 3.8c.8-.3 1.5.4 1.2 1.2l-7.4 17.4c-.3.8-1.4.8-1.7 0l-2.1-6.4-6.4-2.1c-.8-.3-.8-1.4 0-1.7Zm7.7 3.4 3.7-3.7" /></svg>
          </button>
        </div>
      </form>
    </section>
  );
}
