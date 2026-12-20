import { useEffect, useMemo, useState } from 'react';
import {
  adminAdjustElo, adminSetBan, fetchAdminAudit, fetchAdminUsers, adminAdjustWallet, fetchAdminWalletAudit,
  type AdminAuditEntry, type AdminWalletAuditEntry, type AdminUser, type ChessSession
} from './account';

type Props={session:ChessSession;selfUserId:string};

const dateText=(value:string|null|undefined)=>{
  if(!value)return 'Chưa có';
  const date=new Date(value);
  return Number.isNaN(date.getTime())?'—':date.toLocaleString('vi-VN',{dateStyle:'medium',timeStyle:'short'});
};
const actionText=(action:string)=>action==='elo_adjustment'?'Điều chỉnh Elo':action==='ban'?'Khóa tài khoản':action==='unban'?'Mở khóa':'Thao tác';
const money=(value:number)=>new Intl.NumberFormat('vi-VN').format(value)+' đ';

export function AdminPanel({session,selfUserId}:Props){
  const [users,setUsers]=useState<AdminUser[]>([]);
  const [audit,setAudit]=useState<AdminAuditEntry[]>([]);
  const [walletAudit,setWalletAudit]=useState<AdminWalletAuditEntry[]>([]);
  const [selectedId,setSelectedId]=useState('');
  const [filter,setFilter]=useState('');
  const [statusFilter,setStatusFilter]=useState<'all'|'active'|'banned'>('all');
  const [delta,setDelta]=useState(-50);
  const [walletDelta,setWalletDelta]=useState(10000);
  const [walletReason,setWalletReason]=useState('');
  const [reason,setReason]=useState('');
  const [banReason,setBanReason]=useState('');
  const [busy,setBusy]=useState(false);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [tab,setTab]=useState<'users'|'audit'>('users');

  const reload=async()=>{
    setLoading(true);setError('');
    try{
      const [nextUsers,nextAudit,nextWalletAudit]=await Promise.all([fetchAdminUsers(session),fetchAdminAudit(session,100),fetchAdminWalletAudit(session,100)]);
      setUsers(nextUsers);setAudit(nextAudit);setWalletAudit(nextWalletAudit);
      setSelectedId(current=>current&&nextUsers.some(u=>u.user_id===current)?current:(nextUsers.find(u=>u.user_id!==selfUserId)?.user_id||nextUsers[0]?.user_id||''));
    }catch(e){setError(e instanceof Error?e.message:'Không thể tải dữ liệu quản trị.');}
    finally{setLoading(false);}
  };
  useEffect(()=>{void reload();},[session.access_token]);
  const selected=users.find(u=>u.user_id===selectedId)||null;
  const filtered=useMemo(()=>{
    const q=filter.trim().toLowerCase();
    return users.filter(u=>{
      const matchesStatus=statusFilter==='all'||(statusFilter==='banned'?u.is_banned:!u.is_banned);
      const matchesText=!q||[u.email,u.display_name,u.user_id].some(v=>(v||'').toLowerCase().includes(q));
      return matchesStatus&&matchesText;
    });
  },[users,filter,statusFilter]);
  const activeCount=users.filter(u=>!u.is_banned).length;
  const bannedCount=users.filter(u=>u.is_banned).length;
  const otherMembers=users.filter(u=>u.user_id!==selfUserId);

  const adjust=async()=>{
    if(!selected||selected.user_id===selfUserId)return;
    if(!Number.isInteger(delta)||delta===0||delta<-1000||delta>1000){setError('Mức Elo phải là số nguyên từ -1000 đến +1000 và khác 0.');return;}
    if(reason.trim().length<4){setError('Hãy nhập lý do điều chỉnh Elo (ít nhất 4 ký tự).');return;}
    setBusy(true);setError('');setNotice('');
    try{
      const result=await adminAdjustElo(session,selected.user_id,delta,reason.trim());
      setNotice('Đã cập nhật Elo '+selected.display_name+': '+result.old_rating+' → '+result.new_rating+' ('+(result.rating_change>0?'+':'')+result.rating_change+').');
      setReason('');await reload();
    }catch(e){setError(e instanceof Error?e.message:'Không thể điều chỉnh Elo.');}
    finally{setBusy(false);}
  };
  const adjustWallet=async()=>{
    if(!selected||selected.user_id===selfUserId)return;
    if(!Number.isSafeInteger(walletDelta)||walletDelta===0||Math.abs(walletDelta)>1000000000000){setError('Mức điều chỉnh số dư phải là số nguyên khác 0, tối đa 1.000 tỷ.');return;}
    if(walletReason.trim().length<4){setError('Hãy nhập lý do điều chỉnh số dư (ít nhất 4 ký tự).');return;}
    setBusy(true);setError('');setNotice('');
    try{
      const result=await adminAdjustWallet(session,selected.user_id,walletDelta,walletReason.trim());
      setNotice('Đã cập nhật số dư '+selected.display_name+': '+money(result.old_balance)+' → '+money(result.new_balance)+'.');
      setWalletReason('');
      await reload();
    }catch(e){setError(e instanceof Error?e.message:'Không thể điều chỉnh số dư.');}
    finally{setBusy(false);}
  };
  const toggleBan=async()=>{
    if(!selected||selected.user_id===selfUserId)return;
    const shouldBan=!selected.is_banned;
    const actionReason=banReason.trim()||(shouldBan?'':'Mở khóa theo yêu cầu quản trị viên');
    if(shouldBan&&actionReason.length<4){setError('Hãy nhập lý do khóa (ít nhất 4 ký tự).');return;}
    setBusy(true);setError('');setNotice('');
    try{
      const result=await adminSetBan(session,selected.user_id,shouldBan,actionReason);
      if(result.is_banned!==shouldBan)throw new Error('Supabase trả về trạng thái không khớp. Hãy tải lại danh sách và kiểm tra nhật ký.');
      const [latestUsers,latestAudit]=await Promise.all([fetchAdminUsers(session),fetchAdminAudit(session,100)]);
      const confirmed=latestUsers.find(user=>user.user_id===selected.user_id);
      if(!confirmed||confirmed.is_banned!==shouldBan)throw new Error('Chưa xác minh được trạng thái tài khoản sau khi cập nhật. Hãy nhấn Làm mới.');
      setUsers(latestUsers);setAudit(latestAudit);setSelectedId(selected.user_id);
      setNotice(shouldBan?'Đã khóa tài khoản '+selected.display_name+'. Các phiên đăng nhập hiện tại đã bị thu hồi.':'Đã mở khóa tài khoản '+selected.display_name+'. Người dùng có thể đăng nhập lại.');
      setBanReason('');
    }catch(e){setError(e instanceof Error?e.message:'Không thể thay đổi trạng thái tài khoản.');}
    finally{setBusy(false);}
  };

  return <section className="admin-page">
    <div className="admin-hero">
      <div><div className="eyebrow">BÁCH'S CHESS · OWNER CONSOLE</div><h2>Bảng quản trị thành viên</h2><p>Quản lý tài khoản, xếp hạng Elo và quyền truy cập. Các thay đổi đều được ghi vào nhật ký quản trị.</p></div>
      <div className="admin-shield">♛<small>OWNER ADMIN</small></div>
    </div>
    <div className="admin-stat-grid">
      <article><small>TỔNG TÀI KHOẢN</small><b>{users.length}</b><span>Đã đăng ký trên website</span></article>
      <article><small>ĐANG HOẠT ĐỘNG</small><b>{activeCount}</b><span>Có thể sử dụng website</span></article>
      <article><small>ĐÃ KHÓA</small><b>{bannedCount}</b><span>Không được sử dụng tài khoản</span></article>
      <article><small>THÀNH VIÊN KHÁC</small><b>{otherMembers.length}</b><span>Không tính tài khoản quản trị</span></article>
    </div>
    <div className="admin-toolbar">
      <div className="admin-tabs"><button className={tab==='users'?'active':''} onClick={()=>setTab('users')}>♟ Tài khoản</button><button className={tab==='audit'?'active':''} onClick={()=>setTab('audit')}>▤ Nhật ký</button></div>
      <button className="admin-refresh" onClick={()=>void reload()} disabled={loading||busy}>↻ Làm mới</button>
    </div>
    {error&&<div className="admin-alert error">{error}</div>}
    {notice&&<div className="admin-alert success">{notice}</div>}
    {tab==='users'?<>
      <div className="admin-members-layout">
        <section className="admin-members-card">
          <div className="admin-card-heading"><div><small>MEMBER DIRECTORY</small><h3>Danh sách người dùng</h3></div><span>{filtered.length} tài khoản</span></div>
          <div className="admin-filters">
            <input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Tìm theo email, tên hoặc ID…"/>
            <select value={statusFilter} onChange={e=>setStatusFilter(e.target.value as typeof statusFilter)}><option value="all">Tất cả trạng thái</option><option value="active">Đang hoạt động</option><option value="banned">Đã khóa</option></select>
          </div>
          {loading?<div className="admin-empty">Đang tải danh sách tài khoản…</div>:filtered.length===0?<div className="admin-empty">Không có tài khoản phù hợp.</div>:
            <div className="admin-user-list">{filtered.map(user=><button type="button" key={user.user_id} className={'admin-user-row '+(selectedId===user.user_id?'selected':'')} onClick={()=>setSelectedId(user.user_id)}>
              <span className="admin-user-avatar">{(user.display_name||'K').slice(0,1).toUpperCase()}</span>
              <span className="admin-user-main"><b>{user.display_name}{user.user_id===selfUserId&&<em>ADMIN</em>}</b><small>{user.email||'Không có email'}</small><small>Tham gia: {dateText(user.created_at)}</small></span>
              <span className="admin-user-rating"><b>{user.rating}</b><small>ELO</small><small>{money(user.balance)}</small></span>
              <span className={'admin-user-status '+(user.is_banned?'banned':'active')}>{user.is_banned?'ĐÃ KHÓA':'HOẠT ĐỘNG'}</span>
            </button>)}</div>}
        </section>
        <aside className="admin-detail-column">
          {selected?<>
            <section className="admin-detail-card">
              <div className="admin-card-heading"><div><small>PLAYER PROFILE</small><h3>Chi tiết tài khoản</h3></div><span className={'admin-user-status '+(selected.is_banned?'banned':'active')}>{selected.is_banned?'ĐÃ KHÓA':'HOẠT ĐỘNG'}</span></div>
              <div className="admin-profile-head"><span className="admin-profile-avatar">{selected.display_name.slice(0,1).toUpperCase()}</span><div><b>{selected.display_name}</b><small>{selected.email}</small></div></div>
              <dl className="admin-profile-meta"><div><dt>User ID</dt><dd>{selected.user_id}</dd></div><div><dt>Ngày tạo</dt><dd>{dateText(selected.created_at)}</dd></div><div><dt>Đăng nhập gần nhất</dt><dd>{dateText(selected.last_sign_in_at)}</dd></div><div><dt>Email xác nhận</dt><dd>{selected.email_confirmed_at?dateText(selected.email_confirmed_at):'Chưa xác nhận'}</dd></div></dl>
              <div className="admin-player-stats"><div><b>{selected.rating}</b><small>Elo</small></div><div><b>{selected.games_played}</b><small>Trận</small></div><div><b>{selected.wins}</b><small>Thắng</small></div><div><b>{selected.draws}</b><small>Hòa</small></div><div><b>{selected.losses}</b><small>Thua</small></div></div>
              <div className="admin-wallet-summary"><div><small>SỐ DƯ VÍ</small><strong>{money(selected.balance)}</strong></div><span>✦ {selected.hint_credits} gợi ý</span><span>◷ {selected.time_boosts} lượt +5 phút</span></div>
              {selected.is_banned&&<div className="admin-ban-reason"><b>Lý do khóa</b><span>{selected.ban_reason||'Không có lý do được ghi'}</span><small>{dateText(selected.banned_at)}</small></div>}
            </section>
            <section className="admin-action-card wallet-admin-card">
              <div className="admin-card-heading"><div><small>WALLET MANAGEMENT</small><h3>Điều chỉnh số dư</h3></div><span>TIỀN ẢO</span></div>
              {selected.user_id===selfUserId?<div className="admin-protected-note">Không thể tự điều chỉnh số dư tài khoản quản trị ở đây.</div>:<>
                <label>Mức thay đổi (dương để cộng, âm để trừ)<input type="number" step="1" value={walletDelta} onChange={e=>setWalletDelta(Number(e.target.value))}/></label>
                <label>Lý do điều chỉnh<textarea value={walletReason} onChange={e=>setWalletReason(e.target.value)} placeholder="Ví dụ: thưởng giải đấu, hỗ trợ thành viên…" maxLength={300}/></label>
                <div className="admin-elo-preview"><span>{money(selected.balance)}</span><b>→</b><strong>{money(Math.max(0,selected.balance+walletDelta))}</strong></div>
                <button className="admin-action-primary" disabled={busy||!walletReason.trim()||!walletDelta||(walletDelta<0&&selected.balance+walletDelta<0)} onClick={()=>void adjustWallet()}>{busy?'Đang lưu…':walletDelta>0?'＋ Cộng số dư':'－ Trừ số dư'}</button>
              </>}
            </section>
            <section className="admin-action-card">
              <div className="admin-card-heading"><div><small>RATING MANAGEMENT</small><h3>Điều chỉnh Elo</h3></div><span>100–4000</span></div>
              {selected.user_id===selfUserId?<div className="admin-protected-note">Tài khoản owner-admin được bảo vệ, không thể tự điều chỉnh Elo.</div>:<>
                <label>Mức thay đổi Elo<input type="number" step="1" min="-1000" max="1000" value={delta} onChange={e=>setDelta(Number(e.target.value))}/></label>
                <label>Lý do điều chỉnh<textarea value={reason} onChange={e=>setReason(e.target.value)} placeholder="Ví dụ: hiệu chỉnh theo kết quả giải đấu..." maxLength={300}/></label>
                <div className="admin-elo-preview"><span>{selected.rating} Elo</span><b>→</b><strong>{Math.max(100,Math.min(4000,selected.rating+delta))} Elo</strong></div>
                <button className="admin-action-primary" disabled={busy||!reason.trim()||!delta} onClick={()=>void adjust()}>{busy?'Đang lưu…':'✓ Lưu điều chỉnh Elo'}</button>
              </>}
            </section>
            <section className="admin-action-card ban-action-card">
              <div className="admin-card-heading"><div><small>ACCESS CONTROL</small><h3>{selected.is_banned?'Mở khóa tài khoản':'Khóa tài khoản'}</h3></div><span>{selected.is_banned?'REVERSIBLE':'REVERSIBLE'}</span></div>
              {selected.user_id===selfUserId?<div className="admin-protected-note">Không thể tự khóa hoặc mở khóa phiên owner-admin đang sử dụng.</div>:<>
                <p>{selected.is_banned?'Mở lại quyền đăng nhập và sử dụng website cho thành viên này.':'Khóa tài khoản và thu hồi phiên đăng nhập. Người dùng sẽ không thể tiếp tục lưu trận đấu hoặc truy cập dữ liệu riêng.'}</p>
                <label>{selected.is_banned?'Lý do mở khóa (không bắt buộc)':'Lý do khóa (bắt buộc)'}<textarea value={banReason} onChange={e=>setBanReason(e.target.value)} placeholder={selected.is_banned?'Có thể để trống; hệ thống sẽ ghi lý do mặc định.':'Nhập lý do khóa để lưu vào nhật ký…'} maxLength={300}/></label>
                <button className={selected.is_banned?'admin-action-primary':'admin-action-danger'} disabled={busy||(!selected.is_banned&&banReason.trim().length<4)} onClick={()=>void toggleBan()}>{busy?'Đang xử lý…':selected.is_banned?'Mở khóa thành viên':'Khóa thành viên'}</button>
              </>}
            </section>
          </>:<section className="admin-detail-card admin-empty">Chọn một tài khoản để xem thông tin và thao tác.</section>}
        </aside>
      </div>
    </>:<section className="admin-audit-card">
      <div className="admin-card-heading"><div><small>ADMIN AUDIT TRAIL</small><h3>Nhật ký quản trị gần đây</h3></div><span>{audit.length} bản ghi</span></div>
      {loading?<div className="admin-empty">Đang tải nhật ký…</div>:audit.length===0&&walletAudit.length===0?<div className="admin-empty">Chưa có thao tác quản trị nào.</div>:<>
        {audit.length>0&&<div className="admin-audit-list">{audit.map(item=><article key={'a'+item.id}><div className={'admin-audit-icon '+item.action}>{item.action==='elo_adjustment'?'↕':item.action==='ban'?'⊘':'✓'}</div><div className="admin-audit-main"><b>{actionText(item.action)} · {item.target_email||'Tài khoản'}</b><p>{item.reason}</p><small>Thực hiện bởi {item.admin_email||'Admin'} · {dateText(item.created_at)}</small></div>{item.action==='elo_adjustment'&&<strong className={item.elo_delta&&item.elo_delta>0?'positive':'negative'}>{item.elo_delta&&item.elo_delta>0?'+':''}{item.elo_delta}</strong>}</article>)}</div>}
        {walletAudit.length>0&&<><div className="admin-card-heading wallet-audit-heading"><div><small>WALLET LEDGER</small><h3>Lịch sử giao dịch ví</h3></div><span>{walletAudit.length} giao dịch</span></div><div className="admin-audit-list">{walletAudit.map(item=><article key={'w'+item.id}><div className={'admin-audit-icon '+(item.amount>=0?'unban':'ban')}>{item.action==='game_reward'?'🏆':item.action==='purchase'?'🛒':item.action==='admin_adjustment'?'↕':'✦'}</div><div className="admin-audit-main"><b>{item.display_name} · {item.user_email||item.user_id}</b><p>{item.reason||item.action} · {item.item||'—'}</p><small>{item.actor_email?'Thực hiện bởi '+item.actor_email+' · ':''}{dateText(item.created_at)} · Số dư sau giao dịch: {money(item.balance_after)}</small></div><strong className={item.amount>=0?'positive':'negative'}>{item.amount>0?'+':''}{money(item.amount)}</strong></article>)}</div></>}
      </>}
    </section>}
    <div className="admin-security-note"><b>Quyền quản trị được xác thực tại Supabase.</b> Người dùng thường không thể xem danh sách thành viên, thay đổi Elo hoặc khóa tài khoản bằng cách tự gọi API. Các thao tác quản trị được ghi nhật ký; không có chức năng xóa vĩnh viễn tài khoản ở màn hình này.</div>
  </section>;
}
