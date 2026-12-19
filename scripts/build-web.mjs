// Builds the web files for the standalone app into dist/, and the drag ring into src-tauri/resources/.
//
// The app shows the same pages as the Claude app, with three changes to index.html:
//   - fonts come from dist/fonts instead of Google Fonts, so the app never goes online for them;
//   - app/desktop.js loads first, giving the pages the desktop features from the app's own backend;
//   - nothing else changes, so a fix to the tools reaches both versions.
// Run: node scripts/build-web.mjs   (Tauri runs it before every build)

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const at = (...p) => join(root, ...p);

rmSync(dist, { recursive: true, force: true });
mkdirSync(join(dist, 'fonts'), { recursive: true });

// the pages and their libraries
for (const f of readdirSync(root)) if (/^(core|main|t-[a-z]+)\.js$|^style\.css$/.test(f)) cpSync(at(f), join(dist, f));
cpSync(at('lib'), join(dist, 'lib'), { recursive: true });
cpSync(at('app', 'desktop.js'), join(dist, 'desktop.js'));
cpSync(at('app', 'bridge.js'), join(dist, 'bridge.js'));
cpSync(at('app', 'ai.js'), join(dist, 'ai.js'));

// fonts: Inter and Inter Tight, Latin and Latin Extended only
const FONTS = { inter: [400, 500, 600, 700, 800], 'inter-tight': [600, 700] };
let css = '/* Inter and Inter Tight, SIL Open Font License 1.1, from @fontsource */\n';
for (const [pkg, weights] of Object.entries(FONTS)) {
  const base = at('node_modules', '@fontsource', pkg);
  if (!existsSync(base)) throw new Error(`Missing @fontsource/${pkg}. Run npm install first.`);
  for (const w of weights) {
    const blocks = readFileSync(join(base, `${w}.css`), 'utf8').split('}').filter(b => /-latin(-ext)?-\d+-normal\.woff2/.test(b));
    for (const b of blocks) {
      for (const [, file] of b.matchAll(/url\(\.\/files\/([^)]+\.woff2)\)/g)) cpSync(join(base, 'files', file), join(dist, 'fonts', file));
      css += b.replace(/url\(\.\/files\/([^)]+)\.woff2\)\s*format\('woff2'\),?\s*url\([^)]*\.woff\)\s*format\('woff'\)/, "url(fonts/$1.woff2) format('woff2')")
        .replace(/url\(\.\/files\//g, 'url(fonts/').trim() + '\n}\n';
    }
  }
}
writeFileSync(join(dist, 'fonts.css'), css);

// index.html for the app
let html = readFileSync(at('index.html'), 'utf8');
html = html.replace(/\s*<link rel="preconnect" href="https:\/\/fonts\.googleapis\.com">/, '')
  .replace(/\s*<link href="https:\/\/fonts\.googleapis\.com[^>]*>/, '')
  .replace('<link rel="stylesheet" href="style.css">', '<link rel="stylesheet" href="fonts.css">\n<link rel="stylesheet" href="style.css">')
  .replace('<script src="core.js"></script>', '<script src="desktop.js"></script>\n<script src="core.js"></script>')
  .replace('<script src="main.js"></script>', '<script src="main.js"></script>\n<script src="bridge.js"></script>\n<script src="ai.js"></script>');
if (html.includes('googleapis') || !html.includes('src="desktop.js"') || !html.includes('src="bridge.js"') || !html.includes('src="ai.js"') || !html.includes('href="fonts.css"')) throw new Error('index.html changed shape; update scripts/build-web.mjs');
// Filebench Pro: extra tools from a private folder (FILEBENCH_PRO, or ../filebench-pro next to this one),
// added only when that folder is there. Its tools/p-*.js load after the free tools, and tools/p-*.css after style.css.
const pro = process.env.FILEBENCH_PRO || at('..', 'filebench-pro');
const proFiles = existsSync(join(pro, 'tools')) ? readdirSync(join(pro, 'tools')).filter(f => /^p-[a-z-]+\.(js|css)$/.test(f)).sort() : [];
for (const f of proFiles) cpSync(join(pro, 'tools', f), join(dist, f));
const tags = proFiles.filter(f => f.endsWith('.js')).map(f => `<script src="${f}"></script>`).join('\n');
const styles = proFiles.filter(f => f.endsWith('.css')).map(f => `<link rel="stylesheet" href="${f}">`).join('\n');
if (tags) html = html.replace('<script src="main.js"></script>', tags + '\n<script src="main.js"></script>');
if (styles) html = html.replace('<link rel="stylesheet" href="style.css">', '<link rel="stylesheet" href="style.css">\n' + styles);
if (proFiles.length) console.log('Added Filebench Pro: ' + proFiles.join(', '));
writeFileSync(join(dist, 'index.html'), html);

// the drag ring, built with the C# compiler that comes with Windows
if (process.platform === 'win32') {
  const csc = join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
  const out = at('src-tauri', 'resources', 'FilebenchRing.exe');
  mkdirSync(dirname(out), { recursive: true });
  const refs = ['Microsoft.CSharp.dll', 'System.Web.Extensions.dll', 'System.Windows.Forms.dll', 'System.Drawing.dll', 'System.Core.dll'].map(r => '/r:' + r);
  execFileSync(csc, ['/nologo', '/target:winexe', '/optimize', '/out:' + out, ...refs, at('ring.cs')], { stdio: 'inherit' });
}

console.log('Built dist/ and the drag ring.');
