import { useCallback, useEffect, useState } from 'react';
import { accountConfigured, checkChessAdmin, consumeAuthCallback, fetchChessProfile, getGuestRating, getStoredSession, recordGuestGame, refreshAccountSession, signInAccount, signOutAccount, signUpAccount, resendSignupConfirmation, submitRatedGame, purchaseWalletItem, consumeWalletItem, type ChessProfile, type ChessSession, type RatedGameResult, type WalletItem } from './account';

export function useChessAccount() {
  const [session, setSession] = useState<ChessSession | null>(() => getStoredSession());
  const [profile, setProfile] = useState<ChessProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [guestRating, setGuestRating] = useState(getGuestRating);
  const [accountOpen, setAccountOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [walletBusy, setWalletBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const reloadProfile = useCallback(async (active: ChessSession) => {
    const valid = await refreshAccountSession(active);
    setSession(valid);
    const [next, admin] = await Promise.all([fetchChessProfile(valid), checkChessAdmin(valid)]);
    setProfile(next);
    setIsAdmin(admin);
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const callbackSession = await consumeAuthCallback();
        const activeSession = callbackSession || session;
        if (!activeSession || !accountConfigured) return;
        const valid = await refreshAccountSession(activeSession);
        const [nextProfile, admin] = await Promise.all([fetchChessProfile(valid), checkChessAdmin(valid)]);
        if (alive) {
          setSession(valid); setProfile(nextProfile); setIsAdmin(admin);
          if (callbackSession) { setNotice('Email đã được xác nhận thành công. Bạn đã đăng nhập vào Bách\'s Chess.'); setAccountOpen(true); }
        }
      } catch (error) {
        if (alive) {
          setSession(null); setProfile(null); setIsAdmin(false);
          if (error instanceof Error) { setNotice(error.message); setAccountOpen(true); }
        }
      }
    })();
    return () => { alive = false; };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    setBusy(true); setNotice('');
    try { const next = await signInAccount(email, password); setSession(next); await reloadProfile(next); setNotice('Đăng nhập thành công. Hồ sơ và Elo đã được đồng bộ.'); }
    catch (e) { setNotice(e instanceof Error ? e.message : 'Không thể đăng nhập.'); throw e; }
    finally { setBusy(false); }
  }, [reloadProfile]);

  const signUp = useCallback(async (email: string, password: string, name: string) => {
    setBusy(true); setNotice('');
    try {
      const response = await signUpAccount(email, password, name);
      if (response.session) { setSession(response.session); await reloadProfile(response.session); setNotice('Tạo tài khoản thành công!'); }
      else setNotice('Tài khoản đã được tạo. Hãy mở email để xác nhận, sau đó đăng nhập.');
      return response;
    } catch (e) { setNotice(e instanceof Error ? e.message : 'Không thể tạo tài khoản.'); throw e; }
    finally { setBusy(false); }
  }, [reloadProfile]);

  const resendConfirmation = useCallback(async (email: string) => {
    setBusy(true); setNotice('');
    try {
      await resendSignupConfirmation(email);
      setNotice('Đã gửi lại email xác nhận. Hãy kiểm tra hộp thư đến và thư rác.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Không thể gửi lại email xác nhận.');
      throw error;
    } finally { setBusy(false); }
  }, []);

  const signOut = useCallback(async () => {
    setBusy(true);
    try { await signOutAccount(session); setSession(null); setProfile(null); setIsAdmin(false); setNotice('Đã đăng xuất.'); }
    finally { setBusy(false); }
  }, [session]);

  const purchaseItem = useCallback(async (item:WalletItem) => {
    if(!session) throw new Error('Bạn cần đăng nhập để sử dụng Shop.');
    setWalletBusy(true);
    try { const valid=await refreshAccountSession(session); setSession(valid); await purchaseWalletItem(valid,item); const next=await fetchChessProfile(valid); setProfile(next); return next; }
    finally { setWalletBusy(false); }
  },[session]);

  const consumeItem = useCallback(async (item:WalletItem) => {
    if(!session) throw new Error('Bạn cần đăng nhập để sử dụng vật phẩm.');
    setWalletBusy(true);
    try { const valid=await refreshAccountSession(session); setSession(valid); const result=await consumeWalletItem(valid,item); const next=await fetchChessProfile(valid); setProfile(next); return {profile:next,result}; }
    finally { setWalletBusy(false); }
  },[session]);

  const recordGame = useCallback(async (game: RatedGameResult, matchId:string) => {
    if (session && accountConfigured) {
      const valid = await refreshAccountSession(session); setSession(valid);
      const ratingResult = await submitRatedGame(valid, game, matchId);
      try { const nextProfile = await fetchChessProfile(valid); setProfile(nextProfile); } catch { /* The Elo RPC is already committed; keep its result visible even if profile refresh is temporarily unavailable. */ }
      return ratingResult;
    }
    const result = recordGuestGame(game); setGuestRating(result.new_rating); return result;
  }, [session]);

  const rating = profile?.rating ?? guestRating;
  const gamesPlayed = profile?.games_played ?? Number(localStorage.getItem('bachs-chess-guest-games-v1') || 0);
  return { session, profile, isAdmin, rating, gamesPlayed, accountOpen, setAccountOpen, busy, walletBusy, notice, setNotice, signIn, signUp, resendConfirmation, signOut, recordGame, purchaseItem, consumeItem, configured: accountConfigured };
}
