// Tra cứu và nhập ranh giới lịch sử Cliopatria (CC BY 4.0) vào story.
//   node tools/cliopatria.js search <năm> [từ khoá]                → liệt kê các chính thể tồn tại năm đó
//   node tools/cliopatria.js import <năm> "<Tên>" stories/<x>/story.json [--territory <id>] [--faction <phe>] [--label "<nhãn>"]
//        → lưu hình vào story.shapes["CLIO:<Tên>@<năm>"] và gán cho lãnh thổ <id> (tạo mới nếu chưa có;
//          lãnh thổ có sẵn sẽ bỏ countries/add cũ, giữ remove).
// Toạ độ làm tròn 4 chữ số thập phân (~11 m).
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), DIR = path.join(ROOT, 'data/cliopatria');
const [cmd, yearS, ...rest] = process.argv.slice(2);
const year = Number(yearS);
const idx = JSON.parse(fs.readFileSync(path.join(DIR, 'index.json')));
const alive = idx.map((r, i) => ({ i, name: r[0], from: r[1], to: r[2], wiki: r[3] })).filter(r => r.from <= year && year <= r.to);
const opt = k => { const i = rest.indexOf('--' + k); return i < 0 ? null : rest[i + 1]; };
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

if (cmd === 'search' && !isNaN(year)) {
  const q = norm(rest.filter(x => !x.startsWith('--')).join(' '));
  const list = alive.filter(r => !q || norm(r.name).includes(q) || norm(r.wiki).includes(q));
  list.forEach(r => console.log(`${r.name}  [${r.from} → ${r.to}]  wiki: ${r.wiki}`));
  console.log(`${list.length} kết quả cho năm ${year}.`);
} else if (cmd === 'import' && !isNaN(year) && rest.length >= 2) {
  const name = rest[0], storyFile = path.resolve(rest[1]);
  const rec = alive.find(r => r.name === name) || alive.find(r => norm(r.name) === norm(name));
  if (!rec) { console.error(`Không có "${name}" ở năm ${year}. Dùng lệnh search.`); process.exit(1); }
  const topojson = require(path.join(ROOT, 'engine/lib/topojson-client.min.js'));
  const topo = JSON.parse(fs.readFileSync(path.join(DIR, 'polities.topo.json')));
  const g = topojson.feature(topo, topo.objects.polities.geometries[rec.i]).geometry;
  const round = c => typeof c[0] === 'number' ? [Math.round(c[0] * 1e4) / 1e4, Math.round(c[1] * 1e4) / 1e4] : c.map(round);
  const geom = { type: g.type, coordinates: round(g.coordinates) };
  const story = JSON.parse(fs.readFileSync(storyFile));
  story.shapes = story.shapes || {}; story.territories = story.territories || {};
  const key = `CLIO:${rec.name}@${year}`;
  story.shapes[key] = geom;
  const tid = opt('territory') || norm(rec.name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + year;
  const t = story.territories[tid] || (story.territories[tid] = { faction: opt('faction') || '', label: opt('label') || rec.name });
  if (opt('faction')) t.faction = opt('faction'); if (opt('label')) t.label = opt('label');
  delete t.countries; t.add = [key]; t.source = 'Cliopatria (Seshat Global History Databank), CC BY 4.0';
  const { formatStory } = require(path.join(ROOT, 'engine/story-format.js'));
  fs.writeFileSync(storyFile, formatStory(story));
  const n = (geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates).reduce((s, p) => s + p[0].length, 0);
  console.log(`✓ ${rec.name} (${rec.from}–${rec.to}) → shapes["${key}"] (${n} điểm), lãnh thổ "${tid}".`);
  console.log('  Nhớ ghi nguồn: Cliopatria, Seshat Global History Databank (CC BY 4.0).');
} else {
  console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(0, 6).join('\n'));
}
