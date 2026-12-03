# Sozla

Working folder name: `montaj/` (Uzbek for "video editing").

AI video montage for Uzbek speakers: upload a video, approve the transcript, get a cut reels with captions. Telegram bot + Mini App + web.

- `replica/`: research map, architecture, design system, build log, backend notes (start with `replica/backend.md`)
- `server/`: API, Telegram bot, job worker (Node 22, Postgres, pg-boss, FFmpeg)
- `web/`: web app and Telegram Mini App (React, Vite, Tailwind)

Quick start: see "Run it locally" in `replica/backend.md`. Demo without a server: `cd web && VITE_FAKE_API=1 npm run dev`.
