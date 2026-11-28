# History Map Studio

Công cụ làm **ảnh và video bản đồ lịch sử** theo phong cách các kênh YouTube: lãnh thổ được tô màu khi câu chuyện nhắc tới, đạo quân là token tròn mang cờ, danh tướng có chân dung, mũi tên thể hiện diễn biến trận đánh.

- **Studio** (`index.html`): app chỉnh sửa trực quan. Kéo thả quân, vẽ mũi tên, sửa ranh giới, quản lý cảnh.
- **Player** (`player.html`): trình chiếu toàn màn hình, có hiệu ứng chuyển cảnh.
- **Xuất** (`tools/render.js`): mỗi cảnh thành một ảnh PNG 1920×1080, kèm lời dẫn (`script.md`) và video MP4.

Studio, Player và công cụ xuất dùng **chung một bộ vẽ** (`engine/`), nên hình bạn thấy khi chỉnh sửa giống hệt ảnh xuất ra.

## Mở app

**Cách 1: GitHub Pages (khuyên dùng, không phải cài gì)**
1. Vào *Settings → Pages* của repo.
2. Ở mục *Source* chọn **Deploy from a branch**, chọn nhánh (`main` sau khi gộp) và thư mục `/ (root)`, rồi bấm Save.
3. Sau khoảng 1 phút, app có tại `https://quachit123-ui.github.io/history-map/`.

**Cách 2: Chạy trên máy**
```bash
git clone https://github.com/quachit123-ui/history-map
```
```bash
cd history-map
```
```bash
python3 -m http.server 8000
```
Mở `http://localhost:8000` trong trình duyệt. App cần chạy qua máy chủ web; mở file trực tiếp sẽ không tải được dữ liệu.

## Cách làm một video

1. **Nhờ Claude**: "Làm video về trận Bạch Đằng 1288". Claude nghiên cứu, viết `stories/<tên>/story.json`, tải chân dung, xuất ảnh thử rồi đẩy lên một nhánh.
2. **Bạn duyệt trong Studio**: chọn câu chuyện, kéo chỉnh vị trí quân, mũi tên, nhãn; sửa ranh giới nếu chưa đúng.
3. **Lưu**: bấm **Lưu story.json**, rồi thay file trong `stories/<tên>/` trên GitHub (*Add file → Upload files*), hoặc gửi file cho Claude.
4. **Xuất**: Claude chạy `tools/render.js` để ra ảnh PNG, `script.md` và MP4. Bạn ghép với giọng đọc trong CapCut, Premiere…

Studio tự lưu nháp trong trình duyệt. Nếu lỡ đóng tab, lần sau mở lại app sẽ hỏi có khôi phục không.

## Thao tác trong Studio

| Việc | Cách làm |
|---|---|
| Di chuyển bản đồ | Kéo nền để xoay; lăn chuột để phóng to, thu nhỏ |
| Chốt khung hình cho cảnh | Bấm **📷 Chốt khung nhìn** |
| Di chuyển quân, địa danh, nhân vật, tên lãnh thổ | Kéo thả |
| Thêm đối tượng | Chọn công cụ trên thanh công cụ rồi nhấp lên bản đồ |
| Mũi tên, sông, rừng, vùng | Nhấp từng điểm; **nhấp đúp** hoặc **Enter** để kết thúc |
| Sửa điểm của đường hoặc vùng | Kéo chấm trắng; kéo chấm cam để thêm điểm; **Shift+nhấp** để xoá điểm |
| Diễn biến trận theo từng bước | **+ Bước tiếp**: cảnh mới kế thừa cảnh trước, chỉ cần thêm mũi tên mới |
| Tô màu lãnh thổ trong cảnh | Tab **Cảnh**, tích các lãnh thổ cần tô |
| Sửa ranh giới | Tab **Lãnh thổ**: chọn nước hiện đại trên bản đồ, vẽ vùng thêm, vẽ vùng bớt |
| Thước tỉ lệ km | Tab **Cảnh**, tích "Hiện thước tỉ lệ" |
| Ranh giới lịch sử chính xác | Tab **Lãnh thổ**, mục 🏛: nhập năm, tìm tên, rồi bấm **Dùng** (hoặc **+ Mới**) |
| Sông, suối thật cho cảnh cận | Phóng gần rồi bấm **🌊 Sông thật (OSM)** |
| Ẩn hồ chứa hiện đại | **🚫 Ẩn hồ hiện đại**, rồi nhấp vào hồ |
| Đối chiếu ranh giới lịch sử | Ô **Tham khảo ranh giới** trên thanh công cụ: chọn năm, rê chuột để xem tên vùng |
| Sửa chữ tiếng Anh | Ô ngôn ngữ trên thanh tiêu đề → **English**; ô chữ hiện bản tiếng Việt bên dưới để đối chiếu |
| Cờ quốc gia hiện đại | Tab **Phe** → Kiểu cờ "🏳 Cờ quốc gia hiện đại" → chọn nước |
| Hoàn tác, làm lại | Ctrl+Z, Ctrl+Y |
| Xoá đối tượng | Delete |
| Chuyển cảnh | PageUp, PageDown |

