// node build.mjs          → dist/: one self-contained index.html + assets (works from file://)
// node build.mjs --serve  → dev server with the same bundle, rebuilt on every request
// Both also write server/sim/sim.mjs: the game simulation for the multiplayer server.
import { readFile, writeFile, rm, mkdir, cp } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build, context } from 'esbuild';

const STUB = /\/(audio|narrator|toast|achievements|effects|view)\.js$/;
const headless = {
  name: 'headless',
  setup(b) {
    b.onResolve({ filter: STUB }, (a) => {
      if (a.importer.includes('/sim/stubs/')) return null;
      return { path: resolve('src/sim/stubs', a.path.match(STUB)[1] + '.js') };
    });
  },
};
const simOptions = {
  entryPoints: ['src/sim/server.js'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  outfile: 'server/sim/sim.mjs',
  plugins: [headless],
  define: { localStorage: 'undefined' },
  legalComments: 'none',
};

const options = {
  entryPoints: [{ in: 'src/main.js', out: 'main' }, { in: 'src/style.css', out: 'main' }],
  bundle: true,
  target: 'es2020',
  format: 'iife',
  outdir: 'bundle',
  legalComments: 'none',
};

if (process.argv.includes('--serve')) {
  const port = Number(process.env.PORT) || 5173;
  const sim = await context(simOptions);
  await sim.watch();
  const ctx = await context({ ...options, sourcemap: true });
  await ctx.serve({ servedir: '.', host: '127.0.0.1', port });
  console.log(`Aqua Drift dev server: http://127.0.0.1:${port}/`);
} else {
  await build(simOptions);
  const r = await build({ ...options, minify: true, write: false });
  const file = (ext) => r.outputFiles.find((f) => f.path.endsWith(ext)).text.trim();
  const html = await readFile('index.html', 'utf8');
  const cssTag = '<link rel="stylesheet" href="bundle/main.css">';
  const jsTag = '<script src="bundle/main.js"></script>';
  if (!html.includes(cssTag) || !html.includes(jsTag)) throw new Error('index.html is missing the bundle tags');
  const out = html
    .replace(cssTag, () => `<style>${file('.css')}</style>`)
    .replace(jsTag, () => `<script>${file('.js').replace(/<\/script/gi, '<\\/script')}</script>`);
  await rm('dist', { recursive: true, force: true });
  await mkdir('dist', { recursive: true });
  await writeFile('dist/index.html', out);
  await cp('assets', 'dist/assets', { recursive: true });
  await cp('CREDITS.md', 'dist/CREDITS.md');
  console.log(`dist/index.html  ${(out.length / 1024).toFixed(1)} KB`);
}
