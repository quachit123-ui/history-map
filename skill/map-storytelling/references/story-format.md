# Định dạng story.json

Mọi toạ độ là `[lon, lat]`, tức `[kinh độ, vĩ độ]`. Đông/Bắc mang dấu dương, Tây/Nam mang dấu âm.

## Mục lục
1. Khung tổng và vùng dùng chung (shapes)
2. factions — phe và cờ
3. territories — lãnh thổ
4. people — danh nhân
5. scenes — cảnh
6. Các lớp trong cảnh: places, armies, arrows, battles, terrain, people
7. extends — dựng trận ## 1. Khung tổng và vùng dùng chung (shapes)
Mỗi câu chuyện là một thư mục `stories/<tên>/` chứa `story.json` và `images/`. Đường dẫn ảnh trong file được tính từ thư mục đó.
```json
{
  "title": "…", "holdSeconds": 7,
  "factions": {…}, "territories": {…}, "people": {…},
  "shapes": { "INGRIA": [[27.6,59.5],[28.2,59.75],…] },
  "lakes": [],
  "scenes": [ … ]
}
```
- `holdSeconds`: số giây mỗi cảnh khi tự phát.
- `credits`: danh sách dòng ghi nguồn, để chép vào mô tả video.
- `shapes`: các vùng **có tên, dùng chung**. Mỗi vùng là vòng toạ độ `[[lon,lat],…]` hoặc hình GeoJSON `{"type":"MultiPolygon","coordinates":…}`; các vùng `CLIO:<Tên>@<năm>` được nhập từ Cliopatria. Trong `add`/`remove` của lãnh thổ, ghi tên vùng (`"INGRIA"`) thay vì chép lại toạ độ. Sửa vùng một lần thì mọi lãnh thổ dùng nó đều cập nhật.
- `lakes`: hồ tự vẽ thêm (hồ thật từ Natural Earth đã có sẵn).
- `hiddenLakes`: `[[lon,lat],…]`, ẩn các hồ của dữ liệu nền chứa những điểm này. Dùng cho **hồ chứa nhân tạo hiện đại** không tồn tại ở thời điểm câu chuyện (Studio: công cụ 🚫 Ẩn hồ hiện đại).
- `scaleBar`: `true` để hiện thước tỉ lệ (km) cho mọi cảnh; mỗi cảnh cũng có thể bật hoặc tắt riêng.
- Sửa trực quan bằng Studio (`index.html`). Nếu sửa tay, chạy bộ định dạng trong `CLAUDE.md` để file dễ đọc.

INGRIA = [[lon,lat],…]`) để dùng lại cho nhiều lãnh thổ.

## 2. factions — phe và cờ
```js
sweden: { name:"Thụy Điển", color:"#2f6bc8", flag:{type:"nordic", bg:"#1f5fae", cross:"#f6c300"} }
```
Màu nên đậm, bão hoà vừa phải, và các phe phải dễ phân biệt trên nền tối: đỏ `#d6423a`, xanh dương `#2f6bc8`, cam `#e3932f`, tím `#9a5cc6`, xanh lá `#3f9a54`, vàng `#d8b23a`, xanh ngọc `#2aa198`, nâu `#9c6b3f`.

Các kiểu `flag`:
| type | tham số | ví dụ |
|---|---|---|
| `country` | `code` (mã ISO 2 chữ: `vn`, `mn`, `cn`, `ru`, `se`, `fr`…) | **cờ quốc gia hiện đại, nên dùng mặc định** vì người xem dễ nhận ra; danh sách mã trong `engine/flags/countries.json` |
| `nordic` | `bg`, `cross` | Thụy Điển, Đan Mạch |
| `cross` | `bg`, `cross` | chữ thập giữa (Anh – St George) |
| `saltire` | `bg`, `cross` | chéo chữ X (hải quân Nga, Scotland) |
| `stripes-h` | `colors:[…]` | sọc ngang (Ba Lan, Nga 1700s, Hà Lan) |
| `stripes-v` | `colors:[…]` | sọc dọc (Pháp, Ý) |
| `circle` | `bg`, `fg` | mặt trời (Nhật) |
| `star` | `bg`, `fg` | ngôi sao (Việt Nam) |
| `crescent` | `bg`, `fg` | trăng lưỡi liềm (Ottoman) |
| `letter` | `bg`, `fg`, `text` | chữ viết tắt |
| `image` | `src`, `zoom?`, `bg?` | huy hiệu/cờ tải về, ví dụ `images/eagle.png` |

