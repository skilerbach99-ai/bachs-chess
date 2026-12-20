import { useMemo, useState } from 'react';

export type ChessComProfile={username:string;url:string;avatar?:string;name?:string;title?:string;location?:string;country?:string;joined?:number;last_online?:number;followers?:number;player_id?:number};
export type ArchiveGame={
  url:string;pgn?:string;end_time:number;time_control?:string;time_class?:string;rules?:string;rated?:boolean;
  accuracies?:{white?:number;black?:number};eco?:string;
  white:{username:string;rating:number;result:string};
  black:{username:string;rating:number;result:string};
};
type Props={onImportGame:(pgn:string,game:ArchiveGame,profile:ChessComProfile)=>void};
type TimeClass='all'|'bullet'|'blitz'|'rapid'|'daily';

const resultText:Record<string,string>={win:'Thắng',checkmated:'Bị chiếu hết',resigned:'Xin thua',timeout:'Hết giờ',agreed:'Hòa theo thỏa thuận',repetition:'Lặp lại',stalemate:'Pat',insufficient:'Không đủ quân',fiftymove:'Luật 50 nước',timevsinsufficient:'Hết giờ nhưng đối thủ không đủ quân',abandoned:'Bỏ ván',lose:'Thua',draw:'Hòa'};
const timeText:Record<string,string>={bullet:'Bullet',blitz:'Blitz',rapid:'Rapid',daily:'Daily'};

