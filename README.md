# Tiếng Anh Mỗi Ngày

Ứng dụng học tiếng Anh hằng ngày dành riêng cho người Việt. Chạy trong trình duyệt,
không cần cài đặt, không cần tài khoản, không có máy chủ.

### 👉 Dùng ngay: **https://manhlh1.github.io/tieng-anh-moi-ngay/**

Bản trên web có HTTPS nên đủ cả micro, PWA và đồng bộ Google Sheet. Trên điện thoại,
mở link rồi chọn *Thêm vào màn hình chính* là dùng như một ứng dụng thật, chạy cả khi
mất mạng.

**Chạy dưới máy:** nhấp đúp `index.html`. Nếu cần Google Sheet, PWA hoặc chấm phát âm
thì chạy `serve.cmd` rồi mở `http://localhost:8731` — trình duyệt chặn các tính năng đó
trên `file://`.

> Tiến độ lưu riêng theo từng tên miền. Học ở `localhost` rồi chuyển sang bản web thì
> phải **Cài đặt → Xuất bản sao** ở bên này và **Khôi phục** ở bên kia, hoặc đơn giản là
> nối cùng một Google Sheet cho cả hai.

### Tự đưa lên web (miễn phí)

App chỉ gồm tệp tĩnh nên host ở đâu cũng được, không bao giờ mất phí:

```bash
gh repo create <tên-kho> --public --source=. --push
gh api -X POST repos/<user>/<tên-kho>/pages -f "source[branch]=main" -f "source[path]=/"
```

Khoảng một phút sau là có link `https://<user>.github.io/<tên-kho>/`. Muốn giữ kho mã
riêng tư thì tạo kho `--private` rồi nối vào Cloudflare Pages — bản miễn phí của
Cloudflare cho phép deploy từ kho riêng tư.

---

## 1. Khảo sát GitHub — những gì đã tham khảo

