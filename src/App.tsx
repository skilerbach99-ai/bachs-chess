import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { Chessboard } from 'react-chessboard';
import { CartesianGrid, Line, LineChart, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AcademyPage, OpeningExplorer } from './Academy';
import { TacticalPuzzles } from './TacticalPuzzles';
import { EndgameTraining } from './EndgameTraining';
import { AIChessCoach, saveCoachGameRecord } from './AIChessCoach';
import { submitCoachGameRecord } from './account';
import { ChessComArchive, type ArchiveGame, type ChessComProfile } from './ChessComArchive';
import { AccountCenter } from './AccountCenter';
import { useChessAccount } from './useChessAccount';
import { AdminPanel } from './AdminPanel';
import { PhanhXinh } from './PhanhXinh';
import { ShopPage } from './ShopPage';

type Side = 'white' | 'black';
type Mark = 'Best'|'Excellent'|'Good'|'Inaccuracy'|'Mistake'|'Blunder'|'Missed Win';
type Ply = { san:string; fen:string; beforeFen:string; mover:Side; mark?:Mark; cp?:number; cpBefore?:number; cpAfter?:number; best?:string; loss?:number; variations?:Variation[]; from?:Square; to?:Square };
type EvalPoint = {move:number; cp:number; mark?:Mark; fen:string};
const levels = ['Beginner','Easy','Casual','Intermediate','Advanced','Expert','Master','Grandmaster'];
const reviewPresets:Record<ReviewQuality,{label:string;depth:number;time:number;multiPV:number}>={
  fast:{label:'Nhanh',depth:14,time:650,multiPV:2},
  balanced:{label:'Cân bằng',depth:18,time:1400,multiPV:3},
  deep:{label:'Chuyên sâu',depth:22,time:2800,multiPV:3}
};
const times = [{label:'Không giới hạn',value:0},{label:'1 phút',value:1},{label:'3 phút',value:3},{label:'5 phút',value:5},{label:'10 phút',value:10},{label:'15 phút',value:15},{label:'30 phút',value:30}];
const depthFor = (level:number) => [3,5,7,9,11,13,15,17][level-1];

type EngineMode = 'quick' | 'standard' | 'deep' | 'maximum';
type ReviewQuality = 'fast' | 'balanced' | 'deep';
type Variation = { multipv:number; cp:number|null; mate:number|null; pv:string; depth:number; nodes:number };
type SearchResult = { bestmove:string; cp:number|null; mate:number|null; variations:Variation[]; depth:number; nodes:number };
type SearchOptions = { multiPV?:number; threads?:number; hash?:number; skill?:number; limitStrength?:boolean; elo?:number; moveOverhead?:number };

type BotProfile = {
  id:string; name:string; title:string; elo:number; icon:string; description:string;
  skillLevel:number; thinkMs:number; depth:number; multiPV:number; useLimitStrength:boolean;
  randomLegalChance:number; rankWeights:number[];
};
const BOT_PROFILES:BotProfile[]=[
  {id:'dao-xuan-bach',name:'Đào Xuân Bách',title:'Beginner Bot',elo:300,icon:'♟',description:'Đối thủ nhập môn, ưu tiên học cách phát triển quân và nhận biết đòn đơn giản.',skillLevel:0,thinkMs:700,depth:7,multiPV:5,useLimitStrength:false,randomLegalChance:.24,rankWeights:[.18,.23,.24,.20,.15]},
  {id:'nguyen-minh-khoi',name:'Nguyễn Minh Khôi',title:'Club Beginner',elo:700,icon:'♞',description:'Đối thủ nhẹ nhàng để luyện nguyên tắc khai cuộc và tránh mất quân.',skillLevel:1,thinkMs:950,depth:9,multiPV:4,useLimitStrength:false,randomLegalChance:.07,rankWeights:[.58,.25,.12,.05]},
  {id:'le-dinh-thai',name:'Lê Đình Thái',title:'Club Player',elo:800,icon:'♘',description:'Đối thủ cơ bản, biết tận dụng các cơ hội chiến thuật đơn giản.',skillLevel:2,thinkMs:1150,depth:10,multiPV:4,useLimitStrength:false,randomLegalChance:.035,rankWeights:[.72,.18,.08,.02]},
  {id:'trieu-huy',name:'IM Triệu Huy',title:'International Master · IM',elo:2400,icon:'♜',description:'Đối thủ trình độ cao, tính toán sâu và phản ứng nhanh với sai sót.',skillLevel:20,thinkMs:1850,depth:19,multiPV:2,useLimitStrength:true,randomLegalChance:0,rankWeights:[1]},
  {id:'witty-alien',name:'CM Witty alien',title:'Candidate Master · CM',elo:2500,icon:'♝',description:'Đối thủ mạnh, ưu tiên biến chiến thuật và phương án chủ động.',skillLevel:20,thinkMs:2100,depth:20,multiPV:2,useLimitStrength:true,randomLegalChance:0,rankWeights:[1]},
  {id:'gm-gia-bach',name:'GM Gia Bách',title:'Grandmaster · GM',elo:2800,icon:'♛',description:'Thử thách cao nhất trong danh sách, phân tích sâu và chọn phương án chính xác.',skillLevel:20,thinkMs:2450,depth:22,multiPV:1,useLimitStrength:true,randomLegalChance:0,rankWeights:[1]}
];
function getInitialBotProfileId(){
  const saved=localStorage.getItem('cmai-bot-profile');
  if(saved&&BOT_PROFILES.some(p=>p.id===saved))return saved;
  return 'nguyen-minh-khoi';
}
function botThinkingTime(profile:BotProfile,minutes:number){
  const factor=minutes===0?1.1:minutes<=1?.48:minutes<=3?.68:minutes<=5?.82:minutes<=10?1:minutes<=15?1.15:1.35;
  return Math.max(350,Math.min(4500,Math.round(profile.thinkMs*factor)));
}
function chooseBotUci(position:Chess,result:SearchResult,profile:BotProfile){
  const legal=position.moves({verbose:true});
  if(!legal.length)return '(none)';
  const toUci=(move:{from:string;to:string;promotion?:string})=>move.from+move.to+(move.promotion||'');
  const legalSet=new Set(legal.map(toUci));
  if(Math.random()<profile.randomLegalChance)return toUci(legal[Math.floor(Math.random()*legal.length)]);
  const candidates=Array.from(new Set((result.variations||[]).map(v=>v.pv.trim().split(/\s+/)[0]).filter(u=>legalSet.has(u))));
  if(result.bestmove&&legalSet.has(result.bestmove)&&!candidates.includes(result.bestmove))candidates.unshift(result.bestmove);
  if(!candidates.length)return result.bestmove&&legalSet.has(result.bestmove)?result.bestmove:toUci(legal[0]);
  const weights=candidates.map((_,i)=>profile.rankWeights[i]??0);
  const total=weights.reduce((sum,n)=>sum+n,0);
  if(total<=0)return candidates[0];
  let roll=Math.random()*total;
  for(let i=0;i<candidates.length;i++){roll-=weights[i];if(roll<=0)return candidates[i];}
  return candidates[0];
}
function explainSuggestedMove(fen:string,uci:string){
  try{
    const position=new Chess(fen);
    const move=position.move({from:uci.slice(0,2) as Square,to:uci.slice(2,4) as Square,promotion:(uci[4]||'q') as 'q'|'r'|'b'|'n'});
    if(!move)return 'Stockfish đề xuất phương án này sau khi so sánh các nước đi hợp lệ.';
    if(position.isCheckmate())return 'Đây là nước chiếu hết. Không còn cách hợp lệ để Vua đối phương thoát chiếu.';
    const reasons:string[]=[];
    if(move.flags.includes('k')||move.flags.includes('q'))reasons.push('Nhập thành, đưa Vua về vị trí an toàn và kết nối hai Xe.');
    if(move.flags.includes('c')||move.flags.includes('e'))reasons.push('Bắt quân đối phương, thay đổi tương quan vật chất.');
    if(move.flags.includes('p'))reasons.push('Phong cấp Tốt, tạo thêm quân mạnh.');
    if(position.isCheck())reasons.push('Tạo chiếu, buộc đối phương phải xử lý mối đe dọa.');
    return reasons.length?reasons.join(' '):'Stockfish đánh giá đây là phương án tốt nhất trong các lựa chọn đã tìm kiếm. Hãy xem biến chính để theo dõi ý tưởng tiếp theo.';
  }catch{return 'Stockfish đề xuất phương án này theo đánh giá và biến thể tìm được.';}
}
type AppScreen = 'home' | 'setup' | 'game' | 'lessons' | 'openings' | 'tactics' | 'endgames' | 'coach' | 'chesscom' | 'grandmaster' | 'assistant' | 'shop' | 'admin';
function getInitialAppScreen():AppScreen{
  const params=new URLSearchParams(window.location.search);
  if(params.get('tactical')==='1')return 'tactics';
  if(params.get('opening')==='1')return 'openings';
  if(params.get('endgame')==='1')return 'endgames';
  if(params.get('coach')==='1')return 'coach';
  if(params.get('assistant')==='1')return 'assistant';
  if(params.get('shop')==='1')return 'shop';
  if(params.get('admin')==='1')return 'admin';
  return 'home';
}
type ChessLesson = { id:string; title:string; level:string; duration:string; description:string; instruction:string; fen:string; from:Square; to:Square; success:string; theory:string };
const CHESS_LESSONS:ChessLesson[] = [
  {id:'pawn',title:'Quân Tốt: bước đi đầu tiên',level:'Nhập môn',duration:'3 phút',description:'Hiểu cách Tốt di chuyển và vì sao kiểm soát trung tâm quan trọng.',instruction:'Kéo Tốt trắng từ e2 lên e4. Tốt ở vị trí ban đầu có thể đi một hoặc hai ô về phía trước.',fen:'4k3/8/8/8/8/8/4P3/4K3 w - - 0 1',from:'e2',to:'e4',success:'Chính xác! Tốt đã chiếm trung tâm và mở đường phát triển cho các quân phía sau.',theory:'Tốt đi thẳng một ô. Từ vị trí ban đầu, nó có thể đi hai ô nếu cả hai ô phía trước đều trống. Tốt ăn chéo, không ăn thẳng.'},
  {id:'knight',title:'Quân Mã: chữ L đặc biệt',level:'Nhập môn',duration:'3 phút',description:'Luyện đường đi hình chữ L và khả năng nhảy qua quân khác của Mã.',instruction:'Di chuyển Mã trắng từ b1 đến c3. Mã đi hai ô theo một hướng rồi một ô vuông góc.',fen:'4k3/8/8/8/8/8/8/1N2K3 w - - 0 1',from:'b1',to:'c3',success:'Tốt lắm! Mã đã đến c3. Đây là ô phát triển thường gặp trong khai cuộc.',theory:'Mã là quân duy nhất có thể nhảy qua các quân khác. Mỗi nước đi tạo thành hình chữ L: hai ô theo hàng hoặc cột, rồi một ô vuông góc.'},
  {id:'bishop',title:'Quân Tượng: kiểm soát đường chéo',level:'Nhập môn',duration:'3 phút',description:'Nhận biết đường chéo và cách Tượng hoạt động trên màu ô cố định.',instruction:'Di chuyển Tượng từ c1 đến f4 theo đường chéo.',fen:'4k3/8/8/8/8/8/8/2B1K3 w - - 0 1',from:'c1',to:'f4',success:'Đúng rồi! Tượng đã đi theo đường chéo ba ô.',theory:'Tượng đi chéo bao nhiêu ô tùy ý nếu đường đi thông thoáng. Mỗi Tượng luôn ở trên một màu ô trong suốt ván đấu.'},
  {id:'rook',title:'Quân Xe: hàng và cột',level:'Nhập môn',duration:'3 phút',description:'Luyện di chuyển theo hàng ngang và cột dọc.',instruction:'Di chuyển Xe từ a1 lên a6. Đường cột a đang trống.',fen:'4k3/8/8/8/8/8/8/R3K3 w - - 0 1',from:'a1',to:'a6',success:'Hoàn thành! Xe đang kiểm soát cột a.',theory:'Xe đi ngang hoặc dọc bao nhiêu ô tùy ý. Xe phối hợp rất mạnh trên cột mở và ở tàn cuộc.'},
  {id:'queen',title:'Quân Hậu: sức mạnh kết hợp',level:'Nhập môn',duration:'4 phút',description:'Kết hợp cách đi của Xe và Tượng để điều khiển Hậu.',instruction:'Di chuyển Hậu từ d1 đến h5 theo đường chéo.',fen:'4k3/8/8/8/8/8/8/3QK3 w - - 0 1',from:'d1',to:'h5',success:'Chính xác! Hậu kết hợp được cả đường ngang, dọc và chéo.',theory:'Hậu kết hợp sức mạnh của Xe và Tượng. Vì rất mạnh, không nên đưa Hậu ra quá sớm khi các quân nhẹ chưa phát triển.'},
  {id:'mate1',title:'Chiếu hết trong một nước',level:'Chiến thuật cơ bản',duration:'4 phút',description:'Tìm nước kết thúc ván cờ bằng cách phối hợp Vua và Hậu.',instruction:'Trắng đi trước. Hãy tìm nước Hậu từ g6 đến g7 để chiếu hết Vua đen.',fen:'7k/8/5KQ1/8/8/8/8/8 w - - 0 1',from:'g6',to:'g7',success:'Chiếu hết! Hậu được Vua trắng bảo vệ nên Vua đen không thể bắt Hậu hoặc thoát khỏi đòn chiếu.',theory:'Chiếu hết xảy ra khi Vua bị chiếu và không còn nước đi hợp lệ nào để thoát chiếu, bắt quân đang chiếu hoặc chắn đường chiếu.'}
];
const BOT_ELO_CHOICES = [1320,1500,1700,1900,2100,2300,2500,2800];
const levelFromElo = (elo:number) => Math.max(1, Math.min(8, BOT_ELO_CHOICES.findIndex(v=>v>=elo)+1 || 8));

