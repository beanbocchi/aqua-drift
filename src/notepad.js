// Clicking the NEW! sticker opens What's new.txt in a Notepad window.
const $ = (id) => document.getElementById(id);

const TEXT = `Aqua Drift - What's new
=======================

Version 2026-11-30a
  * Five core fish for every mode: Electra, Puffer, Swordfish, Wrasse, Barracuda
  * Support fish swim in Co-op only, and their ability helps the whole team:
    Cherub blesses everyone with air, Goldie wishes a capsule for everyone,
    Tang sends buddy bubbles, Foureye slows everyone down, Parrotfish lets
    the team bite through glass
  * Wrasse's Live Wire: broken glass sparks into the next brick.
    Zap fires a lightning bolt ahead (pillars stop it), bends onto
    glass just off its line, and every brick it breaks arcs into the
    two nearest. A dotted line shows where it will go
  * New fish: Barracuda leans toward glass, and Strike snaps at the
    brick ahead. Land it and it is ready again: chain them!
  * Strike marks the glass it will hit and only fires with a target;
    right after a hit, the next Strike can turn much wider
  * Strike never sends a rising Barracuda back down
  * Strike is a lunge now: Barracuda darts at the marked glass, follows
    it if it moves, and smashes it in one bite. Every link of a chain
    hits harder. Press a moment early and it still fires
  * Co-op runs smoother: teammates glide on fast screens, catching up
    after a lag spike no longer stutters, and slow connections keep
    control of their own thumb
  * System Restore capsule is now a Safety Net: it catches one fall,
    then tears
  * Trunkfish has retired
  * Co-op is one shared world: up to 4 thumbs on one rail, each player
    with their own air. Any thumb catches any fish, and the team shares
    its restores. Teammates' abilities and power-ups show as they happen
  * Co-op scores are per player again; a boss kill pays everyone
  * Fish vs Windows: the Windows team sees the pop-ups it drops
  * The playfield is taller and wider
  * Leave a multiplayer round any time: Esc or the pause button asks
    first, and the round goes on for everyone else
  * Two players with the same name get a number, and anyone without a
    name gets a fish name instead of "Guest"
  * Play starts without the hitch, and coming back skips the long boot
  * Messenger says when it can't reach the server
  * Dialogs keep the keyboard inside them and hand it back when closed;
    "Skip to game" is the first Tab in the menu; Watch moved to N
  * Phones: Messenger and Personalize keep their buttons on screen
  * The toilet warp never skips past a boss you haven't beaten
  * A fish that splits right as the toilet flushes no longer vanishes
  * Landing on top of a boss sends the fish off its side instead of
    trapping it under the ceiling
  * Barracuda's Strike only snaps at glass you can see, and goes for
    the dialogs shielding a boss instead of bouncing off the boss;
    each pane pays a little less to make up for it

Version 2026-11-29h
  * Five new fish: Parrotfish (Frenzy), Wrasse (Zap), Tang (Buddy),
    Trunkfish (Brace) and Foureye (Peek, and it never falls for junk)
  * Cherub flaps back up instead of shielding the floor
  * Floods are real water now: your bubble floats and the scrollbar gets soggy
  * Esc pauses the open sea too
  * Bounce error orbs back with your fish, and Puff hits bosses
  * Feedback on the desktop goes straight to the developer

Version 2026-11-29g
  * Rainbow prism bricks fan out seven colored pearls
  * New capsule: Overclock doubles your points, but hold on tight
  * Spring showers: rain on the glass, air lasts twice as long
  * Flip 3D troll: the game tilts for a few seconds
  * A glint of light sweeps across the glass bricks
  * Aurora screensaver. Pick and preview screen savers in Options
  * Rain on the menu on rainy days
  * Windows Mail on the desktop. Check your inbox!
  * Every error dialog boss now fires its own orb pattern
  * Each zone hides an Aqua Orb inside the glass. Find all five!
  * A rainbow after the rain
  * Internet Explorer finally connects (sort of)
  * Aqua News knows what you have been up to
  * Achievements show when you unlocked them
  * Goldie wishes a little more often
  * Drag a selection box across the desktop icons (Ctrl+A works too)
  * Low air shows a battery-style balloon
  * Windows fade and shrink as they close
  * The score rolls up instead of jumping
  * Arrow keys move between desktop icons, and they have tooltips now
  * The menu shuffles through every track. Skip one with Next in Now Playing
  * Aquatic Ambience is now the Scizzie version
  * Caustics dance through the lagoon, softer sun rays and drifting marine snow
  * Shared glass: a brick broken by another fish breaks for you too
  * See how many people are playing each mode
  * The scrollbar follows your mouse about twice as fast

Version 2026-11-29e
  * New capsule: Buddy Bubble signs in and circles your fish
  * One open-sea course per day, the same for everyone
  * Sound schemes in Personalize: Aqua, Garden, Music Box, Quirky
  * The Photo Gallery menu works: Fix, Info, File, Make a Movie
  * Disk Cleanup sweeps bricks and pop-ups off the screen
  * Configuring updates. Do not turn off your fish.
  * A 3-2-1 countdown when you resume
  * Shake a window to clear the desktop
  * Click the clock for a calendar that marks the days you swam
  * A Slide Show gadget with your pictures on tall screens
  * Pop the little bubbles drifting up the menu
  * This file. Hello!

Version 2026-11-29c
  * Window colors in Personalize
  * Aero Snap: drag a window to the top to maximize it
  * Aqua Photo Gallery for your snips and records
  * Game controller support
  * Lifetime stats in High scores
  * A Solitaire-style party when you beat your best distance
  * F1 Help and Support, Ribbons screensaver, snow in December

Earlier
  * Five zones, each closed by an error dialog boss
  * The open sea, Battle Royale, Fish vs Windows and Co-op
  * Snipping Tool, Recycle Bin, Internet Explorer, Now Playing
  * Unlockable bubble colors and lots of achievements

Known issues
  * Your fish may be slightly sticky after turning on Sticky Keys.
  * Pop-ups say you have won a prize. You have not.
`;

export function openNote(on) {
  if (!on && $('noteWin').contains(document.activeElement)) document.activeElement.blur();
  $('noteWin').classList.toggle('hidden', !on);
  if (!on) return;
  const t = $('noteText');
  if (!t.value) t.value = TEXT;
  t.focus();
  t.setSelectionRange(0, 0);
  t.scrollTop = 0;
}
export const noteOpen = () => !$('noteWin').classList.contains('hidden');

export function bindNote() {
  $('newSticker').addEventListener('click', () => openNote(true));
  $('noteClose').addEventListener('click', () => openNote(false));
  $('noteWin').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') openNote(false); });
  $('noteWin').addEventListener('click', (e) => { if (e.target.id === 'noteWin') openNote(false); });
}