### Ranh giới lịch sử
Mỗi lãnh thổ = **các nước hiện đại** + **vùng vẽ thêm** − **vùng vẽ bớt**. Phần nằm ngoài biển tự bị cắt, nên không cần vẽ sát bờ biển. Vùng có tên 🔗 (ví dụ `INGRIA`) được **dùng chung**: sửa một lần, mọi lãnh thổ dùng vùng đó đều được cập nhật. Đây là cách xây dần một thư viện ranh giới đã kiểm chứng.

## Cấu trúc
```
index.html          Studio (chỉnh sửa)
player.html         Trình chiếu / dùng khi xuất
engine/             Bộ vẽ dùng chung + thư viện, dữ liệu bản đồ, font
studio/             Giao diện Studio
stories/<tên>/      story.json + images/ (chân dung, huy hiệu, CREDITS.md)
stories/index.json  Danh sách câu chuyện hiện trong Studio
data/cliopatria/    Ranh giới lịch sử Cliopatria (CC BY 4.0)
tools/render.js     Xuất PNG / MP4
tools/fetch_image.py  Tải chân dung, cờ từ Wikimedia Commons kèm credit
tools/cliopatria.js   Tra cứu và nhập ranh giới lịch sử vào story
skill/              Skill "map-storytelling" cho Claude
docs/story-format.md  Mô tả đầy đủ định dạng story.json
```

## Xuất ảnh và video (dòng lệnh)
Cần Node 18+, Playwright và ffmpeg (nếu muốn MP4).
```bash
npm i playwright && npx playwright install chromium
```
```bash
node tools/render.js stories/great-northern-war
```
```bash
node tools/render.js stories/great-northern-war --lang en
```
```bash
node tools/render.js stories/great-northern-war --video --hold 7 --jobs 4
```
Video được dựng **từng khung hình một** theo đồng hồ ảo, 60 khung/giây: dù máy chậm, chuyển động vẫn mượt tuyệt đối và không rớt khung. `--jobs` là số trình duyệt chạy song song. `--scenes 3-6` để xuất thử vài cảnh. Kèm theo là `video/timeline.md`: mốc thời gian bắt đầu từng cảnh cùng lời dẫn, để khớp giọng đọc khi dựng.

## Nguồn dữ liệu và giấy phép
- **Ranh giới lịch sử**: [Cliopatria](https://github.com/Seshat-Global-History-Databank/cliopatria), Seshat Global History Databank, giấy phép **CC BY 4.0**, lưu ở `data/cliopatria/` (xem README trong đó). Khi đăng video **phải ghi**: "Ranh giới lịch sử: Cliopatria, Seshat Global History Databank (CC BY 4.0)".
- **Biên giới, bờ biển, sông, hồ**: [Natural Earth](https://www.naturalearthdata.com/) 1:50m và 1:10m, public domain, không bắt buộc ghi nguồn. Biên giới lấy qua gói `world-atlas` (ISC, xem `engine/lib/WORLD-ATLAS-LICENSE.txt`). Đã loại bỏ các hồ chứa nhân tạo.
- **Sông chi tiết nhập bằng nút 🌊 trong Studio**: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, giấy phép ODbL. Câu chuyện nào dùng dữ liệu này thì khi đăng video phải ghi "© OpenStreetMap contributors" trong phần mô tả.
- **Lớp tham khảo ranh giới lịch sử trong Studio**: [historical-basemaps](https://github.com/aourednik/historical-basemaps) (GPL-3.0). Chỉ được tải về để xem đối chiếu, **không lưu** vào repo hay story.
- **Cờ quốc gia**: [flag-icons](https://github.com/lipis/flag-icons), giấy phép MIT (`engine/flags/LICENSE-flag-icons.txt`).
- **Font**: Be Vietnam Pro, SIL Open Font License (`engine/fonts/OFL-LICENSE.txt`).
- **Thư viện**: d3, topojson-client (ISC).
- **Chân dung**: xem `stories/<tên>/images/CREDITS.md` của từng câu chuyện.
- Ranh giới lịch sử, kể cả của Cliopatria, vẫn chỉ là **một cách nhìn**. Với giai đoạn tranh chấp hoặc thời cổ, nên đối chiếu thêm các nguồn sử liệu khác.

## Bản đồ đúng tỉ lệ
Bản đồ dùng **phép chiếu đồng diện tích**: mọi nước được vẽ với diện tích đúng tỉ lệ thật.
- **Cảnh khu vực:** Lambert Azimuthal Equal-Area, đặt tâm ở giữa cảnh.
- **Cảnh toàn cầu:** Equal Earth.

So với phép chiếu cũ (nhìn từ vệ tinh), ở cảnh rộng châu Á cũ, Nhật Bản bị vẽ nhỏ đi khoảng 15%, Iran 13%, Pháp 13%. Phép chiếu mới đưa sai lệch diện tích về 0%. Bảng độ chính xác từng loại dữ liệu nằm ở `docs/story-format.md`, mục 9.
