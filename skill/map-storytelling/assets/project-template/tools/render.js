// Xuất story thành ảnh PNG 1920x1080 (mỗi cảnh một ảnh) + script.md, hoặc video MP4.
// Dùng (chạy từ thư mục gốc repo):
//   node tools/render.js stories/<tên>                 → stories/<tên>/frames/*.png + script.md
//   node tools/render.js stories/<tên> --only 3        → chỉ cảnh 3
//   node tools/render.js stories/<tên> --video [--hold 7] [--fps 60] [--scenes 3-6] → video/story.mp4 + timeline.md
//     (xuất từng khung theo đồng hồ ảo: mượt 60 khung/giây, không rớt khung; --jobs N = số trình duyệt chạy song song)
//   node tools/render.js stories/<tên> --scale 2       → ảnh 3840x2160
//   thêm --lang en để xuất bản tiếng Anh (→ frames-en/, video-en/)
// Cần: Node 18+, Playwright (npm i playwright && npx playwright install chromium); ffmpeg nếu muốn MP4.
const { chromium } = require('playwright');
const http = require('http'); const path = require('path'); const fs = require('fs'); const { execFileSync, spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
// Đồng hồ ảo: thay performance.now / Date.now / requestAnimationFrame / setTimeout bằng phiên bản chỉ chạy khi gọi advance().
const VCLOCK = `(()=>{let t=0,id=0;const T=new Map(),R=new Map(),D0=Date.now();
  performance.now=()=>t; Date.now=()=>D0+t;
  window.requestAnimationFrame=cb=>{const i=++id;R.set(i,cb);return i;}; window.cancelAnimationFrame=i=>R.delete(i);
  const add=(cb,ms,args,rep)=>{const i=++id;T.set(i,{at:t+Math.max(0,+ms||0),cb,args,rep:rep?Math.max(1,+ms||0):0});return i;};
  window.setTimeout=(cb,ms,...a)=>add(cb,ms,a,false); window.setInterval=(cb,ms,...a)=>add(cb,ms,a,true);
  window.clearTimeout=window.clearInterval=i=>T.delete(i);
  window.__vclock={now:()=>t,advance(ms){const end=t+ms;
    for(let g=0;g<20000;g++){let n=null,k=0;for(const [i,x] of T)if(x.at<=end&&(!n||x.at<n.at)){n=x;k=i;}
      if(!n)break;t=Math.max(t,n.at);if(n.rep)n.at+=n.rep;else T.delete(k);try{typeof n.cb==='function'?n.cb(...n.args):0;}catch(e){console.error(e);}}
    t=end;const cbs=[...R.values()];R.clear();for(const cb of cbs){try{cb(t);}catch(e){console.error(e);}}}};
})();`;
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
let storyDir = path.resolve(args[0] && !args[0].startsWith('--') ? args[0] : 'stories/great-northern-war');
let storyFile = storyDir.endsWith('.json') ? storyDir : path.join(storyDir, 'story.json');
storyDir = path.dirname(storyFile);
if (!fs.existsSync(storyFile)) { console.error('Không thấy', storyFile); process.exit(1); }
if (!storyFile.startsWith(ROOT)) { console.error('Story phải nằm trong repo:', ROOT); process.exit(1); }
const video = !!opt('video', false), only = opt('only', null), hold = Number(opt('hold', 7)), scale = Number(opt('scale', 1)), lang = String(opt('lang', 'vi'));
const out = path.resolve(storyDir, opt('out', (video ? 'video' : 'frames') + (lang !== 'vi' ? '-' + lang : '')));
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
  const url = `http://127.0.0.1:${server.address().port}/player.html?story=${encodeURIComponent(rel)}&lang=${encodeURIComponent(lang)}`;
  const browser = await chromium.launch();
  const errs = [];
  const watch = page => { page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (['error', 'warning'].includes(m.type())) errs.push(m.text()); }); };
  if (!video) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: scale }); watch(page);
    await page.goto(url + '&static=1');
    await page.waitForFunction(() => window.MS && window.MS.count);
    const scenes = await page.evaluate(() => MS.scenes());
    let md = (lang === 'vi' ? '# Lời dẫn\n\n' : '# Narration\n\n');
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
    // ---- VIDEO: xuất từng khung hình theo đồng hồ ảo -> không rớt khung, chuyển động mượt tuyệt đối.
    // Mỗi cảnh được xuất độc lập (song song trên nhiều trình duyệt), rồi ghép lại. Kết quả giống hệt xuất tuần tự.
    const fps = Number(opt('fps', 60)), dt = 1000 / fps;
    const jobs = Math.max(1, Number(opt('jobs', Math.min(4, require('os').cpus().length))));
    const probe = await browser.newPage(); watch(probe);
    await probe.goto(url + '#1');
    for (let k = 0; k < 600 && !(await probe.evaluate(() => !!(window.MS && window.MS.count)).catch(() => false)); k++) await new Promise(r => setTimeout(r, 100));
    const scenes = await probe.evaluate(() => MS.scenes()); await probe.close();
    const range = String(opt('scenes', '') || ''); let [a, b] = range ? range.split('-').map(Number) : [1, scenes.length]; if (!b) b = a;
    const segDir = path.join(out, '.segments'); fs.mkdirSync(segDir, { recursive: true });
    const segFrames = {}; const t0 = Date.now();
    async function renderScene(i) {
      const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }); watch(page);
      await page.addInitScript(VCLOCK);
      await page.goto(url + '#1');
      const until = async (fn, ms = 60000) => { const e = Date.now() + ms; while (Date.now() < e) { if (await page.evaluate(fn).catch(() => false)) return true; await new Promise(r => setTimeout(r, 100)); } return false; };
      if (!await until(() => !!(window.MS && window.MS.count))) throw new Error('Trang không khởi động được');
      await page.evaluate(() => { const h = document.getElementById('hint'); if (h) h.remove(); });
      const first = i === a - 1;
      if (!first) { await page.evaluate(i => MS.prepare(i), i - 1); await page.evaluate(i => { MS.show(i, false); window.__vclock.advance(0); }, i - 1); }
      await page.evaluate(i => MS.prepare(i), i);
      await page.evaluate(([i, anim]) => { MS.show(i, anim); window.__vclock.advance(0); }, [i, !first]);
      await until(() => [...document.images].every(im => im.complete), 30000);
      const seg = path.join(segDir, `seg-${String(i + 1).padStart(3, '0')}.mp4`);
      const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
        '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', '-r', String(fps), seg], { stdio: ['pipe', 'inherit', 'inherit'] });
      const write = buf => new Promise(r => ff.stdin.write(buf) ? r() : ff.stdin.once('drain', r));
      const start = await page.evaluate(() => window.__vclock.now()), animEnd = await page.evaluate(() => MS.animEnd());
      const total = Math.max(hold * 1000, animEnd - start + 1500);
      let n = 0, last = null;
      for (let t = 0; t < total; t += dt) {
        const busy = await page.evaluate(([dt, end]) => { window.__vclock.advance(dt); return window.__vclock.now() <= end + 50; }, [dt, animEnd]);
        if (busy || !last) last = await page.screenshot({ type: 'jpeg', quality: 93 });
        await write(last); n++;
      }
      ff.stdin.end(); await new Promise(r => ff.on('close', r)); await page.close();
      segFrames[i] = n;
      console.log(`✓ cảnh ${i + 1}/${scenes.length} (${scenes[i].id}) — ${(n / fps).toFixed(1)}s video, sau ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    }
    const queue = []; for (let i = a - 1; i <= b - 1; i++) queue.push(i);
    await Promise.all(Array.from({ length: Math.min(jobs, queue.length) }, async () => { while (queue.length) await renderScene(queue.shift()); }));
    // ghép các đoạn
    const list = path.join(segDir, 'list.txt');
    const idxs = Object.keys(segFrames).map(Number).sort((x, y) => x - y);
    fs.writeFileSync(list, idxs.map(i => `file 'seg-${String(i + 1).padStart(3, '0')}.mp4'`).join('\n'));
    const out_mp4 = path.join(out, range ? `story-${a}-${b}.mp4` : 'story.mp4');
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', out_mp4]);
    fs.rmSync(segDir, { recursive: true, force: true });
    const ts = n => { const s = n / fps; return `${String(Math.floor(s / 60)).padStart(2, '0')}:${(s % 60).toFixed(2).padStart(5, '0')}`; };
    let acc = 0, md = '# Mốc thời gian từng cảnh (để khớp giọng đọc)\n\n| # | Cảnh | Bắt đầu | Dài | Năm | Lời dẫn |\n|---|---|---|---|---|---|\n';
    for (const i of idxs) { md += `| ${i + 1} | ${scenes[i].id} | ${ts(acc)} | ${(segFrames[i] / fps).toFixed(1)}s | ${scenes[i].year || ''} | ${(scenes[i].narration || '').replace(/\|/g, '/')} |\n`; acc += segFrames[i]; }
    md += `\nTổng: ${ts(acc)} · ${fps} khung/giây\n`;
    fs.writeFileSync(path.join(out, range ? `timeline-${a}-${b}.md` : 'timeline.md'), md);
    console.log('✓', path.basename(out_mp4), '·', ts(acc), `· ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  await browser.close(); server.close();
  console.log(errs.length ? 'Cảnh báo/lỗi:\n- ' + [...new Set(errs)].join('\n- ') : 'Không có lỗi.');
  console.log('Đầu ra:', out);
})();
