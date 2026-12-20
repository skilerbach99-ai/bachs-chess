import { useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { Chessboard } from 'react-chessboard';

type EngineReport = { bestmove:string; cp:number|null; mate:number|null; depth:number; nodes:number; variations?:{pv:string;cp:number|null;mate:number|null}[] };
type Lesson = { id:string; title:string; category:string; fen:string; objective:string; idea:string; targetMove?:string };
const lessons:Lesson[]=[
  {id:'kp-k',title:'King and Pawn vs King',category:'Vua và Tốt',fen:'8/8/8/4k3/8/8/4P3/4K3 w - - 0 1',objective:'Phối hợp Vua và Tốt: đưa Vua lên trước để hỗ trợ Tốt tiến về ô phong cấp.',idea:'Trong tàn cuộc Vua và Tốt, Vua thường là quân chủ lực. Đừng vội đẩy Tốt nếu Vua của bạn chưa chiếm được các ô then chốt.'},
  {id:'opposition',title:'Opposition',category:'Kỹ thuật Vua',fen:'8/8/4k3/8/4K3/3P4/8/8 w - - 0 1',objective:'Tìm cách tiếp cận Vua đối phương mà không nhường quyền đối đầu có lợi.',idea:'Hai Vua đứng cùng cột hoặc hàng và cách nhau một ô trống tạo thế đối diện. Người không phải đi thường nắm quyền đối đầu trực tiếp.'},
  {id:'triangulation',title:'Triangulation',category:'Kỹ thuật Vua',fen:'8/8/2k5/8/2K5/3P4/8/8 w - - 0 1',objective:'Dùng một đường đi vòng để đưa đối phương vào thế phải nhường lượt.',idea:'Tam giác hóa là thao tác Vua đi qua ba ô để quay lại thế cờ tương đương nhưng đổi lượt đi, nhằm giành đối đầu.'},
  {id:'square',title:'Rule of the Square',category:'Tốt thông',fen:'7k/8/8/8/P7/8/8/K7 w - - 0 1',objective:'Đánh giá liệu Vua đối phương có thể bắt kịp Tốt trước khi Tốt phong cấp.',idea:'Hãy hình dung hình vuông từ ô Tốt đến hàng phong cấp. Nếu Vua đối phương nằm ngoài hình vuông và không có nước đi hỗ trợ khác, Tốt có thể chạy thoát.'},
  {id:'rook',title:'Rook Endgames',category:'Tàn cuộc Xe',fen:'8/8/8/4k3/8/4K3/4P3/6R1 w - - 0 1',objective:'Giữ Xe hoạt động, hỗ trợ Tốt và dùng Vua tích cực.',idea:'Trong tàn cuộc Xe, hoạt động của Xe và Vua thường quan trọng hơn việc giữ Xe thụ động bảo vệ Tốt.'},
  {id:'lucena',title:'Lucena Position',category:'Tàn cuộc Xe',fen:'k7/2P4r/2K5/8/8/8/8/5R2 w - - 0 1',objective:'Tìm cách đưa Xe ra khỏi đường chiếu và tạo điều kiện cho Vua che chắn khi Tốt phong cấp.',idea:'Kỹ thuật cầu (building a bridge) trong thế Lucena thường dùng Xe tạo lá chắn để Vua có thể tiến lên mà không bị chiếu liên tục.'},
  {id:'philidor',title:'Philidor Position',category:'Tàn cuộc Xe',fen:'8/8/8/1k6/8/2K5/5r2/4R3 w - - 0 1',objective:'Tổ chức phòng thủ chủ động, hạn chế Vua đối phương tiến vào.',idea:'Phòng thủ Philidor dùng hàng ngang thứ ba làm rào chắn; khi Tốt tiến, Xe chuyển sang chiếu từ phía sau hoặc bên cạnh.'},
  {id:'minor',title:'Bishop vs Knight',category:'Tàn cuộc quân nhẹ',fen:'8/8/8/3k4/8/3K4/2B5/2N5 w - - 0 1',objective:'So sánh sức mạnh Tượng và Mã theo cấu trúc Tốt, không gian và mục tiêu trên hai cánh.',idea:'Tượng mạnh khi có mục tiêu ở cả hai cánh và đường chéo mở; Mã mạnh khi có ô tiền đồn ổn định và cấu trúc đóng.'},
  {id:'queen',title:'Queen Endgames',category:'Tàn cuộc Hậu',fen:'7k/8/5K2/8/3Q4/8/8/8 w - - 0 1',objective:'Dùng Hậu tạo chiếu có mục đích, đồng thời tránh để Vua mình rơi vào thế bị chiếu liên tục.',idea:'Tàn cuộc Hậu có nhiều đòn chiếu và đe dọa phong cấp. Vua cần tìm nơi trú ẩn và Hậu phải phối hợp với Tốt thông.'},
  {id:'mate',title:'Basic Checkmates: King + Queen vs King',category:'Chiếu hết cơ bản',fen:'7k/8/5KQ1/8/8/8/8/8 w - - 0 1',objective:'Tìm nước chiếu hết trong một nước bằng cách phối hợp Hậu với Vua.',idea:'Vua hỗ trợ Hậu kiểm soát các ô thoát. Đừng chỉ chiếu liên tục; hãy thu hẹp vùng di chuyển của Vua đối phương.',targetMove:'g6g7'}
];

const categoryNames=[...new Set(lessons.map(x=>x.category))];
const wdlLabel:Record<string,string>={win:'Thắng theo Tablebase', 'syzygy-win':'Thắng (Syzygy)', 'cursed-win':'Có ưu thế nhưng luật 50 nước ảnh hưởng', 'maybe-win':'Có thể thắng', draw:'Hòa', 'maybe-loss':'Có thể thua', 'blessed-loss':'Có thể thua nhưng luật 50 nước ảnh hưởng', 'syzygy-loss':'Thua (Syzygy)', loss:'Thua theo Tablebase', unknown:'Chưa xác định'};

export function EndgameTraining({onAnalyze,engineReady,onPracticeWithBot}:{onAnalyze:(fen:string)=>Promise<EngineReport>;engineReady:boolean;onPracticeWithBot:(fen:string)=>void}){
  const [selectedId,setSelectedId]=useState<string|null>(null);
  const [started,setStarted]=useState(false);
  const [phase,setPhase]=useState(0);
  const [fen,setFen]=useState(new Chess().fen());
  const [orientation,setOrientation]=useState<'white'|'black'>('white');
  const [status,setStatus]=useState('Chọn một bài tàn cuộc để đọc mục tiêu, lý thuyết và tác dụng trước khi thực hành.');
  const [engineReport,setEngineReport]=useState<EngineReport|null>(null);
  const [engineFen,setEngineFen]=useState('');
  const [engineLoading,setEngineLoading]=useState(false);
  const [tablebase,setTablebase]=useState<any|null>(null);
  const [tablebaseLoading,setTablebaseLoading]=useState(false);
  const [tablebaseError,setTablebaseError]=useState('');
  const [goalDone,setGoalDone]=useState(false);
  const [history,setHistory]=useState<{fen:string;san:string}[]>([]);
  const [showLine,setShowLine]=useState(false);
  const lesson=lessons.find(x=>x.id===selectedId)||null;
  const position=useMemo(()=>{try{return new Chess(fen);}catch{return new Chess();}},[fen]);
  const pieceCount=fen.split(' ')[0].replace(/[^pnbrqkPNBRQK]/g,'').length;
  const tablebaseSupported=pieceCount<=7;
  const currentCategory=lesson?.category||'';
  const categories=[...new Set(lessons.map(x=>x.category))];
  const sampleLine=useMemo(()=>{
    if(!engineReport?.variations?.[0]?.pv)return '';
    const g=new Chess(engineFen||fen);const sans:string[]=[];
    for(const uci of engineReport.variations[0].pv.split(' ').slice(0,10)){
      try{const m=g.move({from:uci.slice(0,2) as Square,to:uci.slice(2,4) as Square,promotion:(uci[4]||'q') as 'q'|'r'|'b'|'n'});if(!m)break;sans.push(m.san);}catch{break;}
    }
    return sans.join(' ');
  },[engineReport,engineFen,fen]);
  const bestSan=useMemo(()=>{
    if(!engineReport?.bestmove||engineReport.bestmove==='(none)')return '';
    try{const g=new Chess(engineFen||fen);const move=g.move({from:engineReport.bestmove.slice(0,2) as Square,to:engineReport.bestmove.slice(2,4) as Square,promotion:(engineReport.bestmove[4]||'q') as 'q'|'r'|'b'|'n'});return move?.san||engineReport.bestmove;}catch{return engineReport.bestmove;}
  },[engineReport,engineFen,fen]);
  const progress=phase===0?0:phase===1?50:100;
  const selectLesson=(id:string)=>{
    const next=lessons.find(x=>x.id===id);if(!next)return;
    setSelectedId(id);setStarted(false);setPhase(0);setFen(next.fen);setEngineReport(null);setEngineFen('');
    setTablebase(null);setTablebaseError('');setGoalDone(false);setHistory([]);setShowLine(false);setStatus('Đã chọn '+next.title+'. Hãy đọc mục tiêu và lý thuyết rồi bắt đầu bài học.');
  };
  const startLesson=()=>{
    if(!lesson)return;
    setFen(lesson.fen);setStarted(true);setPhase(0);setEngineReport(null);setEngineFen('');
    setTablebase(null);setTablebaseError('');setGoalDone(false);setHistory([]);setShowLine(false);setOrientation('white');
    setStatus('Bước 1: đọc mục tiêu và nắm ý tưởng tàn cuộc. Bàn cờ đã được đặt ở thế ban đầu.');
  };
  const reset=()=>{
    if(!lesson)return;
    setFen(lesson.fen);setHistory([]);setEngineReport(null);setEngineFen('');setTablebase(null);setTablebaseError('');
    setGoalDone(false);setShowLine(false);setPhase(0);setStatus('Đã bắt đầu lại bài học từ thế cờ ban đầu.');
  };
  const analyze=async()=>{
    setEngineLoading(true);setStatus('Stockfish đang tính toán phương án cho thế cờ hiện tại…');
    try{
      const positionFen=fen;
      const r=await onAnalyze(positionFen);
      setEngineReport(r);setEngineFen(positionFen);
      setStatus('Stockfish đã hoàn tất phân tích. Hãy xem nước đề xuất và biến chính trước khi sang phần thực hành.');
    }catch(e){setStatus(e instanceof Error?e.message:'Không thể phân tích bằng Stockfish.');}
    finally{setEngineLoading(false);}
  };
  const lookupTablebase=async()=>{
    if(!tablebaseSupported){setTablebaseError('Syzygy Tablebase chỉ hỗ trợ tối đa 7 quân trên bàn cờ.');return;}
    setTablebaseLoading(true);setTablebaseError('');setTablebase(null);
    try{
      const query=new URLSearchParams({fen:fen.replace(/ /g,'_'),dtc:'always'});
      const response=await fetch('https://tablebase.lichess.org/standard?'+query.toString(),{headers:{Accept:'application/json'}});
      if(!response.ok)throw new Error(response.status===404?'Không tìm thấy dữ liệu Tablebase cho thế cờ này.':'Tablebase trả về mã '+response.status+'.');
      const data=await response.json();setTablebase(data);setStatus('Đã nhận kết quả Syzygy Tablebase từ Lichess.');
    }catch(e){setTablebaseError(e instanceof Error?e.message:'Không thể kết nối Tablebase.');}
    finally{setTablebaseLoading(false);}
  };
  const onDrop=({sourceSquare,targetSquare}:any)=>{
    if(!targetSquare||phase<2||position.isGameOver())return false;
    try{
      const g=new Chess(fen),move=g.move({from:sourceSquare as Square,to:targetSquare as Square,promotion:'q'});
      if(!move)return false;
      setHistory(v=>[...v,{fen,san:move.san}]);setFen(g.fen());setEngineReport(null);setEngineFen('');
      setTablebase(null);setTablebaseError('');setShowLine(false);setGoalDone(false);
      setStatus('Bạn vừa đi '+move.san+'. Hãy tự đánh giá thế cờ, sau đó nhấn Phân tích Stockfish để kiểm tra.');
      return true;
    }catch{return false;}
  };
  const undo=()=>{
    if(!history.length)return;
    const last=history[history.length-1];setFen(last.fen);setHistory(v=>v.slice(0,-1));
    setEngineReport(null);setEngineFen('');setTablebase(null);setShowLine(false);setGoalDone(false);
    setStatus('Đã lùi lại một nước. Hãy thử phương án khác.');
  };
  const applyBest=()=>{
    const best=engineReport?.bestmove;if(!best||best==='(none)'||engineFen!==fen)return;
    try{
      const g=new Chess(fen),m=g.move({from:best.slice(0,2) as Square,to:best.slice(2,4) as Square,promotion:(best[4]||'q') as 'q'|'r'|'b'|'n'});
      if(m){setHistory(v=>[...v,{fen,san:m.san}]);setFen(g.fen());setPhase(2);setStatus('Đã áp dụng nước mẫu Stockfish: '+m.san+'. Bây giờ hãy tiếp tục tự thực hành.');setEngineReport(null);setEngineFen('');setTablebase(null);setShowLine(false);}
    }catch{return;}
  };
  const goNextPhase=()=>{
    if(phase===0){setPhase(1);setStatus('Bước 2: quan sát Stockfish đánh giá thế cờ và tìm phương án tốt nhất.');return;}
    if(phase===1&&!engineReport){setStatus('Hãy phân tích bằng Stockfish trước khi chuyển sang thực hành.');return;}
    setPhase(2);setStatus('Bước 3: thực hành trên bàn cờ. Hãy thử một nước đi và dùng Stockfish để kiểm tra ý tưởng.');
  };
  const goPreviousPhase=()=>{setPhase(v=>Math.max(0,v-1));setStatus('Bạn có thể đọc lại nội dung bước trước rồi tiếp tục.');};
  const toggleLine=()=>setShowLine(v=>!v);
  const arrows=engineReport&&engineFen===fen&&engineReport.bestmove&&engineReport.bestmove!=='(none)'?[{startSquare:engineReport.bestmove.slice(0,2),endSquare:engineReport.bestmove.slice(2,4),color:'rgba(53,190,112,.88)'}]:[];
  const currentLessonMoves=history.map((m,i)=>({n:Math.floor(i/2)+1,side:i%2===0?'w':'b',san:m.san}));
  return <section className="endgame-page">
    {!started?<>
      <div className="endgame-hero"><div><div className="endgame-kicker">ENDGAME TRAINING · THEORY & PRACTICE</div><h2>Hiểu tàn cuộc, <em>làm chủ ván cờ.</em></h2><p>Tàn cuộc dạy cách chuyển hóa ưu thế, phối hợp Vua và quân còn lại, bảo vệ Tốt và tìm đường thắng hoặc hòa. Hãy chọn bài học trước, đọc mục tiêu rồi mới vào bàn cờ thực hành.</p><div className="endgame-hero-tags"><span>10 CHUYÊN ĐỀ</span><span>STOCKFISH COACH</span><span>SYZYGY TABLEBASE</span></div></div><div className="endgame-hero-mark">♜</div></div>
      <div className="endgame-why-grid"><article><span>♔</span><b>Tàn cuộc là gì?</b><p>Giai đoạn khi phần lớn quân đã được đổi, số quân còn lại ít hơn và hoạt động của Vua, Tốt thông cùng kỹ thuật chính xác trở nên quyết định.</p></article><article><span>♜</span><b>Vì sao phải học?</b><p>Giúp chuyển lợi thế thành chiến thắng, giữ hòa ở thế khó và tránh đánh mất kết quả ở những vị trí tưởng như đơn giản.</p></article><article><span>⌖</span><b>Học theo quy trình</b><p>Đọc ý tưởng, quan sát Stockfish/Tablebase, sau đó tự đi trên bàn cờ lớn và kiểm tra lựa chọn của mình.</p></article></div>
      <div className="endgame-course-toolbar"><div><small>ENDGAME CURRICULUM</small><h3>Chọn chuyên đề muốn học</h3></div><span>{lessons.length} bài học · {categories.length} nhóm</span></div>
      <div className="endgame-course-grid">
        <aside className="endgame-course-library"><div className="endgame-library-head"><small>THƯ VIỆN TÀN CUỘC</small><b>{lessons.length} chuyên đề</b></div>
          {categories.map(cat=><div className="endgame-category" key={cat}><span>{cat}</span>{lessons.filter(x=>x.category===cat).map(x=><button key={x.id} className={selectedId===x.id?'selected':''} onClick={()=>selectLesson(x.id)}>{x.title}</button>)}</div>)}
        </aside>
        <article className="endgame-course-detail">
          {lesson?<><div className="endgame-lesson-heading"><div><small>{lesson.category.toUpperCase()}</small><h3>{lesson.title}</h3></div><span className="endgame-side-pill">BÀI HỌC ĐƯỢC CHỌN</span></div>
            <div className="endgame-course-objective"><small>MỤC TIÊU CẦN ĐẠT</small><p>{lesson.objective}</p></div>
            <div className="endgame-course-theory"><small>Ý TƯỞNG CỐT LÕI</small><p>{lesson.idea}</p></div>
            <div className="endgame-course-why"><b>Tác dụng của kỹ thuật này</b><p>{lesson.title==='Opposition'?'Giành quyền chủ động để Vua tiến vào các ô then chốt, mở đường cho Tốt phong cấp.':lesson.title==='Triangulation'?'Buộc đối phương mất thế đối đầu bằng cách thay đổi lượt đi trong khi giữ nguyên cấu trúc chiến lược.':lesson.title==='Rule of the Square'?'Tính nhanh khả năng bắt kịp Tốt, tiết kiệm thời gian và quyết định đúng nên đuổi Tốt hay hỗ trợ Tốt của mình.':lesson.category==='Tàn cuộc Xe'?'Biết cách dùng Xe tích cực, tạo lá chắn hoặc phòng thủ chính xác trong những thế cờ thường gặp.':'Giúp nhận diện kế hoạch đúng, phối hợp Vua và quân còn lại để tạo kết quả tốt nhất.'}</p></div>
            <button className="endgame-start-button" onClick={startLesson}>Bắt đầu bài học trên bàn cờ lớn <span>→</span></button>
          </>:<div className="endgame-course-placeholder"><span>♜</span><h3>Chọn một chuyên đề tàn cuộc</h3><p>Chọn bài trong thư viện bên trái. Bạn sẽ thấy mục tiêu, ý tưởng lý thuyết và tác dụng thực tế trước khi bắt đầu bài học.</p></div>}
        </article>
      </div>
    </>:<>
      <div className="endgame-practice-top"><button onClick={()=>setStarted(false)}>← Chọn bài học khác</button><div><small>ENDGAME TRAINING · BÀN CỜ THỰC HÀNH</small><h2>{lesson?.title}</h2></div><span className="endgame-side-pill">{phase===0?'BƯỚC 1 / 3':phase===1?'BƯỚC 2 / 3':'BƯỚC 3 / 3'}</span></div>
      <div className="endgame-stepbar">{['01 · Hiểu ý tưởng','02 · Quan sát Stockfish','03 · Tự thực hành'].map((name,i)=><button key={name} className={phase===i?'active':phase>i?'done':''} onClick={()=>setPhase(i)}><span>{i<phase?'✓':i+1}</span>{name}</button>)}</div>
      <div className="endgame-practice-layout">
        <div className="endgame-large-board-card">
          <div className="endgame-large-board-head"><div><small>BÀN CỜ TÀN CUỘC</small><b>{lesson?.title} · {position.turn()==='w'?'Lượt Trắng':'Lượt Đen'}</b></div><span>{pieceCount} quân còn lại</span></div>
          <div className="endgame-large-board"><Chessboard options={{position:fen,boardOrientation:orientation,allowDragging:phase===2&&!position.isGameOver(),onPieceDrop:onDrop,showNotation:true,animationDurationInMs:180,arrows,boardStyle:{borderRadius:12,boxShadow:'0 18px 45px #0005'},darkSquareStyle:{backgroundColor:'#23364e'},lightSquareStyle:{backgroundColor:'#dce9f4'}}}/></div>
          <div className="endgame-board-controls"><button onClick={()=>setOrientation(v=>v==='white'?'black':'white')}>⇅ Xoay bàn</button><button onClick={undo} disabled={!history.length}>↶ Lùi một nước</button><button onClick={reset}>↻ Bắt đầu lại từ đầu</button><button onClick={()=>onPracticeWithBot(lesson!.fen)}>Chơi với Bot</button></div>
          <div className={'endgame-status '+(goalDone?'good':'')}>{status}</div>
          <div className="endgame-move-history">{currentLessonMoves.length?currentLessonMoves.map((m,i)=><span key={i}>{m.n}{m.side==='b'?'...':'.'} {m.san}</span>):<small>Chưa có nước đi. Bắt đầu thực hành ở bước 3.</small>}</div>
        </div>
        <aside className="endgame-guide-column">
          {phase===0&&<article className="endgame-guide-card"><small>BƯỚC 1 · HIỂU Ý TƯỞNG</small><h3>{lesson?.title}</h3><div className="endgame-guide-highlight"><b>Mục tiêu cần đạt</b><p>{lesson?.objective}</p></div><h4>Giải thích lý thuyết</h4><p>{lesson?.idea}</p><h4>Hãy chú ý điều gì?</h4><p>Quan sát hoạt động của Vua, vị trí Tốt thông, các ô phong cấp và sự phối hợp giữa các quân. Ở tàn cuộc, một tempo có thể thay đổi hoàn toàn kết quả.</p><button className="endgame-guide-primary" onClick={goNextPhase}>Tôi đã hiểu · Sang bước 2 →</button></article>}
          {phase===1&&<article className="endgame-guide-card"><small>BƯỚC 2 · PHÂN TÍCH VỚI STOCKFISH</small><h3>Tìm phương án tốt nhất</h3><p>Hãy tự suy nghĩ trước, sau đó nhờ Stockfish kiểm tra. So sánh đánh giá và biến chính để hiểu vì sao nước đi được chọn.</p><button className="endgame-guide-primary" onClick={()=>void analyze()} disabled={!engineReady||engineLoading}>{engineLoading?'Đang phân tích…':'♞ Phân tích vị trí bằng Stockfish'}</button>
            {engineReport&&engineFen===fen&&<div className="endgame-engine-result"><small>BEST MOVE · STOCKFISH</small><b>{bestSan}</b><span>{engineReport.mate!==null?'Mate '+engineReport.mate:((engineReport.cp||0)>=0?'+':'')+((engineReport.cp||0)/100).toFixed(2)+' pawn'} · Depth {engineReport.depth}</span>{sampleLine&&<p>{sampleLine}</p>}<button onClick={applyBest}>Đi thử nước mẫu này</button></div>}
            <button className="endgame-guide-primary secondary" disabled={!engineReport} onClick={()=>setPhase(2)}>Sang bước 3 · Tự thực hành →</button></article>}
          {phase===2&&<article className="endgame-guide-card"><small>BƯỚC 3 · TỰ THỰC HÀNH</small><h3>Đến lượt bạn</h3><p>{lesson?.objective}</p><div className="endgame-guide-highlight"><b>Nhiệm vụ</b><p>Hãy thực hiện một nước đi hợp lệ trên bàn cờ. Sau đó phân tích lại để so sánh nước của bạn với Best Move.</p></div><div className="endgame-practice-actions"><button className="endgame-guide-primary" onClick={()=>void analyze()} disabled={!engineReady||engineLoading}>{engineLoading?'Đang kiểm tra…':'Kiểm tra nước đi bằng Stockfish'}</button><button onClick={undo} disabled={!history.length}>Lùi một nước</button><button onClick={reset}>Làm lại bài</button></div>
            {engineReport&&engineFen===fen&&<div className="endgame-engine-result"><small>ĐÁNH GIÁ VỊ TRÍ HIỆN TẠI</small><b>{bestSan}</b><span>{engineReport.mate!==null?'Mate '+engineReport.mate:((engineReport.cp||0)>=0?'+':'')+((engineReport.cp||0)/100).toFixed(2)+' pawn'} · Depth {engineReport.depth}</span>{sampleLine&&<p>{sampleLine}</p>}</div>}
          </article>}
          <article className="endgame-guide-card endgame-tablebase-card"><small>SYZYGY TABLEBASE · KIỂM TRA CHÍNH XÁC</small><p>{pieceCount} quân trên bàn. {tablebaseSupported?'Thế cờ nằm trong giới hạn tối đa 7 quân của Tablebase.':'Thế cờ hiện có hơn 7 quân, ngoài phạm vi Tablebase tiêu chuẩn.'}</p><button onClick={()=>void lookupTablebase()} disabled={tablebaseLoading||!tablebaseSupported}>{tablebaseLoading?'Đang tra cứu…':'Tra cứu Syzygy Tablebase'}</button>
            {tablebase&&<div className="endgame-wdl-result"><b>{wdlLabel[tablebase.category]||tablebase.category}</b><span>DTZ {tablebase.dtz??'—'} · DTM {tablebase.dtm??'—'}</span>{tablebase.moves?.slice(0,3).map((m:any,i:number)=><small key={m.uci||i}>{m.san||m.uci} · {wdlLabel[m.category]||m.category}</small>)}</div>}
            {tablebaseError&&<span className="endgame-error">{tablebaseError}</span>}
          </article>
          <button className="endgame-back-library" onClick={()=>setStarted(false)}>← Trở về thư viện tàn cuộc</button>
        </aside>
      </div>
      <div className="endgame-footnote">Stockfish chạy cục bộ trong Web Worker. Syzygy Tablebase được truy vấn từ Lichess và chỉ có kết luận chính xác khi thế cờ nằm trong phạm vi dữ liệu hỗ trợ.</div>
    </>}
  </section>;
}