function useStockfish() {
  type Job={resolve:(value:SearchResult)=>void;reject:(reason:Error)=>void;lines:string[];fen:string;depth:number;movetime?:number;timeout?:number;handshakeTimeout?:number;stopTimeout?:number;timedOut:boolean;cancelled:boolean;started:boolean;cacheKey:string};
  const workerRef=useRef<Worker|null>(null),pending=useRef<Job|null>(null),readyPromiseRef=useRef<Promise<void>|null>(null),resolveReadyRef=useRef<(()=>void)|null>(null),readyWaiterRef=useRef<(()=>void)|null>(null),failedRef=useRef<Error|null>(null),queueRef=useRef<Promise<unknown>>(Promise.resolve()),cacheRef=useRef<Map<string,SearchResult>>(new Map());
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    let resolveReady!:()=>void,rejectReady!:(reason:Error)=>void;
    readyPromiseRef.current=new Promise<void>((resolve,reject)=>{resolveReady=resolve;rejectReady=reject;});resolveReadyRef.current=resolveReady;
    const worker=new Worker(`${import.meta.env.BASE_URL}stockfish/stockfish-19-lite-single.js`);workerRef.current=worker;
    worker.onmessage=(event:MessageEvent<string>)=>{
      const line=String(event.data);
      if(line==='uciok'){worker.postMessage('isready');return;}
      if(line==='readyok'){setReady(true);resolveReadyRef.current?.();const callback=readyWaiterRef.current;if(callback){readyWaiterRef.current=null;callback();}return;}
      const job=pending.current;if(!job)return;job.lines.push(line);
      if(line.startsWith('bestmove')){
        window.clearTimeout(job.timeout);window.clearTimeout(job.handshakeTimeout);window.clearTimeout(job.stopTimeout);pending.current=null;
        if(job.cancelled){job.reject(new Error('Phân tích đã được dừng theo yêu cầu.'));return;}
        if(job.timedOut){job.reject(new Error('Stockfish quá thời gian phản hồi. Engine đã được dừng an toàn.'));return;}
        const byPv=new Map<number,Variation>();
        for(const info of job.lines.filter(x=>x.startsWith('info ')&&x.includes(' score '))){
          const depth=Number(info.match(/\bdepth (\d+)/)?.[1]||0),multipv=Number(info.match(/\bmultipv (\d+)/)?.[1]||1),cpMatch=info.match(/\bscore cp (-?\d+)/),mateMatch=info.match(/\bscore mate (-?\d+)/),nodes=Number(info.match(/\bnodes (\d+)/)?.[1]||0),pv=info.match(/\bpv (.+)$/)?.[1]||'';
          byPv.set(multipv,{multipv,cp:cpMatch?Number(cpMatch[1]):null,mate:mateMatch?Number(mateMatch[1]):null,pv,depth,nodes});
        }
        const variations=[...byPv.values()].sort((a,b)=>a.multipv-b.multipv),best=variations[0],result:SearchResult={bestmove:line.trim().split(/\s+/)[1]||'(none)',cp:best?.cp??null,mate:best?.mate??null,variations,depth:best?.depth||0,nodes:best?.nodes||0};
        cacheRef.current.set(job.cacheKey,result);if(cacheRef.current.size>250){const oldest=cacheRef.current.keys().next().value;if(oldest)cacheRef.current.delete(oldest);}job.resolve(result);
      }
    };
    worker.onerror=(event:ErrorEvent)=>{const error=new Error(event.message||'Không thể khởi động Stockfish.');failedRef.current=error;rejectReady(error);setReady(false);const job=pending.current;if(job){window.clearTimeout(job.timeout);window.clearTimeout(job.handshakeTimeout);window.clearTimeout(job.stopTimeout);pending.current=null;job.reject(error);}readyWaiterRef.current=null;};
    worker.postMessage('uci');
    return()=>{const job=pending.current;if(job){window.clearTimeout(job.timeout);window.clearTimeout(job.handshakeTimeout);window.clearTimeout(job.stopTimeout);job.reject(new Error('Stockfish worker đã dừng.'));pending.current=null;}readyWaiterRef.current=null;worker.terminate();workerRef.current=null;};
  },[]);
  const search=useCallback((fen:string,depth:number,movetime?:number,options:SearchOptions={})=>{
    const cacheKey=JSON.stringify({fen,depth,movetime:movetime||0,multiPV:options.multiPV||1,threads:options.threads||1,hash:options.hash||64,skill:options.skill??20,limitStrength:!!options.limitStrength,elo:options.elo||1800,moveOverhead:options.moveOverhead??10});
    const cached=cacheRef.current.get(cacheKey);if(cached)return Promise.resolve(cached);
    const runSearch=async()=>{
      const existing=cacheRef.current.get(cacheKey);if(existing)return existing;
      const worker=workerRef.current;if(failedRef.current)throw failedRef.current;if(!worker||!readyPromiseRef.current)throw new Error('Stockfish worker chưa khởi tạo.');
      await readyPromiseRef.current;if(failedRef.current)throw failedRef.current;
      return new Promise<SearchResult>((resolve,reject)=>{
        const job:Job={resolve,reject,lines:[],fen,depth,movetime,timedOut:false,cancelled:false,started:false,cacheKey};pending.current=job;
        const opts:[string,string|number][]=[['Threads',Math.max(1,Math.min(1,options.threads||1))],['Hash',Math.max(16,Math.min(512,options.hash||64))],['MultiPV',Math.max(1,Math.min(5,options.multiPV||1))],['Skill Level',Math.max(0,Math.min(20,options.skill??20))],['UCI_LimitStrength',options.limitStrength?'true':'false'],['UCI_Elo',Math.max(1320,Math.min(2800,options.elo||1800))],['Move Overhead',Math.max(0,Math.min(500,options.moveOverhead??10))]];
        opts.forEach(([name,value])=>worker.postMessage(`setoption name ${name} value ${value}`));
        job.handshakeTimeout=window.setTimeout(()=>{if(pending.current===job){pending.current=null;readyWaiterRef.current=null;reject(new Error('Stockfish không phản hồi lệnh isready.'));}},15000);
        readyWaiterRef.current=()=>{
          if(pending.current!==job)return;window.clearTimeout(job.handshakeTimeout);if(job.cancelled){pending.current=null;reject(new Error('Phân tích đã được dừng theo yêu cầu.'));return;}
          worker.postMessage(`position fen ${fen}`);
          job.timeout=window.setTimeout(()=>{if(pending.current!==job)return;job.timedOut=true;worker.postMessage('stop');job.stopTimeout=window.setTimeout(()=>{if(pending.current===job){const error=new Error('Stockfish không trả bestmove sau khi được yêu cầu dừng. Hãy tải lại trang để khởi động engine.');failedRef.current=error;pending.current=null;workerRef.current=null;worker.terminate();setReady(false);job.reject(error);}},10000);},Math.max(30000,(movetime||0)+15000));
          job.started=true;worker.postMessage(movetime?`go movetime ${movetime}`:`go depth ${depth}`);
        };
        worker.postMessage('isready');
      });
    };
    const task=queueRef.current.then(runSearch,runSearch);queueRef.current=task.then(()=>undefined,()=>undefined);return task;
  },[]);
  const stop=useCallback(()=>{
    const job=pending.current;if(!job)return false;job.cancelled=true;
    if(!job.started){window.clearTimeout(job.handshakeTimeout);pending.current=null;readyWaiterRef.current=null;job.reject(new Error('Phân tích đã được dừng theo yêu cầu.'));return true;}
    window.clearTimeout(job.timeout);workerRef.current?.postMessage('stop');
    job.stopTimeout=window.setTimeout(()=>{if(pending.current===job){const error=new Error('Stockfish không phản hồi sau lệnh dừng. Hãy tải lại trang để khởi động engine.');failedRef.current=error;pending.current=null;workerRef.current?.terminate();workerRef.current=null;setReady(false);job.reject(error);}},10000);
    return true;
  },[]);
  return {search,ready,stop};
}

function scoreWhite(cp:number|null,mate:number|null,fen:string){
  const side=fen.split(' ')[1];
  const distance=mate===null?0:Math.min(Math.abs(mate),100)*10;
  const raw=mate!==null?(mate>0?10000-distance:-10000+distance):Math.max(-1000,Math.min(1000,cp??0));
  return side==='w'?raw:-raw;
}
function formatEvaluation(cp:number|undefined){
  if(cp===undefined||!Number.isFinite(cp))return '—';
  const pawns=cp/100;
  return (pawns>0?'+':'')+pawns.toFixed(2);
}
function uciLineToSan(fen:string,line:string,maxPlies=12){
  try{
    const position=new Chess(fen);
    const sans:string[]=[];
    for(const token of line.trim().split(/\s+/).slice(0,maxPlies)){
      if(!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(token))break;
      const move=position.move({from:token.slice(0,2) as Square,to:token.slice(2,4) as Square,promotion:(token[4]||'q') as 'q'|'r'|'b'|'n'});
      if(!move)break;
      sans.push(move.san);
    }
    return sans.join(' ');
  }catch{return '';}
}
function classify(loss:number):Mark { if(loss<=12)return 'Best'; if(loss<=35)return 'Excellent'; if(loss<=70)return 'Good'; if(loss<=120)return 'Inaccuracy'; if(loss<=250)return 'Mistake'; return 'Blunder'; }
function markClass(mark?:Mark){return (mark||'').toLowerCase().replace(/\s+/g,'-');}
function accuracyFromLoss(losses:number[]){ if(!losses.length)return 100; return Math.round(losses.reduce((s,x)=>s+100*Math.exp(-Math.max(0,x)/180),0)/losses.length*10)/10; }

type ReviewSpeechLanguage='vi'|'en';
type ReviewSpeechVoice='pa'|'sweetie';
function findReviewSpeechVoice(voices:SpeechSynthesisVoice[],language:ReviewSpeechLanguage){
  const matching=voices.filter(v=>v.lang.toLowerCase().startsWith(language==='vi'?'vi':'en'));
  const femaleName=language==='vi'?/female|linh|mai|huong|hương|ngoc|ngọc|thao|thảo|my|mỹ/i:/female|samantha|ava|jenny|aria|zira|karen|moira|tessa|susan|allison|victoria|serena/i;
  return matching.find(v=>femaleName.test(v.name))||matching[0]||null;
}
function makeGameReviewNarration(language:ReviewSpeechLanguage,rows:Ply[],playerSide:Side,whiteAccuracy:number,blackAccuracy:number,outcome:string,opponent:string){
  const playerRows=rows.map((row,index)=>({...row,index})).filter(row=>row.mover===playerSide);
  const counts=(side:Side,mark:Mark)=>rows.filter(row=>row.mover===side&&row.mark===mark).length;
  const playerMistakes=playerRows.filter(row=>['Blunder','Mistake','Inaccuracy','Missed Win'].includes(row.mark||'')).sort((a,b)=>(b.loss||0)-(a.loss||0)).slice(0,2);
  const severe=counts(playerSide,'Blunder')+counts(playerSide,'Mistake');
  const inaccuracies=counts(playerSide,'Inaccuracy');
  const missed=counts(playerSide,'Missed Win');
  const ownAccuracy=playerSide==='white'?whiteAccuracy:blackAccuracy;
  const markVi=(mark?:Mark)=>mark==='Blunder'?'sai lầm nghiêm trọng':mark==='Mistake'?'sai lầm':mark==='Inaccuracy'?'nước chưa chính xác':mark==='Missed Win'?'bỏ lỡ cơ hội thắng':mark==='Excellent'?'xuất sắc':mark==='Best'?'tốt nhất':'tốt';
  const moveNo=(index:number)=>Math.floor(index/2)+1;
  if(language==='en'){
    const resultEnglish=outcome.includes('Trắng thắng')?'White won':outcome.includes('Đen thắng')?'Black won':outcome.toLowerCase().includes('hòa')?'The game was drawn':'The game has ended';
    const opponentEnglish=opponent==='đối thủ trong ván Chess.com'?'your Chess.com opponent':opponent.replace(' ở mức ',' rated approximately ');
    const details=playerMistakes.map(row=>'Move '+moveNo(row.index)+', you played '+row.san+', while Stockfish preferred '+(row.best||'another continuation')+'. This was marked '+(row.mark||'inaccuracy')+'.').join(' ');
    return 'Game review by Sweetie Fox. The game result: '+resultEnglish+'. You played against '+opponentEnglish+'. Estimated accuracy: White '+whiteAccuracy.toFixed(1)+' percent, Black '+blackAccuracy.toFixed(1)+' percent. Your estimated accuracy was '+ownAccuracy.toFixed(1)+' percent. Your moves included '+severe+' mistakes or blunders, '+inaccuracies+' inaccuracies, and '+missed+' missed wins. '+(details||'Your moves were mostly sound according to the current Stockfish review.')+' These accuracy figures are calculated by Bach’s Chess and are not Chess.com accuracy ratings.';
  }
  const details=playerMistakes.map(row=>'Ở nước thứ '+moveNo(row.index)+', bạn đi '+row.san+', trong khi Stockfish đề xuất '+(row.best||'một phương án khác')+'. Nước này được đánh giá là '+markVi(row.mark)+'.').join(' ');
  return 'Cô Đinh thị Hồng Thuý xin đọc nhận xét ván đấu. '+outcome+'. Bạn đã đấu với '+opponent+'. Độ chính xác ước tính của Trắng là '+whiteAccuracy.toFixed(1)+' phần trăm, Đen là '+blackAccuracy.toFixed(1)+' phần trăm. Độ chính xác của bạn là '+ownAccuracy.toFixed(1)+' phần trăm. Các nước đi của bạn có '+severe+' sai lầm hoặc sai lầm nghiêm trọng, '+inaccuracies+' nước chưa chính xác và '+missed+' lần bỏ lỡ cơ hội thắng. '+(details||'Nhìn chung, các nước đi của bạn tương đối ổn theo đánh giá Stockfish trong ván này.')+' Lưu ý, đây là chỉ số ước tính theo công thức của Bách’s Chess, không phải chỉ số Accuracy của Chess.com.';
}
function getPositionMetrics(position:Chess){
  const values={p:1,n:3,b:3.25,r:5,q:9,k:0};
  let material=0;let whitePawns=0;let blackPawns=0;
  for(const row of position.board())for(const piece of row)if(piece){const value=values[piece.type];material+=(piece.color==='w'?1:-1)*value;if(piece.type==='p'&&piece.color==='w')whitePawns++;if(piece.type==='p'&&piece.color==='b')blackPawns++;}
  const center=['d4','e4','d5','e5'] as Square[];
  const whiteCenter=center.filter(s=>position.isAttacked(s,'w')).length;
  const blackCenter=center.filter(s=>position.isAttacked(s,'b')).length;
  const squares=Array.from({length:64},(_,i)=>`${'abcdefgh'[i%8]}${8-Math.floor(i/8)}` as Square);
  const whiteActivity=squares.filter(s=>position.isAttacked(s,'w')).length;
  const blackActivity=squares.filter(s=>position.isAttacked(s,'b')).length;
  return {material:Number(material.toFixed(1)),center:whiteCenter-blackCenter,activity:whiteActivity-blackActivity,whitePawns,blackPawns};
}

function createMatchId(){
  if(typeof crypto!=='undefined'&&typeof crypto.randomUUID==='function')return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c==='x'?r:(r&3|8)).toString(16);});
}

