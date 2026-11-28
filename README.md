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
- **Swim.** Click (or press Space) to make the fish swim toward the cursor.
  Each stroke turns it part of the way and gives it a short burst of speed,
  with a short cooldown between strokes. This keeps the bubble steerable at all
  times, and you never have to wait for a bounce.
- **The scrollbar thumb is the paddle.** Where the bubble lands on it sets the
  rebound angle. If the bubble falls past it, Windows "stops working" and the
  run restarts.
- **Pillars are glass.** Every bounce leaves a spider-web crack, and the fifth
  hit shatters that part of the pillar for 250 points. A pillar that pins the
  bubble against the current shatters at once, so it can never crush you.
- **Bubble air drains.** Pearls, butterflies, gates and broken glass refill
  it, and the drain gets faster every zone. At 0% the bubble suffocates.
- **Combos** decay after 3 seconds without breaking something (less in later
  zones). Break 4 bricks
  before you touch the scrollbar again for a trick shot.

## Controls

| Action | Input |
| --- | --- |
| Aim and launch | Mouse (or A / D) to aim, then click, Space, W, ↑ or Enter |
| Swim toward the cursor | Click, Space, W, ↑ or Enter (Swim button on touch) |
| Move the scrollbar thumb | A / D or ← → (drag on touch). The mouse only steers the fish. |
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
Hit its glowing button from below to damage it, and dodge the error orbs: they
take air from the bubble and freeze the scrollbar.

## Capsules and trolls

Capsules drop from broken glass. Good ones: Fish.exe ×3, Downloaded RAM (wider
thumb), Aero Peek (slow motion), System Restore (a floor shield), Pearl Magnet,
Hyper Gloss (pierce), and Aero Shake. Bad ones: a "FREE mp3 Player!!" scam that
shrinks you and a Fish Toolbar that lowers the ceiling.

Random events also happen: MSN nudges, jumping dolphins, a "(Not Responding)"
scrollbar, floods, and pop-up windows you can close with their red X for bonus
points. Golden toilets warp you ahead. There are 21 achievements.

## Scoring

- Glass brick: 50 per hit point. Every 3 combo breaks raise the multiplier, up
  to ×8.
- Pop-up window: 150, or 300 if you hit its X button.
- Dolphin or fish assist: 75.
- Golden pearl: 25. Rare butterfly: 250. Gate: 100.

## Sound

Each zone has its own track from a Frutiger Aero mix (cut and preloaded from
`assets/music/`), crossfading as you swim into the next zone. Sound effects are
synthesised live with the Web Audio API (glass FM bells, water bloops, splashes).
**My music** on the menu plays any audio or video file from your computer
instead. The file stays local and is never uploaded.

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
