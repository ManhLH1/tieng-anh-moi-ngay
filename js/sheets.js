/* =========================================================================
   sheets.js — Đồng bộ tiến độ lên Google Sheet qua Apps Script Web App
   Không cần API key, không cần OAuth: người dùng tự triển khai script của
   mình rồi dán URL vào. Xem hướng dẫn trong google-apps-script.gs
   ========================================================================= */
(function (global) {
  'use strict';

  var Sheets = {
    busy: false,
    lastError: '',

    config: function () {
      var s = Store.state.sync || {};
      return s;
    },

    configured: function () {
      return !!(this.config().url || '').trim();
    },

    /**
     * Gửi một yêu cầu tới Apps Script.
     * Dùng Content-Type text/plain để trình duyệt coi đây là "simple request"
     * — không có bước preflight OPTIONS mà Apps Script không trả lời được.
     */
    call: function (action, payload) {
      var url = (this.config().url || '').trim();
      if (!url) return Promise.reject(new Error('Chưa cấu hình URL Google Sheet.'));
      if (!/^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec/.test(url)) {
        return Promise.reject(new Error(
          'URL không đúng dạng. Cần là .../macros/s/..../exec — xem lại bước 5 trong hướng dẫn.'));
      }

      var body = JSON.stringify(Object.assign({ action: action }, payload || {}));
      var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 30000) : null;

      return fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: body,
        redirect: 'follow',
        signal: ctrl ? ctrl.signal : undefined
      }).then(function (r) {
        if (timer) clearTimeout(timer);
        return r.text();
      }).then(function (text) {
        var res;
        try { res = JSON.parse(text); }
        catch (e) {
          if (/<\/?html/i.test(text)) {
            throw new Error('Google trả về trang đăng nhập. Hãy triển khai lại với ' +
                            '"Người có quyền truy cập: Bất kỳ ai".');
          }
          throw new Error('Phản hồi không đọc được từ Apps Script.');
        }
        if (!res.ok) throw new Error(res.error || 'Apps Script báo lỗi.');
        return res.data;
      }).catch(function (e) {
        if (timer) clearTimeout(timer);
        if (e.name === 'AbortError') throw new Error('Hết thời gian chờ (30 giây).');
        if (e instanceof TypeError) {
          throw new Error(location.protocol === 'file:'
            ? 'Trình duyệt chặn kết nối khi mở bằng file://. Hãy chạy serve.cmd rồi mở localhost.'
            : 'Không kết nối được. Kiểm tra mạng và kiểm tra bản triển khai đặt "Bất kỳ ai".');
        }
        throw e;
      });
    },

    ping: function () {
      return this.call('ping');
    },

    /* ------------------------------------------------- gom dữ liệu để đẩy */

    wordsPayload: function () {
      var st = Store.state;
      var out = [];
      Store.allItems().forEach(function (item) {
        var c = st.cards[item.key];
        if (!c) return;                       // chỉ gửi từ đã động tới
        out.push({
          key: item.key,
          word: item.word.w,
          ipa: item.word.ipa,
          pos: item.word.pos,
          vi: item.word.vi,
          deck: item.deckName,
          state: c.state,
          stability: c.stability,
          difficulty: c.difficulty,
          reps: c.reps,
          lapses: c.lapses,
          lastReview: c.lastReview,
          due: c.due
        });
      });
      return out;
    },

    dailyPayload: function () {
      var log = Store.state.log || {};
      return Object.keys(log).sort().map(function (day) {
        return Object.assign({ day: day }, log[day]);
      });
    },

    /** Các lượt ôn chưa gửi lên Sheet */
    pendingEvents: function () {
      var cursor = this.config().pushedUpTo || 0;
      return (Store.state.events || []).filter(function (e) { return e.at > cursor; });
    },

    /* --------------------------------------------------------- đồng bộ */

    /**
     * Đẩy tiến độ lên và kéo "Từ của tôi" về trong một lượt gọi.
     * @param {boolean} silent không báo lỗi ra màn hình
     */
    sync: function (silent) {
      var self = this;
      if (this.busy) return Promise.resolve(null);
      if (!this.configured()) {
        return silent ? Promise.resolve(null)
                      : Promise.reject(new Error('Chưa cấu hình URL Google Sheet.'));
      }
      this.busy = true;
      var events = this.pendingEvents();
      var maxAt = events.reduce(function (m, e) { return Math.max(m, e.at); },
                                this.config().pushedUpTo || 0);

      return this.call('sync', {
        words: this.wordsPayload(),
        events: events,
        daily: this.dailyPayload()
      }).then(function (data) {
        var cfg = Store.state.sync;
        cfg.pushedUpTo = maxAt;
        cfg.lastPush = Date.now();
        cfg.lastError = '';
        var added = 0;
        if (data && data.myWords) {
          added = Store.mergeMyWords(data.myWords, 'sheet');
          cfg.lastPull = Date.now();
        }
        Store.trimEvents();
        Store.save();
        self.busy = false;
        self.lastError = '';
        return { pushed: data, newWords: added, events: events.length,
                 skipped: Store.lastSkipped || [] };
      }).catch(function (e) {
        self.busy = false;
        self.lastError = e.message;
        Store.state.sync.lastError = e.message;
        Store.save();
        if (silent) return null;
        throw e;
      });
    },

    /** Gọi sau mỗi phiên học nếu bật tự động đồng bộ */
    autoSync: function () {
      if (!this.configured() || !this.config().auto) return;
      var self = this;
      setTimeout(function () {
        self.sync(true).then(function (r) {
          if (r && global.App) global.App.refreshSyncBadge();
        });
      }, 300);
    },

    /** Mô tả trạng thái để hiển thị */
    status: function () {
      var c = this.config();
      if (!this.configured()) return { kind: 'off', text: 'Chưa kết nối' };
      if (c.lastError)        return { kind: 'bad', text: 'Lỗi: ' + c.lastError };
      var pending = this.pendingEvents().length;
      if (!c.lastPush)        return { kind: 'warn', text: 'Đã cấu hình, chưa đồng bộ lần nào' };
      if (pending)            return { kind: 'warn', text: pending + ' lượt chờ đồng bộ' };
      return { kind: 'ok', text: 'Đã đồng bộ ' + timeAgo(c.lastPush) };
    }
  };

  function timeAgo(ts) {
    var m = (Date.now() - ts) / 60000;
    if (m < 1) return 'vừa xong';
    if (m < 60) return Math.round(m) + ' phút trước';
    var h = m / 60;
    if (h < 24) return Math.round(h) + ' giờ trước';
    return Math.round(h / 24) + ' ngày trước';
  }

  global.Sheets = Sheets;
})(window);
