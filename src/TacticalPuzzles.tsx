import { useCallback, useEffect, useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { Chessboard } from 'react-chessboard';

type LichessPuzzle = { id:string; rating:number; plays:number; solution:string[]; themes:string[] };
type LichessDaily = { puzzle:LichessPuzzle; game:{ pgn:string; initialPly:number; } };
type LoadedPuzzle = { id:string; rating:number; plays:number; themes:string[]; fen:string; solution:string[]; side:'white'|'black' };
const themeNames:Record<string,string>={mate:'Chiếu hết',mateIn1:'Chiếu hết 1 nước',mateIn2:'Chiếu hết 2 nước',mateIn3:'Chiếu hết 3 nước',fork:'Đòn đôi',pin:'Ghim quân',skewer:'Xiên quân',discoveredAttack:'Tấn công mở',deflection:'Lạc hướng',sacrifice:'Thí quân',hangingPiece:'Quân bị treo',endgame:'Tàn cuộc',promotion:'Phong cấp',advantage:'Tạo ưu thế',crushing:'Thắng áp đảo',defensiveMove:'Phòng thủ'};
const uci=(from:string,to:string,promotion='')=>`${from}${to}${promotion}`;
const hintText:Record<string,string>={mate:'Tìm nước chiếu buộc Vua đối phương vào thế không thể hóa giải.',mateIn1:'Kiểm tra tất cả nước chiếu hợp lệ; ưu tiên nước kết thúc ngay.',mateIn2:'Tính trước phản ứng tốt nhất của đối thủ sau nước chiếu đầu tiên.',mateIn3:'Tìm chuỗi nước buộc, không chỉ nhìn nước chiếu đầu tiên.',fork:'Tìm nước tấn công đồng thời hai mục tiêu có giá trị.',pin:'Quan sát quân nào không thể rời vị trí vì phía sau là mục tiêu quan trọng hơn.',skewer:'Tìm cách tấn công quân giá trị cao để lộ quân phía sau.',discoveredAttack:'Xem quân nào đang che một đường tấn công của Xe, Tượng hoặc Hậu.',deflection:'Tìm cách kéo quân phòng thủ chủ chốt rời khỏi nhiệm vụ.',sacrifice:'Cân nhắc hy sinh vật chất để đổi lấy chiếu hết hoặc lợi thế quyết định.',hangingPiece:'Kiểm tra quân nào đang không được bảo vệ hoặc bị bảo vệ quá tải.',endgame:'Tính hoạt động của Vua và đường đi của Tốt thông.',promotion:'Tìm cơ hội tạo Tốt thông hoặc phong cấp.'};
function makePuzzle(data:LichessDaily):LoadedPuzzle {
  const full=new Chess();
  full.loadPgn(data.game.pgn);
  const history=full.history({verbose:true});
  const position=new Chess();
  history.slice(0,data.game.initialPly).forEach(move=>position.move(move));
  if(!data.puzzle.solution?.length) throw new Error('Dữ liệu câu đố không có lời giải.');
  return {id:data.puzzle.id,rating:data.puzzle.rating,plays:data.puzzle.plays,themes:data.puzzle.themes||[],fen:position.fen(),solution:data.puzzle.solution,side:position.turn()==='w'?'white':'black'};
}
export function TacticalPuzzles(){
  const [puzzle,setPuzzle]=useState<LoadedPuzzle|null>(null);
  const [fen,setFen]=useState('start');
  const [step,setStep]=useState(0);
  const [status,setStatus]=useState('Kết nối thư viện câu đố Lichess để tải thử thách hôm nay.');
  const [loading,setLoading]=useState(false);
  const [solved,setSolved]=useState(false);
  const [showHint,setShowHint]=useState(false);
  const [mistakes,setMistakes]=useState(0);
  const [startedAt,setStartedAt]=useState<number|null>(null);
  const [elapsed,setElapsed]=useState(0);
  const [xp,setXp]=useState(()=>Number(localStorage.getItem('bach-tactics-xp')||0));
  const [completed,setCompleted]=useState<string[]>(()=>{try{return JSON.parse(localStorage.getItem('bach-tactics-done')||'[]')}catch{return []}});
  const [orientation,setOrientation]=useState<'white'|'black'>('white');
  const [showSolution,setShowSolution]=useState(false);
  const expected=puzzle?.solution[step];
  const themes=useMemo(()=>puzzle?.themes.map(t=>themeNames[t]||t.replace(/([A-Z])/g,' $1')).slice(0,7)||[],[puzzle]);

  const loadDaily=useCallback(async()=>{
    setLoading(true);setStatus('Đang tải dữ liệu câu đố chính thức…');setSolved(false);setShowHint(false);setShowSolution(false);setMistakes(0);setStep(0);setStartedAt(null);setElapsed(0);
    try{
      const response=await fetch('https://lichess.org/api/puzzle',{headers:{Accept:'application/json'}});
      if(!response.ok) throw new Error(`Lichess trả về mã ${response.status}.`);
      const data=await response.json() as LichessDaily;
      const next=makePuzzle(data);
      setPuzzle(next);setFen(next.fen);setOrientation(next.side);setStartedAt(Date.now());setStatus('Tìm nước đi tốt nhất. Bạn đang cầm quân được chỉ định trên bàn cờ.');
    }catch(error){setPuzzle(null);setFen('start');setStatus(`Chưa tải được câu đố: ${error instanceof Error?error.message:'Lỗi kết nối'}. Hãy thử tải lại hoặc kiểm tra kết nối Internet.`);}
    finally{setLoading(false);}
  },[]);
  useEffect(()=>{void loadDaily();},[loadDaily]);
  useEffect(()=>{if(!startedAt||solved)return;const id=window.setInterval(()=>setElapsed(Math.floor((Date.now()-startedAt)/1000)),1000);return()=>window.clearInterval(id);},[startedAt,solved]);

  const applyOpponentReply=(position:Chess,nextStep:number)=>{
    const reply=puzzle?.solution[nextStep];
    if(!reply)return nextStep;
    const move=position.move({from:reply.slice(0,2) as Square,to:reply.slice(2,4) as Square,promotion:(reply[4]||'q') as 'q'|'r'|'b'|'n'});
    return move?nextStep+1:nextStep;
  };
  const onDrop=({sourceSquare,targetSquare}:any)=>{
    if(!puzzle||solved||!targetSquare||!expected)return false;
    const position=new Chess(fen);
    let move;
    try{move=position.move({from:sourceSquare as Square,to:targetSquare as Square,promotion:(expected[4]||'q') as 'q'|'r'|'b'|'n'});}catch{return false;}
    if(!move)return false;
    const played=uci(move.from,move.to,move.promotion||'');
    if(played!==expected){setMistakes(v=>v+1);setStatus('Chưa chính xác. Hãy tính lại nước đi và chú ý quân đang bị đe dọa.');return false;}
    let nextStep=step+1;
    if(nextStep<puzzle.solution.length){nextStep=applyOpponentReply(position,nextStep);}
    setFen(position.fen());setStep(nextStep);setShowHint(false);
    if(nextStep>=puzzle.solution.length){setSolved(true);setStatus('Tuyệt vời! Bạn đã giải đúng toàn bộ biến thể.');if(!completed.includes(puzzle.id)){const next=[...completed,puzzle.id];setCompleted(next);localStorage.setItem('bach-tactics-done',JSON.stringify(next));const gain=Math.max(10,35-mistakes*5);setXp(v=>{localStorage.setItem('bach-tactics-xp',String(v+gain));return v+gain;});}}
    else setStatus('Chính xác. Đối thủ đã đáp trả — hãy tìm nước tiếp theo.');
    return true;
  };
  const reset=()=>{if(!puzzle)return;setFen(puzzle.fen);setStep(0);setSolved(false);setShowHint(false);setShowSolution(false);setMistakes(0);setStartedAt(Date.now());setElapsed(0);setStatus('Đã đặt lại thế cờ. Hãy tìm lời giải.');};
  const formatTime=(n:number)=>`${Math.floor(n/60).toString().padStart(2,'0')}:${(n%60).toString().padStart(2,'0')}`;
  const formatSolution=()=>{if(!puzzle)return '';const g=new Chess(puzzle.fen);return puzzle.solution.map(m=>{try{return g.move({from:m.slice(0,2) as Square,to:m.slice(2,4) as Square,promotion:(m[4]||'q') as 'q'|'r'|'b'|'n'}).san;}catch{return m;}}).join(' ');};
  const reveal=()=>{if(!puzzle)return;setShowSolution(true);setStatus('Đã mở chuỗi lời giải. Hãy xem lại ý tưởng chiến thuật của từng nước.');};

  return <section className="tactics-page">
    <div className="tactics-hero"><div className="tactics-orbit orbit-one"/><div className="tactics-orbit orbit-two"/><div className="tactics-hero-copy"><div className="tactics-kicker"><i/> NEURAL TRAINING SYSTEM · LIVE DATA</div><h2>TACTICAL <span>LAB</span></h2><p>Rèn tư duy chiến thuật bằng dữ liệu câu đố thực tế từ Lichess. Mỗi nước đi đều được xác thực bằng luật cờ vua.</p><div className="tactics-hero-tags"><span>♧ REAL POSITIONS</span><span>◈ VERIFIED SOLUTIONS</span><span>⌁ DAILY CHALLENGE</span></div></div><div className="tactics-hero-score"><small>YOUR TACTICS XP</small><b>{xp.toLocaleString('vi-VN')}</b><span>ĐÃ GIẢI {completed.length} CÂU ĐỐ</span></div></div>
    <div className="tactics-dashboard"><div className="tactics-board-card"><div className="tactics-card-head"><div><span className="tactics-eyebrow">TODAY'S CHALLENGE</span><h3>{puzzle?`Puzzle #${puzzle.id}`:'Đang chờ dữ liệu câu đố'}</h3></div><span className={`tactics-live ${loading?'loading':''}`}>{loading?'SYNCING':'LICHESS DATA'}</span></div>
      <div className="tactics-board-shell"><Chessboard options={{position:fen,boardOrientation:orientation,allowDragging:!!puzzle&&!solved&&!loading,onPieceDrop:onDrop,showNotation:true,animationDurationInMs:180,boardStyle:{borderRadius:10,boxShadow:'0 18px 55px #0007'},darkSquareStyle:{backgroundColor:'#23364e'},lightSquareStyle:{backgroundColor:'#dce9f4'}}}/></div>
      <div className={`tactics-status ${solved?'success':''}`}><span className="tactics-status-dot"/>{status}</div>
      <div className="tactics-controls"><button className="tactics-primary" onClick={()=>void loadDaily()} disabled={loading}>{loading?'Đang tải…':'↻ Câu đố mới'}</button><button onClick={()=>setShowHint(v=>!v)} disabled={!puzzle||solved}>✧ Gợi ý</button><button onClick={reset} disabled={!puzzle}>Đặt lại</button><button onClick={reveal} disabled={!puzzle||solved}>Xem lời giải</button></div>
      {showHint&&puzzle&&<div className="tactics-hint"><b>Gợi ý chiến thuật</b><span>{themes.length?`Chủ đề: ${themes.join(' · ')}`:'Quan sát các quân đang bị tấn công và các ô Vua có thể di chuyển.'}</span><small>{puzzle.themes.map(t=>hintText[t]).find(Boolean)||'Hãy kiểm tra các nước chiếu, bắt quân và đòn tấn công kép trước khi chọn nước đi.'}</small></div>}
      {showSolution&&puzzle&&<div className="tactics-solution"><b>Chuỗi nước giải UCI</b><code>{formatSolution()}</code></div>}
    </div>
    <aside className="tactics-side"><div className="tactics-metrics"><div><small>PUZZLE RATING</small><b>{puzzle?.rating??'—'}</b><span>Độ khó Lichess</span></div><div><small>THỜI GIAN</small><b>{formatTime(elapsed)}</b><span>Thời gian giải</span></div><div><small>SAI SÓT</small><b>{mistakes}</b><span>Số lần thử sai</span></div><div><small>TRẠNG THÁI</small><b className={solved?'solved':'active'}>{solved?'SOLVED':puzzle?'IN PROGRESS':'OFFLINE'}</b><span>{solved?'Đã hoàn thành':'Đang luyện tập'}</span></div></div>
      <div className="tactics-intel"><div className="tactics-intel-icon">⌬</div><span className="tactics-eyebrow">POSITION INTELLIGENCE</span><h3>{puzzle?'Phân tích thử thách':'Đang khởi tạo'}</h3><p>{puzzle?`Thế cờ lấy từ câu đố trong ngày của Lichess. Rating: ${puzzle.rating} · Lượt chơi: ${puzzle.plays.toLocaleString('vi-VN')}.`:'Khi kết nối thành công, thông tin câu đố sẽ xuất hiện tại đây.'}</p><div className="tactics-tags">{themes.map(t=><span key={t}>{t}</span>)}</div><div className="tactics-source">SOURCE <a href="https://lichess.org/api/puzzle" target="_blank" rel="noreferrer">LICHESS OPEN API ↗</a></div></div>
      <div className="tactics-progress"><div><b>SESSION PROGRESS</b><span>{solved?'100%':'—'}</span></div><div className="tactics-progress-track"><i style={{width:solved?'100%':'0%'}}/></div><small>{solved?'Hoàn thành thử thách hôm nay.':'Giải câu đố để ghi nhận XP và tiến độ.'}</small></div>
    </aside></div>
    <div className="tactics-footnote">Dữ liệu câu đố: Lichess Open Database/API. Bách’s Chess không tự tạo rating hoặc thống kê. Tiến độ và XP được lưu trên trình duyệt hiện tại.</div>
  </section>;
}
