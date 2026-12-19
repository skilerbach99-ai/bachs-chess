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
