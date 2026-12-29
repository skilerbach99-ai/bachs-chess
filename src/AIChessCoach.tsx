import { useEffect, useMemo, useState } from 'react';
import { fetchCoachGameRecords, type ChessSession, type CoachGameRecord } from './account';

const STORAGE_KEY='bach-ai-coach-history-v1';
function storageKey(userId?:string){return userId?`${STORAGE_KEY}:user:${userId}`:STORAGE_KEY;}
export function saveCoachGameRecord(record:CoachGameRecord,userId?:string){
  try{
    const key=storageKey(userId);
    const old=JSON.parse(localStorage.getItem(key)||'[]') as CoachGameRecord[];
    const next=[record,...old.filter(x=>x.id!==record.id&&!(x.pgn===record.pgn&&x.playerSide===record.playerSide))].slice(0,60);
    localStorage.setItem(key,JSON.stringify(next));
  }catch(error){console.warn('Không thể lưu lịch sử AI Coach trên thiết bị này.',error);}
}
function readRecords(userId?:string):CoachGameRecord[]{
  try{const data=JSON.parse(localStorage.getItem(storageKey(userId))||'[]');return Array.isArray(data)?data.filter(x=>x&&Array.isArray(x.moves)):[];}catch{return [];}
}
function mergeRecords(local:CoachGameRecord[],cloud:CoachGameRecord[]):CoachGameRecord[]{
  const merged=new Map<string,CoachGameRecord>();
  for(const record of [...local,...cloud]){
    const key=record.pgn?`${record.playerSide}:${record.pgn}`:`id:${record.id}`;
    if(!merged.has(key))merged.set(key,record);
  }
  return [...merged.values()].sort((a,b)=>Date.parse(b.playedAt)-Date.parse(a.playedAt)).slice(0,60);
}
const markOrder=['Blunder','Mistake','Inaccuracy','Missed Win','Good','Excellent','Best'];
export function AIChessCoach({onTactics,onEndgames,onAnalysis,session}:{onTactics:()=>void;onEndgames:()=>void;onAnalysis:()=>void;session:ChessSession|null}){
  const [refresh,setRefresh]=useState(0);
  const [cloudRecords,setCloudRecords]=useState<CoachGameRecord[]>([]);
  const [syncStatus,setSyncStatus]=useState<'local'|'loading'|'synced'|'error'>('local');
  const records=useMemo(()=>mergeRecords(readRecords(session?.user.id),cloudRecords),[refresh,cloudRecords,session?.user.id]);
  useEffect(()=>{
    let active=true;
    if(!session){setCloudRecords([]);setSyncStatus('local');return ()=>{active=false;};}
    setSyncStatus('loading');
    fetchCoachGameRecords(session).then(next=>{
      if(active){setCloudRecords(next);setSyncStatus('synced');}
    }).catch(error=>{
      if(active){setCloudRecords([]);setSyncStatus('error');}
      console.warn('Không thể tải lịch sử AI Coach từ Supabase; vẫn giữ dữ liệu trên thiết bị.',error);
    });
    return ()=>{active=false;};
  },[session?.user.id,session?.access_token,refresh]);
  const recent=records.slice(0,20);
  const playerMoves=recent.flatMap(g=>g.moves.filter(m=>m.mover===g.playerSide));
  const analyzedGames=recent.filter(g=>g.moves.some(m=>m.mover===g.playerSide));
  const enough=analyzedGames.length>=5&&playerMoves.length>=20;
  const counts=useMemo(()=>Object.fromEntries(markOrder.map(mark=>[mark,playerMoves.filter(m=>m.mark===mark).length])) as Record<string,number>,[playerMoves]);
  const severe=(counts.Blunder||0)+(counts.Mistake||0);
  const averageLoss=playerMoves.length?Math.round(playerMoves.reduce((sum,m)=>sum+Math.max(0,m.loss||0),0)/playerMoves.length):0;
  const severeRate=playerMoves.length?Math.round(severe/playerMoves.length*100):0;
  const missed=counts['Missed Win']||0;
  const suggestions=useMemo(()=>{
    const result:{title:string;reason:string;action:'tactics'|'endgames'|'analysis'}[]=[];
    if(severe>0)result.push({title:'Kiểm tra đòn chiến thuật trước khi đi',reason:`${severe} nước của bạn bị Stockfish xếp loại Mistake hoặc Blunder trong ${analyzedGames.length} ván đã phân tích. Nên rà soát nước bắt quân, chiếu và quân bị treo trước khi chốt nước đi.`,action:'tactics'});
    if(missed>0)result.push({title:'Rèn kỹ năng chuyển hóa ưu thế',reason:`Có ${missed} trường hợp bỏ lỡ cơ hội thắng theo đánh giá của Stockfish. Hãy luyện cách so sánh phương án và giữ lợi thế ở tàn cuộc.`,action:'endgames'});
    if((counts.Inaccuracy||0)>0)result.push({title:'Tăng độ chính xác khi chọn phương án',reason:`Có ${counts.Inaccuracy} nước Inaccuracy. Nên dành thêm thời gian so sánh ít nhất hai phương án trước khi di chuyển.`,action:'analysis'});
    if(result.length<3)result.push({title:'Duy trì thói quen xem lại ván đấu',reason:'Đối chiếu nước đã đi với biến tốt nhất của Stockfish để phát hiện mô-típ lặp lại thay vì chỉ xem kết quả thắng/thua.',action:'analysis'});
    if(result.length<3)result.push({title:'Luyện kỹ thuật tàn cuộc',reason:'Tập trung vào hoạt động của Vua, Tốt thông và vai trò của Xe ở tàn cuộc.',action:'endgames'});
    if(result.length<3)result.push({title:'Tập chiến thuật ngắn mỗi ngày',reason:'Các câu đố theo chủ đề giúp rèn thói quen kiểm tra chiếu, bắt quân và đòn đe dọa.',action:'tactics'});
    return result.slice(0,3);
  },[severe,missed,counts,analyzedGames.length]);
  const wins=analyzedGames.filter(x=>x.result==='win').length;
  const draws=analyzedGames.filter(x=>x.result==='draw').length;
  const losses=analyzedGames.filter(x=>x.result==='loss').length;
  return <section className="coach-page">
    <div className="coach-hero"><div><div className="coach-kicker">PERSONAL CHESS DEVELOPMENT</div><h2>AI CHESS <em>COACH</em></h2><p>Huấn luyện dựa trên những ván đã chơi và đã phân tích bằng Stockfish. Hệ thống không suy luận năng lực từ một ván đơn lẻ.</p><div className="coach-source-pill">{syncStatus==='loading'?'ĐANG TẢI LỊCH SỬ TÀI KHOẢN':syncStatus==='synced'?'ĐÃ ĐỒNG BỘ VỚI TÀI KHOẢN':syncStatus==='error'?'ĐỒNG BỘ TẠM THỜI KHÔNG KHẢ DỤNG · DỮ LIỆU TRÊN THIẾT BỊ ĐƯỢC GIỮ LẠI':session?'ĐANG DÙNG LỊCH SỬ TÀI KHOẢN':'DỮ LIỆU LƯU TRÊN THIẾT BỊ · ĐĂNG NHẬP ĐỂ ĐỒNG BỘ'}</div></div><div className="coach-hero-icon">♞</div></div>
    <div className="coach-overview-grid"><div><small>VÁN ĐÃ PHÂN TÍCH</small><b>{analyzedGames.length}</b><span>tối đa 20 ván gần nhất</span></div><div><small>NƯỚC ĐI ĐƯỢC ĐÁNH GIÁ</small><b>{playerMoves.length}</b><span>chỉ tính nước của bạn</span></div><div><small>HỤT ĐÁNH GIÁ TB</small><b>{enough?averageLoss+' cp':'—'}</b><span>trung bình mỗi nước</span></div><div><small>MISTAKE + BLUNDER</small><b>{enough?severeRate+'%':'—'}</b><span>tỷ lệ trên nước đã phân tích</span></div></div>
    {!enough?<div className="coach-insufficient"><div className="coach-lock">⌁</div><h3>Chưa đủ dữ liệu để kết luận</h3><p>Coach chỉ đưa ra nhận định khi có ít nhất <b>5 ván đã phân tích</b> và <b>20 nước đi của bạn</b>. Hiện có {analyzedGames.length}/5 ván và {playerMoves.length}/20 nước. Hãy chơi thêm ván và nhấn Analyze Game sau khi kết thúc.</p><button className="coach-primary" onClick={onAnalysis}>Mở phân tích ván cờ</button></div>:<>
      <div className="coach-results-grid">
        <article className="coach-panel"><header><small>PLAYER PERFORMANCE</small><h3>Thống kê 20 ván gần nhất</h3></header><div className="coach-result-strip"><span>Thắng <b>{wins}</b></span><span>Hòa <b>{draws}</b></span><span>Thua <b>{losses}</b></span></div><div className="coach-mark-bars">{markOrder.map(mark=><div key={mark} className="coach-mark-row"><span>{mark}</span><div><i style={{width:`${playerMoves.length?(counts[mark]||0)/playerMoves.length*100:0}%`}}/></div><b>{counts[mark]||0}</b></div>)}</div></article>
        <article className="coach-panel"><header><small>COACHING SUMMARY</small><h3>Ba ưu tiên cải thiện</h3></header><ol className="coach-priorities">{suggestions.map((x,i)=><li key={x.title}><span>0{i+1}</span><div><b>{x.title}</b><p>{x.reason}</p><button onClick={x.action==='tactics'?onTactics:x.action==='endgames'?onEndgames:onAnalysis}>{x.action==='tactics'?'Mở Tactical Lab':x.action==='endgames'?'Luyện tàn cuộc':'Xem phân tích'} ↗</button></div></li>)}</ol></article>
      </div>
      <div className="coach-disclaimer">Đây là tổng hợp các nhãn và mức hụt đánh giá Stockfish trên nhiều ván, không phải chẩn đoán toàn diện về phong cách chơi. Các lỗi chiến thuật cụ thể cần mở PGN và xem biến thể của từng vị trí. Khách dùng lưu trữ cục bộ; tài khoản đã đăng nhập đồng bộ lịch sử riêng lên Supabase.</div>
    </>}
    <div className="coach-history-head"><div><small>ANALYZED GAME HISTORY</small><h3>Lịch sử dữ liệu huấn luyện</h3></div><button onClick={()=>setRefresh(v=>v+1)}>↻ Làm mới</button></div>
    {records.length===0?<div className="coach-empty">Chưa có ván nào được lưu. Khi bạn hoàn tất phân tích một ván, dữ liệu sẽ xuất hiện tại đây.</div>:<div className="coach-history-list">{recent.map(g=><article key={g.id}><div><b>{new Date(g.playedAt).toLocaleString('vi-VN')}</b><small>Stockfish · {g.botElo} Elo · {g.moves.filter(m=>m.mover===g.playerSide).length} nước của bạn</small></div><strong className={g.result}>{g.result==='win'?'Thắng':g.result==='draw'?'Hòa':g.result==='loss'?'Thua':'Chưa xác định'}</strong><span>{g.moves.filter(m=>m.mover===g.playerSide&&['Blunder','Mistake'].includes(m.mark)).length} lỗi nghiêm trọng</span></article>)}</div>}
  </section>;
}
