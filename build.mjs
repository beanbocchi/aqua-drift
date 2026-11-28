// Builds a self-contained release into dist/: one HTML file (the CSS and the
// ES module graph bundled, minified and inlined) plus the assets folder.
// The result works from file:// or any static host.
import { readFile, writeFile, rm, mkdir, cp } from 'node:fs/promises';
import { build } from 'esbuild';

const bundle = async (entry, loader) => {
  const r = await build({
    entryPoints: [entry],
    bundle: true,
    minify: true,
    write: false,
    target: 'es2019',
    format: loader === 'js' ? 'iife' : undefined,
    legalComments: 'none',
  });
  return r.outputFiles[0].text.trim();
};

const html = await readFile('index.html', 'utf8');
const css = await bundle('src/style.css', 'css');
const js = await bundle('src/main.js', 'js');

const cssTag = '<link rel="stylesheet" href="src/style.css">';
const jsTag = '<script type="module" src="src/main.js"></script>';
if (!html.includes(cssTag) || !html.includes(jsTag)) throw new Error('index.html is missing the css/js tags the build expects');

// Scripts are inlined at the end of <body>, so a classic script sees the DOM.
const out = html
  .replace(cssTag, () => `<style>${css}</style>`)
  .replace(jsTag, () => `<script>${js.replace(/<\/script/gi, '<\\/script')}</script>`);

await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });
await writeFile('dist/index.html', out);
await cp('assets', 'dist/assets', { recursive: true });
await cp('CREDITS.md', 'dist/CREDITS.md');
console.log(`dist/index.html  ${(out.length / 1024).toFixed(1)} KB`);
