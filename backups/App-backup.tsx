import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { Chessboard } from 'react-chessboard';
import { CartesianGrid, Line, LineChart, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

type Side = 'white' | 'black';
type Mark = 'Best'|'Excellent'|'Good'|'Inaccuracy'|'Mistake'|'Blunder';
type Ply = { san:string; fen:string; beforeFen:string; mover:Side; mark?:Mark; cp?:number; best?:string; loss?:number };
type EvalPoint = {move:number; cp:number; mark?:Mark; fen:string};
const levels = ['Beginner','Easy','Casual','Intermediate','Advanced','Expert','Master','Grandmaster'];
const times = [{label:'Không giới hạn',value:0},{label:'1 phút',value:1},{label:'3 phút',value:3},{label:'5 phút',value:5},{label:'10 phút',value:10},{label:'15 phút',value:15},{label:'30 phút',value:30}];
const depthFor = (level:number) => [3,5,7,9,11,13,15,17][level-1];

function useStockfish() {
  const workerRef = useRef<Worker|null>(null);
  const pending = useRef<{resolve:(v:{bestmove:string;cp:number|null;mate:number|null})=>void; lines:string[]}|null>(null);
  const [ready,setReady] = useState(false);
  useEffect(()=>{
    const worker = new Worker(new URL('./engine.worker.ts', import.meta.url), {type:'module'});
    workerRef.current=worker;
    worker.onmessage=(e:MessageEvent<string>)=>{
      const line=e.data;
      if(line==='uciok' || line==='readyok') setReady(true);
      if(pending.current){
        pending.current.lines.push(line);
        if(line.startsWith('bestmove')){
          const info=[...pending.current.lines].reverse().find(x=>x.startsWith('info ')&&x.includes(' score '))||'';
          const cpMatch=info.match(/score cp (-?\d+)/), mateMatch=info.match(/score mate (-?\d+)/);
          pending.current.resolve({bestmove:line.split(/\s+/)[1],cp:cpMatch?Number(cpMatch[1]):null,mate:mateMatch?Number(mateMatch[1]):null}); pending.current=null;
        }
      }
    };
    return ()=>worker.terminate();
  },[]);
  const search=useCallback((fen:string,depth:number,movetime?:number)=>new Promise<{bestmove:string;cp:number|null;mate:number|null}>((resolve,reject)=>{
    if(!workerRef.current){reject(new Error('Stockfish worker chưa khởi tạo'));return;}
    if(pending.current){reject(new Error('Engine đang bận'));return;}
    pending.current={resolve,lines:[]}; workerRef.current.postMessage(`position fen ${fen}`); workerRef.current.postMessage(movetime?`go movetime ${movetime}`:`go depth ${depth}`);
    window.setTimeout(()=>{if(pending.current){pending.current=null;reject(new Error('Stockfish quá thời gian phản hồi'));}},30000);
  }),[]);
  return {search,ready};
}
function scoreWhite(cp:number|null,mate:number|null,fen:string){
  const side=fen.split(' ')[1];
  const raw=mate!==null?(mate>0?10000:-10000):Math.max(-1000,Math.min(1000,cp??0));
  return side==='w'?raw:-raw;
}
function classify(loss:number):Mark { if(loss<=12)return 'Best'; if(loss<=35)return 'Excellent'; if(loss<=70)return 'Good'; if(loss<=120)return 'Inaccuracy'; if(loss<=250)return 'Mistake'; return 'Blunder'; }
function accuracyFromLoss(losses:number[]){ if(!losses.length)return 100; return Math.round(losses.reduce((s,x)=>s+100*Math.exp(-Math.max(0,x)/180),0)/losses.length*10)/10; }

export default function App(){
  const [game,setGame]=useState(()=>new Chess());
  const [history,setHistory]=useState<Ply[]>([]);
  const [playerSide,setPlayerSide]=useState<Side>('white');
  const [level,setLevel]=useState(3);
  const [minutes,setMinutes]=useState(10);
  const [remaining,setRemaining]=useState({white:minutes*60,black:minutes*60});
  const [active,setActive]=useState(false);
  const [thinking,setThinking]=useState(false);
  const [tab,setTab]=useState<'moves'|'analysis'>('moves');
  const [review,setReview]=useState(false);
  const [reviewIndex,setReviewIndex]=useState(0);
  const [analysis,setAnalysis]=useState<Ply[]>([]);
  const [evalPoints,setEvalPoints]=useState<EvalPoint[]>([]);
  const [analyzing,setAnalyzing]=useState(false);
  const [analysisProgress,setAnalysisProgress]=useState({done:0,total:0});
  const [hint,setHint]=useState('');
  const [fenInput,setFenInput]=useState('');
  const [showFen,setShowFen]=useState(false);
  const [dark,setDark]=useState(false);
  const [message,setMessage]=useState('Chọn New Game để bắt đầu.');
  const {search,ready}=useStockfish();
  const gameRef=useRef(game); gameRef.current=game;
  const historyRef=useRef(history); historyRef.current=history;

  const newGame=useCallback((side=playerSide,mins=minutes)=>{const g=new Chess();setGame(g);gameRef.current=g;setHistory([]);historyRef.current=[];setAnalysis([]);setEvalPoints([]);setReview(false);setReviewIndex(0);setPlayerSide(side);setMinutes(mins);setRemaining({white:mins*60,black:mins*60});setActive(true);setThinking(false);setHint('');setMessage(side==='white'?'Đến lượt bạn — quân Trắng.':'Bot đang suy nghĩ — quân Trắng.');},[playerSide,minutes]);
  const finishText=game.isCheckmate()?'Chiếu hết!':game.isDraw()?'Ván cờ hòa.':game.isCheck()?'Chiếu vua!':game.turn()===(playerSide==='white'?'w':'b')?'Đến lượt bạn':'Đến lượt Bot';
  const clock=useMemo(()=> (n:number)=>`${Math.floor(n/60).toString().padStart(2,'0')}:${Math.floor(n%60).toString().padStart(2,'0')}` ,[]);

  useEffect(()=>{if(!active||minutes===0||game.isGameOver()||review)return;const id=window.setInterval(()=>{setRemaining(r=>{const side=gameRef.current.turn()==='w'?'white':'black';const next={...r,[side]:Math.max(0,r[side]-1)};if(next[side]===0){setActive(false);setMessage(`${side==='white'?'Trắng':'Đen'} hết giờ.`);}return next;});},1000);return()=>window.clearInterval(id);},[active,minutes,game,review]);

  const playMove=useCallback((from:Square,to:Square,promotion='q')=>{
    if(!active||gameRef.current.isGameOver()||thinking||review)return false;
    const g=new Chess(gameRef.current.fen());const before=g.fen();
    try{const move=g.move({from,to,promotion});if(!move)return false;const item:Ply={san:move.san,fen:g.fen(),beforeFen:before,mover:move.color==='w'?'white':'black'};const next=[...historyRef.current,item];historyRef.current=next;setHistory(next);setGame(g);gameRef.current=g;setHint('');setMessage(g.isGameOver()? (g.isCheckmate()?'Chiếu hết!': 'Ván cờ kết thúc.') : g.isCheck()?'Chiếu vua!':g.turn()===(playerSide==='white'?'w':'b')?'Đến lượt bạn':'Bot đang suy nghĩ');return true;}catch{return false;}
  },[active,thinking,review,playerSide]);

  const botMove=useCallback(async()=>{
    const g=gameRef.current;if(!active||g.isGameOver()||g.turn()===(playerSide==='white'?'w':'b')||thinking)return;
    setThinking(true);try{const result=await search(g.fen(),depthFor(level));if(result.bestmove&&result.bestmove!=='(none)'){const from=result.bestmove.slice(0,2) as Square,to=result.bestmove.slice(2,4) as Square,promotion=result.bestmove[4]||'q';const before=g.fen();const move=g.move({from,to,promotion});if(move){const next=[...historyRef.current,{san:move.san,fen:g.fen(),beforeFen:before,mover:move.color==='w'?'white':'black'} as Ply];historyRef.current=next;setHistory(next);setGame(new Chess(g.fen()));setMessage(g.isGameOver()?(g.isCheckmate()?'Chiếu hết!':'Ván cờ kết thúc.'):g.isCheck()?'Chiếu vua!':'Đến lượt bạn');}}}catch(e){setMessage(`Lỗi engine: ${e instanceof Error?e.message:String(e)}`);}finally{setThinking(false);}},[active,playerSide,thinking,search,level]);
  useEffect(()=>{if(active&&!game.isGameOver()&&game.turn()!==(playerSide==='white'?'w':'b')&&!thinking){const id=window.setTimeout(()=>void botMove(),250);return()=>window.clearTimeout(id);}},[game,active,playerSide,thinking,botMove]);

  const onPieceDrop=useCallback(({sourceSquare,targetSquare}:any)=>{if(!targetSquare)return false;return playMove(sourceSquare as Square,targetSquare as Square,'q');},[playMove]);
  const askHint=async()=>{try{setMessage('Stockfish đang tìm gợi ý…');const r=await search(game.fen(),depthFor(level)+2);setHint(r.bestmove);setMessage(`Gợi ý Stockfish: ${r.bestmove}`);}catch(e){setMessage(String(e));}};

  const analyzeGame=async()=>{
    if(!history.length){setMessage('Chưa có nước đi để phân tích.');return;}
    // A short, fixed time budget keeps review responsive even for long games.
    // Results are committed after every ply so the user can see progress immediately.
    const snapshot=[...history];
    setAnalyzing(true);setAnalysis([]);setEvalPoints([]);setAnalysisProgress({done:0,total:snapshot.length});
    setTab('analysis');setReview(false);setMessage(`Đang phân tích 0/${snapshot.length} nước…`);
    try{
      const reviewed:Ply[]=[];const points:EvalPoint[]=[{move:0,cp:0,fen:new Chess().fen()}];
      for(let i=0;i<snapshot.length;i++){
        const p=snapshot[i];
        // 300 ms per position search: two searches per played move (before/after).
        const before=await search(p.beforeFen,8,300);
        const after=await search(p.fen,8,300);
        const b=scoreWhite(before.cp,before.mate,p.beforeFen),a=scoreWhite(after.cp,after.mate,p.fen);
        const loss=Math.max(0,p.mover==='white'?b-a:a-b);const mark=classify(loss);
        const row={...p,mark,cp:a,best:before.bestmove,loss};
        reviewed.push(row);points.push({move:Math.ceil((i+1)/2),cp:a,mark,fen:p.fen});
        setAnalysis([...reviewed]);setEvalPoints([...points]);
        setAnalysisProgress({done:i+1,total:snapshot.length});
        setMessage(`Đang phân tích ${i+1}/${snapshot.length} nước…`);
      }
      setReview(true);setReviewIndex(snapshot.length);setMessage('Phân tích hoàn tất. Chọn một nước đi để xem đánh giá.');
    }catch(e){setMessage(`Phân tích bị gián đoạn: ${e instanceof Error?e.message:String(e)}. Các nước đã phân tích vẫn được giữ lại.`);}
    finally{setAnalyzing(false);}
  };
  const shownFen=review?(reviewIndex===0?new Chess().fen():history[reviewIndex-1]?.fen||game.fen()):game.fen();
  const shownGame=useMemo(()=>{try{return new Chess(shownFen);}catch{return new Chess();}},[shownFen]);
  const goReview=(i:number)=>{setReview(true);setReviewIndex(Math.max(0,Math.min(history.length,i)));};
  const movePairs=useMemo(()=>{const rows:string[][]=[];for(let i=0;i<history.length;i+=2)rows.push([history[i]?.san||'',history[i+1]?.san||'']);return rows;},[history]);
  const whiteLoss=analysis.filter(x=>x.mover==='white').map(x=>x.loss||0),blackLoss=analysis.filter(x=>x.mover==='black').map(x=>x.loss||0);
  const counts=(side:Side,mark:Mark)=>analysis.filter(x=>x.mover===side&&x.mark===mark).length;
  const gameOver=game.isGameOver();
  const boardOrientation=review? 'white':playerSide;
  const status=review?'Đang xem lại ván đấu':gameOver?finishText:thinking?'Bot đang suy nghĩ…':finishText;
  const pgn=game.pgn();
  const importFen=()=>{try{const g=new Chess(fenInput.trim());setGame(g);gameRef.current=g;setHistory([]);historyRef.current=[];setAnalysis([]);setEvalPoints([]);setReview(false);setActive(true);setMessage('Đã tải thế cờ FEN.');setShowFen(false);}catch{setMessage('FEN không hợp lệ.');}};
  const downloadPgn=()=>{const blob=new Blob([pgn],{type:'application/x-chess-pgn'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='chess-master-ai.pgn';a.click();URL.revokeObjectURL(url);};

  return <div className={dark?'app dark':'app'}>
    <aside className="sidebar"><div className="brand"><div className="brand-icon">♞</div><div><b>CHESS MASTER</b><span>AI STUDIO</span></div></div><nav><div className="nav-label">MENU</div><button className="nav active">♟ <span>Chơi với Bot</span></button><button className="nav" onClick={()=>setTab('analysis')}>⌁ <span>Phân tích ván cờ</span></button><button className="nav" onClick={()=>setMessage('Khu vực luyện tập chiến thuật sẽ được bổ sung ở bản tiếp theo.')}>♜ <span>Luyện tập</span></button><button className="nav" onClick={()=>setMessage('Thư viện khai cuộc sẽ được bổ sung ở bản tiếp theo.')}>▤ <span>Khai cuộc</span></button><button className="nav" onClick={()=>setMessage('Lịch sử được lưu trong phiên làm việc hiện tại; đồng bộ tài khoản sẽ có ở bản mở rộng.')}>◷ <span>Lịch sử</span></button></nav><div className="sidebar-bottom"><div className="engine-status"><i className={ready?'online':''}/><div><b>Stockfish Engine</b><small>{ready?'Engine đã khởi tạo':'Đang khởi tạo engine'}</small></div></div><button className="nav" onClick={()=>setDark(!dark)}>{dark?'☀':'☾'} <span>{dark?'Chế độ sáng':'Chế độ tối'}</span></button></div></aside>
    <main className="main"><header className="topbar"><div><div className="eyebrow">CHESS ARENA / SINGLE PLAYER</div><h1>Chơi cờ vua</h1></div><div className="top-actions"><span className="live-pill"><i/> ENGINE {ready?'READY':'LOADING'}</span><button className="icon-btn" onClick={()=>setShowFen(!showFen)} title="Nhập FEN">⌗</button><button className="primary small" onClick={()=>newGame()}>＋ Ván mới</button></div></header>
      {showFen&&<div className="fen-panel"><input value={fenInput} onChange={e=>setFenInput(e.target.value)} placeholder="Dán chuỗi FEN vào đây…"/><button className="primary" onClick={importFen}>Tải FEN</button></div>}
      <div className="workspace"><section className="play-area"><div className="game-meta"><div className="player-card"><div className="avatar bot">♞</div><div><b>Stockfish Bot</b><small>{levels[level-1]} · Level {level}</small></div><span className="rating">AI</span></div><div className="game-state"><span className="state-dot"/>{status}</div></div>
        <div className="board-wrap"><div className="clock-row"><div className={`clock ${game.turn()==='b'&&!review?'running':''}`}><span>♚ ĐEN</span><b>{minutes?clock(remaining.black):'∞'}</b></div><span className="board-coord">CHESS MASTER AI</span></div><div className="board"><Chessboard options={{position:shownFen,boardOrientation, onPieceDrop, allowDragging:!review&&active&&!thinking&&!gameOver, animationDuration:180, showNotation:true, boardStyle:{borderRadius:'7px',boxShadow:'0 14px 40px rgba(0,0,0,.18)'}, darkSquareStyle:{backgroundColor:'#77966d'},lightSquareStyle:{backgroundColor:'#ebecd0'}}}/></div><div className="clock-row bottom"><div className={`clock ${game.turn()==='w'&&!review?'running':''}`}><span>♔ TRẮNG · BẠN</span><b>{minutes?clock(remaining.white):'∞'}</b></div><span className="board-coord">{game.isCheck()?'CHECK':'YOUR MOVE'}</span></div></div>
        <div className="board-actions"><button className="secondary" onClick={askHint} disabled={!active||thinking||gameOver}>✦ Hint</button><button className="secondary" onClick={downloadPgn}>⇩ Export PGN</button><button className="secondary" onClick={()=>{setActive(false);setMessage('Bạn đã xin thua.');}}>⚑ Resign</button><button className="secondary" onClick={()=>setMessage('Đề nghị hòa đã được ghi nhận (chế độ Bot đơn máy không có đối thủ để chấp thuận).')}>＝ Draw</button></div>
        {hint&&<div className="hint-box"><b>Gợi ý từ Stockfish</b><span>{hint}</span><small>Nước đi tốt nhất do engine đề xuất ở thế cờ hiện tại.</small></div>}
        <div className="status-line">{message}</div>
      </section>
      <aside className="right-panel"><div className="panel-head"><div><div className="eyebrow">GAME CONTROL</div><h2>Điều khiển ván đấu</h2></div><span className="panel-number">01</span></div><div className="control-group"><label>CHỌN MÀU QUÂN</label><div className="segmented"><button className={playerSide==='white'?'selected':''} onClick={()=>setPlayerSide('white')}>♔ Trắng</button><button className={playerSide==='black'?'selected':''} onClick={()=>setPlayerSide('black')}>♚ Đen</button></div></div><div className="control-group"><label>ĐỘ KHÓ AI</label><select value={level} onChange={e=>setLevel(Number(e.target.value))}>{levels.map((l,i)=><option key={l} value={i+1}>Level {i+1} · {l}</option>)}</select><div className="level-track"><span style={{width:`${level/8*100}%`}}/></div></div><div className="control-group"><label>THỜI GIAN MỖI BÊN</label><select value={minutes} onChange={e=>setMinutes(Number(e.target.value))}>{times.map(t=><option key={t.value} value={t.value}>{t.label}</option>)}</select></div><button className="primary full" onClick={()=>newGame(playerSide,minutes)}>▶ Bắt đầu ván mới</button><div className="divider"/><div className="tabs"><button className={tab==='moves'?'tab active-tab':''} onClick={()=>setTab('moves')}>Nước đi</button><button className={tab==='analysis'?'tab active-tab':''} onClick={()=>setTab('analysis')}>Phân tích</button></div>
        {tab==='moves'?<><div className="move-list">{movePairs.length?movePairs.map((pair,i)=><div className="move-row" key={i}><span className="move-no">{i+1}.</span><button onClick={()=>goReview(i*2+1)} className={review&&reviewIndex===i*2+1?'chosen':''}>{pair[0]}</button><button onClick={()=>goReview(i*2+2)} className={review&&reviewIndex===i*2+2?'chosen':''}>{pair[1]}</button></div>):<div className="empty">Các nước đi sẽ xuất hiện tại đây.</div>}</div><div className="review-controls"><button onClick={()=>goReview(0)} title="Đầu ván">|◀</button><button onClick={()=>goReview(reviewIndex-1)} title="Nước trước">◀</button><button onClick={()=>goReview(reviewIndex+1)} title="Nước tiếp">▶</button><button onClick={()=>goReview(history.length)} title="Cuối ván">▶|</button></div><button className="secondary full" onClick={()=>{setReview(false);setMessage('Trở lại ván đấu hiện tại.');}}>↩ Trở lại ván đấu</button></>:<><button className="primary full" onClick={analyzeGame} disabled={analyzing||!history.length}>{analyzing?`◌ Đang phân tích ${analysisProgress.done}/${analysisProgress.total}…`:'⌁ Analyze Game'}</button>{analyzing&&<div className="analysis-progress"><div><span style={{width:`${analysisProgress.total?analysisProgress.done/analysisProgress.total*100:0}%`}}/></div><small>{analysisProgress.done} / {analysisProgress.total} nước đã xử lý · Stockfish chạy nền</small></div>}{analysis.length>0?<><div className="accuracy-grid"><div><small>WHITE ACCURACY</small><b>{accuracyFromLoss(whiteLoss)}%</b></div><div><small>BLACK ACCURACY</small><b>{accuracyFromLoss(blackLoss)}%</b></div></div><div className="stats-list">{(['Best','Excellent','Good','Inaccuracy','Mistake','Blunder'] as Mark[]).map(m=><div key={m}><span className={`mark-dot ${m.toLowerCase()}`}/>{m}<b>{counts('white',m)+counts('black',m)}</b></div>)}</div><div className="chart-box"><b>Evaluation graph</b><ResponsiveContainer width="100%" height={170}><LineChart data={evalPoints}><CartesianGrid strokeDasharray="3 3" stroke="#34423b"/><XAxis dataKey="move" tick={{fontSize:10,fill:'#9aa69e'}}/><YAxis domain={[-600,600]} tick={{fontSize:10,fill:'#9aa69e'}}/><Tooltip formatter={(v:any)=>[`${v} cp`,'Đánh giá']}/><Line type="monotone" dataKey="cp" stroke="#8cc47b" strokeWidth={2} dot={{r:3}} activeDot={{r:5,onClick:(_:any,p:any)=>goReview(p.index)}}/>{evalPoints.filter(p=>p.mark==='Mistake'||p.mark==='Blunder').map((p,i)=><ReferenceDot key={i} x={p.move} y={p.cp} r={5} fill="#e46b5e" stroke="none"/>)}</LineChart></ResponsiveContainer><small>Centipawn · Giá trị dương nghiêng về Trắng</small></div><div className="analysis-moves">{analysis.map((p,i)=><button key={i} onClick={()=>goReview(i+1)}><span>{i+1}. {p.san}</span><b className={`mark-text ${p.mark?.toLowerCase()}`}>{p.mark}</b></button>)}</div></>:<div className="empty">Chơi một ván cờ, sau đó nhấn Analyze Game để phân tích bằng Stockfish.</div>}</>}
      </aside></div>
      <footer>CHESS MASTER AI <span>•</span> Engine-powered chess training <span>•</span> {history.length} plies</footer>
    </main>
  </div>;
}
