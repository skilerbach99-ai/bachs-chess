import { useState } from 'react';
import type { ChessProfile, ChessSession, WalletItem } from './account';

type Props = {
  session: ChessSession | null;
  profile: ChessProfile | null;
  busy: boolean;
  canReturnToGame: boolean;
  onReturnToGame: () => void;
  onPurchase: (item: WalletItem) => Promise<unknown>;
  onSignIn: () => void;
  onSignUp: () => void;
};

const money=(value:number)=>new Intl.NumberFormat('vi-VN').format(value)+' đ';

export function ShopPage({session,profile,busy,canReturnToGame,onReturnToGame,onPurchase,onSignIn,onSignUp}:Props){
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const buy=async(item:WalletItem)=>{
    setError('');setNotice('');
    try{
      await onPurchase(item);
      setNotice(item==='hint'?'Đã mua thành công 1 lượt gợi ý.':'Đã mua thành công 1 lượt cộng thêm 5 phút.');
    }catch(e){setError(e instanceof Error?e.message:'Không thể hoàn tất giao dịch.');}
  };
  return <section className="shop-page">
    <header className="shop-hero">
      <div><div className="eyebrow">BÁCH'S CHESS · PLAYER ECONOMY</div><h2>Shop & Ví của kỳ thủ</h2><p>Dùng xu trong game để mua lượt gợi ý và thêm thời gian thi đấu.</p></div>
      <div className="shop-wallet-card"><span>SỐ DƯ HIỆN TẠI</span><strong>{session?money(profile?.balance??0):'—'}</strong><small>Đơn vị tiền ảo · chỉ sử dụng trong Bách's Chess</small></div>
    </header>
    {canReturnToGame&&<div className="shop-return-banner"><div><b>Đang có ván cờ chưa kết thúc</b><span>Đồng hồ tạm dừng khi bạn ở Shop. Mua vật phẩm xong, quay lại để tiếp tục trận đấu.</span></div><button type="button" onClick={onReturnToGame}>← Quay lại ván cờ</button></div>}
    {!session?<section className="shop-login-gate">
      <div className="shop-gate-icon">♜</div><h3>Đăng nhập để mở Ví và Shop</h3>
      <p>Mỗi tài khoản mới được tặng 20.000 đ. Sau mỗi ván đấu hoàn thành với Bot, bạn nhận thêm 10.000 đ.</p>
      <div><button className="secondary" onClick={onSignIn}>Đăng nhập</button><button className="primary" onClick={onSignUp}>Tạo tài khoản miễn phí</button></div>
    </section>:<>
      <div className="shop-balance-strip">
        <div><span>♟</span><div><b>{money(profile?.balance??0)}</b><small>Số dư của bạn</small></div></div>
        <div><span>✦</span><div><b>{profile?.hint_credits??0} lượt</b><small>Lượt gợi ý còn lại</small></div></div>
        <div><span>◷</span><div><b>{profile?.time_boosts??0} lượt</b><small>Lượt cộng 5 phút còn lại</small></div></div>
      </div>
      <div className="shop-section-heading"><div><div className="eyebrow">ITEM STORE</div><h3>Vật phẩm hỗ trợ thi đấu</h3></div><span>5.000 đ / vật phẩm</span></div>
      <div className="shop-products">
        <article className="shop-product-card">
          <div className="shop-product-icon hint">✦</div><div className="shop-product-tag">CHESS COACH</div><h3>1 lượt gợi ý</h3>
          <p>Khi đang chơi, dùng nút Hint để Stockfish tìm nước đi tốt nhất và hiển thị biến thể.</p>
          <div className="shop-product-bottom"><strong>5.000 đ</strong><button className="shop-buy-button" onClick={()=>void buy('hint')} disabled={busy||!profile||profile.balance<5000}>{busy?'Đang xử lý…':'Mua 1 lượt'}</button></div>
        </article>
        <article className="shop-product-card">
          <div className="shop-product-icon time">◷</div><div className="shop-product-tag">TIME BOOST</div><h3>Thêm 5 phút</h3>
          <p>Mua một lượt cộng thêm 5 phút vào đồng hồ của bạn trong ván đấu đang diễn ra.</p>
          <div className="shop-product-bottom"><strong>5.000 đ</strong><button className="shop-buy-button" onClick={()=>void buy('time_boost')} disabled={busy||!profile||profile.balance<5000}>{busy?'Đang xử lý…':'Mua 5 phút'}</button></div>
        </article>
      </div>
      {notice&&<div className="shop-notice success">{notice}</div>}
      {error&&<div className="shop-notice error">{error}</div>}
      <div className="shop-rules">
        <h3>Cách nhận xu và sử dụng vật phẩm</h3>
        <div><span>🎁</span><p><b>Tài khoản mới:</b> nhận 20.000 đ khi tạo hồ sơ.</p></div>
        <div><span>🏆</span><p><b>Hoàn thành một ván với Bot:</b> nhận 10.000 đ. Mỗi ván chỉ được thưởng một lần.</p></div>
        <div><span>✦</span><p><b>Gợi ý:</b> mua trước trong Shop, sau đó dùng trong trận. Mỗi lượt dùng một lần.</p></div>
        <div><span>⏱</span><p><b>Thời gian:</b> mỗi vật phẩm cộng 5 phút vào đồng hồ của bạn; chỉ dùng trong ván có giới hạn thời gian.</p></div>
      </div>
    </>}
    <div className="shop-footnote">Đây là tiền ảo phục vụ trải nghiệm trong trò chơi, không có giá trị quy đổi thành tiền thật.</div>
  </section>;
}
