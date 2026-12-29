# Bách's Chess

Premium chess experience — from Chess Master.

**Made by Phạm Gia Bách**

## Local development

```bash
npm ci
npm run dev
```

## Production build

```bash
npm run build
```

## GitHub Pages

This repository is configured for the project site:

`https://skilerbach99-ai.github.io/bachs-chess/`

The Vite base path and Stockfish Web Worker asset URL are configured for `/bachs-chess/`. A GitHub Actions workflow builds and deploys `dist` whenever changes are pushed to `main`.

In the repository settings, select **Pages → Build and deployment → Source → GitHub Actions**.


## Training modules

- **Tactical Lab** uses the Lichess puzzle API for themed/difficulty-filtered puzzles and the public Daily Puzzle endpoint as a separate fallback. The board replays and validates every UCI solution move before displaying it. The Lichess puzzle database is published under CC0: https://database.lichess.org/#puzzles
- **Endgame Training** includes ten interactive endgame topics. Stockfish analysis runs through the application's Web Worker. For positions with up to seven pieces, the page can query Lichess Syzygy Tablebase for an exact WDL/DTZ result when available.
- **AI Chess Coach** aggregates games that have completed Stockfish analysis and waits for at least five analyzed games and twenty player moves before showing pattern-based suggestions. Guest history stays in browser storage; signed-in players can sync account-private coach history across devices through Supabase. Existing device-only history is not uploaded automatically.
- **Compare My Move vs Best Move** displays the position after the played move beside the position after Stockfish's best move.
- **Engine efficiency** includes a bounded 250-position cache, a serialized search queue, progress display, and a stop-analysis control.
- **Game continuity** autosaves the current game in browser storage and exposes a resume action from the setup screen. Bullet, Blitz, Rapid, Classical time presets and a full-screen board control are available.

## External service requirements and limits

- The Lichess themed random-puzzle endpoint may enforce its documented API access requirements. If a theme query is rejected, the app reports the returned error; the independent public Daily Puzzle remains available.
- Syzygy tablebase results are available only within the tablebase coverage (up to seven pieces for standard chess) and while the Lichess tablebase service is reachable.
- No online human-vs-human invitation/room system is configured in this repository. That requires a real-time multiplayer service and server-side game-room coordination; the UI does not fake matchmaking.
- Cloud Coach history requires the `chess_coach_records` migration in `supabase/migrations` to be applied to Supabase before deploying the matching frontend. Coach summaries are stored per authenticated user under row-level security.

