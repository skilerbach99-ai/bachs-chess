export type ChessSession = {
  access_token: string;
  refresh_token: string;
  expires_at?: number;
  user: { id: string; email?: string; user_metadata?: { display_name?: string } };
};

export type ChessProfile = {
  id: string;
  display_name: string;
  rating: number;
  games_played: number;
  wins: number;
  draws: number;
  losses: number;
  balance: number;
  hint_credits: number;
  time_boosts: number;
  created_at?: string;
  updated_at?: string;
  is_banned?: boolean;
  ban_reason?: string | null;
  banned_at?: string | null;
};

export type RatedGameResult = {
  result: 0 | 0.5 | 1;
  botElo: number;
  pgn: string;
  accuracy?: number | null;
};

export type CoachMove = { mover:'white'|'black'; mark:string; loss:number; san:string; best?:string };
export type CoachGameRecord = { id:string; playedAt:string; botElo:number; playerSide:'white'|'black'; result:'win'|'draw'|'loss'|'unknown'; pgn:string; moves:CoachMove[] };

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '';
const SESSION_KEY = 'bachs-chess-auth-session-v1';
const GUEST_RATING_KEY = 'bachs-chess-guest-rating-v1';
const GUEST_GAMES_KEY = 'bachs-chess-guest-games-v1';

export const accountConfigured = Boolean(SUPABASE_URL && KEY);
export const getStoredSession = (): ChessSession | null => {
  try { const raw = localStorage.getItem(SESSION_KEY); return raw ? JSON.parse(raw) as ChessSession : null; }
  catch { return null; }
};
const saveSession = (session: ChessSession | null) => {
  if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  else localStorage.removeItem(SESSION_KEY);
};
const headers = (token?: string) => ({ apikey: KEY, Authorization: `Bearer ${token || KEY}`, 'Content-Type': 'application/json' });

async function request(path: string, init: RequestInit = {}, token?: string) {
  if (!accountConfigured) throw new Error('Tài khoản trực tuyến chưa được cấu hình. Cần kết nối Supabase trước khi đăng ký.');
  const requestHeaders = new Headers(headers(token));
  new Headers(init.headers).forEach((value, key) => requestHeaders.set(key, value));
  const response = await fetch(`${SUPABASE_URL}${path}`, { ...init, headers: requestHeaders });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.msg || body.message || body.error_description || body.error || `Yêu cầu thất bại (${response.status})`);
  return body;
}


export async function consumeAuthCallback(): Promise<ChessSession | null> {
  if (typeof window === 'undefined' || !window.location.hash) return null;
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const errorCode = params.get('error_code');
  const errorDescription = params.get('error_description') || params.get('error');
  if (errorCode || errorDescription) {
    window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
    if (errorCode === 'otp_expired') throw new Error('Liên kết xác nhận email đã hết hạn hoặc đã được sử dụng. Hãy gửi lại email xác nhận để nhận liên kết mới.');
    throw new Error(errorDescription || 'Không thể xác nhận email. Vui lòng thử gửi lại liên kết.');
  }
  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  if (!accessToken || !refreshToken) return null;
  const user = await request('/auth/v1/user', { method: 'GET' }, accessToken);
  const session: ChessSession = { access_token: accessToken, refresh_token: refreshToken, expires_at: Math.floor(Date.now() / 1000) + Number(params.get('expires_in') || 3600), user };
  saveSession(session);
  window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
  return session;
}
export async function signUpAccount(email: string, password: string, displayName: string) {
  const redirectTo = new URL(import.meta.env.BASE_URL || '/', window.location.origin).toString();
  const data = await request('/auth/v1/signup?redirect_to=' + encodeURIComponent(redirectTo), { method: 'POST', body: JSON.stringify({ email, password, data: { display_name: displayName } }) });
  if (data.access_token) {
    const session: ChessSession = { ...data, expires_at: Math.floor(Date.now() / 1000) + (data.expires_in || 3600) };
    saveSession(session); return { session, confirmationRequired: false };
  }
  return { session: null, confirmationRequired: true };
}

export async function resendSignupConfirmation(email: string) {
  const redirectTo = new URL(import.meta.env.BASE_URL || '/', window.location.origin).toString();
  await request('/auth/v1/resend?redirect_to=' + encodeURIComponent(redirectTo), {
    method: 'POST',
    body: JSON.stringify({ type: 'signup', email: email.trim() })
  });
}

