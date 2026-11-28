# Khung kể chuyện cho video bản đồ lịch sử

## Mục lục
1. Mạch truyện chuẩn
2. Nhịp hình ảnh
3. Phân tích chiến lược (đưa vào lời dẫn)
4. Nhân quả nhiều tầng
5. Viết lời dẫn
6. Ví dụ storyboard

## 1. Mạch truyện chuẩn
1. **Móc câu** (1 cảnh): kết cục hoặc nghịch lý gây tò mò. Ví dụ: "Một vị vua 18 tuổi đánh bại đội quân gấp 3 lần…"
2. **Bối cảnh** (1–2 cảnh, góc nhìn xa): các phe, lãnh thổ, cán cân lực lượng. Mỗi phe được tô màu đúng lúc lời dẫn nhắc tới.
3. **Nguyên nhân** (1–3 cảnh): nguyên nhân sâu xa, nguyên nhân trực tiếp, rồi ngòi nổ, mỗi lớp gắn với một vùng trên bản đồ.
4. **Kế hoạch và huy động**: mục tiêu của mỗi bên; mũi tên nét đứt cho kế hoạch.
5. **Diễn biến**: chuỗi cảnh cận dùng `extends`, mỗi bước một ảnh: bố trí → đòn mở màn → bước ngoặt → truy kích.
6. **Kết quả**: lãnh thổ đổi màu (tạo id lãnh thổ mới cho giai đoạn sau), quân số tổn thất.
7. **Hệ quả và di sản** (góc nhìn xa): trật tự mới, ảnh hưởng lâu dài.

## 2. Nhịp hình ảnh
- Mỗi ảnh trên màn hình khoảng 4–10 giây lời dẫn. Đoạn dài thì tách thành nhiều bước.
- Mỗi ảnh mới chỉ nên **thêm một thông tin** so với ảnh trước: một mũi tên, một phe được tô màu, hoặc một nhân vật.
- Camera di chuyển theo câu chuyện: từ xa vào gần khi vào trận, từ gần ra xa khi nói về hệ quả. Hạn chế nhảy qua lại giữa hai vùng xa nhau.
- Danh nhân xuất hiện với thẻ lớn ở **lần đầu được giới thiệu**. Ở các cảnh sau, chỉ cần ảnh hình thoi nhỏ.

## 3. Phân tích chiến lược (đưa vào lời dẫn)
Với mỗi trận then chốt, trả lời được:
- **Mục tiêu**: mục tiêu chính trị và mục tiêu quân sự của từng bên (hai thứ này thường khác nhau).
- **Cán cân lực lượng**: quân số, chất lượng quân, kỵ binh, pháo binh, hải quân, tinh thần.
- **Địa hình**: sông, rừng, đèo, đầm lầy, thời tiết, đường tiếp tế. Vẽ chúng bằng `terrain`.
- **Quyết định then chốt**: chỉ huy chọn gì, còn phương án nào khác.
- **Sai lầm và may rủi**.
- **Vì sao thắng hoặc thua**, và trận đánh được ghi nhớ như bài học gì.

## 4. Nhân quả nhiều tầng
- **Sâu xa**: kinh tế, địa chính trị, tôn giáo, hệ thống liên minh.
- **Trực tiếp**: các quyết định, bất mãn gần đó.
- **Ngòi nổ**: một sự kiện cụ thể, thể hiện bằng một điểm trên bản đồ.
- **Kết quả**: ngắn hạn (lãnh thổ, tổn thất) và dài hạn (trật tự mới).

## 5. Viết lời dẫn
- Câu ngắn, giọng kể chuyện, động từ mạnh. Mỗi cảnh 1–3 câu.
- Nói đúng cái người xem đang thấy trên bản đồ ("mũi tên xanh này là…").
- Con số đi kèm ngữ cảnh ("10.000 người, chưa bằng một phần ba quân Nga").
- Nêu động cơ của cả hai bên. Nếu số liệu còn tranh cãi thì nói rõ, ví dụ "theo các ước tính".

## 6. Ví dụ storyboard (trận đơn)
| # | Cảnh | Góc nhìn | Trên bản đồ |
|---|---|---|---|
| 1 | Móc câu | xa | hai phe tô màu, nhãn năm |
| 2 | Vì sao đánh | khu vực | tuyến hành quân của bên tấn công |
| 3 | Nhân vật A | khu vực | ảnh hình thoi + thẻ lớn |
| 4 | Bố trí | cận | token hai bên, sông, rừng |
| 5 | Mở màn | cận, `extends` 4 | mũi tên tấn công |
| 6 | Bước ngoặt | cận, `extends` 5 | mũi tên đánh vào sườn + biểu tượng nổ |
| 7 | Truy kích | cận, `extends` 6 | mũi tên nét đứt rút lui |
| 8 | Hệ quả | xa | lãnh thổ đổi màu |
