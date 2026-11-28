# Aqua Drift

A Frutiger Aero endless brick-breaker that also trolls you. A photoreal fish
rides inside a glass bubble through a glossy 2007 desktop dream (lagoons,
a flooded "beautiful Frutiger Aero household", Bliss-style hills, an aurora
wallpaper, and orbit). Keep it alive on a Windows 7 scrollbar thumb, smash
glass, and drift as far as you can while a glossy blue buddy captions it all.

![Aqua Drift](docs/screenshot.png)

**Play in the browser:** https://downgear.github.io/aqua-drift/

**Download:** see [Releases](https://github.com/downgear/aqua-drift/releases).
Unzip it and open `index.html`; no install or server is needed.

## How it plays

- **The screen scrolls on its own.** The current pushes the run forward and
  gets faster in every zone. The screen is the play box: its left edge is the
  current and bounces the bubble forward, and its right edge is a wall.
- **The scrollbar thumb is the paddle.** Where the bubble lands on it sets the
  rebound angle. If the bubble falls past it, Windows "stops working" and the
  run restarts.
- **Pillars are glass.** Every bounce leaves a spider-web crack, and the fifth
  hit shatters that part of the pillar for 250 points. A pillar that pins the
  bubble against the current shatters at once, so it can never crush you.
- **Bubble air drains**, faster every zone. At 0% the bubble suffocates.
  You refill it with the scrollbar: air bubbles (O₂) fall slowly from the top
  of the screen, from shattered pillars and from some broken bricks, and only
  the scrollbar can catch them. They drop more often while you are low.
  Pearls, butterflies and broken glass top it up a little as a bonus.
- **Combos** decay after 3 seconds without breaking something (less in later
  zones). Break 4 bricks
  before you touch the scrollbar again for a trick shot.

## Play: the open sea

Play drops you into a shared open sea with everyone else who pressed Play
(up to 12 per sea). There is no lobby: your fish is dropped into the water and
sinks until the scrollbar catches it, and that first catch is your launch.
Everyone in a sea swims the same course, each from 0 m, so you see other fish
nearby and a chip at the screen edge for anyone ahead of or behind you.

A crash leaves you in the world instead of opening a dialog: A/D or drag to
look around the course, Tab to watch someone, Space to swim again, or R to
restart from the last zone whose boss you beat. Without a server (the GitHub
Pages build, `file://`, or a server that is down) Play falls back to the same
game on your own.

## Fish

Pick a fish on the menu (or in the multiplayer lobby). Each one has a small
trade-off and an ability on E, Shift, right click or the ability button. The
numbers were tuned with headless runs of a human-like bot (`node
test/balance.mjs`) until every fish scored within the measurement noise of the
others, so the choice is about play style:

| Fish | Role | Trade-off | Ability |
| --- | --- | --- | --- |
| Electra | All-rounder | None | Bubble Brake (13 s): the fish nearly stops for a second |
| Puffer | Tank | Slower bubble, breathes 3% faster | Puff (14 s): shatters every pane around the bubble |
| Swordfish | Striker | Double damage to glass and bosses, small fast bubble | Dash (8 s): charges ahead, piercing glass |
| Cherub | Breather | Air bubbles give 35% more, −14% score | Halo (32 s): a 4 second floor shield |
| Goldie | Lucky | More capsules and half the scams turn good | Wish (17 s): turns every capsule good and pulls it over the scrollbar |

## Controls

| Action | Input |
| --- | --- |
| Aim and launch | Mouse (or A / D) to aim, then click, Space, W, ↑ or Enter (Launch button on touch) |
| Move the scrollbar thumb | A / D or ← → (drag on touch) |
| Fish ability | E, Shift, right click, or the ability button |
| Pause | P, Esc, or the Pause button |
| Sound | M or the Sound button |

## Zones

Every 400 m moves the run into a new zone: Aqua Lagoon, the
Frutiger Aero Household, Blissful Hills, Aurora Desktop, and Glossy Orbit. The
course gets tighter as you go, and each zone has its own physics:

| Zone | Physics |
| --- | --- |
| Aqua Lagoon | Calm water |
| Household | The drain pulls the bubble down |
| Blissful Hills | Gusts push the bubble and the scrollbar |
| Aurora Desktop | The aurora swirls the bubble's path |
| Glossy Orbit | No friction: the scrollbar slides |

At the end of each zone the scroll stops and an error dialog boss drops in.
Bounce the bubble into its buttons from below (aim with where it lands on the
scrollbar): every button hurts it, and the glowing one is a triple-damage
critical. The dialog also leaks air bubbles; each one you catch with the
scrollbar pings it for 1 damage, so you can always finish a boss even when the
bubble refuses to hit the buttons. Air drains slower during the fight. Dodge
the error orbs: they freeze the scrollbar.

## Capsules and trolls

Capsules drop from broken glass. Good ones: Fish.exe ×3, Downloaded RAM (wider
thumb), Aero Peek (slow motion), System Restore (a floor shield), Pearl Magnet,
Hyper Gloss (pierce), and Aero Shake. Bad ones: a "FREE mp3 Player!!" scam that
shrinks you and a Fish Toolbar that lowers the ceiling.

Random events also happen: MSN nudges, jumping dolphins, a "(Not Responding)"
scrollbar, floods, and pop-up windows you can close with their red X for bonus
points. Golden toilets warp you ahead. There are 21 achievements.

The 2007 internet also leaks in from the second zone on:

- **Download pages** with four DOWNLOAD buttons. Only the small plain one is
  real (+500, a good capsule and air); every flashy one opens an ad, and three
  wrong buttons get you a 404.
- **"Your PC has (3) issues!"** scanners. The huge SCAN NOW button installs
  adware (a toolbar and more pop-ups). Hit the tiny X instead.
- **Punch the monkey** banners slide across the screen; hit the monkey's head
  for +300 and some air.
- A **free_song.mp3** capsule might be a real song or might be malware, and an
  **adware** event floods the screen with pop-ups.
- Some crashes end on a blue screen first.

## Scoring

- Glass brick: 50 per hit point. Every 3 combo breaks raise the multiplier, up
  to ×8.
- Pop-up window: 150, or 300 if you hit its X button.
- Dolphin or fish assist: 75.
- Golden pearl: 25. Rare butterfly: 250. Gate: 100.

## Sound

The menu and the first zone play Aquatic Ambience, and each later zone has its own track from a Frutiger Aero mix (cut and preloaded from
`assets/music/`), crossfading as you swim into the next zone. Sound effects are
synthesised live with the Web Audio API (glass FM bells, water bloops, splashes).
**My music** on the menu plays any audio or video file from your computer
instead. The file stays local and is never uploaded.

## Multiplayer

**Multiplayer** on the menu opens Aqua Messenger. Pick a display name, a
picture and a mode, then use Quick match, create a private room and share its
5-letter code or invite link, or join with a code (the first letter of a code
says its mode: D, R or C). Chat, nudge, and press Ready. Quick Battle Royale
rooms also start on their own 20 seconds after a second player arrives.

- **1v1**: both players race the same course (same seed) with the other fish
  swimming beside you as a ghost. The first bubble to crash or run out of air
  loses.
- **Battle Royale** (2–16): everyone races the same course and trolls each
  other. Press **T** to choose who your trolls hit: a random player, the
  leader, whoever trolled you last (revenge), or the one lowest on air. If a
  player crashes within 15 seconds of your troll, you get the KO and 2 extra
  charges. Every 45 seconds a "bandwidth upgrade" makes everyone scroll 12%
  faster. The last fish swimming wins; the rest are ranked by when they went
  out. A player who is out becomes a **virus**: the camera follows a
  survivor (**T** switches who), virus energy fills every 2.5 seconds, and
  keys 1–4 drop a Pop-up ad (1), a Fake capsule to dodge (2), Not Responding
  (3) or a Flood (4) on them. Each survivor takes at most one virus hit every
  4 seconds, and a virus that finishes someone off gets the KO.
- **Co-op** (1–8): the team shares one camera and fights the zone bosses
  together. A boss has more HP for every player, any player's hit counts, and
  the glowing button is still a triple-damage critical. The team starts with 2
  restores: a crashed player comes back after 6 seconds while restores last,
  and closing a boss's dialog revives everyone and adds one more. The run ends
  when nobody is left swimming, and a retry starts from the last cleared zone
  instead of from scratch. Clearing all 5 zones wins.

Your score earns troll charges (one per 400 points, up to 5) to spend on keys
1–5 in 1v1 and Battle Royale. A player more than 40 m behind the leader also
gets a charge every 8 seconds, and nobody can get the same troll twice within
8 seconds (a blocked troll costs nothing):

| Key | Troll | Cost | Effect on your target |
| --- | --- | --- | --- |
| 1 | Nudge | 1 | Shakes their screen and shoves their scrollbar |
| 2 | Wink | 1 | A giant winking smiley covers their screen |
| 3 | Send file | 3 | A file transfer pops up in their way; accepting reverses their controls |
| 4 | Busy | 2 | Their scrollbar stops responding |
| 5 | mp3 Player | 3 | Their scrollbar shrinks |

The server is [Colyseus](https://colyseus.io) 0.18 (`server/`) and it is
authoritative over the game itself. Every player's world (fish, scrollbar,
course, air, score, deaths) runs on the server with the same simulation code
the browser uses (`src/sim/server.js`, bundled to `server/sim/sim.mjs`). The
browser only sends its inputs, 60 ticks a second in small batches, and predicts
its own world from them so there is no input lag. Trolls, viruses, storms,
boss kills and restores are scheduled on a future tick and land on the same
tick on both sides. Every half second the server sends a summary of the world;
if the browser disagrees, it takes the server's world and replays its own
inputs from there. A dropped player has 20 seconds to reconnect before the
round is forfeited.

Other players are drawn from a buffer of their recent positions, a few ticks
in the past, so they move smoothly even when packets arrive in bursts. When a
player's tab goes to the background, the server keeps walking their world
forward at a steady pace and everyone else sees them drift smoothly instead
of teleporting.

Online the world is always 1280 units wide, so every screen sees the same
course; wider screens show the backdrop at the sides.

### Hosting

```sh
docker compose up -d --build
```

This builds the game and serves it together with the multiplayer server on
port 6767 (http://localhost:6767). The GitHub Pages build is https and cannot
open a plain `ws://` connection, so its Multiplayer button links to the
self-hosted server (`PUBLIC_SERVER` in `shared/duel.js`).

For development, run the server with `npm start` in `server/` (port 6767) and
the game with `npm run dev`; the dev page connects to `localhost:6767`. Add
`?server=<url>` to point the game at any other server.

## Develop

```sh
npm install
npm run dev      # esbuild dev server at http://localhost:5173 (PORT to change)
npm run build    # writes a self-contained build to dist/
```

The source is ES modules in `src/` (game loop, physics, level, events, styles
in `src/styles/`). Rendering in `src/render/` uses PixiJS (WebGL): static art
is drawn once with Canvas 2D into textures and the GPU only composites sprites
each frame. The build bundles and minifies everything
into a single `dist/index.html` that also works from `file://`, and copies
`assets/` alongside it. Add `?debug` to the URL to expose `window.__aqua`.

## Credits

All images are royalty-free (CC0 or public domain). See [CREDITS.md](CREDITS.md).

Special thanks to **Đậu Văn Đăng Khoa** for supporting me with his toilet.
