---
name: map-storytelling
description: Tạo khung hình và video bản đồ phong cách kênh lịch sử YouTube (1920×1080, nền tối, lãnh thổ tô màu viền kem) để kể chuyện các cuộc chiến, trận đánh, chiến dịch, đế chế, nhân vật. Lãnh thổ được tô màu khi nhắc tới, đạo quân là token tròn mang cờ, danh tướng có ảnh hình thoi kèm thẻ chân dung lớn, mũi tên thể hiện diễn biến trận đánh, nhãn năm ở dưới. Xuất PNG từng cảnh, lời dẫn, video MP4; chỉnh sửa trực quan bằng History Map Studio. Dùng skill này bất cứ khi nào người dùng muốn làm ảnh/video bản đồ, kể lại hoặc phân tích một trận đánh, cuộc chiến, sự kiện lịch sử bằng bản đồ, hay nhắc tới "bản đồ lịch sử", "map video", "history map", "battle map", "kể chuyện bằng bản đồ", "diễn biến trận đánh", "tại sao X thắng/thua", kể cả khi họ không nói rõ là cần bản đồ.
---

# Kể chuyện lịch sử bằng bản đồ (History Map Studio)

## Chọn nơi làm việc
- **Nếu repo `history-map` của người dùng có trong workspace** (có `engine/map-engine.js` và `CLAUDE.md`): làm việc trực tiếp trong repo, theo `CLAUDE.md` của repo. Đó là nguồn chuẩn, có thư viện ranh giới đã được người dùng duyệt.
- **Nếu không có repo**: copy `assets/project-template/` thành thư mục dự án (cấu trúc giống hệt repo) rồi làm tương tự. Không có Studio để chỉnh trực quan, nên phải tự kiểm tra kỹ bằng ảnh xuất ra.

## Phong cách (giữ nguyên trong mọi video)
- **Phép chiếu đồng diện tích** (diện tích các nước đúng tỉ lệ thật). Sông dữ liệu tắt mặc định cho bản đồ gọn.
- **Song ngữ Việt–Anh**: mọi chữ viết dạng `{"vi":…,"en":…}`; xuất tiếng Anh bằng `--lang en`. Bản tiếng Anh viết không dấu (Thang Long, Tran Hung Dao, Dai Viet).
- **Cờ quốc gia hiện đại** (`{"type":"country","code":"vn"}`) cho token quân và biểu tượng lãnh thổ.
- **Nền và lãnh thổ:** nền tối; lãnh thổ màu đậm, viền kem. **Chỉ tô màu vùng đang được nhắc tới**; phần còn lại để xám.
- **Đạo quân:** token tròn viền kem, bên trong là cờ của phe; xếp cụm, hàng hoặc vòng cung, kèm hộp quân số.
- **Danh nhân:** ảnh hình thoi trên bản đồ, kèm thẻ chân dung lớn bên phải (tên chữ nghiêng, năm màu vàng, credit).
- **Mũi tên và biểu tượng:** mũi tên dày nét liền cho tấn công, nét đứt cho rút lui hoặc phản công. Biểu tượng nổ cho trận đánh, pháo đài cho thành trì, nhãn địa danh hộp trắng.
- **Nhãn năm** đặt ở giữa phía dưới.
- **Không có khung chữ** trên ảnh. Phân tích (nguyên nhân, chiến lược, kết quả, "tại sao") nằm trong lời dẫn `narration`, được xuất ra `script.md`.

## Quy trình
1. **Phạm vi**: chủ đề, khung thời gian, ngôn ngữ nhãn (mặc định theo người dùng), khoảng 6–15 cảnh.
2. **Nghiên cứu và kiểm chứng**: ngày tháng, quân số, địa điểm, nhân vật. Toạ độ `[lon, lat]`. Dựng mạch truyện theo `references/storytelling-framework.md`.
3. **Storyboard**:
   - Cảnh xa: lãnh thổ, hành quân.
   - Cảnh cận: trận đánh với token, `terrain`.
   - Diễn biến: `extends`, mỗi bước một ảnh.
   - Mỗi cảnh làm đúng một việc.
4. **Viết** `stories/<slug>/story.json` theo `references/story-format.md`, rồi thêm vào `stories/index.json`.
   - **Ranh giới lãnh thổ: nhập từ Cliopatria** (dữ liệu sử học, CC BY 4.0): `node tools/cliopatria.js search <năm> <tên>`, rồi `node tools/cliopatria.js import <năm> "<Tên>" stories/<slug>/story.json --territory <id> --faction <phe> --label "<nhãn>"`. Mỗi mốc năm quan trọng nhập một bản riêng.
   - Chỉ vẽ tay khi Cliopatria không có, và ghi rõ là ước lượng.
   - Dùng lại `territories`/`shapes` có sẵn trước khi tạo mới.
5. **Ảnh**: `python3 tools/fetch_image.py "File:…" stories/<slug>/images/<id>.jpg`. Ưu tiên ảnh Public domain và ghi credit.
6. **Xuất**: `node tools/render.js stories/<slug>` cho PNG và `script.md`; thêm `--video --hold 6` cho MP4. Cần Playwright: `npm i playwright && npx playwright install chromium`.
7. **Tự kiểm tra từng PNG**:
   - Lỗi thường gặp: nhãn hoặc token chồng nhau, nhầm thứ tự lon/lat, tên nước sai (lệnh xuất sẽ in cảnh báo), khe hở giữa các vùng.
   - Token chen chúc thì tách thành cảnh cận.
   - Lệnh xuất phải in "Không có lỗi."
8. **Giao**:
   - Gửi PNG, `script.md`, MP4.
   - Nếu làm trong repo: đẩy lên một nhánh và mời người dùng duyệt, chỉnh trong Studio.
   - Ghi rõ vùng nào là ranh giới ước lượng, số liệu nào còn tranh cãi.
   - Nguồn dữ liệu cần ghi trong mô tả video: Cliopatria, Seshat Global History Databank (CC BY 4.0); Natural Earth; credit chân dung; thêm "© OpenStreetMap contributors" nếu câu chuyện có sông nhập từ OSM.

## Nguyên tắc nội dung
- Trung lập: nêu động cơ của cả hai phía; với chủ đề còn tranh cãi, nêu các cách nhìn khác nhau.
- Lời dẫn phải giải thích **tại sao**: địa hình, hậu cần, thời tiết, quyết định của chỉ huy, cán cân lực lượng.
- Màu mỗi phe giữ nguyên trong cả video. Không bịa chi tiết để hình đẹp hơn.

## Tệp
- `assets/project-template/`: engine, `player.html`, `tools/render.js`, `tools/fetch_image.py`, `tools/cliopatria.js`, `data/cliopatria/` (ranh giới lịch sử), story mẫu (Đại chiến Bắc Âu).
- `references/story-format.md`: mọi trường của `story.json`.
- `references/storytelling-framework.md`: mạch truyện, phân tích chiến lược, viết lời dẫn.
