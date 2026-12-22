import { useCallback, useEffect, useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';

type LichessPuzzle = { id:string; rating:number; plays:number; solution:string[]; themes:string[]; initialPly:number };
type LichessPuzzlePayload = { puzzle:LichessPuzzle; game:{ pgn:string } };
type LoadedPuzzle = { id:string; rating:number; plays:number; themes:string[]; fen:string; solution:string[]; side:'white'|'black' };
type Difficulty='easiest'|'easier'|'normal'|'harder'|'hardest';
type PuzzleAngle={id:string;label:string;description:string};
const angles:PuzzleAngle[]=[
  {id:'mix',label:'Find the Best Move',description:'Câu đố tổng hợp, không biết trước mô-típ.'},
  {id:'mateIn1',label:'Mate in 1',description:'Tìm nước chiếu hết ngay lập tức.'},
  {id:'mateIn2',label:'Mate in 2',description:'Tính nước đầu và phản ứng tốt nhất của đối thủ.'},
  {id:'mateIn3',label:'Mate in 3',description:'Tính chuỗi chiếu hết sâu hơn.'},
  {id:'advantage',label:'Winning Material',description:'Tìm cách giành lợi thế vật chất hoặc ưu thế quyết định.'},
  {id:'defensiveMove',label:'Defend the Position',description:'Tìm nước phòng thủ duy nhất hoặc nước giữ thế.'},
  {id:'fork',label:'Tactical Combination',description:'Đòn đôi, tấn công đồng thời nhiều mục tiêu.'},
  {id:'endgame',label:'Endgame Puzzle',description:'Câu đố trong giai đoạn tàn cuộc.'}
];
const themeNames:Record<string,string>={mate:'Chiếu hết',mateIn1:'Chiếu hết 1 nước',mateIn2:'Chiếu hết 2 nước',mateIn3:'Chiếu hết 3 nước',fork:'Đòn đôi',pin:'Ghim quân',skewer:'Xiên quân',discoveredAttack:'Tấn công mở',deflection:'Lạc hướng',sacrifice:'Thí quân',hangingPiece:'Quân bị treo',endgame:'Tàn cuộc',promotion:'Phong cấp',advantage:'Tạo ưu thế',crushing:'Thắng áp đảo',defensiveMove:'Phòng thủ',long:'Biến dài',veryLong:'Biến rất dài',middlegame:'Trung cuộc'};
const hintText:Record<string,string>={mate:'Tìm nước chiếu buộc Vua đối phương vào thế không thể hóa giải.',mateIn1:'Kiểm tra tất cả nước chiếu hợp lệ; chỉ một nước có thể kết thúc ngay.',mateIn2:'Tính trước phản ứng tốt nhất của đối thủ sau nước chiếu đầu tiên.',mateIn3:'Tìm chuỗi nước buộc; đừng dừng lại sau nước chiếu đầu tiên.',fork:'Tìm nước tấn công đồng thời hai mục tiêu có giá trị.',pin:'Quan sát quân nào không thể rời vị trí vì phía sau là mục tiêu quan trọng hơn.',skewer:'Tấn công quân giá trị cao để lộ quân phía sau.',discoveredAttack:'Xem quân nào đang che một đường tấn công của Xe, Tượng hoặc Hậu.',deflection:'Tìm cách kéo quân phòng thủ chủ chốt rời khỏi nhiệm vụ.',sacrifice:'Cân nhắc thí quân để đổi lấy chiếu hết hoặc lợi thế quyết định.',hangingPiece:'Kiểm tra quân nào không được bảo vệ hoặc đang bị quá tải.',endgame:'Tính hoạt động của Vua, Tốt thông và ô phong cấp.',promotion:'Tìm cơ hội tạo Tốt thông hoặc phong cấp.'};
function makePuzzle(data:LichessPuzzlePayload):LoadedPuzzle{
  if(!data?.game?.pgn||!Number.isInteger(data?.puzzle?.initialPly))throw new Error('Phản hồi Lichess thiếu game.pgn hoặc puzzle.initialPly.');
  const full=new Chess();full.loadPgn(data.game.pgn);
  const history=full.history({verbose:true});
  if(data.puzzle.initialPly<0||data.puzzle.initialPly>history.length)throw new Error('Mốc initialPly của câu đố không khớp với ván PGN.');
  const initialPly=data.puzzle.initialPly;
  const position=new Chess();history.slice(0,initialPly).forEach(move=>position.move(move));
  if(!data.puzzle?.solution?.length)throw new Error('Dữ liệu câu đố không có lời giải.');
  const check=new Chess(position.fen());
  for(const moveUci of data.puzzle.solution){
    const move=check.move({from:moveUci.slice(0,2) as Square,to:moveUci.slice(2,4) as Square,promotion:(moveUci[4]||'q') as 'q'|'r'|'b'|'n'});
    if(!move)throw new Error('Chuỗi lời giải Lichess chứa nước đi không hợp lệ.');
  }
  return {id:data.puzzle.id,rating:data.puzzle.rating,plays:data.puzzle.plays,themes:data.puzzle.themes||[],fen:position.fen(),solution:data.puzzle.solution,side:position.turn()==='w'?'white':'black'};
}
export function TacticalPuzzles(){
  const [puzzle,setPuzzle]=useState<LoadedPuzzle|null>(null);
  const [fen,setFen]=useState('start');
  const [angle,setAngle]=useState('mix');
  const [difficulty,setDifficulty]=useState<Difficulty>('normal');
  const [timeLimit,setTimeLimit]=useState(0);
  const [step,setStep]=useState(0);
  const [status,setStatus]=useState('Chọn chủ đề và mức độ, sau đó tải câu đố từ thư viện công khai Lichess.');
  const [loading,setLoading]=useState(false);
  const [solved,setSolved]=useState(false);
  const [timedOut,setTimedOut]=useState(false);
  const [hintLevel,setHintLevel]=useState(0);
  const [mistakes,setMistakes]=useState(0);
  const [startedAt,setStartedAt]=useState<number|null>(null);
  const [elapsed,setElapsed]=useState(0);
  const [xp,setXp]=useState(()=>Number(localStorage.getItem('bach-tactics-xp')||0));
  const [completed,setCompleted]=useState<string[]>(()=>{try{return JSON.parse(localStorage.getItem('bach-tactics-done')||'[]')}catch{return []}});
  const [orientation,setOrientation]=useState<'white'|'black'>('white');
  const [selectedSquare,setSelectedSquare]=useState<Square|null>(null);
  const [showSolution,setShowSolution]=useState(false);
  const expected=puzzle?.solution[step];
  const currentAngle=angles.find(x=>x.id===angle)||angles[0];
  const themes=useMemo(()=>puzzle?.themes.map(t=>themeNames[t]||t.replace(/([A-Z])/g,' $1')).slice(0,7)||[],[puzzle]);

  const boardPosition=useMemo(()=>{try{return fen==='start'?new Chess():new Chess(fen);}catch{return new Chess();}},[fen]);
  const boardRows=useMemo(()=>{
    const rows=boardPosition.board().map((row,ri)=>row.map((piece,fi)=>({
      square:(String.fromCharCode(97+fi)+(8-ri)) as Square,
      piece
    })));
    return orientation==='black'?rows.reverse().map(row=>row.reverse()):rows;
  },[boardPosition,orientation]);
  const pieceGlyph=(piece:{type:string;color:'w'|'b'}|null)=>{
    if(!piece)return '';
    const glyphs:Record<string,string>={wp:'♙',wn:'♘',wb:'♗',wr:'♖',wq:'♕',wk:'♔',bp:'♟',bn:'♞',bb:'♝',br:'♜',bq:'♛',bk:'♚'};
    return glyphs[piece.color+piece.type]||'';
  };
  const clickBoardSquare=(square:Square)=>{
    if(!puzzle||!canContinue||loading)return;
    const piece=boardPosition.get(square);
    if(!selectedSquare){
      if(piece&&piece.color===boardPosition.turn())setSelectedSquare(square);
      return;
    }
    if(selectedSquare===square){setSelectedSquare(null);return;}
    const ok=onDrop({sourceSquare:selectedSquare,targetSquare:square});
    if(ok){setSelectedSquare(null);return;}
    if(piece&&piece.color===boardPosition.turn())setSelectedSquare(square);
    else setSelectedSquare(null);
  };
  const remaining=timeLimit?Math.max(0,timeLimit-elapsed):0;
  const formatTime=(n:number)=>Math.floor(n/60).toString().padStart(2,'0')+':'+(n%60).toString().padStart(2,'0');
  const loadPuzzle=useCallback(async()=>{
    setLoading(true);setStatus('Đang tải câu đố theo chủ đề từ Lichess…');setSolved(false);setTimedOut(false);setHintLevel(0);setShowSolution(false);setMistakes(0);setStep(0);setStartedAt(null);setElapsed(0);setPuzzle(null);setFen('start');
    try{
      const url=new URL('https://lichess.org/api/puzzle/next');url.searchParams.set('angle',angle);url.searchParams.set('difficulty',difficulty);
      const response=await fetch(url.toString(),{headers:{Accept:'application/json'}});
      if(!response.ok)throw new Error('Lichess không trả câu đố theo chủ đề (HTTP '+response.status+'). Thử Daily Puzzle nếu API yêu cầu xác thực.');
      const next=makePuzzle(await response.json() as LichessPuzzlePayload);
      setPuzzle(next);setFen(next.fen);setOrientation(next.side);setSelectedSquare(null);setStartedAt(Date.now());
      setStatus('Đã tải câu đố '+next.id+'. '+currentAngle.description);
    }catch(error){setStatus('Chưa tải được câu đố theo lựa chọn: '+(error instanceof Error?error.message:'Lỗi kết nối'));}
    finally{setLoading(false);}
  },[angle,difficulty,currentAngle.label,currentAngle.description]);
  const loadDaily=useCallback(async()=>{
    setLoading(true);setStatus('Đang tải Daily Puzzle từ Lichess…');setSolved(false);setTimedOut(false);setHintLevel(0);setShowSolution(false);setMistakes(0);setStep(0);setStartedAt(null);setElapsed(0);setPuzzle(null);setFen('start');
    try{
      const response=await fetch('https://lichess.org/api/puzzle/daily',{headers:{Accept:'application/json'}});
      if(!response.ok)throw new Error('Lichess trả về mã '+response.status+'.');
      const next=makePuzzle(await response.json() as LichessPuzzlePayload);setPuzzle(next);setFen(next.fen);setOrientation(next.side);setSelectedSquare(null);setStartedAt(Date.now());setStatus('Daily Puzzle đã tải. Hãy tìm chuỗi nước giải chính xác.');
    }catch(error){setStatus('Không tải được Daily Puzzle: '+(error instanceof Error?error.message:'Lỗi kết nối'));}
    finally{setLoading(false);}
  },[]);
  useEffect(()=>{void loadDaily();},[loadDaily]);
  useEffect(()=>{
    if(!startedAt||solved||timedOut)return;
    const id=window.setInterval(()=>{
      const seconds=Math.floor((Date.now()-startedAt)/1000);setElapsed(seconds);
      if(timeLimit>0&&seconds>=timeLimit){setTimedOut(true);setStatus('Đã hết thời gian. Bạn có thể xem lại lời giải hoặc đặt lại câu đố.');}
    },1000);
    return()=>window.clearInterval(id);
  },[startedAt,solved,timedOut,timeLimit]);
  const applyOpponentReply=(position:Chess,nextStep:number)=>{
    const reply=puzzle?.solution[nextStep];if(!reply)return nextStep;
    const move=position.move({from:reply.slice(0,2) as Square,to:reply.slice(2,4) as Square,promotion:(reply[4]||'q') as 'q'|'r'|'b'|'n'});
    return move?nextStep+1:nextStep;
  };
  const onDrop=({sourceSquare,targetSquare}:any)=>{
    if(!puzzle||solved||timedOut||loading||!targetSquare||!expected)return false;
    const position=new Chess(fen);let move;
    try{move=position.move({from:sourceSquare as Square,to:targetSquare as Square,promotion:(expected[4]||'q') as 'q'|'r'|'b'|'n'});}catch{return false;}
    if(!move)return false;
    const played=move.from+move.to+(move.promotion||'');
    if(played!==expected){setMistakes(v=>v+1);setStatus('Chưa chính xác. Hãy tính lại nước đi; xem thử quân nào đang bị đe dọa.');return false;}
    let nextStep=step+1;if(nextStep<puzzle.solution.length)nextStep=applyOpponentReply(position,nextStep);
    setFen(position.fen());setStep(nextStep);setHintLevel(0);
    if(nextStep>=puzzle.solution.length){
      setSolved(true);setStatus('Tuyệt vời! Bạn đã giải đúng toàn bộ biến thể.');
      if(!completed.includes(puzzle.id)){
        const timeBonus=timeLimit?Math.max(0,Math.floor((timeLimit-elapsed)/15)):0;const gain=Math.max(10,35-mistakes*5)+timeBonus;
        const next=[...completed,puzzle.id];setCompleted(next);localStorage.setItem('bach-tactics-done',JSON.stringify(next));
        setXp(v=>{localStorage.setItem('bach-tactics-xp',String(v+gain));return v+gain;});
      }
    }else setStatus('Chính xác. Đối thủ đã đáp trả theo biến thể lời giải — tìm nước tiếp theo.');
    return true;
  };
  const reset=()=>{if(!puzzle)return;setFen(puzzle.fen);setSelectedSquare(null);setStep(0);setSolved(false);setTimedOut(false);setHintLevel(0);setShowSolution(false);setMistakes(0);setStartedAt(Date.now());setElapsed(0);setStatus('Đã đặt lại thế cờ. Hãy tìm lời giải.');};
  const formatSolution=()=>{if(!puzzle)return '';const g=new Chess(puzzle.fen);return puzzle.solution.map(moveUci=>{try{return g.move({from:moveUci.slice(0,2) as Square,to:moveUci.slice(2,4) as Square,promotion:(moveUci[4]||'q') as 'q'|'r'|'b'|'n'}).san;}catch{return moveUci;}}).join(' ');};
  const solutionExplanation=()=>{if(!puzzle)return '';const first=puzzle.themes.find(t=>hintText[t]);return first?hintText[first]:'Chuỗi nước giải đã được kiểm tra tính hợp lệ với chess.js. Hãy quan sát nước đầu tiên tạo ra đe dọa và cách đối thủ buộc phải đáp trả.';};
  const currentHint=()=>{
    if(!puzzle||hintLevel===0)return '';
    const theme=puzzle.themes.find(t=>hintText[t]);
    if(hintLevel===1)return (themes.length?'Chủ đề: '+themes.join(' · ')+'. ':'')+(theme?hintText[theme]:'Quan sát các nước chiếu, bắt quân và các quân chưa được bảo vệ.');
    if(hintLevel===2&&expected){const g=new Chess(fen);const piece=g.get(expected.slice(0,2) as Square);const names:Record<string,string>={p:'Tốt',n:'Mã',b:'Tượng',r:'Xe',q:'Hậu',k:'Vua'};return 'Hãy xem xét quân '+(piece?names[piece.type]:'cờ')+' tại ô '+expected.slice(0,2)+'. Tìm một nước tạo đe dọa trực tiếp.';}
    return expected?'Ô đích của nước kế tiếp là '+expected.slice(2,4)+'. Hãy tự tìm nước đi phù hợp.':'Đọc lại toàn bộ chuỗi lời giải.';
  };
  const canContinue=!solved&&!timedOut;
  const activeRating=puzzle?.rating??'—';
  return <section className="tactics-page">
    <div className="tactics-hero"><div className="tactics-orbit orbit-one"/><div className="tactics-orbit orbit-two"/><div className="tactics-hero-copy"><div className="tactics-kicker"><i/> VERIFIED PUZZLES · LICHESS OPEN DATA</div><h2>TACTICAL <span>LAB</span></h2><p>Luyện chiến thuật với vị trí và chuỗi lời giải từ Lichess. FEN và từng nước UCI được kiểm tra lại trước khi đưa lên bàn cờ.</p><div className="tactics-hero-tags"><span>♧ VALID FEN</span><span>◈ VERIFIED SOLUTION</span><span>⌁ TRAIN BY THEME</span></div></div><div className="tactics-hero-score"><small>YOUR TACTICS XP</small><b>{xp.toLocaleString('vi-VN')}</b><span>ĐÃ GIẢI {completed.length} CÂU ĐỐ</span></div></div>
    <div className="tactics-filter-bar"><label>CHỦ ĐỀ<select value={angle} onChange={e=>setAngle(e.target.value)}>{angles.map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</select></label><label>ĐỘ KHÓ<select value={difficulty} onChange={e=>setDifficulty(e.target.value as Difficulty)}><option value="easiest">Dễ nhất</option><option value="easier">Dễ</option><option value="normal">Tiêu chuẩn</option><option value="harder">Khó</option><option value="hardest">Khó nhất</option></select></label><label>GIỚI HẠN THỜI GIAN<select value={timeLimit} onChange={e=>setTimeLimit(Number(e.target.value))}><option value={0}>Không giới hạn</option><option value={60}>1 phút</option><option value={90}>90 giây</option><option value={180}>3 phút</option><option value={300}>5 phút</option></select></label><button className="tactics-primary" onClick={()=>void loadPuzzle()} disabled={loading}>Tải câu đố theo chủ đề</button><button onClick={()=>void loadDaily()} disabled={loading}>Daily Puzzle</button></div>
    <div className="tactics-dashboard"><div className="tactics-board-card"><div className="tactics-card-head"><div><span className="tactics-eyebrow">PUZZLE CHALLENGE</span><h3>{puzzle?'Puzzle #'+puzzle.id:'Đang chờ dữ liệu câu đố'}</h3></div><span className={'tactics-live '+(loading?'loading':'')}>{loading?'SYNCING':'LICHESS DATA'}</span></div>
      <div className="tactics-board-meta"><span>FEN hiện tại</span><code>{puzzle?fen:'—'}</code><button onClick={()=>setOrientation(v=>v==='white'?'black':'white')} disabled={!puzzle}>⇅ Xoay bàn</button></div>
      <div className="tactics-board-shell tactics-native-board" role="group" aria-label="Bàn cờ câu đố chiến thuật">
        <div className="tactics-native-rank-labels">{Array.from({length:8},(_,i)=><span key={i}>{orientation==='white'?8-i:i+1}</span>)}</div>
        <div className="tactics-native-grid">{boardRows.flat().map(({square,piece})=>{
          const file=square.charCodeAt(0)-97,rank=Number(square[1]);
          const light=(file+rank)%2===0,selected=selectedSquare===square;
          return <button type="button" key={square} className={'tactics-native-square '+(light?'light':'dark')+(selected?' selected':'')} onClick={()=>clickBoardSquare(square)} aria-label={square+(piece?' '+piece.color+piece.type:'')}>
            {piece&&<span className={'tactics-native-piece '+(piece.color==='w'?'white-piece':'black-piece')}>{pieceGlyph(piece)}</span>}
            {selected&&<i className="selected-dot"/>}
          </button>;
        })}</div>
        <div className="tactics-native-files">{(orientation==='white'?'abcdefgh':'hgfedcba').split('').map(c=><span key={c}>{c}</span>)}</div>
      </div>
      <div className={'tactics-status '+(solved?'success':'')}><span className="tactics-status-dot"/>{status}</div>
      <div className="tactics-controls"><button className="tactics-primary" onClick={()=>void loadPuzzle()} disabled={loading}>{loading?'Đang tải…':'↻ Câu đố cùng chủ đề'}</button><button onClick={()=>setHintLevel(v=>Math.min(3,v+1))} disabled={!puzzle||!canContinue||hintLevel>=3}>✧ Gợi ý ({hintLevel}/3)</button><button onClick={reset} disabled={!puzzle}>Đặt lại</button><button onClick={()=>setShowSolution(true)} disabled={!puzzle||solved}>Xem lời giải</button></div>
      {hintLevel>0&&puzzle&&<div className="tactics-hint"><b>Gợi ý cấp {hintLevel}/3</b><span>{currentHint()}</span></div>}
      {showSolution&&puzzle&&<div className="tactics-solution"><b>Chuỗi lời giải SAN</b><code>{formatSolution()}</code><small>{solutionExplanation()}</small></div>}
    </div>
    <aside className="tactics-side"><div className="tactics-metrics"><div><small>PUZZLE RATING</small><b>{activeRating}</b><span>Độ khó Lichess</span></div><div><small>{timeLimit?'CÒN LẠI':'THỜI GIAN'}</small><b className={timeLimit&&remaining<=15&&!solved?'warning':''}>{formatTime(timeLimit?remaining:elapsed)}</b><span>{timeLimit?'Giới hạn bài tập':'Đã luyện · '+difficulty}</span></div><div><small>SAI SÓT</small><b>{mistakes}</b><span>Số lần thử sai</span></div><div><small>TRẠNG THÁI</small><b className={solved?'solved':timedOut?'warning':'active'}>{solved?'SOLVED':timedOut?'TIME UP':puzzle?'IN PROGRESS':'OFFLINE'}</b><span>{solved?'Đã hoàn thành':timedOut?'Hết giờ':'Đang luyện tập'}</span></div></div>
      <div className="tactics-intel"><div className="tactics-intel-icon">⌬</div><span className="tactics-eyebrow">POSITION INTELLIGENCE</span><h3>{puzzle?currentAngle.label:'Đang khởi tạo'}</h3><p>{puzzle?'Lichess Puzzle '+puzzle.id+' · Rating '+puzzle.rating+' · '+puzzle.plays.toLocaleString('vi-VN')+' lượt chơi.':currentAngle.description}</p><div className="tactics-tags">{themes.map(t=><span key={t}>{t}</span>)}</div><div className="tactics-source">SOURCE <a href="https://database.lichess.org/#puzzles" target="_blank" rel="noreferrer">LICHESS OPEN DATABASE · CC0 ↗</a></div></div>
      <div className="tactics-progress"><div><b>SESSION PROGRESS</b><span>{solved?'100%':(step+'/'+(puzzle?.solution.length||0))}</span></div><div className="tactics-progress-track"><i style={{width:solved?'100%':(puzzle?step/puzzle.solution.length*100:0)+'%'}}/></div><small>{solved?'Hoàn thành thử thách. XP được lưu trên thiết bị này.':'Độ khó: '+difficulty+' · Chủ đề: '+currentAngle.label}</small></div>
    </aside></div>
    <div className="tactics-footnote">Nguồn câu đố: Lichess. Cơ sở dữ liệu câu đố của Lichess được phát hành theo CC0. Ứng dụng dùng API lấy câu đố theo chủ đề, không tải toàn bộ cơ sở dữ liệu để tránh yêu cầu API và dung lượng không cần thiết.</div>
  </section>;
}
