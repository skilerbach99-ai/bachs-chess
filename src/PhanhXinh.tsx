import { useEffect, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import type { ChessSession } from './account';

type ChatRole = 'user' | 'assistant';
type ChatMessage = { id: string; role: ChatRole; content: string; createdAt: number };

type Props = {
  session: ChessSession | null;
  onSignIn: () => void;
  onSignUp: () => void;
};

const SUPABASE_URL = String(import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
const SUPABASE_KEY = String(import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '');
const SUGGESTIONS = [
  'Giải thích một khai cuộc cờ vua cho người mới',
  'Lập kế hoạch luyện cờ vua trong 30 ngày',
  'Giúp tôi viết một email chuyên nghiệp',
  'Giải thích một vấn đề khó theo cách dễ hiểu',
];

function makeId() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : String(Date.now()) + Math.random().toString(36).slice(2);
}

function loadHistory(key: string | null): ChatMessage[] {
  if (!key || typeof localStorage === 'undefined') return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is ChatMessage =>
      item && (item.role === 'user' || item.role === 'assistant') &&
      typeof item.content === 'string' && typeof item.id === 'string'
    ).slice(-20);
  } catch {
    return [];
  }
}

export function PhanhXinh({ session, onSignIn, onSignUp }: Props) {
  const storageKey = session ? `phanh-xinh-chat-v1:${session.user.id}` : null;
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadHistory(storageKey));
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (storageKey) {
      try { localStorage.setItem(storageKey, JSON.stringify(messages.slice(-20))); } catch { /* storage may be unavailable */ }
    }
  }, [messages, storageKey]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, busy]);

  async function sendMessage(rawText: string) {
    const content = rawText.trim();
    if (!content || busy) return;
    if (!session) { setError('Bạn cần đăng nhập để trò chuyện với Phanh Xinh.'); return; }
    if (content.length > 2400) { setError('Mỗi câu hỏi tối đa 2.400 ký tự nhé.'); return; }
    if (!SUPABASE_URL || !SUPABASE_KEY) { setError('Kết nối máy chủ của trợ lý chưa được cấu hình.'); return; }

    setError('');
    setDraft('');
    const userMessage: ChatMessage = { id: makeId(), role: 'user', content, createdAt: Date.now() };
    const nextMessages = [...messages, userMessage].slice(-20);
    setMessages(nextMessages);
    setBusy(true);

    try {
      const response = await fetch(`${SUPABASE_URL}/functions/v1/phanh-xinh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          messages: nextMessages.slice(-12).map(({ role, content: text }) => ({ role, content: text })),
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(typeof payload.error === 'string' ? payload.error : `Trợ lý chưa phản hồi (mã ${response.status}).`);
      }
      const answer = typeof payload.answer === 'string' ? payload.answer.trim() : '';
      if (!answer) throw new Error('Phanh Xinh chưa tạo được câu trả lời. Bạn thử gửi lại nhé.');
      const assistantMessage: ChatMessage = { id: makeId(), role: 'assistant', content: answer, createdAt: Date.now() };
      setMessages(current => [...current, assistantMessage].slice(-20));
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Không thể kết nối đến Phanh Xinh.';
      setError(message);
    } finally {
      setBusy(false);
      textareaRef.current?.focus();
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendMessage(draft);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void sendMessage(draft);
    }
  }

  function clearConversation() {
    setMessages([]);
    setError('');
    if (storageKey) {
      try { localStorage.removeItem(storageKey); } catch { /* storage may be unavailable */ }
    }
  }

  const displayName = session?.user.user_metadata?.display_name || session?.user.email?.split('@')[0] || 'Bạn';

  return <section className="phanh-page">
    <header className="phanh-hero">
      <div className="phanh-identity">
        <div className="phanh-avatar" aria-hidden="true"><span>✿</span><i/></div>
        <div>
          <div className="phanh-kicker">BÁCH'S CHESS · AI ASSISTANT</div>
          <h2>Phanh Xinh</h2>
          <p>Người bạn đồng hành thông minh, luôn sẵn sàng lắng nghe và giải đáp.</p>
        </div>
      </div>
      <div className="phanh-status"><i/> TRỢ LÝ AI</div>
    </header>

    {!session ? <div className="phanh-login-gate">
      <div className="phanh-gate-icon">✦</div>
      <h3>Chào bạn, mình là Phanh Xinh!</h3>
      <p>Đăng nhập hoặc tạo tài khoản Bách's Chess để bắt đầu trò chuyện. Việc yêu cầu đăng nhập giúp hạn chế spam và bảo vệ hạn mức sử dụng AI.</p>
      <div className="phanh-gate-actions"><button className="secondary" onClick={onSignIn}>Đăng nhập</button><button className="primary" onClick={onSignUp}>Tạo tài khoản miễn phí</button></div>
    </div> : <>
      <div className="phanh-chat-toolbar">
        <div><b>Cuộc trò chuyện</b><span>Xin chào {displayName}, hôm nay mình có thể giúp gì cho bạn?</span></div>
        <button type="button" onClick={clearConversation} disabled={!messages.length || busy} title="Xóa lịch sử cuộc trò chuyện">↺ Cuộc trò chuyện mới</button>
      </div>
      <div className="phanh-chat-window" aria-live="polite">
        {!messages.length ? <div className="phanh-welcome">
          <div className="phanh-welcome-mark">✿</div>
          <h3>Rất vui được gặp bạn!</h3>
          <p>Mình là Phanh Xinh. Bạn có thể hỏi về cờ vua, học tập, công việc, công nghệ, viết lách hoặc bất cứ điều gì bạn đang tò mò.</p>
          <div className="phanh-suggestions">{SUGGESTIONS.map(item => <button key={item} type="button" onClick={() => void sendMessage(item)} disabled={busy}>{item}<span>↗</span></button>)}</div>
        </div> : <div className="phanh-message-list">
          {messages.map(message => <article className={`phanh-message ${message.role}`} key={message.id}>
            {message.role === 'assistant' && <div className="phanh-message-avatar">✿</div>}
            <div className="phanh-message-content">
              <div className="phanh-message-label">{message.role === 'assistant' ? 'PHANH XINH' : 'BẠN'}</div>
              <p>{message.content}</p>
            </div>
          </article>)}
          {busy && <article className="phanh-message assistant"><div className="phanh-message-avatar">✿</div><div className="phanh-message-content"><div className="phanh-message-label">PHANH XINH</div><div className="phanh-typing"><i/><i/><i/><span>Đang suy nghĩ…</span></div></div></article>}
          <div ref={endRef}/>
        </div>}
      </div>
      {error && <div className="phanh-error" role="alert">{error}</div>}
      <form className="phanh-composer" onSubmit={submit}>
        <textarea ref={textareaRef} value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={handleKeyDown} placeholder="Nhắn tin cho Phanh Xinh… (Enter để gửi, Shift + Enter để xuống dòng)" rows={2} maxLength={2400} disabled={busy}/>
        <div className="phanh-composer-bottom"><span>{draft.length}/2.400 · Nội dung câu hỏi được gửi đến dịch vụ AI để tạo câu trả lời.</span><button className="primary" type="submit" disabled={busy || !draft.trim()}>{busy ? 'Đang gửi…' : 'Gửi câu hỏi ↗'}</button></div>
      </form>
    </>}
    <div className="phanh-footnote">Phanh Xinh có thể mắc lỗi; hãy kiểm tra lại thông tin quan trọng. Lịch sử trò chuyện được lưu trên trình duyệt này.</div>
  </section>;
}