async function getChessComJson<T>(url:string):Promise<T>{
  const response=await fetch(url,{headers:{Accept:'application/json'}});
  if(response.status===404)throw new Error('Không tìm thấy tài khoản hoặc tháng lưu trữ này trên Chess.com.');
  if(response.status===429)throw new Error('Chess.com đang giới hạn số yêu cầu (429). Hãy chờ một chút rồi thử lại.');
  if(!response.ok)throw new Error('Chess.com trả về lỗi HTTP '+response.status+'.');
  return await response.json() as T;
}
function archiveLabel(url:string){
  const match=url.match(/games\/(\d{4})\/(\d{2})$/);
  if(!match)return url;
  return match[2]+'/'+match[1];
}
function resultFor(game:ArchiveGame,username:string){
  const white=game.white.username.toLowerCase()===username.toLowerCase();
  const player=white?game.white:game.black;
  return resultText[player.result]||player.result;
}
function resultClass(game:ArchiveGame,username:string){
  const white=game.white.username.toLowerCase()===username.toLowerCase();
  const player=white?game.white:game.black;
  if(player.result==='win')return 'win';
  if(['agreed','repetition','stalemate','insufficient','fiftymove'].includes(player.result))return 'draw';
  return 'loss';
}
export function ChessComArchive({onImportGame}:Props){
  const [usernameInput,setUsernameInput]=useState('');
  const [profile,setProfile]=useState<ChessComProfile|null>(null);
  const [archives,setArchives]=useState<string[]>([]);
  const [selectedArchive,setSelectedArchive]=useState('');
  const [games,setGames]=useState<ArchiveGame[]>([]);
  const [timeClass,setTimeClass]=useState<TimeClass>('all');
  const [ratedOnly,setRatedOnly]=useState(false);
  const [loadingProfile,setLoadingProfile]=useState(false);
  const [loadingGames,setLoadingGames]=useState(false);
  const [status,setStatus]=useState('Nhập username Chess.com để tìm hồ sơ và các tháng có ván đấu công khai.');
  const [error,setError]=useState('');
  const username=profile?.username||'';
  const filteredGames=useMemo(()=>games.filter(g=>{
    if(g.rules&&g.rules!=='chess')return false;
    if(!g.pgn)return false;
    if(timeClass!=='all'&&g.time_class!==timeClass)return false;
    if(ratedOnly&&!g.rated)return false;
    return true;
  }).slice().sort((a,b)=>b.end_time-a.end_time),[games,timeClass,ratedOnly]);
  const searchPlayer=async()=>{
    const clean=usernameInput.trim().toLowerCase();
    if(!/^[a-z0-9_-]{2,30}$/.test(clean)){setError('Username chỉ được chứa chữ cái, số, dấu gạch dưới hoặc gạch ngang (2–30 ký tự).');return;}
    setLoadingProfile(true);setError('');setProfile(null);setArchives([]);setSelectedArchive('');setGames([]);
    try{
      setStatus('Đang xác minh tài khoản công khai trên Chess.com…');
      const player=await getChessComJson<ChessComProfile>('https://api.chess.com/pub/player/'+encodeURIComponent(clean));
      const archiveData=await getChessComJson<{archives:string[]}>('https://api.chess.com/pub/player/'+encodeURIComponent(clean)+'/games/archives');
      const months=(archiveData.archives||[]).filter(x=>/^https:\/\/api\.chess\.com\/pub\/player\/[a-z0-9_-]+\/games\/\d{4}\/\d{2}$/i.test(x)).reverse();
      if(!months.length){setProfile(player);setArchives([]);setStatus('Đã tìm thấy hồ sơ, nhưng Chess.com chưa cung cấp tháng có ván đấu lưu trữ.');return;}
      setProfile(player);setArchives(months);setSelectedArchive(months[0]);setStatus('Đã tìm thấy '+player.username+'. Đang tải tháng có ván đấu gần nhất…');
      await loadMonthFor(player.username,months[0],true);
    }catch(e){setError(e instanceof Error?e.message:'Không thể kết nối Chess.com.');setStatus('Không thể hoàn tất tra cứu.');}
    finally{setLoadingProfile(false);}
  };
  const loadMonthFor=async(playerName:string,url:string,calledFromSearch=false)=>{
    setLoadingGames(true);setError('');setGames([]);
    try{
      const data=await getChessComJson<{games:ArchiveGame[]}>(url);
      const rows=(data.games||[]).filter(g=>g.rules==='chess'&&typeof g.pgn==='string'&&g.pgn.trim().length>0);
      setGames(rows);setSelectedArchive(url);
      setStatus('Đã tải '+rows.length+' ván cờ tiêu chuẩn trong tháng '+archiveLabel(url)+'.');
    }catch(e){setError(e instanceof Error?e.message:'Không thể tải lịch sử tháng này.');setStatus(calledFromSearch?'Đã tìm thấy hồ sơ nhưng chưa tải được ván đấu.':'Không thể tải tháng đã chọn.');}
    finally{setLoadingGames(false);}
  };
  const chooseArchive=(url:string)=>{if(!profile||url===selectedArchive)return;void loadMonthFor(profile.username,url);};
  const downloadPgn=(game:ArchiveGame,index:number)=>{
    if(!game.pgn)return;
    const blob=new Blob([game.pgn],{type:'application/x-chess-pgn;charset=utf-8'});
    const objectUrl=URL.createObjectURL(blob);const anchor=document.createElement('a');anchor.href=objectUrl;
    anchor.download='chesscom-'+(profile?.username||'player')+'-'+new Date(game.end_time*1000).toISOString().slice(0,10)+'-'+index+'.pgn';
    anchor.click();URL.revokeObjectURL(objectUrl);
  };
  const fmtDate=(timestamp:number)=>new Date(timestamp*1000).toLocaleString('vi-VN',{dateStyle:'medium',timeStyle:'short'});
  const profileHref=profile?.url||'https://www.chess.com/';
  return <section className="chesscom-page">
    <div className="chesscom-hero"><div><div className="chesscom-kicker">CHESS.COM · PUBLIC GAME ARCHIVE</div><h2>CHESS.COM <em>IMPORTER</em></h2><p>Tìm một username công khai, duyệt lịch sử theo tháng, mở PGN trên bàn cờ Bách's Chess và phân tích lại bằng Stockfish cục bộ.</p><div className="chesscom-tags"><span>PUBLIC DATA ONLY</span><span>PGN IMPORT</span><span>LOCAL STOCKFISH</span></div></div><div className="chesscom-hero-icon">♞</div></div>
    <div className="chesscom-search-card">
      <label htmlFor="chesscom-username">CHESS.COM USERNAME</label>
      <div className="chesscom-search-row"><input id="chesscom-username" value={usernameInput} onChange={e=>setUsernameInput(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')void searchPlayer();}} placeholder="Ví dụ: hikaru" autoComplete="off" spellCheck={false}/><button onClick={()=>void searchPlayer()} disabled={loadingProfile||loadingGames}>{loadingProfile?'Đang tìm…':'⌕ Tìm tài khoản'}</button></div>
      <p>Không cần mật khẩu, cookie hay quyền đăng nhập. Chỉ tra cứu thông tin và ván đấu mà Chess.com công khai qua Published-Data API.</p>
      {error&&<div className="chesscom-error">{error}</div>}
    </div>
    {profile&&<div className="chesscom-profile-card">
      <div className="chesscom-profile-identity">{profile.avatar?<img src={profile.avatar} alt={'Ảnh đại diện '+profile.username}/>:<span className="chesscom-avatar-fallback">♟</span>}<div><small>CHESS.COM PLAYER</small><h3>{profile.name||profile.username} {profile.title&&<em>{profile.title}</em>}</h3><a href={profileHref} target="_blank" rel="noreferrer">@{profile.username} ↗</a><span>{profile.location||'Vị trí không công khai'}</span></div></div>
      <div className="chesscom-profile-stats"><div><small>FOLLOWERS</small><b>{profile.followers??'—'}</b></div><div><small>PLAYER ID</small><b>{profile.player_id??'—'}</b></div><div><small>THAM GIA</small><b>{profile.joined?new Date(profile.joined*1000).getFullYear():'—'}</b></div></div>
    </div>}
    {profile&&<div className="chesscom-archive-workspace">
      <div className="chesscom-archive-toolbar"><div><small>GAME ARCHIVES</small><h3>Lịch sử ván đấu</h3><span>{archives.length} tháng có dữ liệu công khai</span></div><label>CHỌN THÁNG<select value={selectedArchive} onChange={e=>chooseArchive(e.target.value)} disabled={loadingGames}>{archives.map(url=><option key={url} value={url}>{archiveLabel(url)}</option>)}</select></label></div>
      <div className="chesscom-filters"><label>THỂ LOẠI<select value={timeClass} onChange={e=>setTimeClass(e.target.value as TimeClass)}><option value="all">Tất cả</option><option value="bullet">Bullet</option><option value="blitz">Blitz</option><option value="rapid">Rapid</option><option value="daily">Daily</option></select></label><label className="chesscom-checkbox"><input type="checkbox" checked={ratedOnly} onChange={e=>setRatedOnly(e.target.checked)}/> Chỉ ván có Elo</label><span>{filteredGames.length} / {games.length} ván</span></div>
      {loadingGames?<div className="chesscom-loading"><span/> Đang tải dữ liệu từ Chess.com theo thứ tự tuần tự…</div>:filteredGames.length===0?<div className="chesscom-empty">Không có ván cờ tiêu chuẩn phù hợp trong tháng này. Hãy chọn tháng khác hoặc đổi bộ lọc.</div>:<div className="chesscom-game-list">{filteredGames.map((g,i)=>{
        const date=fmtDate(g.end_time),whiteWin=g.white.result==='win',blackWin=g.black.result==='win';
        const outcome=whiteWin?'1–0':blackWin?'0–1':'½–½';
        return <article className="chesscom-game-row" key={g.url+'-'+g.end_time}>
          <div className="chesscom-game-date"><b>{date}</b><span>{timeText[g.time_class||'']||g.time_class||'Cờ tiêu chuẩn'} · {g.rated?'Rated':'Casual'} · {g.time_control||'—'}</span></div>
          <div className="chesscom-game-players"><div><b>{g.white.username}</b><span>Trắng · {g.white.rating}</span></div><div><b>{g.black.username}</b><span>Đen · {g.black.rating}</span></div></div>
          <div className="chesscom-game-result"><b>{outcome}</b><span>{resultFor(g,username)}</span></div>
          <div className="chesscom-game-actions"><button onClick={()=>onImportGame(g.pgn!,g,profile)}>Xem & phân tích <span>↗</span></button><button className="chesscom-download" onClick={()=>downloadPgn(g,i)} title="Tải PGN">⇩</button><a href={g.url} target="_blank" rel="noreferrer">Chess.com ↗</a></div>
          {g.accuracies&&<small className="chesscom-accuracy">Accuracy do Chess.com công bố: Trắng {g.accuracies.white??'—'}% · Đen {g.accuracies.black??'—'}%</small>}
        </article>;
      })}</div>}
    </div>}
    <div className="chesscom-footer-note"><b>Nguồn & quyền dữ liệu</b><span>Đây là dữ liệu công khai do Chess.com cung cấp. API chỉ đọc; không truy cập game chat, conditional moves hoặc dữ liệu riêng tư. Các ván Chess960 và biến thể khác được lọc khỏi bộ phân tích cờ tiêu chuẩn.</span><a href="https://www.chess.com/news/view/published-data-api" target="_blank" rel="noreferrer">Chess.com Published-Data API documentation ↗</a></div>
  </section>;
}
