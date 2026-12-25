/* =========================================================================
   audio.js — Phát âm bằng Web Speech API (không cần mạng, không cần API key)
   ========================================================================= */
(function (global) {
  'use strict';

  var voices = [];
  var ready = false;

  function loadVoices() {
    if (!global.speechSynthesis) return;
    voices = global.speechSynthesis.getVoices().filter(function (v) {
      return /^en/i.test(v.lang);
    });
    ready = voices.length > 0;
  }

  if (global.speechSynthesis) {
    loadVoices();
    global.speechSynthesis.onvoiceschanged = loadVoices;
  }

  function pickVoice(name) {
    if (!voices.length) loadVoices();
    if (name) {
      var exact = voices.filter(function (v) { return v.name === name; })[0];
      if (exact) return exact;
    }
    // ưu tiên giọng Anh-Mỹ / Anh-Anh tự nhiên nếu có
    var pref = ['en-US', 'en-GB'];
    for (var i = 0; i < pref.length; i++) {
      var v = voices.filter(function (x) { return x.lang.replace('_', '-') === pref[i]; })[0];
      if (v) return v;
    }
    return voices[0] || null;
  }

  var Audio = {
    supported: function () { return !!global.speechSynthesis; },

    voiceList: function () {
      if (!voices.length) loadVoices();
      return voices;
    },

    /** Đọc một từ hoặc câu tiếng Anh */
    speak: function (text, opts) {
      if (!global.speechSynthesis || !text) return;
      opts = opts || {};
      try { global.speechSynthesis.cancel(); } catch (e) {}
      var u = new SpeechSynthesisUtterance(text);
      var v = pickVoice(opts.voice);
      if (v) { u.voice = v; u.lang = v.lang; } else { u.lang = 'en-US'; }
      u.rate = opts.rate != null ? opts.rate : 0.9;
      u.pitch = 1;
      if (opts.onend) u.onend = opts.onend;
      global.speechSynthesis.speak(u);
    },

    stop: function () {
      if (global.speechSynthesis) { try { global.speechSynthesis.cancel(); } catch (e) {} }
    },

    /** Tiếng "đúng" / "sai" ngắn bằng WebAudio — không cần tệp âm thanh */
    blip: function (ok) {
      try {
        var Ctx = global.AudioContext || global.webkitAudioContext;
        if (!Ctx) return;
        this._ctx = this._ctx || new Ctx();
        var ctx = this._ctx;
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.connect(g); g.connect(ctx.destination);
        o.type = 'sine';
        var t = ctx.currentTime;
        if (ok) { o.frequency.setValueAtTime(660, t); o.frequency.setValueAtTime(880, t + 0.08); }
        else    { o.frequency.setValueAtTime(300, t); o.frequency.setValueAtTime(200, t + 0.1); }
        g.gain.setValueAtTime(0.08, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
        o.start(t); o.stop(t + 0.24);
      } catch (e) { /* bỏ qua */ }
    }
  };

  /* ======================================================================
     Nhận dạng giọng nói — dùng cho kiểu luyện "Nói theo"

     LƯU Ý RIÊNG TƯ: phần này là ngoại lệ duy nhất của việc "chạy hoàn toàn
     offline". Chrome gửi đoạn thu âm lên máy chủ Google để nhận dạng. Người
     dùng tắt được trong Cài đặt, và kiểu luyện này không bao giờ tự chạy —
     phải bấm nút micro mới thu.
     ====================================================================== */

  var Rec = global.SpeechRecognition || global.webkitSpeechRecognition;

  Audio.canListen = function () { return !!Rec; };

  /**
   * Thu một lần rồi trả kết quả.
   * @returns {{stop: function}} tay cầm để dừng sớm
   */
  Audio.listen = function (opts) {
    opts = opts || {};
    if (!Rec) { opts.onError && opts.onError('Trình duyệt không hỗ trợ nhận dạng giọng nói.'); return { stop: function () {} }; }

    var r = new Rec();
    r.lang = opts.lang || 'en-US';
    r.interimResults = false;
    r.maxAlternatives = 5;
    r.continuous = false;

    var done = false;
    var guard = setTimeout(function () { try { r.stop(); } catch (e) {} }, opts.timeout || 7000);

    r.onresult = function (ev) {
      done = true;
      clearTimeout(guard);
      var alts = [];
      for (var i = 0; i < ev.results[0].length; i++) alts.push(ev.results[0][i].transcript);
      opts.onResult && opts.onResult(alts, ev.results[0][0].confidence);
    };

    r.onerror = function (ev) {
      done = true;
      clearTimeout(guard);
      var msg = {
        'not-allowed': 'Bạn chưa cho phép dùng micro. Bấm vào biểu tượng ổ khoá trên thanh địa chỉ để bật.',
        'service-not-allowed': 'Trình duyệt chặn dịch vụ nhận dạng. Hãy mở bằng Chrome qua localhost hoặc https.',
        'no-speech': 'Không nghe thấy gì. Thử nói to và rõ hơn.',
        'audio-capture': 'Không tìm thấy micro.',
        'network': 'Nhận dạng giọng nói cần mạng.',
        'aborted': ''
      }[ev.error];
      opts.onError && opts.onError(msg == null ? ('Lỗi micro: ' + ev.error) : msg);
    };

    r.onend = function () {
      clearTimeout(guard);
      if (!done) opts.onError && opts.onError('Không nghe thấy gì. Thử lại nhé.');
      opts.onEnd && opts.onEnd();
    };

    try { r.start(); }
    catch (e) { opts.onError && opts.onError('Không khởi động được micro.'); }

    return { stop: function () { try { r.stop(); } catch (e) {} } };
  };

  global.Speech = Audio;
})(window);
