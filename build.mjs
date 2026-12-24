// Production build → dist/. One minified, content-hashed bundle instead of ~25 module
// requests, and only the files the site needs. The source tree still runs unbuilt.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const root = import.meta.dirname, out = path.join(root, 'dist');
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(root, 'assets'), path.join(out, 'assets'), { recursive: true });
fs.cpSync(path.join(root, 'docs/play'), path.join(out, 'docs/play'), { recursive: true }); // old bookmarked URL
fs.copyFileSync(path.join(root, 'vendor/three/LICENSE'), path.join(out, 'assets/LICENSE-three.txt'));

// asset version = hash of the assets themselves, so a code-only release keeps them cached
const h = createHash('sha256');
for (const f of fs.readdirSync(path.join(root, 'assets')).sort()) if (/\.(webp|glb)$/.test(f)) h.update(f).update(fs.readFileSync(path.join(root, 'assets', f)));
const version = h.digest('hex').slice(0, 8);

const result = await build({
  absWorkingDir: root, entryPoints: { main: 'js/main.js', style: 'style.css' }, outdir: out,
  bundle: true, minify: true, format: 'esm', target: 'es2022', metafile: true, legalComments: 'none',
  entryNames: '[name]-[hash]', assetNames: 'assets/[name]-[hash]',
  loader: { '.webp': 'file', '.woff2': 'file' },
  define: { __BUILD__: JSON.stringify(version) },
  alias: { three: './vendor/three/three.module.min.js', 'three/addons': './vendor/three/addons' },
});
const outputs = Object.entries(result.metafile.outputs);
const file = (entry) => path.basename(outputs.find(([, o]) => o.entryPoint === entry)[0]);
const js = file('js/main.js'), css = file('style.css');
const title = path.basename(outputs.map(([f]) => f).find((f) => /title-/.test(f)));

let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const swap = (re, to) => { if (!re.test(html)) throw new Error(`index.html: nothing matches ${re}`); html = html.replace(re, to); };
swap(/<script type="importmap">[\s\S]*?<\/script>\n/, '');
swap(/<link rel="modulepreload"[^>]*>/, `<link rel="modulepreload" href="${js}">\n<link rel="preload" as="image" href="assets/${title}" fetchpriority="high">\n<link rel="preload" as="fetch" crossorigin href="assets/robot.glb?v=${version}">`);
swap(/href="style\.css"/, `href="${css}"`);
swap(/src="\.\/js\/main\.js"/, `src="./${js}"`);
fs.writeFileSync(path.join(out, 'index.html'), html);

// the stylesheet's hashed copies are the ones in use
for (const f of ['luckiest-guy', 'rubik-500', 'rubik-700', 'rubik-900']) fs.rmSync(path.join(out, `assets/fonts/${f}.woff2`));
let total = 0;
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else total += fs.statSync(p).size; } })(out);
console.log(`dist/ ${js} ${(fs.statSync(path.join(out, js)).size / 1024).toFixed(0)} KB, everything ${(total / 1024).toFixed(0)} KB`);
