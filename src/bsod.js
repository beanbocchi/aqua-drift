// The stop screen, drawn the way the real one is: 640x480, 8x14 raster glyphs, stretched to the screen.
import { BSOD_FONT } from './bsodfont.js';

const W = 640, H = 480, CW = 8, CH = 14;
const BG = [0, 0, 130];

const page = (code, pct) => ({
  1: 'A problem has been detected and AquaOS has been shut down to prevent damage',
  2: 'to your fish.',
  4: 'The problem seems to be caused by the following file: BUBBLE.SYS',
  6: code,
  8: "If this is the first time you've seen this Stop error screen,",
  9: 'restart your bubble. If this screen appears again, follow',
  10: 'these steps:',
  12: 'Check to make sure any new pearls are properly collected.',
  13: 'If this is a new installation, ask your scrollbar manufacturer',
  14: 'for any AquaOS updates you might need.',
  16: 'If problems continue, disable or remove any newly installed capsules',
  17: 'or bubbles. Disable BIOS memory options such as caching or shadowing.',
  18: 'If you need to use Safe Mode to remove or disable components, restart',
  19: 'your fish, press F8 to select Advanced Swimming Options, and then',
  20: 'do not feed the fish after midnight.',
  22: 'Technical information:',
  24: '*** STOP: 0x0000F15H (0xB0BB1E5,0x00000A1R,0xDEADF15H,0x00000000)',
  26: '***  BUBBLE.SYS - Address B0BB1E5 base at B0BB000, DateStamp 2007aero',
  28: 'Collecting data for crash dump ...',
  29: 'Initializing disk for crash dump ...',
  30: 'Beginning dump of physical memory.',
  31: `Dumping physical memory to disk:  ${pct}`,
});

export function drawBsod(canvas, code, pct) {
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  const img = g.createImageData(W, H), d = img.data;
  for (let i = 0; i < d.length; i += 4) { d[i] = BG[0]; d[i + 1] = BG[1]; d[i + 2] = BG[2]; d[i + 3] = 255; }
  for (const [row, text] of Object.entries(page(code, pct))) {
    const y0 = row * CH;
    for (let c = 0; c < text.length && (c + 1) * CW <= W; c++) {
      const glyph = BSOD_FONT.get(text[c]);
      if (!glyph) continue;
      for (let y = 0; y < CH; y++) {
        const bits = glyph[y];
        if (!bits) continue;
        for (let x = 0; x < CW; x++) {
          if (!(bits & (0x80 >> x))) continue;
          const o = ((y0 + y) * W + c * CW + x) * 4;
          d[o] = d[o + 1] = d[o + 2] = 255;
        }
      }
    }
  }
  g.putImageData(img, 0, 0);
}
