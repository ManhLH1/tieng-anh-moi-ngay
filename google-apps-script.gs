/**
 * Tiếng Anh Mỗi Ngày — cầu nối Google Sheet
 * =========================================================================
 * CÁCH CÀI (làm một lần, khoảng 3 phút):
 *
 *  1. Vào https://sheets.new để tạo một Google Sheet mới, đặt tên tuỳ ý.
 *  2. Trong Sheet đó: menu  Tiện ích mở rộng → Apps Script
 *  3. Xoá hết nội dung mẫu, dán toàn bộ tệp này vào, bấm Lưu (biểu tượng đĩa).
 *  4. Bấm  Triển khai → Tạo bản triển khai mới
 *       - Loại:            Ứng dụng web
 *       - Thực thi với tư cách:  Tôi
 *       - Người có quyền truy cập:  Bất kỳ ai      ← bắt buộc
 *  5. Bấm Triển khai, chấp nhận cấp quyền, rồi COPY "URL ứng dụng web"
 *     (dạng https://script.google.com/macros/s/..../exec)
 *  6. Dán URL đó vào app:  Cài đặt → Google Sheet → Dán URL → Kiểm tra kết nối
 *
 * Sau mỗi lần sửa mã này, phải  Triển khai → Quản lý bản triển khai → sửa →
 * Phiên bản: Mới  thì thay đổi mới có hiệu lực.
 *
 * Script tự tạo 4 trang tính:
 *   TuVung   — mỗi từ một dòng, kèm trạng thái ghi nhớ hiện tại
 *   NhatKy   — mọi lượt ôn, ghi thêm dần
 *   HangNgay — tổng kết theo ngày
 *   TuCuaToi — BẠN tự gõ từ mới vào đây, app sẽ kéo về
 * =========================================================================
 */

var TABS = {
  words: 'TuVung',
  log:   'NhatKy',
  daily: 'HangNgay',
  mine:  'TuCuaToi'
};

var HEADERS = {
  words: ['Khoá', 'Từ', 'Phiên âm', 'Từ loại', 'Nghĩa', 'Bộ từ', 'Trạng thái',
          'Độ bền (ngày)', 'Độ khó', 'Số lần ôn', 'Số lần quên', 'Ôn lần cuối', 'Hạn ôn tới'],
  log:   ['Thời gian', 'Từ', 'Bộ từ', 'Kiểu luyện', 'Chấm điểm', 'Kết quả', 'Độ bền sau (ngày)'],
  daily: ['Ngày', 'Từ mới', 'Lượt ôn', 'Số câu đúng', 'Tổng câu', 'Tỉ lệ đúng', 'Phút học'],
  mine:  ['Từ', 'Nghĩa tiếng Việt', 'Phiên âm', 'Từ loại', 'Câu ví dụ', 'Dịch câu ví dụ']
};

var STATE_NAME = ['Mới', 'Đang học', 'Ôn tập', 'Học lại'];
var GRADE_NAME = { 1: 'Quên', 2: 'Khó', 3: 'Được', 4: 'Dễ' };

/* ------------------------------------------------------------- điểm vào */

function doPost(e) {
  try {
    var req = JSON.parse(e.postData.contents);
    var ss  = SpreadsheetApp.getActiveSpreadsheet();
    var data;

    switch (req.action) {
      case 'ping': data = ping(ss);          break;
      case 'push': data = push(ss, req);     break;
      case 'pull': data = { myWords: pull(ss) }; break;
      case 'sync': data = sync(ss, req);     break;
      default: throw new Error('Hành động không hợp lệ: ' + req.action);
    }
    return reply({ ok: true, data: data });
  } catch (err) {
    return reply({ ok: false, error: String((err && err.message) || err) });
  }
}

function doGet() {
  return reply({
    ok: true,
    data: { app: 'tienganh-moingay', note: 'Cầu nối hoạt động. App sẽ gọi bằng POST.' }
  });
}

