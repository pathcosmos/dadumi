<p align="center"><img src="docs/images/logo.png" width="128" alt="Biểu tượng Dadumi"></p>

# Dadumi (다듬이)

[English](README.en.md) · [한국어](README.md) · [日本語](README.ja.md) · [简体中文](README.zh-Hans.md) · [繁體中文](README.zh-Hant.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português (Brasil)](README.pt-BR.md) · [Italiano](README.it.md) · [Русский](README.ru.md) · [Polski](README.pl.md) · [Nederlands](README.nl.md) · **Tiếng Việt** · [ไทย](README.th.md) · [Bahasa Indonesia](README.id.md)

> **Cut. Refine. Create.** — trình chỉnh sửa video gọn nhẹ cho macOS để cắt, chỉnh và hoàn thiện · bởi pathcosmos

**Nối nhiều video, cắt bỏ phần không cần, lồng nhạc thay cho âm thanh gốc, tự động chỉnh màu và mã hóa — tất cả trên một màn hình, trong một trình chỉnh sửa video gọn nhẹ cho macOS.**

<p align="center">
  <a href="https://github.com/pathcosmos/dadumi/releases/latest"><img src="https://img.shields.io/github/v/release/pathcosmos/dadumi?label=t%E1%BA%A3i%20v%E1%BB%81&style=for-the-badge" alt="Tải phiên bản mới nhất"></a>
</p>

<p align="center"><b><a href="https://github.com/pathcosmos/dadumi/releases/latest">⬇ Tải phiên bản mới nhất (.dmg)</a></b><br>Mac dùng Apple Silicon · macOS 13 trở lên · ký bằng Developer ID và được Apple công chứng · miễn phí (MIT)</p>

