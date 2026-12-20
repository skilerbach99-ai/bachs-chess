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
  const [selectedId,setSelectedId]=useState('kp-k');
  const lesson=lessons.find(x=>x.id===selectedId)||lessons[0];
  const [fen,setFen]=useState(lesson.fen);
  const [orientation,setOrientation]=useState<'white'|'black'>('white');
  const [status,setStatus]=useState('Chọn bài học, đọc mục tiêu rồi thực hiện nước đi trực tiếp trên bàn cờ.');
  const [engineReport,setEngineReport]=useState<EngineReport|null>(null);
  const [engineLoading,setEngineLoading]=useState(false);
  const [tablebase,setTablebase]=useState<any|null>(null);
  const [tablebaseLoading,setTablebaseLoading]=useState(false);
  const [tablebaseError,setTablebaseError]=useState('');
  const [goalDone,setGoalDone]=useState(false);
  const [showLine,setShowLine]=useState(false);
  const position=useMemo(()=>{try{return new Chess(fen);}catch{return new Chess();}},[fen]);
  const pieceCount=fen.split(' ')[0].replace(/[^pnbrqkPNBRQK]/g,'').length;
  const sampleLine=useMemo(()=>{
    if(!engineReport?.variations?.[0]?.pv)return '';
    const g=new Chess(fen);const sans:string[]=[];
    for(const uci of engineReport.variations[0].pv.split(' ').slice(0,8)){
      try{const m=g.move({from:uci.slice(0,2) as Square,to:uci.slice(2,4) as Square,promotion:(uci[4]||'q') as 'q'|'r'|'b'|'n'});if(!m)break;sans.push(m.san);}catch{break;}
    }
    return sans.join(' ');
  },[engineReport,fen]);
  const selectLesson=(id:string)=>{const next=lessons.find(x=>x.id===id)||lessons[0];setSelectedId(id);setFen(next.fen);setStatus('Đã nạp thế cờ ban đầu. Hãy bắt đầu luyện tập.');setEngineReport(null);setTablebase(null);setTablebaseError('');setGoalDone(false);setShowLine(false);setOrientation('white');};
  const onDrop=({sourceSquare,targetSquare}:any)=>{
    if(!targetSquare||position.isGameOver())return false;
    try{
      const g=new Chess(fen);const move=g.move({from:sourceSquare as Square,to:targetSquare as Square,promotion:'q'});
      if(!move)return false;
      const next=g.fen();setFen(next);setEngineReport(null);setTablebase(null);setTablebaseError('');setShowLine(false);
      if(g.isCheckmate()){setGoalDone(true);setStatus('Chiếu hết! Thế cờ đã kết thúc bằng chiếu hết.');}
      else if(lesson.targetMove&&move.from+move.to+(move.promotion||'')===lesson.targetMove){setGoalDone(true);setStatus('Bạn đã tìm đúng nước giải mục tiêu. Hãy xác nhận thế cờ bằng Stockfish.');}
      else{setGoalDone(false);setStatus(g.isCheck()?'Nước đi hợp lệ và đang chiếu. Hãy tiếp tục tính toán.':'Nước đi hợp lệ. Hãy đánh giá lại thế cờ.');}
      return true;
    }catch{return false;}
  };
  const reset=()=>{setFen(lesson.fen);setEngineReport(null);setTablebase(null);setTablebaseError('');setGoalDone(false);setShowLine(false);setStatus('Đã khôi phục thế cờ ban đầu.');};
  const analyze=async()=>{setEngineLoading(true);setStatus('Stockfish đang phân tích thế tàn cuộc…');try{const r=await onAnalyze(fen);setEngineReport(r);setStatus('Stockfish đã hoàn tất phân tích vị trí hiện tại.');}catch(e){setStatus(e instanceof Error?e.message:'Không thể phân tích bằng Stockfish.');}finally{setEngineLoading(false);}};
  const lookupTablebase=async()=>{
    if(pieceCount>7){setTablebaseError('Syzygy Tablebase chỉ hỗ trợ tối đa 7 quân trên bàn cờ.');return;}
    setTablebaseLoading(true);setTablebaseError('');setTablebase(null);
    try{
      const query=new URLSearchParams({fen:fen.replace(/ /g,'_'),dtc:'always'});
      const response=await fetch('https://tablebase.lichess.org/standard?'+query.toString(),{headers:{Accept:'application/json'}});
      if(!response.ok)throw new Error(response.status===404?'Không tìm thấy dữ liệu Tablebase cho thế cờ này.':`Tablebase trả về mã ${response.status}.`);
      const data=await response.json();setTablebase(data);
      setStatus('Đã nhận kết quả Syzygy Tablebase từ Lichess.');
    }catch(e){setTablebaseError(e instanceof Error?e.message:'Không thể kết nối Tablebase.');}
    finally{setTablebaseLoading(false);}
  };
  const applyBest=()=>{
    const best=engineReport?.bestmove;if(!best||best==='(none)')return;
    try{const g=new Chess(fen);const m=g.move({from:best.slice(0,2) as Square,to:best.slice(2,4) as Square,promotion:(best[4]||'q') as 'q'|'r'|'b'|'n'});if(m){setFen(g.fen());setStatus('Đã áp dụng nước Stockfish đề xuất.');setEngineReport(null);setTablebase(null);setShowLine(false);}}catch{return;}
  };
  const uciMove=(m:any)=>m.uci||`${m.from}${m.to}${m.promotion||''}`;
  return <section className="endgame-page">
    <div className="endgame-hero"><div><div className="endgame-kicker">ENDGAME TRAINING · THEORY & PRACTICE</div><h2>ENDGAME <em>LAB</em></h2><p>Luyện kỹ thuật tàn cuộc với thế cờ có FEN, bàn cờ tương tác, Stockfish và Syzygy Tablebase khi số quân cho phép.</p><div className="endgame-hero-tags"><span>10 CHUYÊN ĐỀ</span><span>STOCKFISH ANALYSIS</span><span>SYZYGY ≤ 7 PIECES</span></div></div><div className="endgame-hero-mark">♜</div></div>
    <div className="endgame-layout">
      <aside className="endgame-library"><div className="endgame-library-head"><small>CHƯƠNG TRÌNH HỌC</small><b>{lessons.length} bài tàn cuộc</b></div>
        {categoryNames.map(cat=><div className="endgame-category" key={cat}><span>{cat}</span>{lessons.filter(x=>x.category===cat).map(x=><button key={x.id} className={selectedId===x.id?'selected':''} onClick={()=>selectLesson(x.id)}>{x.title}</button>)}</div>)}
      </aside>
      <div className="endgame-content">
        <div className="endgame-lesson-heading"><div><small>{lesson.category.toUpperCase()}</small><h3>{lesson.title}</h3></div><span className="endgame-side-pill">LƯỢT {position.turn()==='w'?'TRẮNG':'ĐEN'}</span></div>
        <div className="endgame-workspace">
          <div className="endgame-board-card"><div className="endgame-board-meta"><span>FEN: <code>{fen}</code></span><button onClick={()=>setOrientation(x=>x==='white'?'black':'white')}>⇅ Xoay bàn cờ</button></div>
            <div className="endgame-board-shell"><Chessboard options={{position:fen,boardOrientation:orientation,allowDragging:!position.isGameOver(),onPieceDrop:onDrop,showNotation:true,animationDurationInMs:180,boardStyle:{borderRadius:11,boxShadow:'0 16px 35px #0005'},darkSquareStyle:{backgroundColor:'#23364e'},lightSquareStyle:{backgroundColor:'#dce9f4'}}}/></div>
            <div className={`endgame-status ${goalDone?'good':''}`}>{status}</div>
            <div className="endgame-actions"><button onClick={reset}>↻ Đặt lại</button><button className="endgame-primary" disabled={!engineReady||engineLoading} onClick={()=>void analyze()}>{engineLoading?'Đang phân tích…':'♞ Phân tích Stockfish'}</button><button disabled={tablebaseLoading} onClick={()=>void lookupTablebase()}>{tablebaseLoading?'Đang tra…':'Syzygy Tablebase'}</button></div>
            <div className="endgame-actions"><button onClick={()=>onPracticeWithBot(lesson.fen)}>Chơi thế cờ này với Bot</button><button onClick={()=>{setFen(lesson.fen);setStatus('Đã nạp lại thế cờ gốc.');}}>Nạp thế cờ ban đầu</button></div>
          </div>
          <div className="endgame-side">
            <article className="endgame-panel"><small>MỤC TIÊU CẦN ĐẠT</small><p>{lesson.objective}</p><div className="endgame-idea"><b>Ý tưởng lý thuyết</b><span>{lesson.idea}</span></div></article>
            <article className="endgame-panel"><small>STOCKFISH · KIỂM TRA THẾ CỜ</small>
              {!engineReport?<p className="endgame-muted">Chạy Stockfish để xem nước đi tốt nhất, đánh giá, độ sâu và số nút tìm kiếm.</p>:<><div className="endgame-engine-score"><b>{engineReport.mate!==null?`Mate ${engineReport.mate}`:`${((engineReport.cp||0)/100).toFixed(2)} pawn`}</b><span>Depth {engineReport.depth} · {engineReport.nodes.toLocaleString('vi-VN')} nodes</span></div><div className="endgame-bestmove">Best move <strong>{engineReport.bestmove}</strong></div>{sampleLine&&<div className="endgame-line"><b>Biến chính (SAN)</b><span>{sampleLine}</span></div>}<button className="endgame-apply" onClick={applyBest}>Áp dụng nước tốt nhất</button></>}
            </article>
            <article className="endgame-panel"><small>SYZYGY TABLEBASE · KẾT QUẢ CHÍNH XÁC</small>
              {!tablebase&&!tablebaseError?<p className="endgame-muted">{pieceCount} quân trên bàn. Tablebase tiêu chuẩn hỗ trợ tối đa 7 quân, bao gồm Vua.</p>:null}
              {tablebase&&<><div className={`endgame-wdl ${tablebase.category||''}`}>{wdlLabel[tablebase.category]||tablebase.category}</div><p className="endgame-muted">DTZ: {tablebase.dtz??'—'} nửa nước đi · DTM: {tablebase.dtm??'—'}{tablebase.checkmate?' · Chiếu hết':tablebase.stalemate?' · Pat':''}</p>{tablebase.moves?.slice(0,3).map((m:any,i:number)=><div className="endgame-tablebase-move" key={uciMove(m)}><b>#{i+1} {m.san||uciMove(m)}</b><span>{wdlLabel[m.category]||m.category} · DTZ {m.dtz??'—'}</span></div>)}</>}
              {tablebaseError&&<p className="endgame-error">{tablebaseError}</p>}
            </article>
          </div>
        </div>
      </div>
    </div>
    <div className="endgame-footnote">Nguồn luật cờ: chess.js. Stockfish chạy cục bộ trong Web Worker của ứng dụng. Syzygy Tablebase được truy vấn trực tiếp từ Lichess và chỉ có kết luận chính xác với thế cờ nằm trong phạm vi dữ liệu được hỗ trợ.</div>
  </section>;
}