| Kho mã | Sao | Ý tưởng lấy về |
|---|---:|---|
| [RealKai42/qwerty-learner](https://github.com/RealKai42/qwerty-learner) | 24.3k | **Luyện gõ để nhớ từ.** Gõ sai thì bắt gõ lại thay vì cho qua. Dùng luôn **định dạng JSON bộ từ** của dự án này |
| [cuixueshe/earthworm](https://github.com/cuixueshe/earthworm) | 11.4k | **Ghép câu** từ các mảnh từ |
| [mengxi-ream/read-frog](https://github.com/mengxi-ream/read-frog) | 10.8k | Vòng lặp "gặp từ → thẻ ghi nhớ → ôn lại" — nền tảng của **Sổ tay** |
| [echo-loop/Echo-Loop](https://github.com/echo-loop/Echo-Loop) | 5.3k | **Nghe chép**, phát lại nhiều lần, chế độ đọc chậm |
| [solidSpoon/DashPlayer](https://github.com/solidSpoon/DashPlayer) | 4.8k | Học qua ngữ cảnh thật → mỗi từ đều kèm câu ví dụ có dịch |
| [designfuchen/word-atlas](https://github.com/designfuchen/word-atlas) | 6.2k | Chia bộ từ theo cấp độ và mục tiêu thi |
| [fsrs4anki](https://github.com/open-spaced-repetition/fsrs4anki) · [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) | — | **Thuật toán FSRS**, khái niệm **leech** (từ hay quên) |
| [open-learner-dict](https://github.com/kirill-markin/open-learner-dict), COCA/Oxford Anki decks | 200+ | Cấu trúc dữ liệu: từ · IPA · từ loại · nghĩa · ví dụ |

**Khoảng trống:** kho tiếng Anh ↔ Việt trên GitHub cao nhất chỉ ~12 sao, toàn từ điển
tra cứu. Các app nhiều sao đều nhắm người học Trung/Nhật nên không xử lý lỗi đặc trưng
của người Việt. Đó là chỗ app này tập trung.

---

## 2. Tính năng

### Thuật toán ôn tập — FSRS-4.5 (`js/srs.js`)

Mỗi thẻ mang **độ bền trí nhớ**, **độ khó**, **độ nhớ hiện tại**. Lịch ôn bắt đúng lúc
trí nhớ sắp rơi xuống mức mục tiêu (mặc định 90%).

```
lần 1 → 10 phút   lần 4 → +50 ngày
lần 2 → +4 ngày   lần 5 → +151 ngày
lần 3 → +15 ngày  lần 6 → +365 ngày
```

> Khi đọc mã: FSRS-4.5 dùng công thức độ khó ban đầu dạng **tuyến tính**
> `D0 = w[4] − (G−3)·w[5]`. Dạng mũ là của FSRS-5 với bộ trọng số khác — dùng nhầm sẽ
> làm độ khó kẹt ở 1 và khoảng ôn phình ra vô lý.

### Bảy kiểu luyện, tự chọn theo độ chín của từ

| Độ bền | Kiểu luyện | Việc phải làm |
|---|---|---|
| từ mới | **Làm quen** | Xem từ + nghĩa + ví dụ, nghe phát âm |
| < 2 ngày | **Chọn nghĩa** | 4 lựa chọn — nhận diện nhanh |
| < 8 ngày | **Gõ từ** / **Nói theo** | Gõ lại từ tiếng Anh; hoặc đọc to vào micro |
| < 25 ngày | **Nghe chép** / **Ghép câu** | Nghe rồi gõ lại; xếp các mảnh thành câu |
| ≥ 25 ngày | **Thẻ lật** | Tự nhớ rồi tự chấm |

Kết quả tự động quy ra điểm FSRS: đúng ngay → *Được*, đúng nhờ gợi ý hoặc sai một ký tự
→ *Khó*, sai/bỏ qua → *Quên*. Vẫn chấm đè được qua "Tự chấm khác đi".

### Chấm phát âm bằng micro

Kiểu **Nói theo** thu giọng bạn, so với từ cần đọc rồi báo phần trăm khớp và **máy đã
nghe thành gì** — đúng chỗ người Việt hay sai. Ví dụ đọc "think" thành "tink" sẽ ra 80%
kèm dòng "Máy nghe thành: tink".

> ⚠️ Đây là ngoại lệ duy nhất của việc chạy offline: Chrome gửi đoạn thu âm lên máy chủ
> Google để nhận dạng. Tắt ô "Bật kiểu luyện Nói theo" trong Cài đặt thì app không bao
> giờ chạm tới micro. Cần chạy qua `localhost` hoặc `https`, không chạy trên `file://`.

### Google Sheet — ghi lại từng từ đã học

Đồng bộ hai chiều qua Apps Script Web App của chính bạn. Không cần API key, không OAuth,
không bên thứ ba: dữ liệu đi thẳng từ trình duyệt vào Sheet của bạn.

URL `/exec` chỉ nằm trong `localStorage` của trình duyệt, **không có trong mã nguồn** —
nên kho mã này công khai cũng không lộ đường ghi vào Sheet của bạn.

**Cài đặt (~3 phút)** — hướng dẫn đầy đủ ở đầu tệp
`google-apps-script.gs` và trong app ở *Cài đặt → Google Sheet*:

1. Tạo Sheet mới tại [sheets.new](https://sheets.new)
2. *Tiện ích mở rộng → Apps Script*, dán toàn bộ `google-apps-script.gs`, Lưu
3. *Triển khai → Ứng dụng web*, đặt **Thực thi: Tôi** và **Quyền truy cập: Bất kỳ ai**
4. Copy URL `/exec` dán vào app, bấm **Kiểm tra kết nối**

Sau mỗi lần sửa `google-apps-script.gs`, phải vào *Triển khai → Quản lý → sửa →
Phiên bản: Mới* thì thay đổi mới có hiệu lực. Làm theo cách này thì URL giữ nguyên,
không phải dán lại vào app.

Script tự tạo 4 trang tính:

| Trang | Nội dung | Chiều |
|---|---|---|
| `TuVung` | Mỗi từ một dòng: IPA, nghĩa, trạng thái, độ bền, độ khó, số lần quên, hạn ôn tới | app → Sheet (gộp theo khoá) |
| `NhatKy` | Mọi lượt ôn: thời gian, từ, kiểu luyện, chấm điểm, đúng/sai | app → Sheet (ghi thêm) |
| `HangNgay` | Tổng kết ngày: từ mới, lượt ôn, tỉ lệ đúng, phút học | app → Sheet (gộp theo ngày) |
| `TuCuaToi` | **Bạn gõ từ mới vào đây**, app kéo về | Sheet → app |

**Dùng được trên nhiều máy.** `TuVung` gộp theo cột `Khoá` chứ không ghi đè cả bảng:
học trên laptop rồi học tiếp trên điện thoại thì hai bên cộng dồn vào Sheet, không bên
nào xoá mất phần của bên kia. Nếu cùng một từ được ôn ở cả hai máy, bản có `Ôn lần cuối`
mới hơn thắng.

`TuCuaToi` là phần hay nhất: đang đọc báo trên điện thoại gặp từ lạ thì mở Sheet gõ vào,
lần sau mở app là từ đó đã nằm trong hàng chờ học. Chỉ hai cột đầu là bắt buộc; dòng bắt
đầu bằng `#` bị bỏ qua (dùng để ghi chú hoặc tạm tắt một từ).

Tự động đồng bộ sau mỗi phiên học và khi mở app (tắt được). Một lượt đồng bộ mất khoảng
**2–4 giây**. Nhật ký chưa gửi được sẽ nằm chờ và gửi ở lần sau — không mất.

Hai chi tiết về độ bền đã xử lý:

- Cột `Từ` trong `TuCuaToi` dài quá 60 ký tự sẽ bị bỏ qua và app báo lại — tránh trường
  hợp dán nhầm cả dòng vào một ô rồi sinh ra thẻ rác.
- Các cột ngày giờ được định dạng `dd/MM/yyyy HH:mm` vì khoảng ôn ở giai đoạn đầu tính
  bằng phút. Cột chỉ tự giãn ở lần ghi đầu tiên — giãn mỗi lần đồng bộ đội thời gian chờ
  từ 3 giây lên gần 9 giây.

### Sổ tay

- **Thêm / sửa từ mới gặp** ngay trong app, vào hàng chờ học luôn
- **Từ hay quên** — từ nào đã quên từ 4 lần trở lên sẽ được gom lại, luyện riêng được
- **Tra cứu** toàn bộ từ vựng kể cả bộ đang tắt, kèm trạng thái ghi nhớ

### Điểm yếu của bạn

Màn *Tiến độ* đọc nhật ký lượt ôn và chỉ ra **kiểu luyện nào đang kém** cùng **những từ
hay sai nhất**, kèm một câu gợi ý hướng khắc phục. Chỉ tính các kiểu đã làm từ 5 lượt trở
lên — 1 lần sai trên 2 lượt mà hiện thành "50% đúng" thì chỉ gây hiểu nhầm.

### Hoàn tác lượt chấm

Bấm `↶` trên thanh tiến trình hoặc `Ctrl+Z` để rút lại lượt vừa chấm. Lỡ tay bấm "Quên"
cho một thẻ đã nhớ vững nửa năm là xoá sạch lịch ôn của nó — nút này khôi phục nguyên vẹn
cả thẻ, nhật ký, số liệu ngày và chuỗi ngày.

### Nội dung riêng cho người Việt

**349 từ** trong 6 bộ, mỗi từ có IPA, từ loại, nghĩa tiếng Việt, câu ví dụ kèm bản dịch:

| Bộ | Số từ | Trình độ |
|---|---:|---|
| Giao tiếp hằng ngày | 69 | A1–A2 |
| Công việc & Email | 60 | B1 |
| Cụm động từ thông dụng | 50 | A2–B1 |
| TOEIC & học thuật | 60 | B1–B2 |
| Du lịch & sân bay | 55 | A2–B1 |
| Công nghệ & lập trình | 55 | B1–B2 |

Khoảng 5 tuần nếu học 10 từ mới mỗi ngày. Không bộ nào trùng từ với bộ nào, và nếu bạn
nhập thêm bộ ngoài có từ trùng thì hàng chờ chỉ lấy một thẻ cho mỗi từ.

**14 mẹo** về lỗi do thói quen tiếng mẹ đẻ — nuốt âm cuối `/s/`, ba cách đọc `-ed`, âm
`/θ/`, trọng âm từ, quên số nhiều, quên chia thì, bỏ mạo từ, nối âm, cặp `/iː/–/ɪ/`…
Mỗi mẹo kèm bộ từ bấm vào là nghe được. Màn hình chính xoay vòng mỗi ngày một mẹo.

### Những thứ khác

- **Ôn nhanh 1 phút** — 10 thẻ cho lúc bận
- **Lưới nhiệt cả năm** kiểu GitHub, cảnh báo khi chuỗi ngày sắp đứt
- **Cài được như ứng dụng** (PWA) và chạy offline nhờ service worker
- **Nhắc học** theo giờ bạn chọn — chỉ chạy khi app còn mở trong một thẻ hoặc đã cài
  làm ứng dụng; trình duyệt không cho trang web gửi thông báo khi đã đóng hẳn
- **Ép một kiểu luyện** trong Cài đặt khi muốn tập trung vào đúng điểm yếu — ví dụ hôm nay
  chỉ nghe chép. Để mặc định *Tự động* thì app chọn theo độ chín của từng từ.
- **Giao diện sáng / tối / theo hệ thống** — nút `◐` trên thanh trên cùng
- **Phím tắt**: `1`–`4` chấm điểm/chọn đáp án · `Enter` kiểm tra hoặc tiếp tục ·
  `Space` lật thẻ · `R` nghe lại · `Ctrl+Z` hoàn tác · `Esc` thoát phiên
- **Nhập / xoá bộ từ ngoài** định dạng qwerty-learner: `[{ "name": "file", "trans": ["n. tệp tin"] }]`
- **Sao lưu** xuất/khôi phục toàn bộ tiến độ ra tệp JSON, gồm cả bộ từ tự nhập

## Ghi chú hiệu năng

Bộ từ cộng đồng hay có vài nghìn từ, nên các chỗ chạy mỗi lần chấm thẻ đã được đo và
tối ưu. Số liệu thực đo với **6.000 từ + 3.000 thẻ + 3.000 lượt ôn** trong nhật ký:

| | Trước | Sau |
|---|---:|---:|
| `Store.save()` (chạy sau **mỗi** thẻ) | 49 ms | **12 ms** |
| `counts()` (mỗi lần vẽ màn chính) | 42 ms | **2,8 ms** |
| `buildQueue()` | 17 ms | **3,0 ms** |
| Vẽ màn Hôm nay | 20 ms | **2,2 ms** |

Hai thay đổi chính: bộ từ tự nhập chuyển sang khoá `localStorage` riêng
(`hocanh.decks.v1`) nên không bị tuần tự hoá lại sau mỗi thẻ, và `counts()` gộp về một
vòng quét thay vì quét hai lần kèm một lần sắp xếp.

Khi bộ nhớ trình duyệt đầy, app cắt bớt nhật ký cũ để cứu lấy phần tiến độ; nếu vẫn
không đủ thì **hiện cảnh báo đỏ ở màn Hôm nay** thay vì âm thầm ngừng lưu.

## Bố cục điện thoại

Đo bằng khung 360×740 (cỡ máy Android phổ thông), vì học hằng ngày thì chủ yếu dùng
điện thoại:

| | Trước | Sau |
|---|---:|---:|
| Thanh điều hướng | 143 px (3 dòng) | **91 px** (1 dòng cuộn ngang) |
| Lưới chỉ số | 1 cột | **2 cột** |
| Nút “Bắt đầu học” | ở 753 px — **dưới màn hình** | ở 352 px — **thấy ngay** |

Thủ phạm của cột đơn là `justify-items: center` trên lưới cha: nó làm lưới con co về
đúng `min-content` (96 px) thay vì giãn hết bề ngang. Cả 7 kiểu luyện đã kiểm lại ở khổ
này: không tràn lề, không cuộn ngang.

---

## 3. Cấu trúc mã nguồn

```
index.html               khung trang, nạp script theo thứ tự
css/style.css            giao diện, tự đổi sáng/tối theo hệ thống
js/srs.js                thuật toán FSRS-4.5 (JS thuần, không phụ thuộc)
js/audio.js              phát âm Web Speech API + nhận dạng giọng nói
js/store.js              localStorage, hàng chờ ngày, sổ tay, nhật ký, chuỗi ngày
js/sheets.js             đồng bộ Google Sheet
js/app.js                điều hướng + 7 kiểu luyện
js/data/deck-*.js        6 bộ từ
js/data/tips.js          14 mẹo cho người Việt
google-apps-script.gs    dán vào Apps Script của Sheet bạn tạo
sw.js, manifest.webmanifest, icon.svg   phần PWA
serve.cmd                chạy localhost khi cần Sheet / micro / PWA
```

Không build, không `npm install`, không phụ thuộc ngoài. Mỗi tệp dữ liệu tự đẩy vào
`window.DECKS` nên mở trực tiếp bằng `file://` vẫn chạy phần học.

## 4. Thêm bộ từ mới bằng tay

Tạo `js/data/deck-xxx.js` theo mẫu rồi thêm một dòng `<script>` vào `index.html`:

```js
window.DECKS = window.DECKS || [];
window.DECKS.push({
  id: 'xxx', name: 'Tên bộ', desc: 'Mô tả', level: 'B1',
  words: [
    { w: 'word', ipa: '/wɜːd/', pos: 'n', vi: 'từ',
      ex: 'Say the word.', exvi: 'Nói từ đó đi.' }
  ]
});
```

Chỉ `w` và `vi` là bắt buộc. Thiếu `ex` thì kiểu "ghép câu" tự bỏ qua từ đó.

## 5. Dữ liệu của bạn nằm ở đâu

Trong `localStorage` của trình duyệt, khoá `hocanh.v1`. Xóa lịch sử duyệt web có thể làm
mất tiến độ — nên nối Google Sheet, hoặc vào **Cài đặt → Xuất bản sao** định kỳ.

Ngoài phần nhận dạng giọng nói (Google) và phần đồng bộ (Sheet của chính bạn), app không
gửi dữ liệu đi đâu khác.