## 3. territories — lãnh thổ
**Cách chính xác nhất: nhập ranh giới lịch sử từ Cliopatria** (dữ liệu đã được sử gia duyệt, CC BY 4.0):
```bash
node tools/cliopatria.js search 1700 swed
```
```bash
node tools/cliopatria.js import 1700 "Swedish Empire" stories/<tên>/story.json --territory sweden1700 --faction sweden --label "Đế quốc Thụy Điển"
```
Trong Studio: tab **Lãnh thổ**, mục 🏛 Ranh giới lịch sử. Sau khi nhập vẫn sửa được từng điểm, và có thể cộng/trừ thêm vùng.

```js
russia1700: { faction:"russia", label:"Nga Sa hoàng", labelAt:[45,60.5], labelSize:72, emblem:true,
  countries:["Russia"], add:[LEFT_BANK_UA], remove:[INGRIA, KALININGRAD] }
```
- `countries`: tên nước hiện đại theo Natural Earth, bằng tiếng Anh, ví dụ "United States of America", "Vietnam", "China", "Russia", "Germany", "France", "United Kingdom", "Turkey", "Iran", "Egypt". Tên sai sẽ hiện cảnh báo khi render. Trong Studio, rê chuột lên bản đồ: thanh trạng thái hiện tên nước hiện đại tại vị trí đó.
- `add` / `remove`: danh sách đa giác `[[lon,lat],…]` hoặc tên vùng trong `shapes`. Tự đóng vòng, tự cắt theo bờ biển, nên phần nằm ngoài biển không sao.
- `label`, `labelAt`, `labelSize` (mặc định 64): tên lớn chữ nghiêng in hoa. `emblem:false` để ẩn biểu tượng cờ hình thoi phía trên tên.
- Cùng một vùng ở các thời điểm khác nhau thì tạo nhiều id (`russia1700`, `russia1721`). Lãnh thổ liệt kê sau trong cảnh sẽ được vẽ đè lên lãnh thổ liệt kê trước.
- Vùng còn tồn tại hôm nay (Việt Nam, Pháp…) thì dùng `countries`. Đế chế đã biến mất thì ghép nhiều nước, cộng/trừ thêm đa giác.

## 4. people — danh nhân
```js
charles12: { name:"Charles XII", years:"1697 – 1718", faction:"sweden",
  image:"images/charles12.jpg", credit:"David von Krafft – Public domain" }
```
`years` có thể là năm sinh–mất hoặc năm trị vì, miễn là nhất quán trong cả video. Không có `image` thì hiện chữ cái đầu trên nền màu phe.

## 5. scenes — cảnh
```js
{ id:"narva", year:"1700", heading:"Trận Narva",
  bbox:[24.2,58.0,29.6,60.0],                  // [tây, nam, đông, bắc] — vùng camera nhìn vào
  territories:["russia1700","sweden1700"],      // chỉ những vùng đang được nhắc tới
  hideLabels:["russia1700"],                    // ẩn tên lãnh thổ trong cảnh này (tuỳ chọn)
  places:[…], armies:[…], arrows:[…], battles:[…], terrain:[…], people:[…],
  narration:"Lời dẫn cho cảnh này…" }
```
- `year`: nhãn vàng ở giữa dưới. Để trống thì ẩn.
- `scaleBar`: `true`/`false`, thước tỉ lệ km ở góc dưới trái. Nên bật cho cảnh cận trận đánh.
- `dataRivers`: `true` để hiện sông của dữ liệu nền (**mặc định tắt** cho bản đồ gọn). Có thể đặt cho cả story hoặc từng cảnh.
- `projection`: thường để trống. Mặc định là Lambert đồng diện tích cho cảnh khu vực, Equal Earth khi bbox rộng từ 140° kinh độ trở lên. Ép kiểu bằng `"region"` hoặc `"world"`.
- `heading`: tiêu đề chương ở góc trên trái. Để trống thì ẩn. Chỉ nên dùng khi mở đầu một trận hoặc một chương.
- Camera dùng phép chiếu trực giao (nhìn như từ vệ tinh), tự căn vùng `bbox` vào khung hình. Phía dưới chừa chỗ cho nhãn năm; khi có thẻ chân dung thì bản đồ tự dồn sang trái.

