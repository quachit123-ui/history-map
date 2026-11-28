# Hướng dẫn cho Claude trong repo này

Repo của người dùng (giao tiếp bằng **tiếng Việt**) để làm ảnh và video bản đồ lịch sử phong cách YouTube. Khi người dùng nhờ "làm video/ảnh bản đồ về X", "kể về trận Y", "tại sao Z thua", làm theo quy trình dưới đây.

## Quy trình làm một câu chuyện
1. **Nghiên cứu**: ngày tháng, quân số (ghi "~" nếu các nguồn chênh nhau), tuyến hành quân, vị trí trận đánh, nhân vật. Toạ độ luôn là `[lon, lat]`.
2. **Storyboard**: mỗi cảnh làm một việc.
   - Cảnh xa dùng cho lãnh thổ và tuyến hành quân dài; không đặt token quân ở cảnh xa.
   - Cảnh cận dùng cho trận đánh: token, quân số, `terrain` (sông, rừng, đồn luỹ).
   - Diễn biến từng bước thì dùng `extends`.
   - Mỗi cảnh chỉ tô các lãnh thổ đang được nhắc tới.
   - Danh nhân có ảnh hình thoi trên bản đồ, kèm `card:true` ở lần xuất hiện chính.
3. **Tạo** `stories/<slug>/story.json` theo `docs/story-format.md`, rồi thêm vào `stories/index.json`.
   - **Ranh giới lãnh thổ: luôn nhập từ Cliopatria trước** (`node tools/cliopatria.js search <năm> <tên>`, rồi `import`). Mỗi mốc năm quan trọng nhập một bản, vì ranh giới thay đổi theo thời gian. Chỉ vẽ tay hoặc ghép nước hiện đại khi Cliopatria không có, và ghi rõ là ước lượng.
   - Thêm `credits` vào story (Cliopatria CC BY 4.0, Natural Earth, credit chân dung).
   - **Dùng lại ranh giới có sẵn** trong các story khác (`territories`, `shapes`) trước khi vẽ mới.
   - Vùng vẽ mới phải đánh dấu là ước lượng trong lời dẫn hoặc khi báo lại cho người dùng.
4. **Ảnh**: `python3 tools/fetch_image.py "File:<tên trên Commons>" stories/<slug>/images/<id>.jpg`.
   - Ưu tiên ảnh Public domain; dán dòng credit vào `people.<id>.credit`.
   - Gặp lỗi 429 thì đợi rồi chạy lại.
5. **Xuất và tự kiểm tra**: `node tools/render.js stories/<slug>`, rồi mở từng PNG ra xem.
   - Sửa nhãn hoặc token chồng nhau, mũi tên sai hướng, lãnh thổ sai.
   - Lệnh phải in "Không có lỗi."
   - Video: `node tools/render.js stories/<slug> --video [--hold 7] [--jobs 4] [--scenes 3-6]`.
     - Video được xuất **từng khung hình theo đồng hồ ảo**, 60 khung/giây, không rớt khung, các cảnh chạy song song.
     - Kèm theo là `video/timeline.md`: mốc thời gian từng cảnh, để khớp giọng đọc.
     - Mỗi khung mất khoảng 0,2–0,5 giây, nên chạy ngầm (`run_in_background`).
     - Không quay màn hình theo thời gian thật: video sẽ bị giật.
6. **Định dạng JSON** trước khi commit, để file dễ đọc và dễ so sánh:
   `node -e "const {formatStory}=require('./engine/story-format.js');const f=process.argv[1];require('fs').writeFileSync(f,formatStory(JSON.parse(require('fs').readFileSync(f))))" stories/<slug>/story.json`
7. **Đẩy lên một nhánh riêng**, không đẩy thẳng vào `main`.
   - Báo người dùng mở Studio để duyệt và chỉnh ranh giới, vị trí.
   - Gửi lại ảnh PNG cho người dùng xem.
   - Thư mục `frames/` và `video/` bị gitignore; gửi file qua công cụ gửi file thay vì commit.

