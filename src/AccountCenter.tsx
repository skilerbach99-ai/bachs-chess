import { useEffect, useState } from 'react';
import type { ChessProfile, ChessSession } from './account';

type Props = {
  open: boolean; onClose: () => void; initialMode?: 'signin' | 'signup'; session: ChessSession | null; profile: ChessProfile | null;
  rating: number; gamesPlayed: number; busy: boolean; notice: string; configured: boolean;
  onSignIn: (email: string, password: string) => Promise<void>;
  onSignUp: (email: string, password: string, name: string) => Promise<unknown>;
  onResendConfirmation: (email: string) => Promise<void>;
  onSignOut: () => Promise<void>;
};

export function AccountCenter(p: Props) {
  const [mode, setMode] = useState<'signin' | 'signup'>(p.initialMode || 'signup');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  useEffect(() => {
    if (p.open && !p.session) {
      setMode(p.initialMode || 'signup');
      setLocalError('');
      setPassword('');
      setConfirmPassword('');
      setShowPassword(false);
    }
  }, [p.open, p.initialMode, p.session]);
  const [localError, setLocalError] = useState('');
  if (!p.open) return null;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setLocalError('');
    if (!p.configured) { setLocalError('Tính năng tài khoản trực tuyến cần cấu hình Supabase. Hãy làm theo tệp SUPABASE_SETUP.md đi kèm dự án.'); return; }
    if (password.length < 8) { setLocalError('Mật khẩu cần ít nhất 8 ký tự.'); return; }
    if (mode === 'signup' && password !== confirmPassword) { setLocalError('Mật khẩu nhập lại chưa khớp.'); return; }
    if (mode === 'signup' && name.trim().length < 2) { setLocalError('Vui lòng nhập tên kỳ thủ ít nhất 2 ký tự.'); return; }
    try { if (mode === 'signup') await p.onSignUp(email.trim(), password, name.trim()); else await p.onSignIn(email.trim(), password); }
    catch (err) { setLocalError(err instanceof Error ? err.message : 'Có lỗi xảy ra.'); }
  };
  return <div className="account-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) p.onClose(); }}>
    <section className="account-dialog" role="dialog" aria-modal="true" aria-labelledby="account-title">
      <button className="account-close" onClick={p.onClose} aria-label="Đóng">×</button>
      <div className="account-eyebrow">BÁCH'S CHESS · PLAYER IDENTITY</div>
      {p.session ? <>
        <div className="account-avatar">♞</div><h2 id="account-title">Xin chào, {p.profile?.display_name || p.session.user.user_metadata?.display_name || 'Kỳ thủ'}!</h2>
        <p className="account-email">{p.session.user.email}</p>
        <div className="account-rating-card"><span>RATING ELO HIỆN TẠI</span><strong>{p.rating}</strong><small>{p.gamesPlayed} trận đã ghi nhận</small></div>
        <div className="account-stats"><div><b>{p.profile?.wins ?? '—'}</b><span>Thắng</span></div><div><b>{p.profile?.draws ?? '—'}</b><span>Hòa</span></div><div><b>{p.profile?.losses ?? '—'}</b><span>Thua</span></div></div>
        <button className="account-submit" disabled={p.busy} onClick={() => void p.onSignOut()}>{p.busy ? 'Đang xử lý…' : 'Đăng xuất'}</button>
      </> : <>
        <div className="account-avatar">♞</div><h2 id="account-title">{mode === 'signup' ? 'Tạo tài khoản mới' : 'Chào mừng trở lại!'}</h2>
        <p className="account-subtitle">{mode === 'signup' ? 'Đăng ký miễn phí để lưu Elo, lịch sử trận đấu và tiến độ học tập.' : 'Đăng nhập để tiếp tục hành trình và đồng bộ hồ sơ kỳ thủ của bạn.'}</p>
        <div className="account-tabs" role="tablist" aria-label="Chọn đăng ký hoặc đăng nhập">
          <button type="button" role="tab" aria-selected={mode === 'signin'} className={mode === 'signin' ? 'active' : ''} onClick={() => { setMode('signin'); setLocalError(''); }}>ĐĂNG NHẬP</button>
          <button type="button" role="tab" aria-selected={mode === 'signup'} className={mode === 'signup' ? 'active' : ''} onClick={() => { setMode('signup'); setLocalError(''); }}>ĐĂNG KÝ MIỄN PHÍ</button>
        </div>
        <form onSubmit={submit}>
          {mode === 'signup' && <label>Tên kỳ thủ<input value={name} onChange={e => setName(e.target.value)} placeholder="Tên hiển thị" required minLength={2} maxLength={32}/></label>}
          <label>Email<input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" required autoComplete="email"/></label>
          <label>Mật khẩu
            <div className="account-password-field"><input type={showPassword ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} placeholder={mode === 'signup' ? 'Tạo mật khẩu từ 8 ký tự' : 'Nhập mật khẩu'} required minLength={8} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}/><button type="button" onClick={() => setShowPassword(v => !v)}>{showPassword ? 'Ẩn' : 'Hiện'}</button></div>
          </label>
          {mode === 'signup' && <label>Nhập lại mật khẩu<input type={showPassword ? 'text' : 'password'} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} placeholder="Nhập lại mật khẩu để kiểm tra" required minLength={8} autoComplete="new-password"/></label>}
          {(localError || p.notice) && <div className="account-notice">{localError || p.notice}</div>}
          {mode === 'signup' && (p.notice.toLowerCase().includes('xác nhận') || p.notice.toLowerCase().includes('hết hạn')) && <button type="button" className="account-submit" disabled={p.busy || !email.trim()} onClick={() => { setLocalError(''); void p.onResendConfirmation(email.trim()).catch(err => setLocalError(err instanceof Error ? err.message : 'Không thể gửi lại email xác nhận.')); }}>{p.busy ? 'Đang gửi…' : 'Gửi lại email xác nhận'}</button>}
          <button className="account-submit" disabled={p.busy}>{p.busy ? 'Đang xử lý…' : mode === 'signup' ? 'Tạo tài khoản miễn phí →' : 'Đăng nhập →'}</button>
        </form>
        <p className="account-switch-hint">{mode === 'signup' ? <>Đã có tài khoản? <button type="button" onClick={() => { setMode('signin'); setLocalError(''); }}>Đăng nhập tại đây</button></> : <>Chưa có tài khoản? <button type="button" onClick={() => { setMode('signup'); setLocalError(''); }}>Đăng ký miễn phí</button></>}</p>
        <p className="account-privacy">Mật khẩu được Supabase Auth quản lý an toàn. Elo là xếp hạng nội bộ của Bách’s Chess, không phải Elo FIDE.</p>
      </>}
    </section>
  </div>;
}