export async function signInAccount(email: string, password: string) {
  const data = await request('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email, password }) });
  const session: ChessSession = { ...data, expires_at: Math.floor(Date.now() / 1000) + (data.expires_in || 3600) };
  saveSession(session); return session;
}

export async function refreshAccountSession(session: ChessSession): Promise<ChessSession> {
  if (session.expires_at && session.expires_at > Math.floor(Date.now() / 1000) + 90) return session;
  const data = await request('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: session.refresh_token }) });
  const next: ChessSession = { ...data, expires_at: Math.floor(Date.now() / 1000) + (data.expires_in || 3600) };
  saveSession(next); return next;
}

export async function signOutAccount(session: ChessSession | null) {
  try { if (session && accountConfigured) await request('/auth/v1/logout', { method: 'POST' }, session.access_token); }
  finally { saveSession(null); }
}

export async function fetchChessProfile(session: ChessSession): Promise<ChessProfile> {
  const rows = await request(`/rest/v1/profiles?id=eq.${encodeURIComponent(session.user.id)}&select=*`, {}, session.access_token);
  if (!rows?.[0]) throw new Error('Chưa tìm thấy hồ sơ người chơi. Hãy chạy tệp SQL thiết lập cơ sở dữ liệu.');
  return rows[0] as ChessProfile;
}


export type AdminUser = {
  user_id:string;
  email:string|null;
  display_name:string;
  rating:number;
  games_played:number;
  wins:number;
  draws:number;
  losses:number;
  balance:number;
  hint_credits:number;
  time_boosts:number;
  created_at:string|null;
  last_sign_in_at:string|null;
  email_confirmed_at:string|null;
  is_banned:boolean;
  ban_reason:string|null;
  banned_at:string|null;
};
export type AdminWalletAuditEntry = { id:number; user_id:string; user_email:string|null; display_name:string; actor_id:string|null; actor_email:string|null; action:string; item:string|null; amount:number; balance_after:number; reason:string|null; created_at:string; };
export type WalletItem = 'hint' | 'time_boost';
export type WalletResult = { balance:number; hint_credits:number; time_boosts:number; already_processed?:boolean; reward?:number; };
export type AdminAuditEntry = {
  id:number;
  admin_email:string|null;
  target_email:string|null;
  action:'elo_adjustment'|'ban'|'unban';
  elo_delta:number|null;
  old_rating:number|null;
  new_rating:number|null;
  reason:string;
  created_at:string;
};
async function adminRpc<T>(session:ChessSession,name:string,body:Record<string,unknown>={}):Promise<T>{
  return await request('/rest/v1/rpc/'+name,{method:'POST',body:JSON.stringify(body)},session.access_token) as T;
}
export async function checkChessAdmin(session:ChessSession):Promise<boolean>{
  const value=await adminRpc<boolean>(session,'admin_is_current_user');
  return value===true;
}
export async function fetchAdminUsers(session:ChessSession):Promise<AdminUser[]>{
  return await adminRpc<AdminUser[]>(session,'admin_list_users');
}
export async function fetchAdminAudit(session:ChessSession,limit=50):Promise<AdminAuditEntry[]>{
  return await adminRpc<AdminAuditEntry[]>(session,'admin_list_audit',{p_limit:limit});
}
export async function fetchAdminWalletAudit(session:ChessSession,limit=100):Promise<AdminWalletAuditEntry[]>{
  return await adminRpc<AdminWalletAuditEntry[]>(session,'admin_list_wallet_transactions',{p_limit:limit});
}
export async function purchaseWalletItem(session:ChessSession,item:WalletItem):Promise<WalletResult>{
  return await adminRpc<WalletResult>(session,'wallet_purchase',{p_item:item,p_request_id:crypto.randomUUID()});
}
export async function consumeWalletItem(session:ChessSession,item:WalletItem):Promise<WalletResult>{
  return await adminRpc<WalletResult>(session,'wallet_consume_item',{p_item:item,p_request_id:crypto.randomUUID()});
}
export async function adminAdjustWallet(session:ChessSession,userId:string,delta:number,reason:string){
  return await adminRpc<{old_balance:number;new_balance:number;balance_change:number;already_processed?:boolean}>(session,'admin_adjust_wallet',{
    p_target_user_id:userId,p_delta:delta,p_reason:reason,p_request_id:crypto.randomUUID()
  });
}
export async function adminAdjustElo(session:ChessSession,userId:string,delta:number,reason:string){
  return await adminRpc<{user_id:string;old_rating:number;new_rating:number;rating_change:number;reason:string}>(
    session,'admin_adjust_user_elo',{p_target_user_id:userId,p_delta:delta,p_reason:reason}
  );
}
export async function adminSetBan(session:ChessSession,userId:string,banned:boolean,reason:string){
  return await adminRpc<{user_id:string;was_banned:boolean;is_banned:boolean;reason:string}>(
    session,'admin_set_user_ban',{p_target_user_id:userId,p_banned:banned,p_reason:reason}
  );
}
export async function submitRatedGame(session: ChessSession, game: RatedGameResult, matchId:string) {
  const result = await request('/rest/v1/rpc/record_chess_match', {
    method: 'POST',
    body: JSON.stringify({ p_result: game.result, p_bot_elo: game.botElo, p_pgn: game.pgn, p_match_id:matchId, p_accuracy: game.accuracy ?? null, p_engine_version: 'Stockfish 19 Lite' })
  }, session.access_token);
  return result as { old_rating: number; new_rating: number; rating_change: number; games_played: number; result: number; balance:number; hint_credits:number; time_boosts:number; reward?:number; already_recorded?:boolean };
}

type CoachGameRow = {
  client_record_id:string;
  played_at:string;
  bot_elo:number;
  player_side:'white'|'black';
  result:'win'|'draw'|'loss'|'unknown';
  pgn:string;
  moves:CoachMove[];
};

function coachRecordFromRow(row:CoachGameRow):CoachGameRecord {
  return { id:row.client_record_id, playedAt:row.played_at, botElo:row.bot_elo, playerSide:row.player_side, result:row.result, pgn:row.pgn, moves:Array.isArray(row.moves)?row.moves:[] };
}

export async function fetchCoachGameRecords(session:ChessSession):Promise<CoachGameRecord[]> {
  const valid=await refreshAccountSession(session);
  const rows=await request(`/rest/v1/chess_coach_records?user_id=eq.${encodeURIComponent(valid.user.id)}&select=client_record_id,played_at,bot_elo,player_side,result,pgn,moves&order=played_at.desc&limit=60`,{},valid.access_token);
  return Array.isArray(rows)?(rows as CoachGameRow[]).map(coachRecordFromRow):[];
}

export async function submitCoachGameRecord(session:ChessSession,record:CoachGameRecord):Promise<void> {
  const valid=await refreshAccountSession(session);
  await request('/rest/v1/chess_coach_records?on_conflict=user_id,client_record_id',{
    method:'POST',
    headers:{Prefer:'resolution=merge-duplicates,return=minimal'},
    body:JSON.stringify({
      user_id:valid.user.id,
      client_record_id:record.id,
      played_at:record.playedAt,
      bot_elo:record.botElo,
      player_side:record.playerSide,
      result:record.result,
      pgn:record.pgn,
      moves:record.moves
    })
  },valid.access_token);
}

export function getGuestRating() {
  const value = Number(localStorage.getItem(GUEST_RATING_KEY) || 1200);
  return Number.isFinite(value) ? value : 1200;
}
export function recordGuestGame(game: RatedGameResult) {
  const oldRating = getGuestRating();
  const games = Number(localStorage.getItem(GUEST_GAMES_KEY) || 0);
  const k = games < 20 ? 40 : games < 50 ? 32 : 24;
  const expected = 1 / (1 + Math.pow(10, (game.botElo - oldRating) / 400));
  const nextRating = Math.max(100, Math.round(oldRating + k * (game.result - expected)));
  localStorage.setItem(GUEST_RATING_KEY, String(nextRating));
  localStorage.setItem(GUEST_GAMES_KEY, String(games + 1));
  return { old_rating: oldRating, new_rating: nextRating, rating_change: nextRating - oldRating, games_played: games + 1, result: game.result };
}
