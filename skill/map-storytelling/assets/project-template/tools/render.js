// Xuất story thành ảnh PNG 1920x1080 (mỗi cảnh một ảnh) + script.md, hoặc video MP4.
// Dùng (chạy từ thư mục gốc repo):
//   node tools/render.js stories/<tên>                 → stories/<tên>/frames/*.png + script.md
//   node tools/render.js stories/<tên> --only 3        → chỉ cảnh 3
//   node tools/render.js stories/<tên> --video --hold 6 → stories/<tên>/video/story.mp4
//   node tools/render.js stories/<tên> --scale 2       → ảnh 3840x2160
// Cần: Node 18+, Playwright (npm i playwright && npx playwright install chromium); ffmpeg nếu muốn MP4.
const { chromium } = require('playwright');
const http = require('http'); const path = require('path'); const fs = require('fs'); const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
let storyDir = path.resolve(args[0] && !args[0].startsWith('--') ? args[0] : 'stories/great-northern-war');
let storyFile = storyDir.endsWith('.json') ? storyDir : path.join(storyDir, 'story.json');
storyDir = path.dirname(storyFile);
if (!fs.existsSync(storyFile)) { console.error('Không thấy', storyFile); process.exit(1); }
if (!storyFile.startsWith(ROOT)) { console.error('Story phải nằm trong repo:', ROOT); process.exit(1); }
const video = !!opt('video', false), only = opt('only', null), hold = Number(opt('hold', 6)), scale = Number(opt('scale', 1));
const out = path.resolve(storyDir, opt('out', video ? 'video' : 'frames'));
fs.mkdirSync(out, { recursive: true });

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p).toLowerCase()] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const rel = path.relative(ROOT, storyFile).split(path.sep).join('/');
  const url = `http://127.0.0.1:${server.address().port}/player.html?story=${encodeURIComponent(rel)}`;
  const browser = await chromium.launch();
  const errs = [];
  const watch = page => { page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (['error', 'warning'].includes(m.type())) errs.push(m.text()); }); };
  if (!video) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: scale }); watch(page);
    await page.goto(url + '&static=1');
    await page.waitForFunction(() => window.MS && window.MS.count);
    const scenes = await page.evaluate(() => MS.scenes());
    let md = '# Lời dẫn\n\n';
    for (let i = 0; i < scenes.length; i++) {
      if (only && Number(only) !== i + 1) continue;
      await page.evaluate(i => MS.show(i, false), i);
      await page.evaluate(() => MS.whenReady());
      const f = `${String(i + 1).padStart(2, '0')}-${scenes[i].id || 'scene'}.png`;
      await page.screenshot({ path: path.join(out, f) });
      md += `## ${i + 1}. ${f}${scenes[i].year ? ' · ' + scenes[i].year : ''}\n\n${scenes[i].narration}\n\n`;
      console.log('✓', f);
    }
    if (!only) fs.writeFileSync(path.join(out, 'script.md'), md);
  } else {
    const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, recordVideo: { dir: out, size: { width: 1920, height: 1080 } } });
    const page = await ctx.newPage(); watch(page);
    await page.goto(url + '#1');
    await page.waitForFunction(() => window.MS && window.MS.count);
    await page.evaluate(() => { const h = document.getElementById('hint'); if (h) h.remove(); });
    const n = await page.evaluate(() => MS.count());
    await page.waitForTimeout(hold * 1000);
    for (let i = 1; i < n; i++) { await page.evaluate(i => MS.show(i, true), i); await page.waitForTimeout(hold * 1000); }
    const v = page.video(); await ctx.close();
    const dest = path.join(out, 'story.webm'); fs.renameSync(await v.path(), dest);
    try { execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', dest, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', path.join(out, 'story.mp4')]); fs.unlinkSync(dest); console.log('✓ story.mp4'); }
    catch (e) { console.log('✓ story.webm (cài ffmpeg để có mp4)'); }
  }
  await browser.close(); server.close();
  console.log(errs.length ? 'Cảnh báo/lỗi:\n- ' + [...new Set(errs)].join('\n- ') : 'Không có lỗi.');
  console.log('Đầu ra:', out);
})();
