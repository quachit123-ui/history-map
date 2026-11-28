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
   - **Dùng lại ranh giới có sẵn** trong các story khác (`territories`, `shapes`) trước khi vẽ mới.
   - Vùng vẽ mới phải đánh dấu là ước lượng trong lời dẫn hoặc khi báo lại cho người dùng.
4. **Ảnh**: `python3 tools/fetch_image.py "File:<tên trên Commons>" stories/<slug>/images/<id>.jpg`.
   - Ưu tiên ảnh Public domain; dán dòng credit vào `people.<id>.credit`.
   - Gặp lỗi 429 thì đợi rồi chạy lại.
5. **Xuất và tự kiểm tra**: `node tools/render.js stories/<slug>`, rồi mở từng PNG ra xem.
   - Sửa nhãn hoặc token chồng nhau, mũi tên sai hướng, lãnh thổ sai.
   - Lệnh phải in "Không có lỗi."
   - Video: thêm `--video --hold 6`.
6. **Định dạng JSON** trước khi commit, để file dễ đọc và dễ so sánh:
   `node -e "const {formatStory}=require('./engine/story-format.js');const f=process.argv[1];require('fs').writeFileSync(f,formatStory(JSON.parse(require('fs').readFileSync(f))))" stories/<slug>/story.json`
7. **Đẩy lên một nhánh riêng**, không đẩy thẳng vào `main`.
   - Báo người dùng mở Studio để duyệt và chỉnh ranh giới, vị trí.
   - Gửi lại ảnh PNG cho người dùng xem.
   - Thư mục `frames/` và `video/` bị gitignore; gửi file qua công cụ gửi file thay vì commit.

## Kiến trúc (đọc trước khi sửa code)
- `engine/map-engine.js` là bộ vẽ **duy nhất**, dùng chung cho Studio, Player và render. Sửa phong cách ở đây thì mọi nơi đều đổi theo.
  - `MapEngine.create(el,{story,base,editable,static})`.
  - Các hàm: `show(i,anim)`, `refresh()`, `refs()` (đối tượng có thể chỉnh, dùng trong Studio), `viewBBox()`, `project/invert`.
- `engine/story-format.js`: bộ định dạng JSON dùng chung.
- `studio/studio.js`: trình chỉnh sửa, ghi trực tiếp vào object story. Có hoàn tác và nháp tự lưu trong localStorage.
- `player.html?story=<path>&static=1` là trang mà `tools/render.js` chụp lại (qua một máy chủ HTTP cục bộ).
- `skill/map-storytelling/` là bản skill độc lập, có copy riêng của engine. Khi sửa `engine/`, chạy `tools/build-skill.sh` để đồng bộ.

## Lưu ý
- Lãnh thổ = `countries` (tên Natural Earth bằng tiếng Anh) + `add` − `remove`. Đa giác có thể là mảng toạ độ, hoặc tên một vùng trong `shapes` để dùng chung giữa nhiều lãnh thổ.
- Trình bày trung lập; không bịa chi tiết để hình đẹp hơn.
- Ghi nguồn dữ liệu khi đăng video: Natural Earth; hồ © OpenStreetMap contributors (ODbL); credit chân dung.
