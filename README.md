# Live Collaborative Whiteboard

A real-time collaborative whiteboard built with **Socket.IO**, **Express**, and a plain HTML5 canvas — no frontend framework required. Multiple people can draw on the same board at the same time and see each other's strokes and cursors live.

## Features
- Real-time drawing sync across all connected clients (Socket.IO)
- Pen + eraser tools, adjustable brush size, color palette + custom color picker
- Live cursors showing where other users are drawing, labeled with a random name
- Shareable room links (`?room=xyz`) so different groups can have separate boards
- Board state persists for late joiners (replayed from server memory)
- "Clear board" synced to everyone in the room
- Responsive canvas that redraws cleanly on resize

## Project structure
```
live-whiteboard/
├── server.js          # Express + Socket.IO server (drawing/cursor/room logic)
├── package.json
└── public/
    ├── index.html      # App shell
    ├── style.css        # UI styling
    └── client.js         # Canvas drawing + Socket.IO client logic
```

## Run it locally

```bash
npm install
npm start
```

Then open **http://localhost:3000** in your browser.

## Test multi-user drawing (for your screen recording)

1. Run the server locally (or use your deployed URL).
2. Open the app in **two separate browser windows** (or two devices on the same network).
3. Both will land in the same default room (`?room=main`) unless you change the URL.
4. Draw in one window — the stroke appears live in the other, along with a labeled cursor.
5. Use **"Copy invite link"** in the top bar to grab a room-specific URL to share with a second person/tab.

This is exactly what to capture for the "two users drawing together" requirement — record your screen with both windows visible side by side.

## Deploy it (for the "deployed link" requirement)

This is a standard Node.js + Socket.IO app, so any Node host works. Two free, simple options:

### Option A — Render.com
1. Push this project to a GitHub repo.
2. On [render.com](https://render.com), click **New → Web Service**, connect your repo.
3. Build command: `npm install`  ·  Start command: `npm start`
4. Deploy — Render gives you a public URL like `https://your-app.onrender.com`.

### Option B — Railway.app
1. Push this project to GitHub.
2. On [railway.app](https://railway.app), click **New Project → Deploy from GitHub repo**.
3. Railway auto-detects Node and runs `npm start`. It assigns a public domain automatically.

> Note: Socket.IO needs a host that supports persistent WebSocket connections and a long-running process (Render/Railway/Fly.io work; static hosts like GitHub Pages or Vercel's default serverless functions do not, since there's no server process to hold connections open).

## How the sync works (brief technical notes)
- Drawing points are sent as small line-segment events (`x0,y0,x1,y1,color,size,tool`), normalized to 0–1 canvas coordinates so the board looks correct at any window size.
- The server keeps an in-memory array of strokes per room and replays it to anyone who joins later, so latecomers see the existing board.
- Cursor positions are throttled client-side (~20 updates/sec) before being broadcast, to keep bandwidth low.
- Rooms are just a `?room=` query string mapped to a `Map` on the server — no database needed for this scope.

## Possible next steps
- Persist board state to a database (e.g. Redis or Postgres) so it survives server restarts.
- Add shapes (rectangle, circle, text) and undo/redo.
- Add authentication so usernames are real accounts instead of randomly generated.