Trên trang phát hành, hãy tải `Dadumi_<version>_aarch64.dmg` trong mục **Assets**. ffmpeg đã có sẵn trong ứng dụng nên không cần cài thêm gì. Về cách cài đặt và các quyền được hỏi khi chạy lần đầu, xem [Cài đặt và lần chạy đầu tiên](#cài-đặt-và-lần-chạy-đầu-tiên).

Dadumi được làm cho công việc lặp đi lặp lại "nhiều tệp đã quay → một video sẵn sàng tải lên", như cảnh quay du lịch hay quay khi lái xe. Những bước bạn phải làm lại mỗi lần trong một trình chỉnh sửa nặng — tạo clip phức hợp, cắt, xóa rãnh giọng nói, nối nhạc và khớp với độ dài video, tự động chỉnh màu, thêm vào hàng đợi render — chỉ còn vài cú bấm.

![Cửa sổ chính của Dadumi](docs/images/main.jpg)

> Trái: cách xuất, danh sách clip (gồm cả clip phức hợp) và danh sách nhạc · Giữa: bản xem trước đã chỉnh màu và một dòng thời gian duy nhất (rãnh video và rãnh nhạc) · Phải: thiết lập xuất và hàng đợi mã hóa
>
> Ảnh chụp màn hình hiển thị giao diện tiếng Hàn. Ứng dụng có thể hiển thị bằng 16 ngôn ngữ — xem [Ngôn ngữ](#ngôn-ngữ).
>
> README này được dịch từ bản tiếng Hàn và tiếng Anh, và chưa được người bản ngữ xem lại.

---

## Tổng quan nhanh

| Việc bạn từng làm (trong một trình chỉnh sửa thông thường) | Trong Dadumi |
|---|---|
| Đặt các tệp lên dòng thời gian và gộp thành clip phức hợp | Thả tệp vào là chúng được nối theo thứ tự; "Gộp tất cả" biến chúng thành một clip |
| Cắt bằng dao, xóa, rồi lấp khoảng trống | Cắt bằng `B` và nhấn `Delete` — đoạn phía sau tự dồn lên |
| Gộp lại thành clip phức hợp lần nữa | Chạy lại "Tạo clip phức hợp" là các đoạn đã tách được nối lại |
| Xóa rãnh giọng nói gốc | Mặc định âm thanh gốc bị bỏ và chỉ dùng nhạc. Bạn cũng có thể giữ âm thanh gốc và trộn với nhạc (có chỉnh âm lượng) |
| Nối các bài hát và cắt cho vừa độ dài video | Nhạc lấp đầy video theo thứ tự danh sách hoặc ngẫu nhiên (lặp lại nếu cần) và bị cắt ở cuối video; chọn bài mở đầu; tăng dần và giảm dần |
| Bấm nút chỉnh màu "Auto" | Một mức chỉnh cố định cho mỗi clip (tệp hoặc clip phức hợp), 6 kiểu |
| Xuất từng tệp riêng | Cách xuất "Riêng từng clip" — mỗi clip một video với cùng nhạc và thiết lập |
| Thêm vào hàng đợi render và mã hóa | Thêm vào hàng đợi → mã hóa bằng phần cứng, chất lượng tự điều chỉnh cho từng video |

---

## Tính năng

### 1. Chỉnh sửa — một dòng thời gian duy nhất

- Các tệp video bạn thêm vào được nối theo thứ tự thành một dòng thời gian. Đổi thứ tự clip bằng ↑ ↓ trong danh sách.
- **Tách (`B`)**: tách đoạn tại đầu phát.
- **Xóa và dồn (`Delete`)**: xóa đoạn đang chọn thì các đoạn phía sau được kéo lên để phát ngay sau đó.
- **Cắt bỏ khoảng (`I` / `O`)**: đánh dấu điểm đầu và điểm cuối rồi xóa riêng khoảng đó trong một lần.
- **Cắt tỉa đoạn**: kéo một trong hai đầu của đoạn để đổi độ dài.
- **Dải hình (filmstrip)**: mỗi đoạn trên rãnh video hiển thị các hình nhỏ của cảnh quay (dải mỏng phía trên giữ màu của tệp). Di chuột trên dòng thời gian để xem cảnh và thời điểm tại vị trí đó ngay phía trên; khi kéo cũng hiện, nên bạn biết mình đang ở đâu trước khi tệp gốc 4K kịp cập nhật. Hình được tạo ngầm theo hai bước khi bạn thêm tệp. Trước tiên, **các phần mà dòng thời gian dùng** (cộng 5 giây quanh mỗi đoạn) được tạo khoảng 40 hình cho mỗi tệp bằng cách nhảy thẳng tới các thời điểm đó (15–25 giây mỗi tệp, kể cả tệp gốc 4K dài 30 phút trên thẻ SD). Khi mọi tệp đã xong bước này, toàn bộ tệp được đọc theo thứ tự để lấy một hình mỗi 2 giây (chỉ đọc keyframe: khoảng 1 giây cho mỗi phút 4K trên SSD trong, hơn 20 phút cho tệp gốc 30 phút trên thẻ SD). Hình hiện ra ngay khi tạo xong, chỗ nào chưa có hình thì giữ thanh màu trơn của clip. Nếu bạn kéo dài một đoạn sang phần chưa có hình, phần đó lại được ưu tiên tạo trước. Hình đã tạo được lưu trong thư mục cache của ứng dụng (`~/Library/Caches/com.pathcosmos.dadumi/thumbs`) để lần sau hiện ngay. Hình không dùng trong 60 ngày và phần vượt quá 1 GB sẽ bị xóa khi ứng dụng khởi động.
- **Clip phức hợp**: gộp các đoạn đã chọn (kể cả từ nhiều tệp) hoặc toàn bộ dòng thời gian thành một clip. Nó hiện thành một dòng trong danh sách bên trái và được di chuyển, gỡ bỏ, chỉnh màu như một khối. Vẫn có thể tách và xóa bên trong, và chạy lại "Tạo clip phức hợp" sẽ nối các đoạn đã tách. Đây là bước gộp cuối cùng để mã hóa nên **không thể tách nhóm** (chỉ clip phức hợp vừa tạo mới hoàn tác được); Dadumi sẽ giải thích những gì thay đổi và hỏi xác nhận trước.
- **Cách xuất**: khi có từ hai clip trở lên, chọn phía trên danh sách bên trái giữa **Nối thành một** (cả dòng thời gian thành một video) và **Riêng từng clip** (mỗi clip một video với cùng nhạc và thiết lập). Lựa chọn được lưu trong tệp dự án, và "Thêm vào hàng đợi" tạo tác vụ theo cách này. Mỗi tác vụ trong hàng đợi cho biết nó đến từ dự án nào và theo cách nào (với Riêng từng clip thì là clip nào).
- Bấm vào một đoạn để chọn, `Shift`/`⌘`-bấm để chọn nhiều, bấm chuột phải để mở menu.
- Hoàn tác / Làm lại (`⌘Z` / `⇧⌘Z`).

![Dải hình trên dòng thời gian và xem trước vị trí](docs/images/timeline-preview.jpg)

> Mỗi đoạn trên rãnh video hiển thị dải hình các cảnh tại vị trí đó (dải màu của tệp ở trên, clip phức hợp đang chọn có viền trắng), bên dưới là rãnh nhạc và dạng sóng. Cảnh và thời điểm (0:55.21) dưới con trỏ chuột hiện ngay phía trên dòng thời gian

### 2. Nhạc — thay hoặc trộn âm thanh gốc, khớp với độ dài

![Bảng nhạc và dòng thời gian](docs/images/music.jpg)

> Ngẫu nhiên với bài mở đầu (bài 1), thứ tự phát thực tế (1 → 2), cân bằng độ to từng bài (LUFS), thông báo bài 2 bị cắt ở 4:09 và bài 3 không được dùng, cùng rãnh nhạc có dạng sóng trên dòng thời gian

- Mặc định âm thanh gốc của video bị bỏ và chỉ thêm nhạc. Bật **Giữ âm thanh gốc của video** để giữ âm thanh gốc và trộn với nhạc; đặt âm lượng của từng nguồn trong khoảng 0–200% (bấm đúp vào thanh trượt để về 100%). Bạn cũng có thể chỉ giữ âm thanh gốc mà không có nhạc. Phần đến từ tệp gốc không có âm thanh sẽ được lấp bằng khoảng lặng.
- Các bài được nối theo thứ tự danh sách, và nếu nhạc ngắn hơn video thì **lặp lại từ bài đầu tiên cho đến khi đủ** (có thể tắt).
- **Ngẫu nhiên**: khi có từ hai bài trở lên, chọn "Thứ tự danh sách / Ngẫu nhiên". Ngẫu nhiên trộn tất cả các bài mỗi vòng một lần, nên mọi bài khác đều phát một lần trước khi một bài quay lại, và không bài nào phát hai lần liền nhau (nếu chỉ có một bài thì bài đó lặp lại). Thứ tự đã trộn được lưu trong dự án, nên dòng thời gian, phần thông tin và kết quả mã hóa luôn khớp nhau, và bảng nhạc hiển thị thứ tự phát thực tế. "Trộn lại" tạo thứ tự mới. Với cách xuất "Riêng từng clip", mỗi video có một thứ tự khác nhau. Việc cắt theo độ dài video hoạt động giống như với thứ tự danh sách.
- **Bài mở đầu**: nút "Mở đầu" ở mỗi bài chọn bài phát ngay từ đầu. Dù theo thứ tự danh sách hay ngẫu nhiên, video đều bắt đầu bằng bài đó và phần còn lại của vòng đầu được lấp bằng các bài khác (bài mở đầu không quay lại ngay). Từ vòng tiếp theo, bài mở đầu lặp lại như mọi bài khác.
- Nhạc bị cắt ở chỗ video kết thúc. Phần đầu được **tăng dần (fade-in)** và phần cuối được **giảm dần (fade-out)**, mỗi phần có độ dài riêng tính bằng giây (mặc định tăng dần 0 s · giảm dần 3 s). Khoảng tăng/giảm dần được tô tối hơn trên rãnh nhạc của dòng thời gian.
- Bật **Cân bằng độ to từng bài** để đo độ to của từng bài và đưa tất cả về -16 LUFS. Danh sách cho biết mỗi bài được tăng hay giảm bao nhiêu, và các đỉnh lớn ở những bài được tăng sẽ bị giới hạn để không bị vỡ tiếng (tối đa +15 dB).
- Nếu nhạc dài hơn video, bảng nhạc cho biết **bài nào bị cắt ở thời điểm nào** và bài nào không được dùng (mỗi bài được ghi "Cắt tại …" hoặc "Không dùng"). Nếu ngắn hơn, bảng cho biết nhạc lặp lại mấy vòng, hoặc nếu đã tắt lặp thì còn bao nhiêu giây im lặng ở cuối.
- Rãnh nhạc bên dưới dòng thời gian cho thấy mỗi bài kéo dài đến đâu và **dạng sóng (độ to)** của bài. Bài bị cắt có một vạch cam ở đầu bên phải. Dạng sóng mất vài giây để tạo lần đầu, sau đó được lưu lại.
- Khi bạn thêm nhạc, **bản xem trước cũng phát nhạc**: các bài nằm trên rãnh nhạc của dòng thời gian được phát đúng vị trí, với cùng mức tăng/giảm dần, âm lượng nhạc và cân bằng độ to từng bài như khi mã hóa. Nếu âm thanh gốc bị bỏ, bạn chỉ nghe nhạc; nếu giữ lại, bạn nghe cả hai trộn với nhau. Không có nhạc thì nghe âm thanh gốc. (Các mức trên 100% được giảm đồng loạt trong bản xem trước để giữ nguyên tỉ lệ; giới hạn đỉnh chỉ có trong kết quả mã hóa.)
- **Nghe thử bài trong danh sách nhạc**: nút ▶ ở mỗi bài phát riêng bài đó từ đầu. Mỗi lúc chỉ phát một bài (bấm bài khác thì bài trước dừng), và bấm lần nữa (■) để dừng. Nút bị tắt với những bài không còn tệp.
  - **Thanh tiến trình**: bên dưới bài đang phát là toàn bộ dạng sóng, phần đã phát và thời gian (`0:14 / 2:30`). Bấm vào thanh để nhảy tới đó.
  - **Nghe chỗ cắt**: bài bị cắt khi video kết thúc có nút "Nghe chỗ cắt ở 0:30". Nút này phát từ 10 giây trước chỗ cắt (hoặc từ đầu đoạn giảm dần nếu đoạn đó dài hơn), giảm dần giống như khi mã hóa, và dừng tại chỗ cắt. Thanh đánh dấu chỗ cắt bằng vạch cam và tô tối phần phía sau. Nhờ vậy bạn kiểm tra ngay được bài cuối có kết thúc gượng gạo hay không.
  - **Độ to đã cân bằng**: khi bật "Cân bằng độ to từng bài", mỗi bài phát ở mức đã cân bằng. Trình phát không thể vượt quá 100%, nên nếu có bài cần tăng thì tất cả các bài được giảm theo cùng một tỉ lệ, và chênh lệch giữa các bài vẫn giống như khi mã hóa.
  - **Tách biệt với bản xem trước**: nghe trong danh sách sẽ tạm dừng bản xem trước chính, và phát bản xem trước sẽ dừng danh sách, nên hai bên không bao giờ phát chồng lên nhau.

![Nghe thử một bài trong danh sách nhạc](docs/images/music-listen.jpg)

> Nghe chỗ bài 2 bị cắt: nút Dừng và thanh tiến trình dạng sóng (vạch trắng = vị trí 4:02, vạch cam = 4:09 nơi cuối video cắt bài, phần sau đó bị làm mờ)

### 3. Màu — tự động chỉnh màu, phân tích theo từng clip

![So sánh các kiểu màu](docs/images/color-compare.jpg)

> Một cảnh lái xe có trời xanh, so sánh bản gốc với 6 kiểu, được dựng bằng đúng các bộ lọc dùng khi mã hóa. "Gợi ý" đã chọn Ngày nắng cho tệp này. Vì cách xuất là "Riêng từng clip" nên bạn có thể chọn phạm vi áp dụng (Chỉ tệp này / Tất cả)

- Khi bạn thêm một tệp, Dadumi đo dải độ sáng, độ sáng trung bình và độ bão hòa tại nhiều điểm và tạo một **mức chỉnh cố định** (tương phản, độ sáng, độ bão hòa) cho tệp đó. Màu không chập chờn giữa các cảnh, và có giới hạn để tránh chỉnh quá tay. **Clip phức hợp dùng một mức chỉnh, tính từ số đo của các tệp thành phần theo thời lượng mỗi tệp được dùng.**
- **6 kiểu**: Gợi ý (tự động) · Tự nhiên · Tiêu chuẩn · Rực rỡ · Ngày nắng · Ban đêm. "Gợi ý" chọn Ban đêm cho clip tối (không tăng độ sáng để hạn chế nhiễu), Ngày nắng khi thấy rõ trời xanh ở phần trên khung hình, và Tiêu chuẩn cho các trường hợp còn lại.
- **Ngày nắng**: tăng độ bão hòa của màu xanh dương và xanh da trời, đồng thời làm tối nhẹ, cho bầu trời xanh sâu và đậm hơn, các màu khác cũng tươi hơn một chút. Chỉ xử lý các mặt phẳng sắc độ (chroma) nên nhanh gần bằng Tiêu chuẩn.
- **Cửa sổ So sánh kiểu màu**: dựng khung hình hiện tại theo từng kiểu bằng cùng bộ lọc với bộ mã hóa và hiển thị cạnh nhau. Với "Riêng từng clip", bạn chọn phạm vi áp dụng: Chỉ tệp này (clip phức hợp) / các clip của Đoạn đã chọn / Tất cả. Với "Nối thành một", áp dụng cho tất cả (thiết lập dự án).
- **Kiểu theo từng clip**: khi cách xuất là "Riêng từng clip", bạn có thể đặt kiểu cho từng clip (tệp hoặc clip phức hợp) trong danh sách bên trái hoặc dùng gợi ý. Với "Nối thành một", chỉ dùng một kiểu để kết quả không lẫn nhiều sắc thái, và theo từng clip chỉ có thể chọn "Không chỉnh" (các kiểu đã đặt riêng cho từng clip trước đó vẫn hiện trong danh sách và có thể xóa).
- Cũng hỗ trợ cường độ (0–100%), "Xem trước chỉnh màu" trong trình phát và 3D LUT bên ngoài (`.cube`).

### 4. Mã hóa — tăng tốc phần cứng và chất lượng tự động

![Hàng đợi mã hóa](docs/images/queue.jpg)

> Ba tác vụ được thêm bằng "Riêng từng clip": mỗi tác vụ cho biết nguồn gốc (dự án · Riêng từng clip n/3 · clip), tiến trình, thời gian còn lại, dung lượng ước tính, có được chia để mã hóa song song hay không, và kết quả chất lượng tự động (VMAF 93.9, đạt mục tiêu)

- **Mặc định, video xuất có cùng độ phân giải và tốc độ khung hình với tệp gốc** (tốc độ phân số như 60000/1001 được giữ nguyên). Bạn có thể đổi sang 4K, 1080p, 720p hoặc tốc độ khung hình khác nếu cần.
- **Chất lượng tự động (mặc định)**: dùng bộ mã hóa HEVC (10-bit) phần cứng của Apple Silicon. Khi một tác vụ bắt đầu, Dadumi mã hóa thử vài phần của video và tìm thiết lập đạt chất lượng mục tiêu dựa trên **điểm chất lượng VMAF**. Các mức chất lượng: Cân bằng (VMAF 93, trần trung bình 60 Mbps) / Chất lượng cao (VMAF 96, trần 90 Mbps).
- Các chế độ khác: **Tốc độ bit cố định** (H.265/H.264, phần cứng/phần mềm) và **Phần mềm 2-pass (x265)**.
- **Hàng đợi mã hóa**: xếp nhiều tác vụ và chúng được xử lý lần lượt **khi bạn nhấn "Bắt đầu mã hóa"** (thêm tác vụ không tự bắt đầu, và hàng đợi dừng lại khi mọi thứ xong). Khi có tác vụ đang chờ bắt đầu, thẻ hiện "N đang chờ". Có tiến trình, thời gian còn lại, dung lượng tệp ước tính, tạm dừng, hủy, thông báo khi xong, Hiển thị trong Finder. Hàng đợi được khôi phục khi bạn mở lại ứng dụng.
- **Tăng tốc phần cứng**: việc giải mã tệp gốc cũng chạy bằng phần cứng (VideoToolbox), và bộ mã hóa phần cứng chạy ở chế độ ưu tiên tốc độ (đo trên M4 Max 4K60: 1.85× → 2.33×, VMAF -0.2).
- **Bỏ qua bước co giãn không cần thiết**: khi thêm tệp, dải màu (limited/full), tỉ lệ khung điểm ảnh và góc xoay được đọc. Nếu một clip đã đúng kích thước xuất và được xác nhận là limited range, điểm ảnh vuông và không xoay, clip đó được mã hóa mà không qua scale/pad. Nếu có giá trị nào chưa rõ (kể cả tệp dự án cũ), toàn bộ chuỗi xử lý vẫn chạy như trước. Hình ảnh không đổi (cả 300 khung hình khớp trên bản xuất 10-bit limited range); tệp gốc từ máy quay là full range nên không áp dụng.
- **Vẫn mã hóa khi bạn vắng mặt**: Mac không chuyển sang chế độ ngủ khi đang mã hóa (màn hình có thể tắt), và hàng đợi vẫn chuyển sang tác vụ tiếp theo khi màn hình tắt.
- **Tự chọn tốc độ**: trong lần kiểm tra hệ thống, Dadumi đo thông lượng bộ giải mã và bộ mã hóa phần cứng của máy Mac này (khoảng 20 s) và lưu thành hồ sơ thiết bị. Khi bạn thêm tác vụ, hồ sơ này cùng một lần xem nhanh tệp gốc (khoảng 2 s) quyết định chia dòng thời gian thành mấy phần (1–3) để mã hóa song song, và tốc độ thực tế của các tác vụ đã xong được ghi nhớ cho lần sau. Với tác vụ dài từ 5 phút trở lên, Dadumi đo tốc độ mã hóa chia phần trên chính tệp gốc thay vì dự đoán (khoảng 8 s). Các cách cho cùng chất lượng được dùng tự động nếu nhanh hơn ít nhất 15%; các cách làm thay đổi kết quả (chất lượng tự động → tốc độ bit cố định) được đưa ra trong hộp thoại lựa chọn nếu nhanh hơn đáng kể.
- **Quy tắc tên tệp**: `{name}`, `{project}`, `{file}`, `{date}` (ngày quay lấy từ tên tệp như `VID_20261004_…`), `{today}`. Nếu tên đã tồn tại, thêm `_2`, `_3`….
- Dadumi xem chip, số lõi, bộ nhớ và các bộ mã hóa có sẵn của máy Mac này rồi tự áp dụng **thiết lập khuyên dùng**.

![Hộp thoại chọn tốc độ](docs/images/speed-plan.jpg)

> Khi thêm vào hàng đợi, thời gian ước tính của từng cách được hiển thị dựa trên số đo trên máy Mac này. Cách nhanh nhất có cùng chất lượng là mặc định, và các cách làm thay đổi kết quả được đánh dấu

### 5. Dự án và cơ chế bảo vệ

- **Tệp dự án (`.dadumi`)**: lưu trạng thái chỉnh sửa, nhạc và thiết lập xuất rồi mở lại sau. Có danh sách dự án gần đây. Tệp `.minicut` từ tên cũ (MiniCut) vẫn mở được.
- **Tự động lưu**: dù chưa lưu, trạng thái chỉnh sửa cuối cùng vẫn được giữ, nên bạn có thể làm tiếp khi mở lại ứng dụng.
- **Tệp gốc bị thiếu**: nếu một tệp gốc không còn vì ổ đĩa ngoài đã bị rút hoặc tệp đã bị di chuyển, tệp đó được đánh dấu và "Liên kết lại…" cho phép bạn chỉ tới vị trí mới. Tệp bị macOS chặn không bị coi là thiếu; khi mở, ứng dụng sẽ cho bạn biết nơi cấp quyền truy cập.
- **Kiểm tra tệp dự án**: khi mở tệp dự án, đường dẫn tệp gốc (chỉ đường dẫn tuyệt đối), tốc độ khung hình và thiết lập xuất được kiểm tra, để tệp dự án nhận từ người khác không thể lén chèn lệnh khác vào quá trình xử lý video (ffmpeg).
- **Cài đặt sẵn**: lưu thiết lập xuất và danh sách nhạc dưới một cái tên.
- **Bảo vệ tệp xuất**: khi mã hóa, Dadumi ghi vào tệp tạm (`.part`) và chỉ đổi sang tên cuối cùng khi thành công. Kể cả khi ứng dụng bị buộc thoát, các tiến trình ffmpeg và tệp tạm còn sót lại vẫn được dọn dẹp. Thoát khi đang mã hóa sẽ được hỏi xác nhận.

### 6. Kiểm tra hệ thống

![Kiểm tra hệ thống](docs/images/self-check.jpg)

> Bản build phát hành (v0.1.1, ffmpeg 9.0.2 LGPL). Không có bộ mã hóa phần mềm (x265 · x264) nên chỉ cách đó bị ẩn, và thông báo hoàn tất được hiển thị là tùy theo cài đặt của macOS

Khi chạy lần đầu (và bất cứ lúc nào từ Trợ giúp > Kiểm tra hệ thống…), ứng dụng thực sự kiểm tra các thành phần mà nó dùng: chạy ffmpeg và ffprobe, mã hóa thử H.265/H.264 bằng phần cứng, phân tích chất lượng (VMAF), ghi vào thư mục xuất và dung lượng trống, và hiệu năng mã hóa (thông lượng bộ giải mã và bộ mã hóa phần cứng). Những cách mã hóa không dùng được trên máy Mac này bị khóa trong tùy chọn, và thiết lập khuyên dùng được điều chỉnh cho phù hợp.

- **Thư mục xuất**: nếu thư mục xuất nằm trên ổ đĩa ngoài hoặc NAS, hoặc trong thư mục Tài liệu, Màn hình nền hay Tải về, lần kiểm tra tự động khi khởi động sẽ bỏ qua nó để không có yêu cầu cấp quyền nào hiện ra ngay khi mở ứng dụng. Các thư mục này được kiểm tra khi bạn chạy lại lần kiểm tra hoặc thêm vào hàng đợi. Nếu ổ đĩa chưa được kết nối, ứng dụng báo "Ổ đĩa chưa được kết nối".
- **Thông báo hoàn tất**: bật và tắt trong Cài đặt hệ thống > Thông báo > Dadumi của macOS. Ứng dụng không biết chúng đang bật hay tắt, nên sẽ chỉ bạn tới đó.

### 7. Quyền của macOS

- **Quyền duy nhất cần có là truy cập tệp và thư mục**: các thư mục Màn hình nền, Tài liệu và Tải về, thẻ SD và ổ đĩa ngoài (ổ rời), và NAS (ổ mạng). Dadumi không dùng các quyền Truy cập toàn bộ ổ đĩa, Ảnh, camera, micrô, ghi màn hình hay mạng cục bộ.
- **Lời hỏi có nêu lý do**: khi macOS hỏi quyền truy cập, hộp thoại cho biết vì sao Dadumi cần quyền đó (để mở video và nhạc bạn thêm vào, và để lưu kết quả vào thư mục xuất bạn chọn), bằng 16 ngôn ngữ.
- **Sửa ngay**: khi có thao tác thất bại do bị chặn truy cập, thanh báo lỗi, hàng đợi mã hóa và mục kiểm tra hệ thống sẽ chỉ nơi cấp quyền, kèm nút **"Mở Cài đặt"** để mở Cài đặt hệ thống > Quyền riêng tư & Bảo mật > Tệp & Thư mục.
- **Giữ nguyên qua các bản cập nhật**: mọi phiên bản đều được ký bằng cùng một Developer ID, nên cài bản mới đè lên bản cũ vẫn giữ các quyền bạn đã cấp.

---

## Ngôn ngữ

Giao diện có sẵn bằng 16 ngôn ngữ: 한국어 (mặc định) · English · 日本語 · 简体中文 · 繁體中文 · Español · Français · Deutsch · Português (Brasil) · Italiano · Русский · Polski · Nederlands · Tiếng Việt · ไทย · Bahasa Indonesia.

- Ban đầu Dadumi theo **ngôn ngữ của macOS** (ngôn ngữ đầu tiên trong Cài đặt hệ thống > Cài đặt chung > Ngôn ngữ & Vùng). Nếu ngôn ngữ đó chưa được hỗ trợ, ứng dụng dùng tiếng Anh.
- Để đổi, hãy chọn ngôn ngữ trong **menu ngôn ngữ trên thanh trên cùng**, hoặc từ **Xem > Ngôn ngữ (Language)** trên thanh menu. Ngôn ngữ đổi ngay lập tức (kể cả menu của ứng dụng) và được ghi nhớ cho lần sau. Chọn **Tự động (ngôn ngữ hệ thống)** để theo lại ngôn ngữ của macOS.
- Những phần do chính macOS vẽ, như các nút trong bảng Mở và Lưu, theo ngôn ngữ của macOS. Lý do hiện trong các yêu cầu truy cập thư mục và ổ đĩa của macOS cũng có đủ 16 ngôn ngữ, nên sẽ hiện theo ngôn ngữ của macOS.
- Ghi chú và thông báo lỗi của các tác vụ đã có sẵn trong hàng đợi vẫn giữ ngôn ngữ lúc chúng được tạo.
- Bản dịch nằm trong `app/src/locales/<language>/*.json`; tiếng Hàn (`ko`) là bản gốc. Các bản dịch ngoài tiếng Hàn chưa được người bản ngữ xem lại. Khi sửa câu chữ, mọi ngôn ngữ phải có cùng các khóa; bài kiểm thử danh mục trong `npx vitest run` sẽ phát hiện khóa và placeholder bị thiếu.

---

## Phím tắt

| Phím | Thao tác |
|---|---|
| `Space` | Phát / Tạm dừng (cũng là các nút ⏮ ▶ ⏭ bên dưới bản xem trước) |
| Nhấn giữ và kéo sang trái/phải trên dòng thời gian | Di chuyển đầu phát (ở bất kỳ đâu trên thước thời gian, rãnh video hay rãnh nhạc). Bám vào ranh giới, điểm đầu, điểm cuối và các dấu I/O |
| Kéo kèm `⌥` / kèm `⌘` | Di chuyển tinh ở tốc độ 1/10 / không bám |
| Vuốt hai ngón sang trái/phải trên trackpad | Nhích đầu phát (kèm `⌥`: nhích tinh hơn) |
| Di chuột trên dòng thời gian | Xem cảnh (ảnh thu nhỏ) và thời điểm tại vị trí đó |
| `←` / `→` | Lùi / tiến một khung hình (theo fps của tệp gốc; kèm `Shift`: 5 giây) |
| `Home` / `End` | Về đầu / cuối |
| `B` | Tách tại đầu phát |
| `Delete` | Xóa các đoạn đang chọn (phần sau dồn lên) |
| `I` / `O` | Điểm đầu / cuối khoảng |
| `Esc` | Bỏ chọn |
| `⌘Z` / `⇧⌘Z` | Hoàn tác / Làm lại |
| `⌘N` / `⌘O` / `⌘S` / `⇧⌘S` | Dự án mới / Mở / Lưu / Lưu thành |
| `⇧⌘I` / `⇧⌘M` | Thêm tệp video / Thêm tệp nhạc |
| `⌘E` | Thêm vào hàng đợi (theo cách xuất) |
| `⌘/` | Phím tắt và cách dùng |

Phím tắt vẫn hoạt động khi đang bật bộ gõ tiếng Việt (Telex, VNI…) hay bộ gõ khác, vì chúng dựa theo phím vật lý.

---

## Quy trình làm việc

1. **Thêm tệp** hoặc kéo tệp video vào cửa sổ → các tệp được nối theo thứ tự trên dòng thời gian
2. Cắt phần không cần bằng `B` và nhấn `Delete` (hoặc đánh dấu khoảng bằng `I`/`O` rồi cắt bỏ khoảng đó)
3. Khi có nhiều clip, chọn **cách xuất** — Nối thành một (một video) / Riêng từng clip (mỗi clip một video)
4. **Thêm nhạc** → nhạc tự lấp đầy độ dài video và bị cắt ở cuối (có thể chọn ngẫu nhiên hoặc chọn bài mở đầu nếu muốn)
5. Kiểm tra kiểu màu — chọn một kiểu trong **So sánh kiểu màu…** và áp dụng cho tất cả (với Riêng từng clip, bạn cũng có thể đặt cho từng clip)
6. **Thêm vào hàng đợi** (`⌘E`) → nhấn **Bắt đầu mã hóa** trong hàng đợi mã hóa, theo dõi tiến trình, nhận thông báo khi xong

Định dạng được hỗ trợ: video `mp4 mov m4v mkv avi mts m2ts`, nhạc `mp3 wav m4a aac flac ogg aif aiff`.

---

## Yêu cầu

- **Mac dùng Apple Silicon** (arm64)
- **macOS 13 (Ventura) trở lên** — với các bản build kèm ffmpeg LGPL để phân phối ([docs/runtime-deps.md](docs/runtime-deps.md)). Bản build phát triển cục bộ (sao chép ffmpeg của Homebrew) chỉ chạy được trên phiên bản macOS của máy Mac đã build nó hoặc mới hơn.
- Không cần cài thêm gì. ffmpeg và ffprobe đã có sẵn trong ứng dụng.

## Cài đặt và lần chạy đầu tiên

1. Tải `Dadumi_<version>_aarch64.dmg` từ [Releases](https://github.com/pathcosmos/dadumi/releases), mở ra và kéo Dadumi vào `Ứng dụng`. Ứng dụng được ký bằng Developer ID và đã được Apple công chứng, nên lần chạy đầu chỉ hỏi một lần để xác nhận mở ứng dụng tải từ internet.
2. Khi chạy lần đầu, mục kiểm tra hệ thống sẽ mở và đo tốc độ mã hóa phần cứng trong khoảng 20 giây (chỉ ghi vào thư mục tạm).
3. **Cho phép truy cập tệp và thư mục**: macOS sẽ hỏi lần đầu tiên Dadumi mở thư mục Màn hình nền, Tài liệu hoặc Tải về, thẻ SD hoặc ổ đĩa ngoài (ổ rời), hay NAS (ổ mạng). Hãy bấm Cho phép. Các bản cập nhật vẫn giữ những quyền này.
   - Nếu đã bấm Không cho phép, hãy bật trong **Cài đặt hệ thống > Quyền riêng tư & Bảo mật > Tệp & Thư mục > Dadumi**. Khi có thao tác thất bại do bị chặn truy cập, nút "Mở Cài đặt" sẽ hiện cạnh thông báo lỗi.
   - Dadumi không dùng Truy cập toàn bộ ổ đĩa, Ảnh, camera, micrô hay ghi màn hình.
   - Hãy bắt đầu tác vụ đầu tiên từ thẻ SD hoặc NAS khi màn hình đang mở khóa; trên màn hình đã khóa thì không ai trả lời được yêu cầu cấp quyền.
4. **Thông báo hoàn tất** được bật và tắt trong Cài đặt hệ thống > Thông báo > Dadumi của macOS.
5. **Cập nhật**: khi có phiên bản mới, Dadumi hiện thông báo ở giữa phía trên cửa sổ lúc khởi động. Bạn cài cập nhật từ menu: trong **Cập nhật > Kiểm tra cập nhật…** (hoặc **Cập nhật > Cài đặt Dadumi 0.x…** khi đã tìm thấy phiên bản mới), bấm **Cập nhật ngay** để tải về, thay thế và khởi động lại (nội dung đang chỉnh sửa và hàng đợi được giữ nguyên). Ứng dụng không tự tải về hay cài đặt, và khi đang mã hóa, bạn có thể cập nhật sau khi xong. Phiên bản 0.1.2 trở về trước không có tính năng này, nên hãy thay bằng dmg một lần.

## Biên dịch

Công cụ phát triển: Node.js + pnpm, Rust, Python 3. Bản build phát triển cục bộ còn cần `ffmpeg` của Homebrew.

```bash
cd app
pnpm install
```

```bash
pnpm build:app
```

`build:app` dùng `scripts/bundle-ffmpeg.py` để sao chép ffmpeg của Homebrew cùng các thư viện cần thiết vào `src-tauri/resources`, rồi build ứng dụng (phát triển cục bộ, GPL). Kết quả: `app/src-tauri/target/release/bundle/macos/Dadumi.app`.

**Chữ ký cố định (khuyên dùng)**: bản build không có chứng chỉ sẽ nhận chữ ký ad-hoc, nên macOS có thể coi mỗi lần build là một ứng dụng khác.
Nếu chuỗi khóa (keychain) của bạn có chứng chỉ ký mã, hãy truyền SHA-1 (hoặc tên) của nó qua `APPLE_SIGNING_IDENTITY` khi build.
Ứng dụng (`tauri build`) cùng ffmpeg và các thư viện đi kèm (`bundle-ffmpeg.py`) được ký bằng cùng một chứng chỉ, và designated requirement của ứng dụng
trở thành "bundle ID + tên chứng chỉ", nên ứng dụng build lại vẫn được nhận là cùng một ứng dụng.

1. Tạo chứng chỉ (một lần): trong Xcode > Settings > Accounts, đăng nhập bằng Apple ID → chọn team → Manage Certificates… → + → Apple Development. Apple ID miễn phí cũng được.
2. Tìm SHA-1: giá trị 40 ký tự trên dòng `Apple Development: <name> (<ID>)` của lệnh bên dưới. Nếu có hai chứng chỉ trùng tên, hãy dùng SHA-1 thay cho tên.

```bash
security find-identity -v -p codesigning
```

```bash
APPLE_SIGNING_IDENTITY=<SHA-1> pnpm build:app
```

Bản build phân phối cũng làm tương tự (`APPLE_SIGNING_IDENTITY=<SHA-1> pnpm build:release`).
Chứng chỉ Apple Development dùng để phát triển trên chính máy Mac của bạn. Để phân phối cho người khác, bạn cần chứng chỉ Developer ID và công chứng ([docs/distribution.md](docs/distribution.md)).
Kiểm tra: `codesign -dvv app/src-tauri/target/release/bundle/macos/Dadumi.app` phải hiện `Authority=Apple Development: …` và một `TeamIdentifier`.

**Bản build phân phối (macOS 13 trở lên, ffmpeg LGPL)**: build ứng dụng và dmg cho bản phát hành GitHub chỉ bằng một lệnh.

```bash
pnpm build:release
```

Những gì `scripts/build-release.py` làm:
- Tải ffmpeg LGPL từ bản phát hành [ffmpeg-9.0.2-1](https://github.com/pathcosmos/dadumi/releases/tag/ffmpeg-9.0.2-1), xác minh bằng tệp `.sha256` đi kèm rồi thêm vào. Tệp này được tạo bởi workflow GitHub Actions "Build ffmpeg" (hoặc `scripts/build-ffmpeg.sh`). Để dùng tệp bạn đã có, hãy truyền `--prebuilt <tar.gz>`.
- Build ứng dụng và dmg trong `app/src-tauri/target/dist/release/bundle/`, tách riêng khỏi bản build phát triển. Không ghi đè bản build phát triển đang chạy, và trả lại ffmpeg phát triển (`src-tauri/resources`) khi xong.
- Kiểm tra chữ ký của bundle còn nguyên vẹn, ffmpeg là LGPL và chỉ dùng thư viện hệ thống, macOS tối thiểu là 13, và các giấy phép đã được đưa vào. Nếu có bước kiểm tra nào không đạt, script liệt kê các vấn đề và thoát với lỗi.

Khi không có chứng chỉ, toàn bộ bundle nhận chữ ký ad-hoc (`signingIdentity: "-"` trong `tauri.conf.json`). Vì không được công chứng, người tải về phải bấm **Cài đặt hệ thống > Quyền riêng tư & Bảo mật > Vẫn mở** một lần.

**Ký bằng Developer ID và công chứng (sau khi tham gia Apple Developer Program, khuyên dùng)**: tạo dmg mở được mà không có cảnh báo.

1. Chứng chỉ (một lần): Xcode > Settings > Accounts > chọn team > Manage Certificates… > + > **Developer ID Application**. Chỉ Account Holder mới tạo được.
2. Tài khoản công chứng (một lần): tạo mật khẩu dành riêng cho ứng dụng tại appleid.apple.com > Sign-In and Security > App-Specific Passwords, rồi lưu vào chuỗi khóa (lệnh sẽ hỏi mật khẩu). Team ID của bạn nằm ở developer.apple.com > Account > Membership.

```bash
xcrun notarytool store-credentials dadumi --apple-id <Apple ID> --team-id <Team ID>
```

3. Build, truyền SHA-1 của chứng chỉ `Developer ID Application: …`:

```bash
APPLE_SIGNING_IDENTITY=<SHA-1> pnpm build:release
```

Ứng dụng và ffmpeg đi kèm được ký với hardened runtime và dấu thời gian bảo mật (cả hai đều bắt buộc để công chứng), và hồ sơ công chứng được kiểm tra trước khi bắt đầu build. Nếu các bước kiểm tra đạt, dmg được ký, gửi đi công chứng (thường mất vài phút), staple, rồi kiểm tra bằng Gatekeeper để thấy "Notarized Developer ID". Nếu Apple từ chối, script in nhật ký của Apple và thoát. Dùng `--notary-profile` cho tên hồ sơ khác, hoặc `--no-notarize` để chỉ thử phần ký.
Không phân phối ứng dụng được build bằng `pnpm build:app` (phát triển cục bộ, GPL).

**Tệp cập nhật tự động**: khi công chứng, script cũng tạo `Dadumi_<phiên bản>_aarch64.app.tar.gz`, `.sig` và `latest.json` trong `release/bundle/updater/` (ứng dụng được công chứng và gắn kết quả riêng, rồi đóng gói và ký). Bản đã cài sẽ đọc `latest.json` từ bản phát hành mới nhất trên GitHub, nên hãy tải ba tệp này lên bản phát hành cùng với dmg. Khóa ký bản cập nhật tách biệt với chứng chỉ Apple: tạo một lần (bên dưới) và đưa nội dung tệp `.pub` vào `plugins.updater.pubkey` trong `tauri.conf.json`. **Nếu mất khóa, bạn sẽ không thể gửi bản cập nhật cho các bản đã cài nữa**, vì vậy hãy sao lưu. Đường dẫn khóa: `--updater-key`; mật khẩu: `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` hoặc mục chuỗi khóa `dadumi-updater`; không tạo các tệp này: `--no-updater` ([docs/distribution.md](docs/distribution.md), mục 10, tiếng Hàn).

```bash
pnpm tauri signer generate -w ~/.tauri/dadumi-updater.key
```

Bản build LGPL không có x264 hay x265 nên chế độ "Phần mềm 2-pass" bị ẩn. Chế độ mặc định (chất lượng tự động với HEVC phần cứng) không bị ảnh hưởng.

Chạy ở chế độ phát triển:

```bash
pnpm tauri dev
```

## Kiểm thử

```bash
cd app && npx vitest run
```

```bash
cd app/src-tauri && cargo test
```

Các bài kiểm thử mã hóa video thật (`src/core/e2e*.test.ts`) chỉ chạy khi bạn cung cấp đường dẫn video mẫu qua biến môi trường.

## Cấu trúc

```
app/
  src/core/         logic cốt lõi: chỉnh sửa, sắp xếp nhạc, chỉnh màu, tạo lệnh, hàng đợi, điều chỉnh chất lượng (kèm kiểm thử)
  src/components/   thành phần giao diện (trình chỉnh sửa dòng thời gian, thiết lập xuất, hàng đợi, so sánh màu, kiểm tra hệ thống)
  src/i18n/         thiết lập i18next, chọn ngôn ngữ và bài kiểm thử danh mục
  src/locales/      văn bản giao diện theo ngôn ngữ (ko = bản gốc; native.json được phía Rust sử dụng)
  src-tauri/        backend Rust (chạy ffmpeg và tiến trình, tệp, menu, xử lý khi thoát)
  scripts/          script đóng gói ffmpeg
docs/               kế hoạch thiết kế và cải tiến, kiểm tra phân phối và công khai, phụ thuộc lúc chạy (bằng tiếng Hàn)
```

Xây dựng bằng [Tauri 2](https://tauri.app) (Rust) + React + TypeScript + Vite và [i18next](https://www.i18next.com); xử lý video bằng [FFmpeg](https://ffmpeg.org).

## Tài liệu (bằng tiếng Hàn)

- [docs/agents.en.md](docs/agents.en.md) (tiếng Anh) — dùng Dadumi từ các AI agent (Claude, Codex, …): kết nối máy chủ MCP, chuyển tệp bằng `open`, định dạng tệp dự án (.dadumi) và [JSON Schema](docs/dadumi-project.schema.json) của nó
- [docs/dev-setup.md](docs/dev-setup.md) — tiếp tục phát triển trên máy Mac khác: công cụ, build, kiểm thử, chế độ đo và chế độ thử
- [docs/encode-optimization-plan.md](docs/encode-optimization-plan.md) — số đo và kết quả hiệu năng mã hóa, mô tả mục tiêu cho phần việc tiếp theo (mục 15)
- [docs/improvement-plan.md](docs/improvement-plan.md) — kế hoạch cải tiến và kết quả
- [docs/distribution.md](docs/distribution.md) — phát hành trên GitHub và phân phối qua App Store
- [docs/runtime-deps.md](docs/runtime-deps.md) — các thành phần cần khi chạy và cách cung cấp ffmpeg
- [docs/publish-check.md](docs/publish-check.md) — kiểm tra trước khi công khai, tìm hiểu về tên và nhãn hiệu

## Thay đổi

Các tính năng người dùng thấy được, theo ngày (mới nhất trước). Lịch sử đầy đủ có trong [README tiếng Hàn](README.md#변경-이력).

### 2026-11-30
- **Hướng dẫn cấp quyền khi cài lần đầu**: khi macOS hỏi quyền truy cập thư mục hoặc ổ đĩa, giờ đây hộp thoại nêu lý do, bằng 16 ngôn ngữ (Info.plist và `InfoPlist.strings`). Khi bị chặn truy cập, thông báo lỗi, hàng đợi và mục kiểm tra hệ thống chỉ nơi cấp quyền kèm nút "Mở Cài đặt". Lần kiểm tra tự động khi khởi động không còn đụng tới thư mục xuất trên ổ đĩa ngoài, NAS hoặc trong thư mục Tài liệu, nên không có yêu cầu nào hiện ra ngay khi mở ứng dụng. Tệp gốc bị macOS chặn không còn hiện là "thiếu tệp gốc", thư mục xuất trên ổ đã rút giờ báo "Ổ đĩa chưa được kết nối" thay vì "bị từ chối quyền", và dòng thông báo trong mục kiểm tra hệ thống, trước đây luôn ghi "Đã cho phép", giờ chỉ tới Cài đặt hệ thống.
- **Bản build phát hành**: `pnpm build:release` build với ffmpeg LGPL, kiểm tra chữ ký, giấy phép và macOS tối thiểu, và công chứng khi có chứng chỉ Developer ID. Bản phát hành đầu tiên: [v0.1.0](https://github.com/pathcosmos/dadumi/releases/tag/v0.1.0).
- **Kiểm tra tệp dự án**: biểu thức tốc độ khung hình, thiết lập và đường dẫn tệp gốc trong tệp dự án được kiểm tra, để tệp bị chỉnh sửa có chủ đích không thể chèn thêm bộ lọc ffmpeg.
- **Nghe thử bài trong danh sách nhạc** ([#8](https://github.com/pathcosmos/dadumi/pull/8)): nút ▶/■ ở mỗi bài phát riêng bài đó, mỗi lúc một bài.
  - Bên dưới bài đang phát có thanh tiến trình dạng sóng và thời gian; bấm vào thanh để nhảy tới.
  - Bài bị cắt ở cuối video có nút "Nghe chỗ cắt ở …", phát 10 giây trước chỗ cắt với cùng mức giảm dần như khi mã hóa và dừng tại chỗ cắt, được đánh dấu bằng vạch cam trên thanh.
  - Phát ở độ to đã cân bằng khi bật "Cân bằng độ to từng bài" (mọi bài được giảm theo cùng tỉ lệ nếu có bài vượt quá 100%), và danh sách với bản xem trước chính dừng lẫn nhau nên không bao giờ phát cùng lúc.
  - Văn bản mới có đủ 16 ngôn ngữ.
- **Dải hình** ([#5](https://github.com/pathcosmos/dadumi/pull/5), [#7](https://github.com/pathcosmos/dadumi/pull/7)): các đoạn trên rãnh video hiển thị hình các cảnh, và di chuột hoặc kéo trên dòng thời gian sẽ hiện cảnh và thời điểm tại vị trí đó.
  - Một lượt ffmpeg chỉ đọc keyframe (giải mã phần cứng, ưu tiên thấp) và ghi một hình mỗi 2 giây, lưu cache theo từng tệp (đường dẫn, kích thước, thời gian sửa đổi). Các bộ hình không dùng trong 60 ngày và phần vượt quá 1 GB bị xóa khi khởi động.
  - Trong lúc đang tạo, các hình đã tạo xong hiện ra mỗi 1,5 giây. Tệp gốc 30 phút trên thẻ SD cần hơn 20 phút mới tạo xong, và trước đây không có gì hiện ra cho tới khi xong.
  - **Ưu tiên phần được dùng**: trước đây hình vẫn được tạo từ đầu tệp, nên nếu dòng thời gian dùng một phần ở cuối (chẳng hạn phút thứ 24) thì hình của phần đó phải sau hơn 20 phút mới có và đoạn đó chỉ là khoảng trống tối cho tới lúc ấy. Giờ đây, các phần được dùng (5 giây quanh mỗi đoạn) được tạo trước khoảng 40 hình mỗi tệp bằng cách nhảy thẳng tới các thời điểm đó (khoảng 0,6 s mỗi hình), và việc lấp theo thứ tự chỉ chạy sau khi mọi tệp đã xong bước này. Với ba tệp gốc 4K dài 30 phút trên thẻ SD, các phần được dùng đã có hình trong 15–25 giây mỗi tệp, cả ba trong vòng một phút (trước đây: hơn 25 phút mỗi tệp). Hai bước cùng đọc một tệp gốc một lúc sẽ làm cả hai chậm đi trên thẻ SD, nên chúng chạy lần lượt.
  - Chỗ chưa có hình giữ thanh màu của clip thay vì khoảng trống tối.
  - Thoát ứng dụng cũng dừng tiến trình ffmpeg đang tạo hình.
- **Bỏ qua bước co giãn không cần thiết** ([#6](https://github.com/pathcosmos/dadumi/pull/6)): clip đã khớp với bản xuất (kích thước, limited range, điểm ảnh vuông, không xoay) được mã hóa mà không qua scale/pad. Giá trị nào chưa rõ thì vẫn chạy toàn bộ chuỗi; các giá trị được lưu trong tệp dự án (và được đọc lại khi liên kết lại tệp). Các lần mã hóa thử để kiểm tra chất lượng cũng dùng cùng bộ lọc.
- **Ngôn ngữ khi chạy lần đầu** ([#7](https://github.com/pathcosmos/dadumi/pull/7)): màn hình đầu tiên và mục kiểm tra hệ thống không còn chớp hiện tiếng Hàn; khi chưa có lựa chọn đã lưu, ứng dụng khởi động bằng ngôn ngữ của macOS (tiếng Anh nếu chưa được hỗ trợ).
- **Chữ ký cố định cho bản build phát triển**: khi đặt `APPLE_SIGNING_IDENTITY`, ffmpeg, ffprobe và các thư viện đi kèm được ký bằng cùng chứng chỉ với ứng dụng, nên macOS coi bản build lại là cùng một ứng dụng (xem [Biên dịch](#biên-dịch)).
- **Không để lại tệp rác trên thư mục xuất ở NAS**: bước kiểm tra ghi thư mục xuất không còn để lại các tệp `._.dadumi-check-…` trên ổ SMB.

### 2026-11-29
- **Kéo đầu phát**: khi di chuyển xa, keyframe gần nhất được hiện trước nên kể cả tệp gốc 4K cũng theo kịp ngay, và khi dừng lại hoặc thả tay sẽ về đúng khung hình. Đầu phát bám vào ranh giới, điểm đầu, điểm cuối và các dấu I/O (`⌘`: tắt bám), `⌥` cho di chuyển tinh ở tốc độ 1/10, và vuốt trên trackpad sẽ nhích đầu phát. Mỗi lần nhấn phím mũi tên là một khung hình theo fps của tệp gốc.
- **Nhạc trong bản xem trước**: khi đã thêm nhạc, bản xem trước phát nhạc đã đặt thay cho âm thanh gốc (hoặc trộn với âm thanh gốc nếu giữ lại), đúng vị trí, mức âm lượng và tăng/giảm dần như khi mã hóa.
- **Ngôn ngữ**: giao diện có sẵn bằng 16 ngôn ngữ, mặc định theo ngôn ngữ của macOS, và có thể đổi trên thanh trên cùng hoặc trong Xem > Ngôn ngữ (Language).
- **Cách xuất**: mỗi dự án chọn "Nối thành một / Riêng từng clip", và "Thêm vào hàng đợi" làm theo lựa chọn đó.
- **Kiểu màu**: chỉ chọn kiểu theo từng clip được khi dùng "Riêng từng clip". Nối thành một dùng một kiểu, theo từng clip chỉ có "Không chỉnh".
- **Nguồn gốc tác vụ trong hàng đợi**: mỗi tác vụ cho biết nó đến từ dự án và cách xuất nào, và với Riêng từng clip thì là clip nào.
- **Nhạc ngẫu nhiên**: các bài được trộn sao cho không bài nào phát hai lần liền nhau; "Trộn lại" tạo thứ tự mới. Với Riêng từng clip, mỗi video có một thứ tự khác nhau.
- **Bài mở đầu**: chọn bài phát ngay từ đầu, theo thứ tự danh sách hoặc ngẫu nhiên.
- **Chọn tốc độ cho tác vụ dài**: tác vụ dài từ 5 phút trở lên được đo tốc độ mã hóa chia phần trên chính tệp gốc (ước tính sai lệch trong ±5% với tác vụ 30 phút trên Mac mini M6).
- **Tiến trình Thêm vào hàng đợi**: sau khi bấm "Thêm vào hàng đợi" (⌘E), ứng dụng hiển thị từng bước cho tới khi tác vụ vào hàng đợi (thử tốc độ, kiểm tra giải mã/đọc/ghi, chờ đo hiệu năng thiết bị) kèm thời gian đã trôi qua, tiến trình và thời gian còn lại, rồi xác nhận "✓ Đã thêm vào hàng đợi". Nút bị khóa trong lúc thêm, và "Hủy" dừng ngay phép đo.
- **Thanh dưới cùng của thẻ Hàng đợi mã hóa**: hiển thị "▶ Bắt đầu mã hóa / ⏸ Tạm dừng" và "Dọn tác vụ đã xong" thay cho "Thêm vào hàng đợi". Hủy và gỡ từng tác vụ vẫn nằm trong danh sách.

## Giấy phép và lưu ý

- Mã nguồn của Dadumi theo [Giấy phép MIT](LICENSE).
- FFmpeg đi kèm ứng dụng chạy như một chương trình riêng. Bản build phân phối dùng ffmpeg **LGPL** và kèm theo văn bản giấy phép cùng thông tin build (`Contents/Resources/licenses/`). ffmpeg của Homebrew trong bản build phát triển cục bộ là **GPLv3** có x264 và x265, nên không được dùng để phân phối.
- Dadumi không liên kết với Blackmagic Design hay DaVinci Resolve.

## Tên gọi

"Dadumi" (다듬이) là một dụng cụ truyền thống của Hàn Quốc dùng để đập cho vải phẳng mịn, và từ này bắt nguồn từ "다듬다" (cắt tỉa, chau chuốt). Ứng dụng được đặt tên theo đúng việc nó làm: cắt và nối các video đã quay rồi chau chuốt chúng thành một. Tên phát triển ban đầu là MiniCut (đã đổi vì đã có ứng dụng và dự án mang tên đó; xem [docs/publish-check.md](docs/publish-check.md) mục 6).
