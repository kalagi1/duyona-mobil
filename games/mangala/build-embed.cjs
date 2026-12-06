// Mangala'yı tek bir HTML metnine çevirir ve uygulamaya gömülecek modülü üretir.
//   node games/mangala/build-embed.cjs
// Çıktı: app/src/games/mangalaHtml.js  (react-native-webview source={{ html }} için)
const fs = require('node:fs');
const path = require('node:path');

const dir = __dirname;
const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');

let html = read('index.html');
const css = read('style.css');
const scripts = ['engine/mangala.js', 'engine/ai.js', 'ui.js'].map(read);

for (const s of scripts) {
  if (/<\/script/i.test(s)) throw new Error('Script içinde </script> var, satır içi gömülemez');
}

html = html.replace('<link rel="stylesheet" href="style.css">', () => '<style>\n' + css + '\n</style>');
html = html.replace(/\s*<script src="engine\/mangala\.js"><\/script>\s*<script src="engine\/ai\.js"><\/script>\s*<script src="ui\.js"><\/script>/, () =>
  '\n  <script>\n' + scripts.join('\n</script>\n  <script>\n') + '\n</script>');

if (html.includes('href="style.css"') || html.includes('src="ui.js"')) throw new Error('Gömme başarısız');

const out = path.join(dir, '..', '..', 'app', 'src', 'games', 'mangalaHtml.js');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(
  out,
  '// OTOMATİK ÜRETİLDİ — elle düzenleme. Kaynak: games/mangala/ (node games/mangala/build-embed.cjs)\n' +
    'export const MANGALA_HTML = ' + JSON.stringify(html) + ';\n'
);
console.log('Yazıldı:', out, '(' + Math.round(html.length / 1024) + ' KB)');