function reply(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ------------------------------------------------------------ hành động */

function ping(ss) {
  ensureTabs(ss);
  return {
    app: 'tienganh-moingay',
    version: 2,
    sheetName: ss.getName(),
    sheetUrl: ss.getUrl(),
    myWords: pull(ss).length
  };
}

/** Đẩy toàn bộ tiến độ lên Sheet, rồi trả luôn danh sách từ bạn tự thêm */
function sync(ss, req) {
  var pushed = push(ss, req);
  pushed.myWords = pull(ss);
  return pushed;
}

function push(ss, req) {
  ensureTabs(ss);
  var written = { words: 0, log: 0, daily: 0 };

  if (req.words && req.words.length) {
    written.words = upsertTable(ss, TABS.words, HEADERS.words, 1, 12, req.words.map(function (w) {
      return [
        w.key, w.word, w.ipa || '', w.pos || '', w.vi || '', w.deck || '',
        STATE_NAME[w.state] || w.state,
        round(w.stability, 2), round(w.difficulty, 2),
        w.reps || 0, w.lapses || 0,
        w.lastReview ? new Date(w.lastReview) : '',
        w.due ? new Date(w.due) : ''
      ];
    }));
    // khoảng ôn tính bằng phút ở giai đoạn đầu, nên phải hiện cả giờ
    stampDates(ss, TABS.words, [12, 13]);
  }

  // NhatKy chỉ ghi thêm — app gửi lên các sự kiện chưa đồng bộ
  if (req.events && req.events.length) {
    var sh = tab(ss, TABS.log, HEADERS.log);
    var logWasEmpty = sh.getLastRow() < 2;
    var rows = req.events.map(function (ev) {
      return [
        new Date(ev.at), ev.word, ev.deck || '', ev.mode || '',
        GRADE_NAME[ev.grade] || ev.grade,
        ev.ok ? 'Đúng' : 'Sai',
        round(ev.stability, 2)
      ];
    });
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, HEADERS.log.length).setValues(rows);
    stampDates(ss, TABS.log, [1]);
    if (logWasEmpty) fitColumns(sh, HEADERS.log.length);
    written.log = rows.length;
  }

  if (req.daily && req.daily.length) {
    written.daily = upsertTable(ss, TABS.daily, HEADERS.daily, 1, 0, req.daily.map(function (d) {
      return [
        d.day, d.newCards || 0, d.reviews || 0, d.correct || 0, d.total || 0,
        d.total ? round(d.correct / d.total, 4) : '',
        round((d.ms || 0) / 60000, 1)
      ];
    }));
    formatPercent(ss, TABS.daily, 6);
  }

  return written;
}

/** Đọc các từ bạn tự gõ vào trang TuCuaToi */
function pull(ss) {
  var sh = tab(ss, TABS.mine, HEADERS.mine);
  var last = sh.getLastRow();
  if (last < 2) return [];
  var rows = sh.getRange(2, 1, last - 1, HEADERS.mine.length).getValues();
  var out = [];
  rows.forEach(function (r) {
    var w = String(r[0] || '').trim();
    if (!w) return;
    if (w.charAt(0) === '#') return;     // dòng bắt đầu bằng # bị bỏ qua
    out.push({
      w: w,
      vi: String(r[1] || '').trim(),
      ipa: String(r[2] || '').trim(),
      pos: String(r[3] || '').trim(),
      ex: String(r[4] || '').trim(),
      exvi: String(r[5] || '').trim()
    });
  });
  return out;
}

/* -------------------------------------------------------------- tiện ích */

function ensureTabs(ss) {
  Object.keys(TABS).forEach(function (k) { tab(ss, TABS[k], HEADERS[k]); });
  // dọn trang "Sheet1"/"Trang tính1" mặc định nếu còn trống
  ss.getSheets().forEach(function (sh) {
    if (/^(Sheet1|Trang tính1)$/.test(sh.getName()) && sh.getLastRow() === 0 && ss.getSheets().length > 1) {
      ss.deleteSheet(sh);
    }
  });
}