## 6. Các lớp trong cảnh
**places**: `{name:"Narva", at:[28.19,59.38], type:"fort", anchor:"right"}`
- `type`: `city` (chấm), `capital` (sao), `fort` (pháo đài), `none` (chỉ có nhãn).
- `anchor`: `right` | `left` | `top` | `bottom`.

**armies**: `{faction:"russia", at:[27.98,59.35], n:5, formation:"arc", angle:180, label:"35 000", labelAt:"below", size:26, flag:{…}}`
- `n`: số token (1–10).
- `formation`: `cluster` (mặc định), `line`, `arc`.
- `angle`: hướng tính bằng độ. 0 là sang phải (đông), 90 là xuống dưới. Với `arc`, đây là hướng phần lồi của vòng cung.
- `flag`: ghi đè cờ của phe, ví dụ một đạo quân lính đánh thuê.

**arrows**: `{faction:"sweden", path:[[lon,lat],…], style:"dashed", label:"Phản công", labelPos:.5, width:14, color:"#…"}`
- `path`: 2–8 điểm; đường đi tự được làm mượt.
- `style:"dashed"` cho rút lui, phản công hoặc kế hoạch chưa thực hiện.

**battles**: `{at:[lon,lat], size:1, label:"…"}`: biểu tượng nổ vàng.

**terrain** (vẽ dưới các lớp khác; dùng cho cảnh cận):
- `{type:"river", path:[…], label:"Sông Vorskla", labelPos:.3, width:11}`: một đường, tự làm mượt.
- `{type:"river", paths:[[…],[…]], label:"…", source:"© OpenStreetMap contributors (ODbL)"}`: nhiều đoạn chi tiết, thường do nút 🌊 OSM trong Studio tạo ra.
- `{type:"forest", area:[…]}`, `{type:"marsh", area:[…]}`
- `{type:"zone", area:[…], color:"#fff", opacity:.25, label:"…"}`: vùng tuỳ ý viền nét đứt (vùng chiếm đóng, chiến tuyến, khu phi quân sự…)
- `{type:"redoubts", faction:"russia", points:[…]}`: chuỗi đồn luỹ hình thoi

**people** (trong cảnh): `{id:"charles12", at:[lon,lat], card:true, size:118}`
- Bỏ `at` nếu chỉ muốn hiện thẻ lớn.
- Mỗi cảnh chỉ hiện một thẻ: thẻ của người đầu tiên có `card:true`.

## 7. extends — dựng trận theo từng bước
```js
{ id:"buoc-1", bbox:[…], territories:[…], armies:[…], arrows:[A] },
{ id:"buoc-2", extends:"buoc-1", arrows:[B], battles:[X] },          // hiện A + B + X
{ id:"buoc-3", extends:"buoc-2", arrows:[C], year:"1710" }           // A + B + C + X, đổi năm
```
- Các danh sách `places`, `armies`, `arrows`, `battles`, `terrain` được nối thêm vào danh sách của cảnh cha. Phần kế thừa không chạy lại hiệu ứng.
- `people`: nếu không khai báo thì kế thừa; nếu khai báo thì thay thế hoàn toàn.
- Muốn bỏ hết danh sách cũ của một loại: thêm `replace_arrows:true` (tương tự `replace_armies`, `replace_places`…).
- Các trường khác (`year`, `heading`, `bbox`, `territories`, `narration`) thì ghi đè lên cảnh cha.