## Độ chính xác (bắt buộc kiểm tra)
- Toạ độ địa danh, pháo đài, cầu, bến đò: lấy từ nguồn có toạ độ (Wikipedia/Wikidata) và kiểm tra lại trên ảnh xuất ra.
- Phép chiếu là **đồng diện tích** (diện tích đúng tỉ lệ); đừng đổi sang phép chiếu khác nếu người dùng không yêu cầu.
- Sông của dữ liệu nền **tắt mặc định**, vì người dùng muốn bản đồ gọn. Chỉ bật `dataRivers` khi sông là một phần của câu chuyện.
- Bản đồ nền là Natural Earth **hiện đại**, độ chính xác khoảng 1–2 km (bảng ở `docs/story-format.md`, mục 9). Ở cảnh cận trận đánh:
  - bật `scaleBar`;
  - sông nhỏ và địa hình thì vẽ bằng `terrain` theo sơ đồ trận đánh, hoặc nhờ người dùng bấm 🌊 OSM trong Studio. Máy chủ OSM có thể bị chặn từ môi trường cloud.
- Kiểm tra **những gì không đúng thời điểm**: hồ chứa xây sau này (thêm điểm vào `hiddenLakes`), sông đổi dòng, bờ biển và cửa sông bồi lấp, kênh đào hiện đại.
- Chỉ dùng ranh giới tham khảo historical-basemaps (GPL-3.0) để đối chiếu. Không chép toạ độ của nó vào story.

## Kiến trúc (đọc trước khi sửa code)
- Dữ liệu nền: `engine/lib/world-50m.js` (nạp sẵn), `world-10m.json`, `water-50m.json`, `water-10m.json` (tải khi cần; tạo từ Natural Earth bằng mapshaper, đã bỏ hồ chứa nhân tạo).
- `engine/map-engine.js` là bộ vẽ **duy nhất**, dùng chung cho Studio, Player và render. Sửa phong cách ở đây thì mọi nơi đều đổi theo.
  - `MapEngine.create(el,{story,base,editable,static})`.
  - Các hàm: `show(i,anim)`, `refresh()`, `refs()` (đối tượng có thể chỉnh, dùng trong Studio), `viewBBox()`, `project/invert`.
- `engine/story-format.js`: bộ định dạng JSON dùng chung.
- `studio/studio.js`: trình chỉnh sửa, ghi trực tiếp vào object story. Có hoàn tác và nháp tự lưu trong localStorage.
- `player.html?story=<path>&static=1` là trang mà `tools/render.js` chụp lại (qua một máy chủ HTTP cục bộ).
- `skill/map-storytelling/` là bản skill độc lập, có copy riêng của engine. Khi sửa `engine/`, chạy `tools/build-skill.sh` để đồng bộ.

## Lưu ý
- **Song ngữ:** mọi câu chuyện viết cả tiếng Việt và tiếng Anh (`{"vi":…, "en":…}` cho tên, nhãn, tiêu đề, lời dẫn). Bản tiếng Anh xuất bằng `--lang en`.
  - Bản tiếng Anh viết **không dấu**, kể cả địa danh, tên riêng và tiêu đề (Thang Long, Bach Dang, Tran Hung Dao, Dai Viet, Parnu).
- **Cờ:** dùng cờ quốc gia hiện đại (`{"type":"country","code":"vn"}`) cho dễ nhận biết.
  - Chính thể không có quốc gia kế tục rõ ràng (vd Chiêm Thành) thì dùng biểu tượng riêng (`letter`) và nói rõ với người dùng.
  - Ví dụ cách chọn: Đại Việt → cờ Việt Nam; nhà Nguyên/Mông Cổ → cờ Mông Cổ (có thể đổi sang cờ Trung Quốc nếu người dùng muốn).
- Lãnh thổ = `countries` (tên Natural Earth bằng tiếng Anh) + `add` − `remove`. Đa giác có thể là mảng toạ độ, hoặc tên một vùng trong `shapes` để dùng chung giữa nhiều lãnh thổ.
- Trình bày trung lập; không bịa chi tiết để hình đẹp hơn.
- Ghi nguồn dữ liệu khi đăng video: Cliopatria, Seshat Global History Databank (CC BY 4.0); Natural Earth; credit chân dung; "© OpenStreetMap contributors" nếu câu chuyện có sông nhập từ OSM.