function tab(ss, name, headers) {
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers])
      .setFontWeight('bold').setBackground('#e8eaed');
    sh.setFrozenRows(1);
    sh.autoResizeColumns(1, headers.length);
    if (name === TABS.mine) {
      sh.getRange(2, 1, 1, headers.length).setValues([
        ['#example', 'ví dụ', '/ɪɡˈzɑːmpl/', 'n', 'Give me an example.', 'Cho tôi một ví dụ.']
      ]).setFontColor('#9aa0a6').setFontStyle('italic');
      sh.getRange('A1').setNote(
        'Gõ từ mới của bạn vào đây, app sẽ tự kéo về khi đồng bộ.\n' +
        'Chỉ hai cột đầu là bắt buộc.\n' +
        'Dòng nào bắt đầu bằng dấu # sẽ bị bỏ qua — dòng mẫu màu xám dưới đây là vậy.');
    }
  }
  return sh;
}

/**
 * Gộp dữ liệu vào một trang theo cột khoá, thay vì xoá sạch rồi ghi lại.
 *
 * Vì sao không ghi đè: nếu bạn học trên cả laptop lẫn điện thoại, mỗi máy chỉ
 * biết các từ của riêng nó. Máy nào đồng bộ sau cùng sẽ xoá mất phần của máy kia
 * khỏi Sheet. Gộp theo khoá thì hai máy cộng dồn vào nhau.
 *
 * @param keyCol   cột làm khoá (1-based)
 * @param stampCol cột mốc thời gian để xử lý tranh chấp; 0 = dòng mới luôn thắng
 */
function upsertTable(ss, name, headers, keyCol, stampCol, rows) {
  var sh = tab(ss, name, headers);
  if (!rows.length) return 0;

  var last = sh.getLastRow();
  var wasEmpty = last < 2;
  var existing = wasEmpty ? [] : sh.getRange(2, 1, last - 1, headers.length).getValues();

  var indexOfKey = {};
  existing.forEach(function (r, i) {
    var k = String(r[keyCol - 1] || '');
    if (k) indexOfKey[k] = i;
  });

  var appended = [];
  rows.forEach(function (row) {
    var k = String(row[keyCol - 1] || '');
    if (!k) return;
    var at = indexOfKey[k];
    if (at === undefined) {
      indexOfKey[k] = existing.length;
      existing.push(row);
      appended.push(row);
    } else if (!stampCol || isNewer(row[stampCol - 1], existing[at][stampCol - 1])) {
      existing[at] = row;
    }
  });

  sh.getRange(2, 1, existing.length, headers.length).setValues(existing);
  if (wasEmpty) fitColumns(sh, headers.length);
  return rows.length;
}

/** Mốc thời gian a có mới hơn b không; thiếu mốc thì coi là mới hơn */
function isNewer(a, b) {
  var ta = a instanceof Date ? a.getTime() : 0;
  var tb = b instanceof Date ? b.getTime() : (b ? new Date(b).getTime() : 0);
  if (!tb || isNaN(tb)) return true;
  if (!ta) return false;
  return ta >= tb;
}

/**
 * Giãn cột cho vừa nội dung, chặn trên để một câu ví dụ dài không kéo cột quá khổ.
 * CHỈ gọi ở lần ghi đầu tiên: autoResizeColumns tốn khoảng 1,5 giây mỗi trang,
 * chạy mỗi lần đồng bộ sẽ đội thời gian chờ từ 2 giây lên gần 9 giây.
 * Độ rộng cột vẫn giữ nguyên ở các lần sau.
 */
function fitColumns(sh, n) {
  sh.autoResizeColumns(1, n);
  for (var c = 1; c <= n; c++) {
    if (sh.getColumnWidth(c) > 260) sh.setColumnWidth(c, 260);
  }
}

/** Định dạng các cột ngày giờ cho dễ đọc */
function stampDates(ss, name, cols) {
  var sh = ss.getSheetByName(name);
  if (!sh || sh.getLastRow() < 2) return;
  var n = sh.getLastRow() - 1;
  cols.forEach(function (c) {
    sh.getRange(2, c, n, 1).setNumberFormat('dd/MM/yyyy HH:mm');
  });
}

function formatPercent(ss, name, col) {
  var sh = ss.getSheetByName(name);
  if (!sh || sh.getLastRow() < 2) return;
  sh.getRange(2, col, sh.getLastRow() - 1, 1).setNumberFormat('0%');
}

function round(n, d) {
  if (n == null || isNaN(n)) return 0;
  var f = Math.pow(10, d);
  return Math.round(n * f) / f;
}
