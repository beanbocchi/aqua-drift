# Aqua Drift

A Frutiger Aero brick-breaker: a fish in a glass bubble drifts through a glossy
2007 desktop, and you keep it alive with a Windows 7 scrollbar.

![Aqua Drift](docs/screenshot.png)

**Play:** https://aquadrift.hopto.org/ · https://beanbocchi.github.io/aqua-drift/

## How it plays

- The screen scrolls on its own. Bounce the bubble off the scrollbar thumb and
  smash glass for points.
- The bubble runs out of air. Catch falling O₂ bubbles with the scrollbar.
- Each of the 5 zones ends with an error-dialog boss. Hit its buttons, and click
  just as an orb lands to parry it back.
- Every fish has its own trade-off and an ability (Space).

## Controls

| Action | Keyboard / mouse | Touch |
| --- | --- | --- |
| Move the scrollbar | Mouse, A D or ← → | Hold left / right |
| Fish ability | Space, Shift or right click | Fish button |
| Launch, parry | Click (W, ↑, Enter) | Tap |
| Pause | P or Esc | Pause |

Game controllers work too.

## Multiplayer

**Play** drops you into a shared open sea. **Multiplayer** opens Aqua
Messenger: quick match or a private room with a 5-letter code, then vote a
mode and press Ready.

- **Battle Royale**: same course, troll each other, last fish swimming wins.
- **Fish vs Windows**: some players are Windows and drop pop-ups on the fish.
- **Co-op**: clear all 5 zones together.

The [Colyseus](https://colyseus.io) server in `server/` runs every player's
world with the same simulation as the browser, so it is the referee.

## Run it

```sh
npm install && npm run dev         # game at http://localhost:5173
cd server && npm install && npm start  # multiplayer on :6767
docker compose up -d --build       # both, served on :6767
```

`npm run build` writes a self-contained `dist/` that also opens from
`file://`. Add `?debug` to expose `window.__aqua`, or `?server=<url>` to pick a
server.

## Credits

Images are royalty-free (CC0 or public domain); see [CREDITS.md](CREDITS.md).

Special thanks to **Đậu Văn Đăng Khoa** for supporting me with his toilet.