export default function App(){
  const account = useChessAccount();
  const openAccount=(mode:'signin'|'signup')=>{setAccountInitialMode(mode);account.setAccountOpen(true);};
  const ratedGameRef = useRef('');
  const currentMatchIdRef = useRef(createMatchId());
  const [lastRatingResult, setLastRatingResult] = useState<{old_rating:number;new_rating:number;rating_change:number;games_played:number;result:number;balance?:number;reward?:number}|null>(null);
  const [screen,setScreen]=useState<AppScreen>(getInitialAppScreen);
  const [accountInitialMode,setAccountInitialMode]=useState<'signin'|'signup'>('signup');
  const [savedGameAvailable,setSavedGameAvailable]=useState(()=>Boolean(localStorage.getItem('bach-chess-last-game-v1')));
  const [externalGame,setExternalGame]=useState(false);
  const [importedGameLabel,setImportedGameLabel]=useState('');
  const [selectedBotId,setSelectedBotId]=useState(getInitialBotProfileId);
  const [currentBotId,setCurrentBotId]=useState(getInitialBotProfileId);
  const [setupElo,setSetupElo]=useState(()=>BOT_PROFILES.find(p=>p.id===getInitialBotProfileId())?.elo||700);
  const [setupMinutes,setSetupMinutes]=useState(10);
  const [setupSide,setSetupSide]=useState<Side>('white');
  const [selectedLesson,setSelectedLesson]=useState(0);
  const [lessonFen,setLessonFen]=useState(CHESS_LESSONS[0].fen);
  const [lessonSolved,setLessonSolved]=useState(false);
  const [lessonMessage,setLessonMessage]=useState('Hãy đọc hướng dẫn rồi thực hiện nước đi trên bàn cờ.');
  const [completedLessons,setCompletedLessons]=useState<string[]>(()=>{try{return JSON.parse(localStorage.getItem('bach-chess-lessons')||'[]') as string[]}catch{return [];}});
  const [game,setGame]=useState(()=>new Chess());
  const [history,setHistory]=useState<Ply[]>([]);
  const [playerSide,setPlayerSide]=useState<Side>('white');
  const [level,setLevel]=useState(3);
  const [minutes,setMinutes]=useState(10);
  const [remaining,setRemaining]=useState({white:minutes*60,black:minutes*60});
  const [active,setActive]=useState(false);
  const [gameFinished,setGameFinished]=useState(false);
  const [unlockedAchievements,setUnlockedAchievements]=useState<string[]>(()=>{try{return JSON.parse(localStorage.getItem('bach-chess-achievements-v1')||'[]') as string[]}catch{return [];}});
  const [achievementPopup,setAchievementPopup]=useState<{id:string;title:string;description:string;image:string}|null>(null);
  const achievementAwardedRef=useRef('');
  const [thinking,setThinking]=useState(false);
  const [botError,setBotError]=useState('');
  const [reviewQuality,setReviewQuality]=useState<ReviewQuality>('balanced');
  const [tab,setTab]=useState<'moves'|'analysis'>('moves');
  const [review,setReview]=useState(false);
  const [showGameReview,setShowGameReview]=useState(false);
  const [reviewAutoStarted,setReviewAutoStarted]=useState(false);
  const [reviewIndex,setReviewIndex]=useState(0);
  const [analysis,setAnalysis]=useState<Ply[]>([]);
  const [evalPoints,setEvalPoints]=useState<EvalPoint[]>([]);
  const [analyzing,setAnalyzing]=useState(false);
  const [analysisProgress,setAnalysisProgress]=useState({done:0,total:0});
  const [reviewVoiceChoice,setReviewVoiceChoice]=useState<ReviewSpeechVoice>(()=>localStorage.getItem('bach-review-voice-v1')==='sweetie'?'sweetie':'pa');
  const [autoReadReview,setAutoReadReview]=useState(()=>localStorage.getItem('bach-review-auto-read-v1')!=='off');
  const [reviewSpeechRate,setReviewSpeechRate]=useState(()=>Number(localStorage.getItem('bach-review-speech-rate-v1')||'1'));
  const [speechVoices,setSpeechVoices]=useState<SpeechSynthesisVoice[]>([]);
  const [speechStatus,setSpeechStatus]=useState('Đang kiểm tra giọng đọc của trình duyệt…');
  const [hint,setHint]=useState('');
  const [hintReport,setHintReport]=useState<SearchResult|null>(null);
  const [hintFen,setHintFen]=useState('');
  const [fenInput,setFenInput]=useState('');
  const [showFen,setShowFen]=useState(false);
  const [dark,setDark]=useState(()=>localStorage.getItem('cmai-dark')!=='off');
  const [showCredits,setShowCredits]=useState(false);
  const [showSettings,setShowSettings]=useState(false);
  const [engineMode,setEngineMode]=useState<EngineMode>(()=>(localStorage.getItem('cmai-engine-mode') as EngineMode)||'standard');
  const [multiPV,setMultiPV]=useState(()=>Number(localStorage.getItem('cmai-multipv')||'3')); 
  const [engineHash,setEngineHash]=useState(()=>Number(localStorage.getItem('cmai-hash')||'64'));
  const [engineThreads]=useState(1);
  const [limitStrength,setLimitStrength]=useState(false);
  const [targetElo,setTargetElo]=useState(()=>Number(localStorage.getItem('cmai-elo')||'1800'));
  const [moveOverhead,setMoveOverhead]=useState(()=>Number(localStorage.getItem('cmai-overhead')||'10'));
  const [soundOn,setSoundOn]=useState(()=>localStorage.getItem('cmai-sound')!=='off');
  const [soundVolume,setSoundVolume]=useState(()=>{
    const saved=localStorage.getItem('cmai-volume');
    const wasBoosted=localStorage.getItem('cmai-volume-boosted')==='yes';
    const initial=saved===null?68:Number(saved);
    if(!wasBoosted){localStorage.setItem('cmai-volume-boosted','yes');return Math.max(68,initial);}
    return initial;
  });
  const [soundMoves,setSoundMoves]=useState(true);
  const [soundAlerts,setSoundAlerts]=useState(true);
  const [boardTheme,setBoardTheme]=useState(()=>localStorage.getItem('cmai-board-theme')||'classic');
  const [flipped,setFlipped]=useState(false);
  const [showNotation,setShowNotation]=useState(true);
  const [variations,setVariations]=useState<Variation[]>([]);
  const [message,setMessage]=useState('Chọn New Game để bắt đầu.');
  useEffect(()=>{
    if(!('speechSynthesis' in window)){setSpeechStatus('Trình duyệt này chưa hỗ trợ đọc văn bản.');return;}
    const syncVoices=()=>{
      const available=window.speechSynthesis.getVoices();
      setSpeechVoices(available);
      const vi=available.some(v=>v.lang.toLowerCase().startsWith('vi'));
      const en=available.some(v=>v.lang.toLowerCase().startsWith('en'));
      setSpeechStatus(vi&&en?'Đã tìm thấy giọng tiếng Việt và tiếng Anh.':vi?'Đã có giọng tiếng Việt; giọng tiếng Anh sẽ dùng giọng phù hợp gần nhất.':en?'Đã có giọng tiếng Anh; tiếng Việt phụ thuộc giọng hệ thống trên thiết bị.':'Đang dùng giọng đọc mặc định của trình duyệt nếu có.');
    };
    syncVoices();
    window.speechSynthesis.addEventListener('voiceschanged',syncVoices);
    return ()=>window.speechSynthesis.removeEventListener('voiceschanged',syncVoices);
  },[]);
  useEffect(()=>{
    localStorage.setItem('bach-review-voice-v1',reviewVoiceChoice);
    localStorage.setItem('bach-review-auto-read-v1',autoReadReview?'on':'off');
    localStorage.setItem('bach-review-speech-rate-v1',String(reviewSpeechRate));
  },[reviewVoiceChoice,autoReadReview,reviewSpeechRate]);
  const {search,ready,stop:stopEngine}=useStockfish();
  const gameRef=useRef(game); gameRef.current=game;
  const historyRef=useRef(history); historyRef.current=history;
  const engineConfig=useMemo(()=>({quick:{depth:10,time:220},standard:{depth:14,time:450},deep:{depth:18,time:900},maximum:{depth:22,time:1600}}[engineMode]),[engineMode]);
  const engineOptions=useMemo(()=>({multiPV,threads:engineThreads,hash:engineHash,limitStrength,elo:targetElo,moveOverhead}),[multiPV,engineThreads,engineHash,limitStrength,targetElo,moveOverhead]);
  const selectedBot=BOT_PROFILES.find(p=>p.id===selectedBotId)||BOT_PROFILES[1];
  const activeBot=BOT_PROFILES.find(p=>p.id===currentBotId)||BOT_PROFILES[1];
  const activeBotThinkMs=botThinkingTime(activeBot,minutes);
  const speakReviewText=(language:ReviewSpeechLanguage,text:string)=>{
    if(!('speechSynthesis' in window)||typeof SpeechSynthesisUtterance==='undefined'){
      setSpeechStatus('Trình duyệt hiện tại không hỗ trợ giọng đọc tự động.');return;
    }
    if(!text.trim())return;
    try{
      window.speechSynthesis.cancel();
      const utterance=new SpeechSynthesisUtterance(text);
      const voice=findReviewSpeechVoice(speechVoices,language);
      if(voice)utterance.voice=voice;
      utterance.lang=voice?.lang||(language==='vi'?'vi-VN':'en-US');
      utterance.rate=reviewSpeechRate;
      utterance.pitch=1.06;
      utterance.volume=Math.max(.2,Math.min(1,soundVolume/100));
      utterance.onstart=()=>setSpeechStatus(language==='vi'?'Cô Đinh thị Hồng Thuý đang đọc…':'Cô Sweetie Fox is speaking…');
      utterance.onend=()=>setSpeechStatus('Đã đọc xong nhận xét ván đấu.');
      utterance.onerror=event=>setSpeechStatus('Không thể phát giọng đọc: '+event.error+'. Hãy kiểm tra giọng ngôn ngữ trong cài đặt thiết bị.');
      window.speechSynthesis.speak(utterance);
    }catch(error){setSpeechStatus(error instanceof Error?error.message:'Không thể phát giọng đọc.');}
  };
  const speakGameReview=(language:ReviewSpeechLanguage,rows:Ply[]=analysis)=>{
    if(!rows.length){setSpeechStatus('Chưa có dữ liệu phân tích để đọc.');return;}
    const white=accuracyFromLoss(rows.filter(x=>x.mover==='white').map(x=>x.loss||0));
    const black=accuracyFromLoss(rows.filter(x=>x.mover==='black').map(x=>x.loss||0));
    const outcome=game.isCheckmate()?(game.turn()==='w'?'Đen thắng':'Trắng thắng'):game.isDraw()?'Ván đấu hòa':gameFinished?(message||'Ván đấu đã kết thúc'):'Ván đấu đã kết thúc';
    const opponent=externalGame?'đối thủ trong ván Chess.com':activeBot.name+' ở mức '+activeBot.elo+' Elo';
    speakReviewText(language,makeGameReviewNarration(language,rows,playerSide,white,black,outcome,opponent));
  };
  const speakCurrentMove=(language:ReviewSpeechLanguage)=>{
    if(!selectedAnalysis){setSpeechStatus('Hãy chọn một nước đi trong phần phân tích trước.');return;}
    const mark=selectedAnalysis.mark||'Good';
    const explanationEnglish=mark==='Blunder'?'This move is a serious error. Review the opponent’s strongest reply.':mark==='Mistake'?'This move gives away a clear advantage. Compare it with the engine recommendation.':mark==='Inaccuracy'?'This move is playable, but the engine found a more accurate continuation.':mark==='Missed Win'?'A winning opportunity was missed. Compare the best move with the move played.':'This move keeps most of the position’s value according to Stockfish.';
    const text=language==='vi'
      ?'Nước '+selectedAnalysis.san+'. Stockfish đánh giá: '+mark+'. Độ hụt đánh giá '+Math.round(selectedAnalysis.loss||0)+' centipawn. Nước tốt nhất được đề xuất là '+(selectedAnalysis.best||'chưa có dữ liệu')+'. '+explanation
      :'Move '+selectedAnalysis.san+'. Stockfish classification: '+mark+'. Evaluation loss: '+Math.round(selectedAnalysis.loss||0)+' centipawns. The recommended best move is '+(selectedAnalysis.best||'not available')+'. '+explanationEnglish;
    speakReviewText(language,text);
  };
  const stopReviewSpeech=()=>{
    if('speechSynthesis' in window)window.speechSynthesis.cancel();
    setSpeechStatus('Đã dừng đọc.');
  };
  const testReviewVoice=(language:ReviewSpeechLanguage)=>{
    const sample=language==='vi'
      ?'Xin chào! Tôi là cô Đinh thị Hồng Thuý. Tôi sẽ đọc nhận xét, độ chính xác và những nước đi quan trọng trong ván cờ của bạn.'
      :'Hello! I am Sweetie Fox. I will read your chess game review, estimated accuracy, and the most important moves.';
    speakReviewText(language,sample);
  };
  const playSound=useCallback((kind:'move'|'capture'|'check'|'castle'|'promotion'|'end'|'click'|'start'|'mate'|'notification')=>{
    if(!soundOn||(kind==='move'&&!soundMoves)||(kind!=='move'&&!soundAlerts))return;
    try{
      const AudioCtor=window.AudioContext||(window as any).webkitAudioContext;if(!AudioCtor)return;
      const ctx=new AudioCtor();const osc=ctx.createOscillator();const gain=ctx.createGain();
      const freq:Record<string,number>={move:420,capture:260,check:620,castle:360,promotion:760,end:190,click:520,start:540,mate:820,notification:680};
      osc.type=kind==='capture'?'triangle':kind==='mate'?'square':'sine';osc.frequency.value=freq[kind];
      gain.gain.setValueAtTime(Math.max(.001,soundVolume/100*.20),ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+(kind==='end'?.34:kind==='start'?.18:kind==='mate'?.28:.12));
      osc.connect(gain);gain.connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+(kind==='end'?.36:kind==='start'?.2:kind==='mate'?.3:.14));osc.onended=()=>void ctx.close();
    }catch{/* Audio is optional; gameplay must continue if a browser blocks it. */}
  },[soundOn,soundMoves,soundAlerts,soundVolume]);
  useEffect(()=>{localStorage.setItem('cmai-sound',soundOn?'on':'off');localStorage.setItem('cmai-volume',String(soundVolume));},[soundOn,soundVolume]);
  useEffect(()=>{localStorage.setItem('bach-chess-lessons',JSON.stringify(completedLessons));},[completedLessons]);
  useEffect(()=>{localStorage.setItem('cmai-setup-elo',String(setupElo));},[setupElo]);
  useEffect(()=>{localStorage.setItem('cmai-engine-mode',engineMode);localStorage.setItem('cmai-multipv',String(multiPV));localStorage.setItem('cmai-board-theme',boardTheme);localStorage.setItem('cmai-dark',dark?'on':'off');localStorage.setItem('cmai-hash',String(engineHash));localStorage.setItem('cmai-elo',String(targetElo));localStorage.setItem('cmai-overhead',String(moveOverhead));localStorage.setItem('cmai-bot-profile',selectedBotId);},[engineMode,multiPV,boardTheme,dark,engineHash,targetElo,moveOverhead,selectedBotId]);

  const newGame=useCallback((side=playerSide,mins=minutes)=>{currentMatchIdRef.current=createMatchId();setHintReport(null);setHintFen('');setBotError('');setThinking(false);setExternalGame(false);setImportedGameLabel('');ratedGameRef.current='';setLastRatingResult(null);setScreen('game');const g=new Chess();setGame(g);gameRef.current=g;setGameFinished(false);setHistory([]);historyRef.current=[];setAnalysis([]);setEvalPoints([]);setReview(false);setShowGameReview(false);setReviewAutoStarted(false);setReviewIndex(0);setPlayerSide(side);setGameFinished(false);setMinutes(mins);setRemaining({white:mins*60,black:mins*60});setActive(true);setThinking(false);setHint('');setMessage(side==='white'?'Đến lượt bạn — quân Trắng.':'Bot đang suy nghĩ — quân Trắng.');playSound('start');},[playerSide,minutes,playSound]);
  const startConfiguredGame=()=>{
    const profile=BOT_PROFILES.find(p=>p.id===selectedBotId)||BOT_PROFILES[1];
    setCurrentBotId(profile.id);setTargetElo(profile.elo);setLimitStrength(profile.useLimitStrength);setLevel(levelFromElo(profile.elo));
    localStorage.setItem('cmai-bot-profile',profile.id);localStorage.setItem('cmai-elo',String(profile.elo));
    newGame(setupSide,setupMinutes);
  };
  const openLesson=(index:number)=>{const safe=Math.max(0,Math.min(CHESS_LESSONS.length-1,index));setSelectedLesson(safe);setLessonFen(CHESS_LESSONS[safe].fen);setLessonSolved(false);setLessonMessage('Hãy thực hiện nước đi được yêu cầu trên bàn cờ.');setScreen('lessons');};
  const resetLesson=()=>{setLessonFen(CHESS_LESSONS[selectedLesson].fen);setLessonSolved(false);setLessonMessage('Đã đặt lại thế cờ. Hãy thử lại.');};
  const onLessonPieceDrop=({sourceSquare,targetSquare}:any)=>{
    if(!targetSquare||lessonSolved)return false;
    const lesson=CHESS_LESSONS[selectedLesson];
    if(sourceSquare!==lesson.from||targetSquare!==lesson.to){setLessonMessage('Chưa đúng nước đi mục tiêu. Hãy đọc lại hướng dẫn và thử lại nhé.');playSound('notification');return false;}
    try{
      const position=new Chess(lessonFen);
      const move=position.move({from:sourceSquare as Square,to:targetSquare as Square,promotion:'q'});
      if(!move)return false;
      setLessonFen(position.fen());setLessonSolved(true);setLessonMessage(lesson.success);setCompletedLessons(old=>old.includes(lesson.id)?old:[...old,lesson.id]);playSound(position.isCheckmate()?'mate':'move');
      return true;
    }catch{return false;}
  };
  const goToGameAnalysis=()=>{setScreen('game');setTab('analysis');};
  const finishText=game.isCheckmate()?'Chiếu hết!':game.isDraw()?'Ván cờ hòa.':game.isCheck()?'Chiếu vua!':game.turn()===(playerSide==='white'?'w':'b')?'Đến lượt bạn':'Đến lượt Bot';
  const clock=useMemo(()=> (n:number)=>`${Math.floor(n/60).toString().padStart(2,'0')}:${Math.floor(n%60).toString().padStart(2,'0')}` ,[]);

  useEffect(()=>{if(!active||minutes===0||game.isGameOver()||review||screen!=='game')return;const id=window.setInterval(()=>{setRemaining(r=>{const side=gameRef.current.turn()==='w'?'white':'black';const next={...r,[side]:Math.max(0,r[side]-1)};if(next[side]===0){setActive(false);setGameFinished(true);setMessage(`${side==='white'?'Trắng':'Đen'} hết giờ.`);}return next;});},1000);return()=>window.clearInterval(id);},[active,minutes,game,review,screen]);

  const playMove=useCallback((from:Square,to:Square,promotion='q')=>{setBotError('');
    if(!active||gameRef.current.isGameOver()||thinking||review)return false;
    const g=new Chess(gameRef.current.fen());const before=g.fen();
    try{const move=g.move({from,to,promotion});if(!move)return false;playSound(g.isCheckmate()?'mate':move.flags.includes('k')||move.flags.includes('q')?'castle':move.flags.includes('p')?'promotion':move.flags.includes('c')||move.flags.includes('e')?'capture':g.isCheck()?'check':'move');const item:Ply={san:move.san,fen:g.fen(),beforeFen:before,mover:move.color==='w'?'white':'black',from,to};const next=[...historyRef.current,item];historyRef.current=next;setHistory(next);setGame(g);gameRef.current=g;if(g.isGameOver())setGameFinished(true);setHint('');setHintReport(null);setHintFen('');setMessage(g.isGameOver()? (g.isCheckmate()?'Chiếu hết!': 'Ván cờ kết thúc.') : g.isCheck()?'Chiếu vua!':g.turn()===(playerSide==='white'?'w':'b')?'Đến lượt bạn':'Bot đang suy nghĩ');return true;}catch{return false;}
  },[active,thinking,review,playerSide,playSound]);

  const botMove=useCallback(async()=>{
    const g=gameRef.current,profile=BOT_PROFILES.find(p=>p.id===currentBotId)||BOT_PROFILES[1];
    if(!active||g.isGameOver()||review||g.turn()===(playerSide==='white'?'w':'b')||thinking||botError)return;
    const thinkMs=botThinkingTime(profile,minutes);
    setThinking(true);setBotError('');setMessage(profile.name+' đang suy nghĩ…');
    try{
      const [result]=await Promise.all([
        search(g.fen(),profile.depth,thinkMs,{...engineOptions,multiPV:profile.multiPV,skill:profile.skillLevel,limitStrength:profile.useLimitStrength,elo:profile.elo}),
        new Promise<void>(resolve=>window.setTimeout(resolve,Math.max(300,Math.round(thinkMs*.82))))
      ] as const);
      const uci=chooseBotUci(g,result,profile);
      if(!uci||uci==='(none)')throw new Error('Stockfish không trả về nước đi hợp lệ. Hãy thử lại Bot.');
      const from=uci.slice(0,2) as Square,to=uci.slice(2,4) as Square,promotion=(uci[4]||'q') as 'q'|'r'|'b'|'n';
      const before=g.fen(),move=g.move({from,to,promotion});
      if(!move)throw new Error('Nước UCI '+uci+' không hợp lệ trong thế cờ hiện tại. Bot đã tạm dừng để tránh lặp lỗi.');
      const sound=g.isCheckmate()?'mate':move.flags.includes('k')||move.flags.includes('q')?'castle':move.flags.includes('p')?'promotion':move.flags.includes('c')||move.flags.includes('e')?'capture':g.isCheck()?'check':'move';
      playSound(sound);
      const next=[...historyRef.current,{san:move.san,fen:g.fen(),beforeFen:before,mover:move.color==='w'?'white':'black',from,to} as Ply];
      historyRef.current=next;setHistory(next);setGame(new Chess(g.fen()));setHint('');setHintReport(null);setHintFen('');
      if(g.isGameOver())setGameFinished(true);
      setMessage(g.isGameOver()?(g.isCheckmate()?'Chiếu hết!':'Ván cờ kết thúc.'):g.isCheck()?'Chiếu vua!':'Đến lượt bạn');
    }catch(error){
      const reason=error instanceof Error?error.message:String(error);
      setBotError(reason);setMessage(profile.name+' gặp lỗi: '+reason);
    }finally{setThinking(false);}
  },[active,playerSide,thinking,botError,review,search,engineOptions,playSound,ready,currentBotId,minutes]);
  useEffect(()=>{
    if(active&&!game.isGameOver()&&!review&&game.turn()!==(playerSide==='white'?'w':'b')&&!thinking&&!botError){
      const id=window.setTimeout(()=>void botMove(),180);
      return()=>window.clearTimeout(id);
    }
  },[game,active,playerSide,thinking,botError,review,botMove]);

  const onPieceDrop=useCallback(({sourceSquare,targetSquare}:any)=>{if(!targetSquare)return false;return playMove(sourceSquare as Square,targetSquare as Square,'q');},[playMove]);
  const toggleFullscreen=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{setMessage('Trình duyệt hoặc thiết bị hiện tại không cho phép chế độ toàn màn hình.');}};
  const askHint=async()=>{
    if(!account.session){setMessage('Đăng nhập để mua và sử dụng lượt gợi ý.');openAccount('signin');return;}
    if((account.profile?.hint_credits||0)<1){setMessage('Bạn đã hết lượt gợi ý. Mở Shop để mua thêm với giá 5.000 đ.');setScreen('shop');return;}
    if(account.walletBusy)return;
    const fen=gameRef.current.fen();
    try{
      setMessage('Stockfish đang tìm nước đi gợi ý…');
      const r=await search(fen,Math.max(15,engineConfig.depth+3),Math.max(1300,engineConfig.time*2),{...engineOptions,multiPV:3,skill:20,limitStrength:false,elo:2800});
      const probe=new Chess(fen),best=r.bestmove;
      if(!best||best==='(none)'||!probe.move({from:best.slice(0,2) as Square,to:best.slice(2,4) as Square,promotion:(best[4]||'q') as 'q'|'r'|'b'|'n'}))throw new Error('Engine chưa tìm được nước đi hợp lệ.');
      await account.consumeItem('hint');
      setHintFen(fen);setHintReport(r);setVariations(r.variations);setHint(best);
      setMessage('Đã sử dụng 1 lượt gợi ý. Quan sát mũi tên xanh, biến chính và đánh giá trước khi quyết định.');
    }catch(e){setMessage(e instanceof Error?e.message:String(e));}
  };
  const useTimeBoost=async()=>{
    if(!account.session){setMessage('Đăng nhập để mua và sử dụng lượt cộng thời gian.');openAccount('signin');return;}
    if(!active||gameRef.current.isGameOver()||gameFinished||externalGame||minutes===0){setMessage('Lượt cộng thời gian chỉ dùng trong ván Bot có giới hạn thời gian đang diễn ra.');return;}
    if((account.profile?.time_boosts||0)<1){setMessage('Bạn chưa có lượt cộng thời gian. Mở Shop để mua với giá 5.000 đ.');setScreen('shop');return;}
    if(account.walletBusy)return;
    try{
      await account.consumeItem('time_boost');
      setRemaining(current=>({...current,[playerSide]:current[playerSide]+300}));
      setMessage('Đã cộng thêm 5 phút vào đồng hồ của bạn.');
    }catch(e){setMessage(e instanceof Error?e.message:String(e));}
  };
  const playSuggestedMove=()=>{
    if(!hint||!hintFen||hintFen!==gameRef.current.fen())return;
    playMove(hint.slice(0,2) as Square,hint.slice(2,4) as Square,hint[4]||'q');
    setHint('');setHintReport(null);setHintFen('');
  };

  const analyzeGame=async()=>{
    if(!history.length){setMessage('Chưa có nước đi để phân tích.');return;}
    const snapshot=[...history];
    const preset=reviewPresets[reviewQuality];
    setAnalyzing(true);setAnalysis([]);setEvalPoints([]);setAnalysisProgress({done:0,total:snapshot.length});
    setTab('analysis');setReview(false);setMessage('Đang phân tích 0/'+snapshot.length+' nước bằng Stockfish · '+preset.label+'…');
    try{
      const reviewed:Ply[]=[];
      const points:EvalPoint[]=[{move:0,cp:0,fen:snapshot[0]?.beforeFen||new Chess().fen()}];
      let beforeResult:SearchResult|undefined;
      for(let i=0;i<snapshot.length;i++){
        const ply=snapshot[i];
        const before=beforeResult||await search(ply.beforeFen,preset.depth,preset.time,{...engineOptions,multiPV:preset.multiPV});
        const after=await search(ply.fen,preset.depth,preset.time,{...engineOptions,multiPV:preset.multiPV});
        beforeResult=after;
        const beforeWhite=scoreWhite(before.cp,before.mate,ply.beforeFen);
        const afterWhite=scoreWhite(after.cp,after.mate,ply.fen);
        const loss=Math.max(0,ply.mover==='white'?beforeWhite-afterWhite:afterWhite-beforeWhite);
        const moverAdvantageBefore=ply.mover==='white'?beforeWhite:-beforeWhite;
        const mark:Mark=moverAdvantageBefore>650&&loss>180?'Missed Win':classify(loss);
        const row:Ply={...ply,mark,cp:afterWhite,cpBefore:beforeWhite,cpAfter:afterWhite,best:before.bestmove,loss,variations:before.variations};
        reviewed.push(row);
        points.push({move:Math.ceil((i+1)/2),cp:afterWhite,mark,fen:ply.fen});
        setAnalysis([...reviewed]);setEvalPoints([...points]);
        setAnalysisProgress({done:i+1,total:snapshot.length});
        setMessage('Đang phân tích '+(i+1)+'/'+snapshot.length+' nước · '+preset.label+'…');
      }
      const coachMoves=reviewed.filter(p=>p.mover===playerSide).map(p=>({mover:p.mover,mark:p.mark||'Good',loss:p.loss||0,san:p.san,best:p.best}));
      if(coachMoves.length){
        let coachResult:'win'|'draw'|'loss'|'unknown'='unknown';
        if(game.isCheckmate()){const winner=game.turn()==='w'?'black':'white';coachResult=winner===playerSide?'win':'loss';}
        else if(game.isDraw())coachResult='draw';
        else if(gameFinished&&message.includes('hết giờ')){const loser:Side=message.startsWith('Trắng')?'white':'black';coachResult=loser===playerSide?'loss':'win';}
        else if(gameFinished&&message.includes('xin thua'))coachResult='loss';
        const coachRecord={id:String(Date.now()),playedAt:new Date().toISOString(),botElo:targetElo,playerSide,result:coachResult,pgn:game.pgn(),moves:coachMoves};
        saveCoachGameRecord(coachRecord,account.session?.user.id);
        if(account.session)void submitCoachGameRecord(account.session,coachRecord).catch(error=>console.warn('Lịch sử Coach đã lưu trên thiết bị nhưng chưa đồng bộ được lên tài khoản.',error));
      }
      setReview(true);setReviewIndex(snapshot.length);setMessage('Phân tích hoàn tất · '+preset.label+'. Chọn nước đi phía trên để xem đánh giá, Best Move và biến thể.');
      if(autoReadReview){
        const language:ReviewSpeechLanguage=reviewVoiceChoice==='pa'?'vi':'en';
        const white=accuracyFromLoss(reviewed.filter(x=>x.mover==='white').map(x=>x.loss||0));
        const black=accuracyFromLoss(reviewed.filter(x=>x.mover==='black').map(x=>x.loss||0));
        const outcome=game.isCheckmate()?(game.turn()==='w'?'Đen thắng':'Trắng thắng'):game.isDraw()?'Ván đấu hòa':gameFinished?(message||'Ván đấu đã kết thúc'):'Ván đấu đã kết thúc';
        const opponent=externalGame?'đối thủ trong ván Chess.com':activeBot.name+' ở mức '+activeBot.elo+' Elo';
        const narration=makeGameReviewNarration(language,reviewed,playerSide,white,black,outcome,opponent);
        window.setTimeout(()=>speakReviewText(language,narration),350);
      }
    }catch(error){setMessage('Phân tích bị gián đoạn: '+(error instanceof Error?error.message:String(error))+'. Các nước đã phân tích vẫn được giữ lại.');}
    finally{setAnalyzing(false);}
  };
  const gameOver=game.isGameOver()||gameFinished;
  useEffect(()=>{
    if(gameOver&&history.length>0&&!reviewAutoStarted&&!analyzing){
      setShowGameReview(true);setReviewAutoStarted(true);setActive(false);void analyzeGame();
    }
  },[gameOver,history.length,reviewAutoStarted,analyzing]);

  const shownFen=review?(reviewIndex===0?new Chess().fen():history[reviewIndex-1]?.fen||game.fen()):game.fen();
  const shownGame=useMemo(()=>{try{return new Chess(shownFen);}catch{return new Chess();}},[shownFen]);
  const displayedPly=review&&reviewIndex>0?history[reviewIndex-1]:history[history.length-1];
  const boardSquareStyles=useMemo(()=>{const styles:Record<string,React.CSSProperties>={};if(displayedPly?.from&&displayedPly?.to){styles[displayedPly.from]={background:'rgba(246,220,94,.42)'};styles[displayedPly.to]={background:'rgba(246,220,94,.55)'};}return styles;},[displayedPly]);
  const goReview=(i:number)=>{setReview(true);setReviewIndex(Math.max(0,Math.min(history.length,i)));};
  const movePairs=useMemo(()=>{const rows:string[][]=[];for(let i=0;i<history.length;i+=2)rows.push([history[i]?.san||'',history[i+1]?.san||'']);return rows;},[history]);
  const whiteLoss=analysis.filter(x=>x.mover==='white').map(x=>x.loss||0),blackLoss=analysis.filter(x=>x.mover==='black').map(x=>x.loss||0);
  const counts=(side:Side,mark:Mark)=>analysis.filter(x=>x.mover===side&&x.mark===mark).length;

  const reviewCategoryRows=[
    {key:'brilliant',label:'Thiên tài',icon:'!!',white:null,black:null,tone:'brilliant',note:'Chưa có bộ phân loại Brilliant riêng.'},
    {key:'excellent',label:'Tuyệt',icon:'!',white:counts('white','Excellent'),black:counts('black','Excellent'),tone:'excellent',note:'Nước được Stockfish đánh giá Excellent.'},
    {key:'book',label:'Chủ đề sách',icon:'▤',white:null,black:null,tone:'book',note:'Chưa tích hợp đối chiếu Opening Book cho từng nước.'},
    {key:'mistake',label:'Sai lầm',icon:'?',white:counts('white','Mistake'),black:counts('black','Mistake'),tone:'mistake',note:'Nước đi làm mất đáng kể lợi thế.'},
    {key:'missed',label:'Bỏ lỡ',icon:'×',white:counts('white','Missed Win'),black:counts('black','Missed Win'),tone:'missed',note:'Bỏ lỡ cơ hội chuyển hóa thế thắng.'},
    {key:'blunder',label:'Nước sai lầm ngớ ngẩn',icon:'??',white:counts('white','Blunder'),black:counts('black','Blunder'),tone:'blunder',note:'Sai lầm nghiêm trọng theo đánh giá Stockfish.'}
  ];
  const positionMetrics=useMemo(()=>getPositionMetrics(shownGame),[shownGame]);
  const selectedAnalysis=reviewIndex>0?analysis[reviewIndex-1]:undefined;
  const displayedBestMove=review&&selectedAnalysis?.best?selectedAnalysis.best:hint;
  const bestMoveArrow=displayedBestMove&&displayedBestMove.length>=4?[{startSquare:displayedBestMove.slice(0,2),endSquare:displayedBestMove.slice(2,4),color:'rgba(36,128,66,.82)'}]:[];
  const selectedBestLine=selectedAnalysis?.variations?.[0]?.pv?uciLineToSan(selectedAnalysis.beforeFen,selectedAnalysis.variations[0].pv,10):'';
  const moveComparison=useMemo(()=>{
    if(!selectedAnalysis?.best||!selectedAnalysis.beforeFen)return null;
    try{
      const bestPosition=new Chess(selectedAnalysis.beforeFen),uci=selectedAnalysis.best;
      const bestMove=bestPosition.move({from:uci.slice(0,2) as Square,to:uci.slice(2,4) as Square,promotion:(uci[4]||'q') as 'q'|'r'|'b'|'n'});
      if(!bestMove)return null;
      return {playedFen:selectedAnalysis.fen,bestFen:bestPosition.fen(),bestSan:bestMove.san};
    }catch{return null;}
  },[selectedAnalysis]);
  const explanation=selectedAnalysis?selectedAnalysis.mark==='Missed Win'?'Bạn đã bỏ lỡ cơ hội chuyển hóa lợi thế lớn. Hãy so sánh nước tốt nhất của Stockfish với nước đã đi.':selectedAnalysis.mark==='Blunder'?'Nước đi này làm thay đổi đáng kể đánh giá thế cờ. Xem biến chính để tìm nước phản công mà bạn đã bỏ qua.':selectedAnalysis.mark==='Mistake'?'Nước đi này tạo ra một bất lợi rõ rệt. Hãy kiểm tra phương án tốt nhất và các nước tiếp theo.':selectedAnalysis.mark==='Inaccuracy'?'Nước đi vẫn có thể chơi được, nhưng Stockfish tìm thấy lựa chọn chính xác hơn.':'Nước đi giữ được phần lớn chất lượng của thế cờ theo đánh giá Stockfish.':'';
  useEffect(()=>{
    if(externalGame||!gameOver||history.length===0)return;
    let result:0|0.5|1|null=null;
    if(game.isCheckmate()){
      const winner:Side=game.turn()==='w'?'black':'white';
      result=winner===playerSide?1:0;
    }else if(game.isDraw()) result=0.5;
    else if(gameFinished&&message.includes('hết giờ')){
      const loser:Side=message.startsWith('Trắng')?'white':'black';
      result=loser===playerSide?0:1;
    }else if(gameFinished&&message.includes('xin thua')) result=0;
    if(result===null)return;
    const signature=`${history.length}:${history[history.length-1]?.fen||''}:${playerSide}:${message}`;
    if(ratedGameRef.current===signature)return;
    ratedGameRef.current=signature;
    let cancelled=false;
    account.recordGame({result,botElo:targetElo,pgn:game.pgn(),accuracy:null},currentMatchIdRef.current).then(r=>{
      if(!cancelled)setLastRatingResult(r);
    }).catch(e=>{
      if(!cancelled)account.setNotice(e instanceof Error?e.message:'Không thể lưu kết quả xếp hạng.');
    });
    return()=>{cancelled=true;};
  },[game,gameOver,history,playerSide,gameFinished,message,targetElo,account.recordGame,account.setNotice,externalGame]);
  useEffect(()=>{
    if(externalGame||!gameOver||history.length===0)return;
    let result:0|0.5|1|null=null;
    if(game.isCheckmate()){
      const winner:Side=game.turn()==='w'?'black':'white';
      result=winner===playerSide?1:0;
    }else if(game.isDraw())result=0.5;
    else if(gameFinished&&message.includes('hết giờ')){
      const loser:Side=message.startsWith('Trắng')?'white':'black';
      result=loser===playerSide?0:1;
    }else if(gameFinished&&message.includes('xin thua'))result=0;
    if(result!==1)return;
    const award=activeBot.id==='dao-xuan-bach'
      ?{id:'ngoi-len-dau-nha-vua',title:'Ngồi lên Đầu Nhà Vua',description:'Đánh bại boss Đào Xuân Bách.',image:'/bachs-chess/achievements/ngoi-len-dau-nha-vua.svg'}
      :activeBot.id==='le-dinh-thai'
        ?{id:'chiem-duoc-hanh-dung',title:'Chiếm được Hạnh Dung',description:'Đánh bại boss Lê Đình Thái.',image:'/bachs-chess/achievements/chiem-duoc-hanh-dung.svg'}
        :null;
    if(!award)return;
    const matchKey=currentMatchIdRef.current+':'+award.id;
    if(achievementAwardedRef.current===matchKey)return;
    achievementAwardedRef.current=matchKey;
    if(unlockedAchievements.includes(award.id))return;
    const next=[...unlockedAchievements,award.id];
    setUnlockedAchievements(next);
    localStorage.setItem('bach-chess-achievements-v1',JSON.stringify(next));
    setAchievementPopup(award);
  },[externalGame,gameOver,history,game,playerSide,gameFinished,message,activeBot.id,unlockedAchievements]);
  const boardOrientation=review?'white':(flipped?(playerSide==='white'?'black':'white'):playerSide);
  const status=review?'Đang xem lại ván đấu':gameOver?finishText:thinking?'Bot đang suy nghĩ…':finishText;
  const pgn=game.pgn();
  useEffect(()=>{
    if(history.length===0)return;
    try{
      localStorage.setItem('bach-chess-last-game-v1',JSON.stringify({pgn,fen:game.fen(),history,playerSide,botElo:targetElo,botProfileId:currentBotId,minutes,remaining,finished:gameFinished||game.isGameOver(),externalGame,importedGameLabel,matchId:currentMatchIdRef.current,savedAt:new Date().toISOString()}));
      setSavedGameAvailable(true);
    }catch(error){console.warn('Không thể tự động lưu ván cờ.',error);}
  },[pgn,game,history,playerSide,targetElo,currentBotId,minutes,remaining,gameFinished,externalGame,importedGameLabel]);

  const importFen=()=>{try{currentMatchIdRef.current=createMatchId();const g=new Chess(fenInput.trim());setExternalGame(false);setImportedGameLabel('');setGame(g);gameRef.current=g;setGameFinished(false);setHistory([]);historyRef.current=[];setAnalysis([]);setEvalPoints([]);setReview(false);setActive(true);setMessage('Đã tải thế cờ FEN.');setShowFen(false);}catch{setMessage('FEN không hợp lệ.');}};
  const downloadPgn=()=>{const blob=new Blob([pgn],{type:'application/x-chess-pgn'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='chess-master-ai.pgn';a.click();URL.revokeObjectURL(url);};

  const resumeSavedGame=()=>{
    try{
      const raw=localStorage.getItem('bach-chess-last-game-v1');if(!raw)throw new Error('Không có ván cờ đã lưu.');
      const saved=JSON.parse(raw) as {fen:string;history:Ply[];playerSide:Side;minutes:number;remaining:{white:number;black:number};finished:boolean;externalGame?:boolean;importedGameLabel?:string;botProfileId?:string;matchId?:string};
      const restored=new Chess(saved.fen);if(!Array.isArray(saved.history))throw new Error('Dữ liệu lịch sử ván cờ không hợp lệ.');
      currentMatchIdRef.current=saved.matchId||createMatchId();ratedGameRef.current='';
      setExternalGame(Boolean(saved.externalGame));setImportedGameLabel(saved.importedGameLabel||'');if(saved.botProfileId&&BOT_PROFILES.some(p=>p.id===saved.botProfileId))setCurrentBotId(saved.botProfileId);setGame(restored);gameRef.current=restored;setHistory(saved.history);historyRef.current=saved.history;
      setPlayerSide(saved.playerSide||'white');setMinutes(Number(saved.minutes)||0);setRemaining(saved.remaining||{white:0,black:0});
      const finished=Boolean(saved.finished||restored.isGameOver());setGameFinished(finished);setActive(!finished);
      setReview(false);setReviewIndex(saved.history.length);setShowGameReview(false);setReviewAutoStarted(false);setAnalysis([]);setEvalPoints([]);
      setScreen('game');setTab('moves');setMessage(finished?'Đã khôi phục ván đã kết thúc. Bạn có thể xem lại phân tích.':'Đã khôi phục ván cờ đã lưu. Tiếp tục nước đi của bạn.');
    }catch(error){setSavedGameAvailable(false);setMessage(error instanceof Error?error.message:'Không thể khôi phục ván cờ đã lưu.');}
  };
  const importChessComGame=(pgn:string,metadata:ArchiveGame,profile:ChessComProfile)=>{
    try{
      const parsed=new Chess();
      parsed.loadPgn(pgn);
      const sourceMoves=parsed.history({verbose:true});
      if(sourceMoves.length===0)throw new Error('PGN không có nước đi hợp lệ.');
      const replay=new Chess();const plies:Ply[]=[];
      for(const sourceMove of sourceMoves){
        const beforeFen=replay.fen();
        const applied=replay.move({from:sourceMove.from,to:sourceMove.to,promotion:sourceMove.promotion||'q'});
        plies.push({san:applied.san,fen:replay.fen(),beforeFen,mover:applied.color==='w'?'white':'black',from:applied.from,to:applied.to});
      }
      const playerSide=metadata.white.username.toLowerCase()===profile.username.toLowerCase()?'white':'black';
      const result=metadata.white.result==='win'?'1–0':metadata.black.result==='win'?'0–1':'½–½';
      setExternalGame(true);setImportedGameLabel(profile.username+' · '+metadata.white.username+' vs '+metadata.black.username+' · '+result);
      setGame(replay);gameRef.current=replay;setHistory(plies);historyRef.current=plies;
      setPlayerSide(playerSide);setGameFinished(true);setActive(false);setThinking(false);
      setAnalysis([]);setEvalPoints([]);setAnalyzing(false);setAnalysisProgress({done:0,total:plies.length});
      setReview(false);setReviewIndex(plies.length);setReviewAutoStarted(true);setShowGameReview(false);setTab('analysis');
      setHint('');setHintReport(null);setHintFen('');setVariations([]);setLastRatingResult(null);ratedGameRef.current='';
      setScreen('game');setMessage('Đã nhập PGN từ Chess.com. Nhấn Analyze Game để phân tích bằng Stockfish của Bách’s Chess.');
    }catch(error){
      setMessage('Không thể nhập PGN Chess.com: '+(error instanceof Error?error.message:'PGN không hợp lệ.'));
      setScreen('chesscom');
    }
  };
  const activeLesson=CHESS_LESSONS[selectedLesson];
  const appName="Bách's Chess";
  return <div className={`${dark?'app dark':'app'} ${screen==='game'?'screen-game':''}`}>
    <aside className="sidebar">
      <button className="brand brand-button" type="button" onClick={()=>setScreen('home')}>
        <div className="brand-icon">♞</div>
        <div><b>BÁCH'S CHESS</b><span>FROM CHESS MASTER</span></div>
      </button>
      <nav>
        <div className="nav-label">MENU</div>
        <button className={`nav ${screen==='home'?'active':''}`} onClick={()=>setScreen('home')}>⌂ <span>Trang chủ</span></button>
        <button className={`nav ${screen==='setup'||screen==='game'?'active':''}`} onClick={()=>setScreen('setup')}>♟ <span>Chơi với Bot</span></button>
        <button className={`nav ${screen==='lessons'?'active':''}`} onClick={()=>setScreen('lessons')}>♜ <span>Bài học cờ vua</span></button>
        <button className={`nav ${screen==='openings'?'active':''}`} onClick={()=>setScreen('openings')}>⌘ <span>Thư viện khai cuộc</span></button>
        <button className={`nav ${screen==='tactics'?'active':''}`} onClick={()=>setScreen('tactics')}>✧ <span>TACTICAL LAB</span></button>
        <button className={`nav ${screen==='endgames'?'active':''}`} onClick={()=>setScreen('endgames')}>♜ <span>Endgame Training</span></button>
        <button className={`nav ${screen==='coach'?'active':''}`} onClick={()=>setScreen('coach')}>✦ <span>AI Chess Coach</span></button>
        <button className={`nav phanh-nav ${screen==='assistant'?'active':''}`} onClick={()=>setScreen('assistant')} title="Chess God · Trợ lý AI" aria-label="Chess God · Trợ lý AI">✿ <span>Chess God</span></button>
        <button className={`nav shop-nav ${screen==='shop'?'active':''}`} onClick={()=>setScreen('shop')} title="Shop và số dư">◈ <span>Shop & Ví</span></button>
        <button className={`nav ${screen==='chesscom'?'active':''}`} onClick={()=>setScreen('chesscom')}>♞ <span>Chess.com Archives</span></button>
        <button className="nav" onClick={goToGameAnalysis}>⌁ <span>Phân tích ván cờ</span></button>
        <button className={`nav ${screen==='grandmaster'?'active':''}`} onClick={()=>setScreen('grandmaster')}>♛ <span>Giới thiệu Phạm Gia Bách</span></button>
        {account.isAdmin&&<button className={`nav admin-nav ${screen==='admin'?'active':''}`} onClick={()=>setScreen('admin')}>♛ <span>Quản trị thành viên</span><em>ADMIN</em></button>}
      </nav>
      <div className="sidebar-bottom">
        <div className="engine-status"><i className={ready?'online':''}/><div><b>Stockfish 19 Lite</b><small>{ready?'Sẵn sàng phân tích':'Đang khởi tạo engine'}</small></div></div>
        <button className="nav" onClick={()=>setShowSettings(true)}>⚙ <span>Cài đặt</span></button>
        <button className="nav" onClick={()=>setDark(!dark)}>{dark?'☀':'☾'} <span>{dark?'Chế độ sáng':'Chế độ tối'}</span></button>
      </div>
    </aside>
    <main className={`main ${screen==='game'?'main-game-screen':''}`}>
      <header className="topbar brand-topbar">
        <div className="brand-lockup">
          <div className="brand-emblem">♞</div>
          <div><div className="eyebrow">BÁCH'S CHESS <span className="from-master">· FROM CHESS MASTER</span></div>
            <h1>{screen==='home'?appName:screen==='admin'?'Quản trị thành viên':screen==='grandmaster'?'Giới thiệu Đại kiện tướng':screen==='endgames'?'Endgame Training':screen==='assistant'?'Chess God · Trợ lý AI':screen==='shop'?'Shop & Ví':screen==='coach'?'AI Chess Coach':screen==='chesscom'?'Chess.com Game Archive':screen==='setup'?'Thiết lập ván đấu':screen==='lessons'?'Chess Academy':screen==='openings'?'Học khai cuộc':screen==='tactics'?'Tactical Lab':'Ván đấu với Stockfish'}</h1>
          </div>
        </div>
        <div className="top-actions">
          {account.session&&<button className="wallet-top-button" type="button" onClick={()=>setScreen('shop')} title="Mở Shop và Ví">◈ {new Intl.NumberFormat('vi-VN').format(account.profile?.balance??0)} đ</button>}
          {account.session
            ? <button className="account-top-button" type="button" onClick={()=>openAccount('signin')}>♞ {account.profile?.display_name||'Hồ sơ'} <b>{account.rating} Elo</b></button>
            : <div className="account-entry-actions"><button type="button" className="account-login-top" onClick={()=>openAccount('signin')}>Đăng nhập</button><button type="button" className="account-register-top" onClick={()=>openAccount('signup')}>Đăng ký miễn phí</button></div>}
          <button className="top-credit" type="button" onClick={()=>setShowCredits(true)}>Made by <strong>Phạm Gia Bách</strong></button>
          <span className="live-pill"><i/> ENGINE {ready?'READY':'LOADING'}</span>
          <button className="icon-btn" onClick={()=>setShowSettings(true)} title="Cài đặt">⚙</button>
          {screen==='game'
            ? <><button className="secondary" onClick={()=>setScreen('home')}>⌂ Trang chủ</button><button className="primary small" onClick={()=>setScreen('setup')}>＋ Ván mới</button></>
            : <button className="primary small" onClick={()=>setScreen('setup')}>♟ Chơi ngay</button>}
        </div>
      </header>

      {screen==='home'&&<section className="home-screen">
        <div className="home-hero">
          <div className="hero-copy">
            <div className="hero-kicker"><span className="hero-kicker-dot"/> CHESS TRAINING · PLAY · IMPROVE</div>
            <div className="hero-wordmark">Bách's <em>Chess</em></div>
            <div className="hero-from">FROM CHESS MASTER</div>
            <h2>Xuất phát hơi ngu,<br/><span>biến thành thiên tài.</span></h2>
            <p>Mỗi ván cờ là một bài học. Chơi với Stockfish, hiểu từng nước đi và tiến bộ theo nhịp của bạn.</p>
            <div className="hero-actions"><button className="primary hero-primary" onClick={()=>setScreen('setup')}>Bắt đầu chơi <span>→</span></button><button className="secondary hero-secondary" onClick={()=>setScreen('lessons')}>Khám phá bài học</button>{!account.session&&<><button className="hero-auth-link" onClick={()=>openAccount('signup')}>Tạo tài khoản để lưu Elo</button><button className="hero-auth-link" onClick={()=>openAccount('signin')}>Đã có tài khoản? Đăng nhập</button></>}</div>
          </div>
          <div className="hero-art" aria-hidden="true">
            <div className="hero-orbit orbit-one"/><div className="hero-orbit orbit-two"/>
            <div className="hero-piece">♞</div><div className="hero-glow"/>
            <div className="hero-art-caption"><span>01 / THINK</span><b>PLAY SMARTER</b></div>
          </div>
        </div>
        <div className="home-section-heading"><div><div className="eyebrow">CHỌN HÀNH TRÌNH</div><h2>Bắt đầu theo cách của bạn</h2></div><span>Tạo hồ sơ kỳ thủ để lưu Elo, lịch sử và tiến độ học tập</span></div>
        <div className="home-feature-grid">
          <button className="home-feature-card feature-play" onClick={()=>setScreen('setup')}><div className="feature-icon">♟</div><span className="feature-tag">PLAY</span><h3>Chơi với Bot</h3><p>Chọn thời gian và Elo Stockfish phù hợp với trình độ.</p><strong>Bắt đầu trận đấu <span>↗</span></strong></button>
          <button className="home-feature-card feature-learn" onClick={()=>setScreen('lessons')}><div className="feature-icon">♜</div><span className="feature-tag">LEARN</span><h3>Học cờ vua</h3><p>Bài học tương tác: đi quân, kiểm soát trung tâm và chiếu hết.</p><strong>Vào Chess Academy <span>↗</span></strong></button>
          <button className="home-feature-card feature-review" onClick={()=>setScreen('tactics')}><div className="feature-icon">✧</div><span className="feature-tag">TACTICS</span><h3>Tactical Lab</h3><p>Thử thách chiến thuật hằng ngày với dữ liệu câu đố Lichess.</p><strong>Luyện chiến thuật <span>↗</span></strong></button>
          <button className="home-feature-card feature-review" onClick={goToGameAnalysis}><div className="feature-icon">⌁</div><span className="feature-tag">REVIEW</span><h3>Phân tích ván cờ</h3><p>Xem lại nước đi, đánh giá Stockfish và các phương án thay thế.</p><strong>Mở phân tích <span>↗</span></strong></button>
        </div>
        <div className="home-bottom-grid">
          <div className="home-progress-card"><div><div className="eyebrow">TIẾN ĐỘ HỌC TẬP</div><h3>Chess Academy</h3><p>Tiến độ được lưu trên thiết bị này.</p></div><div className="lesson-progress-number">{completedLessons.length}<small>/{CHESS_LESSONS.length} bài</small></div><div className="lesson-progress-track"><span style={{width:`${completedLessons.length/CHESS_LESSONS.length*100}%`}}/></div><button className="text-action" onClick={()=>setScreen('lessons')}>Tiếp tục học <span>→</span></button></div>
          <div className="home-engine-card"><div className="engine-orb">✦</div><div><div className="eyebrow">ENGINE STATUS</div><h3>{ready?'Stockfish đã sẵn sàng':'Đang tải Stockfish'}</h3><p>Phân tích và tìm nước đi trực tiếp bằng engine trong trình duyệt.</p></div><span className={`engine-pill ${ready?'ready':''}`}>{ready?'READY':'LOADING'}</span></div>
        </div>
        <div className="home-signoff">Made by <strong>Phạm Gia Bách</strong> <span>·</span> Bách's Chess — From Chess Master</div>
      </section>}

      {screen==='grandmaster'&&<section className="grandmaster-profile-page">
        <div className="gm-page-breadcrumb"><span>TRANG CHỦ</span><b>›</b><strong>HỒ SƠ ĐẠI KIỆN TƯỚNG</strong><span className="gm-page-breadcrumb-tag">BÁCH'S CHESS · PROFILE</span></div>
        <section className="gm-profile-hero" id="gm-profile-top">
          <div className="gm-profile-hero-shade"/>
          <img className="gm-profile-hero-person" src={`${import.meta.env.BASE_URL}bach-grandmaster.webp`} alt="Chân dung Phạm Gia Bách" />
          <div className="gm-profile-hero-copy">
            <div className="gm-profile-crown">♛</div>
            <div className="gm-profile-kicker">HỒ SƠ KỲ THỦ · CHESS PROFILE</div>
            <div className="gm-profile-title-small">ĐẠI KIỆN TƯỚNG CỜ VUA</div>
            <h2>PHẠM GIA <em>BÁCH</em></h2>
            <div className="gm-profile-gm">GRANDMASTER <span>·</span> 2K12</div>
            <div className="gm-profile-ribbon">THẦN ĐỒNG CỜ VUA VIỆT NAM · BÁCH'S CHESS</div>
            <p>Hành trình của một kỳ thủ trẻ với niềm đam mê cờ vua, tư duy chiến lược và khát vọng chinh phục những thế cờ lớn.</p>
          </div>
          <div className="gm-profile-king" aria-hidden="true">♚</div>
        </section>
        <div className="gm-profile-stats">
          <div><span>▦</span><section><b>Năm sinh</b><strong>2012</strong><small>Thế hệ 2K12</small></section></div>
          <div><span>🇻🇳</span><section><b>Quốc tịch</b><strong>Việt Nam</strong><small>Kỳ thủ trẻ Việt Nam</small></section></div>
          <div><span>♛</span><section><b>Danh hiệu giới thiệu</b><strong>Grandmaster (GM)</strong><small>Theo hồ sơ do chủ website cung cấp</small></section></div>
          <div><span>♜</span><section><b>Elo cao nhất</b><strong>≈ 2885+</strong><small>Theo nội dung hồ sơ mẫu*</small></section></div>
          <div><span>♟</span><section><b>Xếp hạng U20</b><strong>Top đầu</strong><small>Theo nội dung hồ sơ mẫu*</small></section></div>
        </div>
        <nav className="gm-profile-anchor-nav" aria-label="Các mục trong hồ sơ">
          <a href="#gm-biography">Giới thiệu</a><a href="#gm-achievements">Thành tích</a><a href="#gm-victories">Chiến thắng</a><a href="#gm-journey">Hành trình</a><a href="#gm-fischer">Bobby Fischer</a><a href="#gm-gallery">Thư viện ảnh</a>
        </nav>
        <div className="gm-profile-main-grid">
          <article className="gm-profile-panel gm-profile-biography" id="gm-biography">
            <header className="gm-profile-panel-heading"><span>♟</span><div><small>ABOUT THE PLAYER</small><h3>Giới thiệu</h3></div></header>
            <div className="gm-profile-bio-layout">
              <div>
                <p className="gm-profile-lead">Phạm Gia Bách (sinh năm 2012) là gương mặt được giới thiệu trong Bách's Chess với hình ảnh một kỳ thủ trẻ giàu đam mê, luôn dành sự tập trung cho từng nước đi và từng quyết định trên bàn cờ.</p>
                <p>Không chỉ dừng ở việc thi đấu, Bách còn gắn tên mình với dự án Bách's Chess – một không gian học tập và rèn luyện cờ vua, kết hợp bàn cờ tương tác, thư viện khai cuộc, bài học, thử thách chiến thuật và công cụ phân tích Stockfish.</p>
                <p>Hồ sơ này tập hợp thông tin cá nhân, hành trình, những đối thủ lớn được nhắc đến và tinh thần thi đấu mà Bách's Chess muốn truyền tải: kiên trì học hỏi, tính toán sâu và không ngừng hoàn thiện.</p>
                <div className="gm-profile-signature"><span>CHESS · STRATEGY · INSPIRATION</span><b>PHẠM GIA BÁCH</b></div>
              </div>
              <figure className="gm-profile-bio-photo"><img src={`${import.meta.env.BASE_URL}bach-class.webp`} alt="Ảnh Phạm Gia Bách trong trang phục áo sơ mi trắng" loading="lazy"/><figcaption>Phạm Gia Bách trong một khoảnh khắc đời thường.</figcaption></figure>
            </div>
          </article>
          <article className="gm-profile-panel gm-profile-achievements" id="gm-achievements">
            <header className="gm-profile-panel-heading"><span>🏆</span><div><small>CAREER HIGHLIGHTS</small><h3>Thành tích tiêu biểu</h3></div></header>
            <ul className="gm-profile-check-list">
              <li>Danh hiệu Grandmaster (GM) được nêu trong hồ sơ giới thiệu.</li>
              <li>Được giới thiệu là kỳ thủ trẻ sinh năm 2012.</li>
              <li>Các chiến thắng trước những tên tuổi hàng đầu được chủ hồ sơ ghi nhận.</li>
              <li>Được giới thiệu với mức Elo cao nhất khoảng 2885+ và vị trí nổi bật ở nhóm U20.*</li>
              <li>Gắn tên với Bách's Chess – hệ thống học, chơi và phân tích cờ vua.</li>
              <li>Lấy cảm hứng từ tinh thần sáng tạo, độc lập và bản lĩnh của những huyền thoại cờ vua.</li>
            </ul>
            <div className="gm-profile-source-note">* Các chỉ số Elo, thứ hạng và danh hiệu cần được đối chiếu với hồ sơ FIDE hoặc nguồn giải đấu chính thức trước khi xem là dữ liệu đã xác minh.</div>
          </article>
          <article className="gm-profile-panel gm-profile-victories" id="gm-victories">
            <header className="gm-profile-panel-heading"><span>♜</span><div><small>NOTABLE MATCHUPS</small><h3>Những chiến thắng đáng nhớ</h3></div></header>
            <p className="gm-profile-muted">Các đối thủ được nhắc đến trong thông tin bạn cung cấp cho hồ sơ:</p>
            <div className="gm-profile-opponent-list">
              <div><span className="gm-opponent-avatar">MC</span><section><b>Magnus Carlsen</b><small>Na Uy · Cựu vô địch thế giới</small></section><strong>Chiến thắng*</strong></div>
              <div><span className="gm-opponent-avatar">JS</span><section><b>Javokhir Sindarov</b><small>Uzbekistan · Đại kiện tướng</small></section><strong>Chiến thắng*</strong></div>
              <div><span className="gm-opponent-avatar">GD</span><section><b>Gukesh Dommaraju</b><small>Ấn Độ · Nhà vô địch thế giới</small></section><strong>Chiến thắng*</strong></div>
              <div><span className="gm-opponent-avatar">ĐL</span><section><b>Đinh Lập Nhân (Ding Liren)</b><small>Trung Quốc · Cựu vô địch thế giới</small></section><strong>Chiến thắng*</strong></div>
            </div>
            <div className="gm-profile-source-note">* Nội dung do chủ website cung cấp; cần bổ sung PGN, tên giải và ngày thi đấu để xác minh từng ván.</div>
          </article>
          <article className="gm-profile-panel gm-profile-journey" id="gm-journey">
            <header className="gm-profile-panel-heading"><span>⌁</span><div><small>THE JOURNEY</small><h3>Hành trình & dấu mốc</h3></div></header>
            <div className="gm-profile-timeline">
              <div><b>2012</b><span><strong>Khởi đầu</strong><small>Phạm Gia Bách sinh năm 2012 tại Việt Nam.</small></span></div>
              <div><b>Đam mê</b><span><strong>Làm quen và rèn luyện cờ vua</strong><small>Tích lũy kiến thức, luyện khai cuộc, chiến thuật và tư duy tính toán.</small></span></div>
              <div><b>Thi đấu</b><span><strong>Chinh phục các thử thách lớn</strong><small>Hồ sơ giới thiệu nhắc đến các cuộc đối đầu với những kỳ thủ hàng đầu thế giới.</small></span></div>
              <div><b>Bách's Chess</b><span><strong>Xây dựng không gian cờ vua</strong><small>Kết hợp học tập, thực hành, phân tích và chia sẻ tình yêu cờ vua.</small></span></div>
            </div>
          </article>
          <article className="gm-profile-panel gm-profile-fischer" id="gm-fischer">
            <header className="gm-profile-panel-heading"><span>★</span><div><small>INSPIRATION & LEGACY</small><h3>Cảm hứng từ Bobby Fischer</h3></div></header>
            <div className="gm-profile-fischer-content">
              <img src="https://upload.wikimedia.org/wikipedia/commons/thumb/3/34/Bobby_Fischer_1972.jpg/500px-Bobby_Fischer_1972.jpg" alt="Bobby Fischer năm 1972" loading="lazy"/><small className="gm-profile-photo-credit">Ảnh: Bert Verhoeff / Nationaal Archief · Wikimedia Commons (CC0).</small>
              <div><h4>Bobby Fischer</h4><p>1943–2008 · Đại kiện tướng cờ vua Hoa Kỳ, nhà vô địch thế giới thứ 11.</p><p>Bobby Fischer thường được nhắc đến như biểu tượng của sự chuẩn bị, tính độc lập trong tư duy và khát vọng cạnh tranh ở đỉnh cao. Trong hồ sơ Bách's Chess, Fischer được dùng như một nguồn cảm hứng và hình mẫu để nói về tinh thần dám nghĩ, dám tính toán và dám theo đuổi mục tiêu.</p><p className="gm-profile-muted">Sự so sánh mang ý nghĩa truyền cảm hứng, không phải xác nhận hai kỳ thủ có cùng thành tích hay thứ hạng.</p></div>
            </div>
          </article>
          <article className="gm-profile-panel gm-profile-style">
            <header className="gm-profile-panel-heading"><span>♛</span><div><small>CHESS MINDSET</small><h3>Phong cách & tinh thần thi đấu</h3></div></header>
            <div className="gm-profile-style-grid">
              <div><b>01</b><strong>Tập trung</strong><span>Kiên nhẫn quan sát và đọc thế cờ.</span></div>
              <div><b>02</b><strong>Tính toán</strong><span>So sánh phương án và cân nhắc hệ quả.</span></div>
              <div><b>03</b><strong>Sáng tạo</strong><span>Tìm ý tưởng mới trong những vị trí khó.</span></div>
              <div><b>04</b><strong>Học hỏi</strong><span>Dùng phân tích và phản hồi để tiến bộ.</span></div>
            </div>
          </article>
          <article className="gm-profile-panel gm-profile-gallery" id="gm-gallery">
            <header className="gm-profile-panel-heading"><span>▧</span><div><small>PHOTO COLLECTION</small><h3>Bộ sưu tập hình ảnh</h3></div></header>
            <div className="gm-profile-gallery-grid">
              <figure><img src={`${import.meta.env.BASE_URL}bach-grandmaster.webp`} alt="Phạm Gia Bách đội mũ bảo hiểm" loading="lazy"/><figcaption>Chân dung Phạm Gia Bách</figcaption></figure>
              <figure><img src={`${import.meta.env.BASE_URL}bach-class.webp`} alt="Phạm Gia Bách trong trang phục áo sơ mi trắng" loading="lazy"/><figcaption>Chân dung đời thường</figcaption></figure>
              <figure><img src={`${import.meta.env.BASE_URL}bach-thinking.webp`} alt="Hình minh họa tư thế tập trung suy nghĩ trước bàn cờ" loading="lazy"/><figcaption>Khoảnh khắc tập trung trước bàn cờ</figcaption></figure>
            </div>
          </article>
          <article className="gm-profile-panel gm-profile-media">
            <header className="gm-profile-panel-heading"><span>▷</span><div><small>MEDIA & INTERVIEWS</small><h3>Video & phỏng vấn</h3></div></header>
            <div className="gm-profile-media-empty"><span>▶</span><b>Không gian dành cho video và phỏng vấn</b><small>Chưa có đường dẫn video chính thức được cung cấp. Có thể bổ sung video thi đấu, phỏng vấn hoặc phân tích ván cờ tại đây.</small></div>
          </article>
        </div>
        <footer className="gm-profile-footer">
          <div className="gm-profile-footer-quote">“Mỗi nước đi là một cơ hội để nhìn sâu hơn, học hỏi nhiều hơn và tiến gần hơn tới phiên bản tốt nhất của chính mình.”</div>
          <b>PHẠM GIA BÁCH</b><small>MADE BY PHẠM GIA BÁCH · BÁCH'S CHESS</small>
          <button type="button" onClick={()=>setScreen('setup')}>Bắt đầu một ván cờ <span>↗</span></button>
          <p>Thông tin danh hiệu, Elo, thứ hạng và kết quả đối đầu trên trang này được trình bày theo nội dung do chủ website cung cấp; các mục có dấu * cần được đối chiếu với hồ sơ FIDE, PGN hoặc nguồn giải đấu chính thức.</p>
        </footer>
      </section>}
      {screen==='setup'&&<section className="setup-page">
        <div className="setup-intro"><div className="eyebrow">NEW MATCH · VS COMPUTER</div><h2>Thiết lập trận đấu</h2><p>Chọn thời gian, sức mạnh của Bot và màu quân. Sau đó bàn cờ sẽ mở ở chế độ toàn màn hình chơi.</p></div>
        <div className="setup-step-grid">
          <section className="setup-step-card"><div className="step-heading"><span>01</span><div><h3>Chọn thời gian</h3><p>Thời gian cho mỗi bên</p></div></div><div className="time-mode-presets">{[{label:'BULLET · 1+0',value:1},{label:'BLITZ · 3+0',value:3},{label:'RAPID · 10+0',value:10},{label:'CLASSICAL · 30+0',value:30}].map(mode=><button type="button" key={mode.label} className={setupMinutes===mode.value?'selected':''} onClick={()=>setSetupMinutes(mode.value)}>{mode.label}</button>)}</div><div className="time-choice-grid">{times.map(t=><button key={t.value} className={setupMinutes===t.value?'choice-selected':''} onClick={()=>setSetupMinutes(t.value)}><strong>{t.value===0?'∞':t.value}</strong><small>{t.value===0?'Không giới hạn':'phút'}</small></button>)}</div></section>
          <section className="setup-step-card bot-select-card"><div className="step-heading"><span>02</span><div><h3>Chọn đối thủ</h3><p>Sáu nhân vật Bot với phong cách và thời gian suy nghĩ riêng</p></div></div>
            <div className="bot-profile-grid">{BOT_PROFILES.map(profile=><button type="button" key={profile.id} className={'bot-profile-card '+(selectedBotId===profile.id?'selected':'')} onClick={()=>{setSelectedBotId(profile.id);setSetupElo(profile.elo);localStorage.setItem('cmai-bot-profile',profile.id);}}>
              <div className="bot-profile-top"><span className="bot-profile-avatar">{profile.icon}</span><span className="bot-profile-elo">{profile.elo} <small>ELO</small></span></div>
              <strong>{profile.name}</strong><small className="bot-profile-title">{profile.title}</small><span className="bot-profile-description">{profile.description}</span>
              <span className="bot-profile-time">⏱ ~{(botThinkingTime(profile,setupMinutes)/1000).toFixed(1)} giây / nước</span>
              {selectedBotId===profile.id&&<span className="bot-profile-check">✓ Đã chọn</span>}
            </button>)}</div>
            <div className="elo-note">Các mức 700/800/300 là Elo mô phỏng để luyện tập, không phải Elo FIDE được chứng nhận. Stockfish có giới hạn UCI_Elo thấp nhất 1320; các Bot thấp hơn dùng Skill Level và lựa chọn biến thể/nước đi yếu hơn để tạo độ khó gần đúng.</div>
          </section>
        </div>
        <section className="setup-bottom-card"><div className="setup-side-picker"><div><b>Chọn màu quân</b><small>Bạn muốn đi trước hay sau?</small></div><div className="segmented"><button className={setupSide==='white'?'selected':''} onClick={()=>setSetupSide('white')}>♔ Trắng</button><button className={setupSide==='black'?'selected':''} onClick={()=>setSetupSide('black')}>♚ Đen</button></div></div><div className="setup-summary"><span>THỜI GIAN <b>{setupMinutes===0?'Không giới hạn':`${setupMinutes} phút`}</b></span><span>ĐỐI THỦ <b>{selectedBot.name} · {selectedBot.elo} Elo</b></span></div><button className="primary setup-start-button" onClick={startConfiguredGame}>Vào bàn cờ <span>→</span></button></section>
        {savedGameAvailable&&<button className="resume-saved-game" onClick={resumeSavedGame}>↗ Tiếp tục ván cờ đã lưu gần nhất</button>}
        <button className="back-link" onClick={()=>setScreen('home')}>← Quay lại trang chủ</button>
      </section>}

      {screen==='lessons'&&<AcademyPage/>}
      {screen==='admin'&&account.isAdmin&&account.session&&<AdminPanel session={account.session} selfUserId={account.session.user.id}/>}
      {screen==='tactics'&&<TacticalPuzzles/>}
      {screen==='endgames'&&<EndgameTraining
        engineReady={ready}
        onAnalyze={fen=>search(fen,Math.max(12,engineConfig.depth),engineConfig.time,{...engineOptions,multiPV:3})}
        onPracticeWithBot={fen=>{currentMatchIdRef.current=createMatchId();const g=new Chess(fen);setExternalGame(false);setImportedGameLabel('');setGame(g);gameRef.current=g;setHistory([]);historyRef.current=[];setGameFinished(false);setShowGameReview(false);setReview(false);setReviewIndex(0);setAnalysis([]);setEvalPoints([]);setActive(true);setPlayerSide(g.turn()==='w'?'white':'black');setMinutes(0);setRemaining({white:0,black:0});setScreen('game');setTab('moves');setMessage('Đã nạp thế cờ tàn cuộc. Bạn đi trước theo lượt trong FEN.');}}
      />}
      {screen==='coach'&&<AIChessCoach onTactics={()=>setScreen('tactics')} onEndgames={()=>setScreen('endgames')} onAnalysis={goToGameAnalysis} session={account.session}/>}
      {screen==='shop'&&<ShopPage session={account.session} profile={account.profile} busy={account.walletBusy} canReturnToGame={active&&!gameOver&&history.length>0} onReturnToGame={()=>setScreen('game')} onPurchase={account.purchaseItem} onSignIn={()=>openAccount('signin')} onSignUp={()=>openAccount('signup')}/>}
      {screen==='assistant'&&<PhanhXinh key={account.session?.user.id||'guest'} session={account.session} onSignIn={()=>openAccount('signin')} onSignUp={()=>openAccount('signup')}/> }
      {screen==='chesscom'&&<ChessComArchive onImportGame={importChessComGame}/>}

      {screen==='openings'&&<OpeningExplorer onAnalyze={(fen)=>{currentMatchIdRef.current=createMatchId();const g=new Chess(fen);setExternalGame(false);setImportedGameLabel('');setGame(g);gameRef.current=g;setGameFinished(false);setHistory([]);historyRef.current=[];setAnalysis([]);setEvalPoints([]);setReview(false);setReviewIndex(0);setPlayerSide(g.turn()==='w'?'white':'black');setActive(true);setScreen('game');setTab('moves');setMessage('Đã tải thế cờ từ Opening Explorer. Nhấn Hint để phân tích nước tốt nhất.');}}/>}

      {screen==='game'&&<>
        {showFen&&<div className="fen-panel"><input value={fenInput} onChange={e=>setFenInput(e.target.value)} placeholder="Dán chuỗi FEN vào đây…"/><button className="primary" onClick={importFen}>Tải FEN</button></div>}
        <div className="game-top-strip"><button className="back-link" onClick={()=>setScreen('setup')}>← Đổi thời gian / Elo</button><div className="game-top-badges"><span>{externalGame?'CHESS.COM GAME':activeBot.name}</span><b>{externalGame?'IMPORTED PGN':targetElo+' ELO'}</b><span>{externalGame?importedGameLabel:(minutes===0?'Không giới hạn':`${minutes} phút`)}</span></div></div>
        {history.length>0&&<section className="review-move-header">
          <div className="review-move-heading">
            <div><small>MOVE-BY-MOVE STOCKFISH REVIEW</small><b>{review?'Đang xem lại ván đấu':'Ván đấu · '+history.length+' nửa nước đi'}</b></div>
            <div className="review-move-tools">
              <label>ĐỘ SÂU PHÂN TÍCH<select value={reviewQuality} onChange={e=>setReviewQuality(e.target.value as ReviewQuality)}>
                <option value="fast">Nhanh · 650ms</option><option value="balanced">Cân bằng · 1,4s</option><option value="deep">Chuyên sâu · 2,8s</option>
              </select></label>
              <button onClick={()=>void analyzeGame()} disabled={analyzing}>{analyzing?'Đang phân tích '+analysisProgress.done+'/'+analysisProgress.total:'⌁ '+(analysis.length?'Phân tích lại':'Analyze Game')}</button>
            </div>
          </div>
          <div className="review-move-strip">
            {history.map((ply,i)=><button key={i} onClick={()=>{goReview(i+1);setTab('analysis');}} className={review&&reviewIndex===i+1?'selected':''}>
              <span>{Math.floor(i/2)+1}{ply.mover==='white'?'.':'…'}</span><b>{ply.san}</b>{analysis[i]?.mark&&<small className={'review-mark '+markClass(analysis[i].mark)}>{analysis[i].mark}</small>}
            </button>)}
          </div>
          {selectedAnalysis&&<div className="review-move-summary">
            <div><small>NƯỚC ĐÃ ĐI</small><b>{selectedAnalysis.san}</b><span className={'review-mark '+markClass(selectedAnalysis.mark)}>{selectedAnalysis.mark||'Chưa đánh giá'}</span></div>
            <div><small>STOCKFISH ĐỀ XUẤT</small><b>{selectedBestLine?selectedBestLine.split(' ')[0]:selectedAnalysis.best||'—'}</b><span>{selectedAnalysis.best||''}</span></div>
            <div><small>ĐÁNH GIÁ TRƯỚC → SAU</small><b>{formatEvaluation(selectedAnalysis.cpBefore)} → {formatEvaluation(selectedAnalysis.cpAfter)}</b><span>Độ hụt: {Math.round(selectedAnalysis.loss||0)} cp</span></div>
            {selectedBestLine&&<div className="review-best-line"><small>BIẾN TỐT NHẤT</small><span>{selectedBestLine}</span></div>}
          </div>}
        </section>}
        <div className="workspace game-workspace"><section className="play-area"><div className="game-meta"><div className="player-card"><div className="avatar bot">{externalGame?'♟':activeBot.icon}</div><div><b>{externalGame?'Chess.com · PGN':activeBot.name}</b><small>{externalGame?importedGameLabel:activeBot.title+' · '+targetElo+' Elo · ~'+(activeBotThinkMs/1000).toFixed(1)+' giây/nước'}</small></div><span className="rating">{externalGame?'PGN':'AI'}</span></div><div className="game-state"><span className="state-dot"/>{status}</div></div>
          {botError&&<div className="bot-error-panel"><b>Stockfish chưa thực hiện được nước đi</b><span>{botError}</span><button onClick={()=>{setBotError('');setThinking(false);setMessage('Đang thử lại Stockfish…');}}>↻ Thử lại Bot</button></div>}
          <div className="board-wrap"><div className="clock-row"><div className={`clock ${game.turn()==='b'&&!review?'running':''}`}><span>♚ ĐEN</span><b>{minutes?clock(remaining.black):'∞'}</b></div><span className="board-coord">BÁCH'S CHESS</span></div><div className="board"><Chessboard options={{position:shownFen,boardOrientation,onPieceDrop,allowDragging:!review&&active&&!thinking&&!gameOver,animationDurationInMs:180,showNotation,squareStyles:boardSquareStyles,arrows:bestMoveArrow,boardStyle:{borderRadius:'7px',boxShadow:'0 14px 40px rgba(0,0,0,.18)'},darkSquareStyle:{backgroundColor:boardTheme==='classic'?'#77966d':boardTheme==='blue'?'#5f7f9b':boardTheme==='walnut'?'#9a6848':boardTheme==='mono'?'#777':'#6d8f83'},lightSquareStyle:{backgroundColor:boardTheme==='classic'?'#ebecd0':boardTheme==='blue'?'#e6edf2':boardTheme==='walnut'?'#ead8bd':boardTheme==='mono'?'#e8e8e8':'#dcebe4'}}}/></div><div className="clock-row bottom"><div className={`clock ${game.turn()==='w'&&!review?'running':''}`}><span>♔ TRẮNG · BẠN</span><b>{minutes?clock(remaining.white):'∞'}</b></div><span className="board-coord">{game.isCheck()?'CHECK':'YOUR MOVE'}</span></div></div>
          <div className="board-actions"><button className="secondary" onClick={()=>setFlipped(v=>!v)}>⇅ Xoay bàn cờ</button><button className="secondary" onClick={()=>void toggleFullscreen()}>⛶ Toàn màn hình</button><button className="secondary" onClick={()=>setShowNotation(v=>!v)}>{showNotation?'Ẩn tọa độ':'Hiện tọa độ'}</button><button className="secondary" onClick={askHint} disabled={!active||thinking||gameOver||review||account.walletBusy}>✦ Hint · {account.profile?.hint_credits??0}</button>{minutes>0&&!externalGame&&<button className="secondary" onClick={()=>void useTimeBoost()} disabled={!active||gameOver||review||account.walletBusy}>⏱ +5 phút · {account.profile?.time_boosts??0}</button>}<button className="secondary" onClick={downloadPgn}>⇩ Export PGN</button><button className="secondary" onClick={()=>{setActive(false);setGameFinished(true);setMessage('Bạn đã xin thua.');playSound('end');}}>⚑ Resign</button><button className="secondary" onClick={()=>setMessage('Đề nghị hòa đã được ghi nhận (chế độ Bot đơn máy không có đối thủ để chấp thuận).')}>＝ Draw</button></div>
          {hint&&hintReport&&hintFen&&<div className="hint-box chesscom-hint-box">
            <div className="hint-box-heading"><div><small>CHESS COACH · STOCKFISH</small><b>Gợi ý nước đi tốt nhất</b></div><span>{hintReport.mate!==null?'M'+hintReport.mate:((hintReport.cp||0)>=0?'+':'')+((hintReport.cp||0)/100).toFixed(2)}</span></div>
            <div className="hint-best-move"><div><small>BEST MOVE</small><strong>{uciLineToSan(hintFen,hint,1)||hint}</strong><span>{explainSuggestedMove(hintFen,hint)}</span></div><button onClick={playSuggestedMove} disabled={!active||review||gameOver||hintFen!==game.fen()}>Đi nước này ↗</button></div>
            <div className="hint-engine-meta">Depth {hintReport.depth} · {hintReport.nodes.toLocaleString('vi-VN')} nodes · MultiPV {hintReport.variations.length}</div>
            {hintReport.variations.slice(0,3).map(v=><div className="hint-variation" key={v.multipv}><b>#{v.multipv}</b><span>{uciLineToSan(hintFen,v.pv,8)||'—'}</span><em>{v.mate!==null?'M'+v.mate:((v.cp||0)>=0?'+':'')+((v.cp||0)/100).toFixed(2)}</em></div>)}
          </div>}
          <div className="status-line">{message}</div>
        </section>
        <aside className="right-panel"><div className="panel-head"><div><div className="eyebrow">MATCH CONTROL</div><h2>Trận đấu hiện tại</h2></div><span className="panel-number">01</span></div>
          <div className="opponent-summary"><div className="opponent-avatar">{externalGame?'♟':activeBot.icon}</div><div><b>{externalGame?'Chess.com · PGN đã nhập':activeBot.name}</b><small>{externalGame?importedGameLabel:activeBot.title+' · '+targetElo+' Elo · ~'+(activeBotThinkMs/1000).toFixed(1)+' giây/nước'}</small></div><span className="rating">{externalGame?'PGN':activeBot.elo}</span></div>
          <div className="match-info-grid"><div><small>THỜI GIAN</small><b>{minutes===0?'∞':`${minutes} phút`}</b></div><div><small>MÀU QUÂN</small><b>{playerSide==='white'?'Trắng':'Đen'}</b></div></div>
          <button className="secondary full setup-again" onClick={()=>setScreen('setup')}>Thiết lập trận mới</button>
          <div className="position-card"><div className="position-card-head"><b>Đánh giá thế cờ</b><span>HEURISTIC</span></div><div className="position-metrics"><div><small>Vật chất</small><b>{positionMetrics.material>0?'+':''}{positionMetrics.material.toFixed(1)}</b></div><div><small>Kiểm soát trung tâm</small><b>{positionMetrics.center>0?'+':''}{positionMetrics.center}/4</b></div><div><small>Hoạt động quân</small><b>{positionMetrics.activity>0?'+':''}{positionMetrics.activity}</b></div></div><small className="position-note">Ước lượng từ vật chất và ô bị khống chế; không thay thế đánh giá Stockfish.</small></div>
          <div className="divider"/><div className="tabs"><button className={tab==='moves'?'tab active-tab':''} onClick={()=>setTab('moves')}>Nước đi</button><button className={tab==='analysis'?'tab active-tab':''} onClick={()=>setTab('analysis')}>Phân tích</button></div>
          {tab==='moves'?<><div className="move-list">{movePairs.length?movePairs.map((pair,i)=><div className="move-row" key={i}><span className="move-no">{i+1}.</span><button onClick={()=>goReview(i*2+1)} className={review&&reviewIndex===i*2+1?'chosen':''}>{pair[0]}</button><button onClick={()=>goReview(i*2+2)} className={review&&reviewIndex===i*2+2?'chosen':''}>{pair[1]}</button></div>):<div className="empty">Các nước đi sẽ xuất hiện tại đây.</div>}</div><div className="review-controls"><button onClick={()=>goReview(0)} title="Đầu ván">|◀</button><button onClick={()=>goReview(reviewIndex-1)} title="Nước trước">◀</button><button onClick={()=>goReview(reviewIndex+1)} title="Nước tiếp">▶</button><button onClick={()=>goReview(history.length)} title="Cuối ván">▶|</button></div><button className="secondary full" onClick={()=>{setReview(false);setMessage('Trở lại ván đấu hiện tại.');}}>↩ Trở lại ván đấu</button></>:<><button className="primary full" onClick={analyzeGame} disabled={analyzing||!history.length}>{analyzing?`◌ Đang phân tích ${analysisProgress.done}/${analysisProgress.total}…`:'⌁ Analyze Game'}</button>{analyzing&&<div className="analysis-progress"><div><span style={{width:`${analysisProgress.total?analysisProgress.done/analysisProgress.total*100:0}%`}}/></div><small>{analysisProgress.done} / {analysisProgress.total} nước đã xử lý · Stockfish chạy nền</small></div>}{analyzing&&<button className="analysis-stop-button" onClick={()=>stopEngine()}>■ Dừng phân tích</button>}{analysis.length>0?<><div className="accuracy-grid"><div><small>TRẮNG · ENGINE ACCURACY (ƯỚC TÍNH)</small><b>{accuracyFromLoss(whiteLoss)}%</b></div><div><small>ĐEN · ENGINE ACCURACY (ƯỚC TÍNH)</small><b>{accuracyFromLoss(blackLoss)}%</b></div></div><div className="stats-list">{(['Best','Excellent','Good','Inaccuracy','Mistake','Blunder','Missed Win'] as Mark[]).map(m=><div key={m}><span className={`mark-dot ${markClass(m)}`}/>{m}<b>{counts('white',m)+counts('black',m)}</b></div>)}</div><div className="chart-box"><b>Evaluation graph</b><ResponsiveContainer width="100%" height={170}><LineChart data={evalPoints}><CartesianGrid strokeDasharray="3 3" stroke="#34423b"/><XAxis dataKey="move" tick={{fontSize:10,fill:'#9aa69e'}}/><YAxis domain={[-600,600]} tick={{fontSize:10,fill:'#9aa69e'}}/><Tooltip formatter={(v:any)=>[`${v} cp`,'Đánh giá']}/><Line type="monotone" dataKey="cp" stroke="#8cc47b" strokeWidth={2} dot={{r:3}} activeDot={{r:5,onClick:(_:any,p:any)=>goReview(p.index)}}/>{evalPoints.filter(p=>p.mark==='Mistake'||p.mark==='Blunder').map((p,i)=><ReferenceDot key={i} x={p.move} y={p.cp} r={5} fill="#e46b5e" stroke="none"/>)}</LineChart></ResponsiveContainer><small>Centipawn · Giá trị dương nghiêng về Trắng · Accuracy dùng hàm mũ exp(-loss/180), không phải công thức Chess.com.</small></div><div className="analysis-moves">{analysis.map((p,i)=><button key={i} onClick={()=>goReview(i+1)}><span>{i+1}. {p.san}</span><b className={`mark-text ${markClass(p.mark)}`}>{p.mark}</b></button>)}</div>{selectedAnalysis&&<div className="analysis-detail"><div className="detail-heading">{selectedAnalysis.san} · {selectedAnalysis.mark}</div><p>{explanation}</p><div className="analysis-speech-actions"><button onClick={()=>speakCurrentMove('vi')}>🔊 Nghe tiếng Việt</button><button onClick={()=>speakCurrentMove('en')}>🔊 Listen in English</button></div><div><span>Nước tốt nhất:</span> <b>{selectedAnalysis.best||'—'}</b></div><div><span>Độ hụt đánh giá:</span> <b>{Math.round(selectedAnalysis.loss||0)} cp</b></div>{selectedAnalysis.variations?.slice(0,3).map(v=><small key={v.multipv}>PV {v.multipv}: {uciLineToSan(selectedAnalysis.beforeFen,v.pv,10)||v.pv}</small>)}</div>}{moveComparison&&<div className="move-comparison"><div className="move-comparison-heading"><b>COMPARE MY MOVE VS BEST MOVE</b><small>So sánh thế cờ sau nước thực tế và sau nước tốt nhất của Stockfish.</small></div><div className="move-comparison-grid"><article><div className="move-comparison-title"><span>NƯỚC ĐÃ ĐI</span><b>{selectedAnalysis?.san}</b><em>{selectedAnalysis?.mark}</em></div><div className="move-comparison-board"><Chessboard options={{position:moveComparison.playedFen,boardOrientation:playerSide,allowDragging:false,showNotation:true,boardStyle:{borderRadius:8},darkSquareStyle:{backgroundColor:'#23364e'},lightSquareStyle:{backgroundColor:'#dce9f4'}}}/></div></article><article><div className="move-comparison-title best"><span>STOCKFISH ĐỀ XUẤT</span><b>{moveComparison.bestSan}</b><em>BEST MOVE · {selectedAnalysis?.best}</em></div><div className="move-comparison-board"><Chessboard options={{position:moveComparison.bestFen,boardOrientation:playerSide,allowDragging:false,showNotation:true,boardStyle:{borderRadius:8},darkSquareStyle:{backgroundColor:'#23364e'},lightSquareStyle:{backgroundColor:'#dce9f4'}}}/></div></article></div><div className="move-comparison-caption">Ván cờ không thay đổi. Hai bàn cờ chỉ dùng để quan sát sự khác biệt giữa hai lựa chọn.</div></div>}</>:<div className="empty">Chơi một ván cờ, sau đó nhấn Analyze Game để phân tích bằng Stockfish.</div>}</>}
        </aside></div>
      </>}

      <footer className="site-footer">
        <div className="footer-meta">BÁCH'S CHESS <span>•</span> FROM CHESS MASTER <span>•</span> {externalGame? 'CHESS.COM IMPORT · ':''}{history.length} plies</div>
        <div className="footer-credit">Made by <button type="button" onClick={()=>setShowCredits(true)} aria-label="Xem thông tin tác giả Phạm Gia Bách">Phạm Gia Bách</button></div>
      </footer>
      {gameOver&&history.length>0&&showGameReview&&<div className="game-review-backdrop">
        <section className="game-review-dialog chesscom-review-dialog" role="dialog" aria-modal="true" aria-label="Đánh giá ván đấu">
          <button className="game-review-close" onClick={()=>setShowGameReview(false)} aria-label="Đóng">×</button>
          <div className="review-dialog-titlebar">
            <div><div className="eyebrow">BÁCH'S CHESS · GAME REVIEW</div>
              <h2>{game.isCheckmate()?(game.turn()===(playerSide==='white'?'w':'b')?'Bạn đã thua':'Bạn đã thắng'):'Ván đấu đã kết thúc'}</h2>
              <p className="game-review-result">{game.isCheckmate()?'Chiếu hết':game.isDraw()?'Hòa':'Kết thúc ván đấu'} · {history.length} nửa nước đi</p>
            </div>
            <div className="review-result-pill">{game.isCheckmate()?(game.turn()===(playerSide==='white'?'w':'b')?'THẤT BẠI':'CHIẾN THẮNG'):game.isDraw()?'HÒA':'ĐÃ KẾT THÚC'}</div>
          </div>
          {analyzing&&<div className="game-review-progress"><span style={{width:`${analysisProgress.total?analysisProgress.done/analysisProgress.total*100:0}%`}}/></div>}
          <div className="chesscom-review-layout">
            <section className="review-board-column">
              <div className="review-board-player review-board-player-top">
                <span className="review-player-piece dark-piece">♚</span>
                <span><b>{externalGame?'Quân Đen · Chess.com':'Đối thủ · '+activeBot.name}</b><small>{externalGame?importedGameLabel:activeBot.elo+' Elo'}</small></span>
                <em>ĐEN</em>
              </div>
              <div className="review-board-frame">
                <Chessboard options={{position:game.fen(),boardOrientation:'white',allowDragging:false,showNotation:true,animationDurationInMs:0,boardStyle:{borderRadius:5},darkSquareStyle:{backgroundColor:'#77965f'},lightSquareStyle:{backgroundColor:'#e9edcf'}}}/>
              </div>
              <div className="review-board-player review-board-player-bottom">
                <span className="review-player-piece light-piece">♔</span>
                <span><b>{externalGame?'Quân Trắng · Chess.com':'Bạn · Trắng'}</b><small>{externalGame?importedGameLabel:account.profile?.display_name||account.session?.user?.email||'Người chơi'}</small></span>
                <em>TRẮNG</em>
              </div>
              {lastRatingResult&&<div className="review-rating-mini"><span>ĐIỂM ELO SAU TRẬN</span><b>{lastRatingResult.new_rating}</b><strong className={lastRatingResult.rating_change>=0?'rating-up':'rating-down'}>{lastRatingResult.rating_change>=0?'+':''}{lastRatingResult.rating_change} Elo</strong>{lastRatingResult.reward&&<small className="game-wallet-reward">+{new Intl.NumberFormat('vi-VN').format(lastRatingResult.reward)} đ · Thưởng ván đấu</small>}</div>}
            </section>
            <section className="review-score-column">
              <div className="review-score-section-title"><span className="review-crown">♛</span><b>Các kỳ thủ</b></div>
              <div className="review-score-table">
                <div className="review-score-head">
                  <span></span><b>Quân trắng</b><span></span><b>Đen</b>
                </div>
                <div className="review-accuracy-row">
                  <strong>Độ chính xác</strong>
                  <b>{analysis.length?accuracyFromLoss(whiteLoss).toFixed(1):'—'}</b>
                  <span className="accuracy-center-icon">%</span>
                  <b>{analysis.length?accuracyFromLoss(blackLoss).toFixed(1):'—'}</b>
                </div>
                {reviewCategoryRows.map(row=><div className="review-category-row" key={row.key} title={row.note}>
                  <strong>{row.label}</strong>
                  <b className={'review-count '+row.tone}>{analysis.length&&row.white!==null?row.white:'—'}</b>
                  <span className={'review-category-icon '+row.tone}>{row.icon}</span>
                  <b className={'review-count '+row.tone}>{analysis.length&&row.black!==null?row.black:'—'}</b>
                </div>)}
              </div>
              {!analysis.length&&<div className="review-analysis-wait">{analyzing?'Stockfish đang phân tích '+analysisProgress.done+'/'+analysisProgress.total+' nửa nước đi…':'Đang chuẩn bị phân tích ván đấu.'}</div>}
              {analysis.length>0&&<div className="review-extra-summary">
                <span>Tốt nhất: <b>{counts('white','Best')+counts('black','Best')}</b></span>
                <span>Tốt: <b>{counts('white','Good')+counts('black','Good')}</b></span>
                <span>Chưa chính xác: <b>{counts('white','Inaccuracy')+counts('black','Inaccuracy')}</b></span>
              </div>}
              <div className="review-down-chevron">⌄</div>
              <button className="review-see-game-button" onClick={()=>{setShowGameReview(false);setReview(true);setReviewIndex(history.length);setTab('analysis');setScreen('game');}}>Xem lại từng nước đi</button>
              <div className="game-review-voice-card review-voice-compact">
                <div className="game-review-voice-heading"><div><small>AI VOICE REVIEW</small><b>Nghe đánh giá ván đấu</b></div><span>{speechStatus}</span></div>
                <div className="game-review-voice-actions">
                  <button onClick={()=>speakGameReview('vi')} disabled={!analysis.length}>🎙 Cô Đinh thị Hồng Thuý</button>
                  <button onClick={()=>speakGameReview('en')} disabled={!analysis.length}>🎙 Cô Sweetie Fox</button>
                  <button className="stop" onClick={stopReviewSpeech}>■ Dừng</button>
                </div>
              </div>
            </section>
          </div>
          <div className="review-dialog-footer">
            <button className="secondary" onClick={downloadPgn}>Tải PGN</button>
            <button className="secondary" onClick={()=>newGame(playerSide,minutes)}>Chơi ván mới</button>
          </div>
          <p className="review-rating-disclaimer">Độ chính xác được Bách's Chess ước tính từ chênh lệch đánh giá Stockfish; không phải công thức Accuracy hoặc phân loại độc quyền của Chess.com. “Thiên tài” và “Chủ đề sách” hiện chỉ hiển thị khi có bộ phân loại chuyên biệt.</p>
        </section>
      </div>}
      {account.profile?.is_banned&&<div className="account-banned-overlay" role="alertdialog" aria-modal="true">
        <section><div className="admin-ban-mark">⊘</div><div className="eyebrow">BÁCH'S CHESS · ACCOUNT ACCESS</div><h2>Tài khoản đã bị khóa</h2><p>Quyền truy cập website của tài khoản này hiện đang bị tạm khóa bởi quản trị viên.</p>
          {account.profile.ban_reason&&<div className="account-ban-message"><b>Lý do:</b> {account.profile.ban_reason}</div>}
          <p className="account-ban-help">Liên hệ quản trị viên nếu bạn cho rằng đây là nhầm lẫn.</p>
          <button className="primary full" disabled={account.busy} onClick={()=>void account.signOut()}>{account.busy?'Đang đăng xuất…':'Đăng xuất'}</button>
        </section>
      </div>}
      <AccountCenter open={account.accountOpen} initialMode={accountInitialMode} onClose={()=>account.setAccountOpen(false)} session={account.session} profile={account.profile} rating={account.rating} gamesPlayed={account.gamesPlayed} busy={account.busy} notice={account.notice} configured={account.configured} onSignIn={account.signIn} onSignUp={account.signUp} onResendConfirmation={account.resendConfirmation} onSignOut={account.signOut}/>
      {showSettings&&<div className="credits-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setShowSettings(false);}}>
        <section className="settings-dialog" role="dialog" aria-modal="true" aria-labelledby="settings-title">
          <button className="credits-close" type="button" onClick={()=>setShowSettings(false)} aria-label="Đóng">×</button>
          <div className="eyebrow">PREMIUM CONFIGURATION</div><h2 id="settings-title">Cài đặt Bách's Chess</h2>
          <div className="settings-section"><h3>Stockfish Engine</h3><label>Chế độ phân tích</label><select value={engineMode} onChange={e=>setEngineMode(e.target.value as EngineMode)}><option value="quick">Quick · 220 ms / depth 10</option><option value="standard">Standard · 450 ms / depth 14</option><option value="deep">Deep · 900 ms / depth 18</option><option value="maximum">Maximum · 1600 ms / depth 22</option></select><label>MultiPV · số phương án</label><select value={multiPV} onChange={e=>setMultiPV(Number(e.target.value))}>{[1,2,3,4,5].map(n=><option key={n} value={n}>{n} phương án</option>)}</select><label>Hash memory: {engineHash} MB</label><input type="range" min="16" max="256" step="16" value={engineHash} onChange={e=>setEngineHash(Number(e.target.value))}/><label>Threads: 1 · Stockfish 19 Lite · single-thread</label><label className="setting-check"><input type="checkbox" checked={limitStrength} onChange={e=>setLimitStrength(e.target.checked)}/> Giới hạn sức mạnh theo Elo</label><label>Elo mục tiêu: {targetElo}</label><input type="range" min="1320" max="2800" step="20" value={targetElo} onChange={e=>setTargetElo(Number(e.target.value))}/><label>Move Overhead: {moveOverhead} ms</label><input type="range" min="0" max="150" step="5" value={moveOverhead} onChange={e=>setMoveOverhead(Number(e.target.value))}/></div>
          <div className="settings-section"><h3>Bàn cờ</h3><label>Màu bàn cờ</label><select value={boardTheme} onChange={e=>setBoardTheme(e.target.value)}><option value="classic">Classic Green</option><option value="blue">Tournament Blue</option><option value="walnut">Walnut</option><option value="mono">Monochrome</option><option value="mint">Mint</option></select></div>
          <div className="settings-section"><h3>Âm thanh</h3><label className="setting-check"><input type="checkbox" checked={soundOn} onChange={e=>setSoundOn(e.target.checked)}/> Bật âm thanh</label><label>Âm lượng: {soundVolume}%</label><input type="range" min="0" max="100" value={soundVolume} onChange={e=>setSoundVolume(Number(e.target.value))}/><label className="setting-check"><input type="checkbox" checked={soundMoves} onChange={e=>setSoundMoves(e.target.checked)}/> Âm thanh nước đi</label><label className="setting-check"><input type="checkbox" checked={soundAlerts} onChange={e=>setSoundAlerts(e.target.checked)}/> Âm thanh cảnh báo / bắt quân / chiếu</label><button className="secondary" onClick={()=>playSound('move')}>▶ Nghe thử</button></div>
          <div className="settings-section review-voice-settings">
            <h3>AI Voice · Đọc đánh giá ván đấu</h3>
            <p>Hai hồ sơ giọng đọc cho phần tổng kết sau mỗi ván và nhận xét từng nước đi.</p>
            <div className="review-voice-options">
              <article className={reviewVoiceChoice==='pa'?'selected':''}>
                <div><b>Cô Đinh thị Hồng Thuý</b><small>Tiếng Việt · Giọng đọc nữ</small></div>
                <button type="button" onClick={()=>{setReviewVoiceChoice('pa');testReviewVoice('vi');}}>Chọn & nghe thử</button>
              </article>
              <article className={reviewVoiceChoice==='sweetie'?'selected':''}>
                <div><b>Cô Sweetie Fox</b><small>English · Female voice profile</small></div>
                <button type="button" onClick={()=>{setReviewVoiceChoice('sweetie');testReviewVoice('en');}}>Select & preview</button>
              </article>
            </div>
            <label className="setting-check"><input type="checkbox" checked={autoReadReview} onChange={e=>setAutoReadReview(e.target.checked)}/> Tự động đọc đánh giá khi phân tích ván đấu hoàn tất</label>
            <label>Tốc độ đọc: {reviewSpeechRate.toFixed(2)}×</label>
            <input type="range" min="0.8" max="1.25" step="0.05" value={reviewSpeechRate} onChange={e=>setReviewSpeechRate(Number(e.target.value))}/>
            <div className="review-voice-status">{speechStatus}<br/>{speechVoices.length} giọng hệ thống khả dụng. Tên hai cô là tên hồ sơ trong Bách's Chess; âm thanh được tạo bởi giọng tiếng Việt/tiếng Anh có sẵn trên thiết bị, không sao chép giọng của người thật.</div>
          </div>
          <button className="primary full" onClick={()=>setShowSettings(false)}>Lưu cài đặt</button>
        </section>
      </div>}
      {achievementPopup&&<div className="achievement-unlock-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setAchievementPopup(null);}}>
        <section className="achievement-unlock-dialog" role="dialog" aria-modal="true" aria-labelledby="achievement-unlock-title">
          <button className="achievement-unlock-close" type="button" onClick={()=>setAchievementPopup(null)} aria-label="Đóng">×</button>
          <div className="achievement-unlock-kicker">BÁCH'S CHESS · ACHIEVEMENT UNLOCKED</div>
          <div className="achievement-unlock-art"><img src={achievementPopup.image} alt={achievementPopup.title}/></div>
          <div className="achievement-unlock-label">✦ THÀNH TỰU MỚI ✦</div>
          <h2 id="achievement-unlock-title">{achievementPopup.title}</h2>
          <p>{achievementPopup.description}</p>
          <div className="achievement-unlock-saved">Đã lưu vào bộ sưu tập thành tựu trên thiết bị này.</div>
          <button className="primary full" type="button" onClick={()=>setAchievementPopup(null)}>Tuyệt vời!</button>
        </section>
      </div>}
      {showCredits&&<div className="credits-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setShowCredits(false);}}>
        <section className="credits-dialog" role="dialog" aria-modal="true" aria-labelledby="credits-title">
          <button className="credits-close" type="button" onClick={()=>setShowCredits(false)} aria-label="Đóng">×</button>
          <div className="credits-mark">♞</div>
          <div className="eyebrow">ABOUT / CREDITS</div>
          <h2 id="credits-title">Bách's Chess</h2>
          <dl><div><dt>Product</dt><dd>Bách's Chess</dd></div><div><dt>From</dt><dd>Chess Master</dd></div><div><dt>Developer</dt><dd>Phạm Gia Bách</dd></div><div><dt>Made by</dt><dd>Phạm Gia Bách</dd></div></dl>
          <p className="credits-signature">Made by <strong>Phạm Gia Bách</strong></p>
        </section>
      </div>}
    </main>
  </div>;
}