## 8. Mẹo bố cục
- Nhìn ảnh đã xuất rồi chỉnh. Đừng đoán khoảng cách bằng độ: ở cảnh xa, 1° chỉ vài chục pixel; ở cảnh cận, 1° có thể hàng nghìn pixel.
- Hai đội quân đối đầu: đặt cách nhau khoảng 3–4 lần đường kính token, biểu tượng nổ ở giữa.
- Nhãn địa danh nên đặt ở phía ít vật thể. Hộp quân số đặt phía đối diện mũi tên.
- Mũi tên nên dừng trước token hoặc biểu tượng đích khoảng 1 bán kính.
- Mỗi cảnh không quá khoảng 8 nhãn.

## 9. Độ chính xác của bản đồ nền
| Dữ liệu | Nguồn | Độ chính xác | Dùng khi |
|---|---|---|---|
| Biên giới, bờ biển 1:50m | Natural Earth | vài km | cảnh xa (châu lục, khu vực) |
| Biên giới, bờ biển 1:10m | Natural Earth | ~1–2 km | tự bật khi phóng gần (bán kính địa cầu > 2600 px) |
| Hồ 1:10m (+ bổ sung châu Âu, Bắc Mỹ) | Natural Earth | ~1–2 km | luôn hiện; sông dữ liệu tắt mặc định (`dataRivers`) |
| Ranh giới lịch sử | Cliopatria (Seshat), CC BY 4.0 | biên giới đất liền theo nghiên cứu sử học; bờ biển được cắt theo Natural Earth | mọi cảnh có lãnh thổ lịch sử |
| Sông, suối, kênh chi tiết | OpenStreetMap (nút 🌊 trong Studio) | vài chục mét | cảnh cận trận đánh |

- Natural Earth là dữ liệu **hiện đại**. Với câu chuyện cổ, cần kiểm tra những gì đã thay đổi: hồ chứa xây sau này (ẩn bằng `hiddenLakes`), sông đổi dòng, bờ biển và cửa sông bồi lấp. Ví dụ: cửa sông Bạch Đằng năm 1288 khác xa hiện nay. Những chỗ này phải vẽ lại bằng `terrain` dựa trên nghiên cứu, và ghi rõ là ước lượng.
- **Phép chiếu đồng diện tích**: diện tích mọi nước đúng tỉ lệ thật ở mọi chỗ trong khung hình. Cảnh khu vực dùng Lambert Azimuthal Equal-Area đặt tâm giữa cảnh (hình dạng gần như đúng quanh tâm; ở cách tâm 30° lệch khoảng 3,5% theo mỗi chiều). Cảnh toàn cầu dùng Equal Earth. Phép trực giao cũ làm các nước ở rìa nhỏ đi tới khoảng 15%. Thước tỉ lệ đo khoảng cách thật trên mặt cầu ở giữa khung hình.
- Studio hiển thị "1 px ≈ … m" ở thanh trạng thái, và cảnh báo khi đã phóng gần hơn độ chính xác của dữ liệu nền.

## 10. Chữ song ngữ (Việt – Anh)
Mọi trường chữ (`name`, `label`, `heading`, `narration`, `year`, `years`, `title`, `credits`, chữ của cờ `letter`) có thể là:
- một chuỗi, nghĩa là chỉ có tiếng Việt; hoặc
- một object song ngữ: `{"vi":"Trận Bạch Đằng","en":"Battle of Bạch Đằng"}`.

Toạ độ, màu sắc và bố cục dùng chung cho cả hai ngôn ngữ, nên chỉnh vị trí một lần là cả hai bản cùng đổi.
- **Xuất bản tiếng Anh:** `node tools/render.js stories/<tên> --lang en`, kết quả ở `frames-en/` (hoặc `video-en/` khi xuất video).
- **Trình chiếu:** `player.html?story=…&lang=en`.
- **Studio:** ô ngôn ngữ trên thanh tiêu đề. Mỗi ô chữ ghi vào đúng ngôn ngữ đang chọn và hiện bản ngôn ngữ kia ngay bên dưới để đối chiếu.
- Trường nào chưa có bản tiếng Anh thì tự hiện tiếng Việt.
- Quy ước: bản tiếng Anh viết **không dấu** (Thang Long, Bach Dang, Tran Hung Dao, Dai Viet), cả địa danh, tên riêng lẫn tiêu đề.
