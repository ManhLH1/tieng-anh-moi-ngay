/* =========================================================================
   store.js — Lưu tiến độ vào localStorage, dựng hàng chờ mỗi ngày,
              quản lý "Từ của tôi" và nhật ký lượt ôn để đẩy lên Google Sheet
   ========================================================================= */
(function (global) {
  'use strict';

  var KEY = 'hocanh.v1';
  // Bộ từ tự nhập nằm riêng: một bộ 6000 từ nặng gần 500 KB, để chung thì mỗi lần
  // chấm một thẻ lại phải tuần tự hoá lại toàn bộ chỗ đó mà nội dung không hề đổi.
  var DECK_KEY = 'hocanh.decks.v1';
  var DAY = 86400000;
  var MAX_EVENTS = 4000;       // trần nhật ký giữ trong máy
  var LEECH_LAPSES = 4;        // quên bấy nhiêu lần thì coi là "từ hay quên"

  var DEFAULT_SETTINGS = {
    dailyNew: 10,
    dailyReview: 60,
    decks: ['daily'],
    voice: '',
    rate: 0.9,
    requestRetention: 0.9,
    micEnabled: true,          // bật kiểu luyện nói
    reminderHour: 20,          // giờ nhắc học (0 = tắt)
    theme: 'auto',             // auto | light | dark
    practiceMode: 'auto'       // auto = chọn theo độ chín của thẻ
  };

  var DEFAULT_SYNC = {
    url: '', auto: true, lastPush: 0, lastPull: 0, pushedUpTo: 0, lastError: ''
  };

  function todayKey(ts) {
    var d = new Date(ts || Date.now());
    return d.getFullYear() + '-' +
      String(d.getMonth() + 1).padStart(2, '0') + '-' +
      String(d.getDate()).padStart(2, '0');
  }

  /** Mốc 4h sáng: học lúc 1h đêm vẫn tính là "hôm qua" */
  function studyDayKey(ts) {
    return todayKey((ts || Date.now()) - 4 * 3600000);
  }

  function daysBetween(a, b) {
    return Math.round((new Date(b) - new Date(a)) / DAY);
  }

  var Store = {
    state: null,

    load: function () {
      var raw = null;
      try { raw = localStorage.getItem(KEY); } catch (e) { /* chế độ riêng tư */ }
      var s = raw ? JSON.parse(raw) : null;
      if (!s) {
        s = {
          cards: {}, log: {}, events: [], myWords: [],
          streak: 0, bestStreak: 0, lastStudyDay: null,
          createdAt: Date.now()
        };
      }
      s.settings  = Object.assign({}, DEFAULT_SETTINGS, s.settings || {});
      s.sync      = Object.assign({}, DEFAULT_SYNC, s.sync || {});
      s.events    = s.events   || [];
      s.myWords   = s.myWords  || [];
      s.cards     = s.cards    || {};
      s.log       = s.log      || {};
      this.state = s;

      // chuyển bộ từ tự nhập của bản cũ sang khoá riêng
      if (s.customDecks) {
        this.customDecks = s.customDecks;
        delete s.customDecks;
        this.saveCustomDecks();
        this.save();
      } else {
        this.customDecks = this.loadCustomDecks();
      }

      this.buildMyDeck();
      return s;
    },

    loadCustomDecks: function () {
      try { return JSON.parse(localStorage.getItem(DECK_KEY) || '{}'); }
      catch (e) { return {}; }
    },

    saveCustomDecks: function () {
      try { localStorage.setItem(DECK_KEY, JSON.stringify(this.customDecks || {})); }
      catch (e) { console.warn('Không lưu được bộ từ tự nhập:', e); }
    },

    /** @returns {boolean} lưu được hay không — gọi nơi gọi phải báo cho người học biết */
    save: function () {
      try {
        localStorage.setItem(KEY, JSON.stringify(this.state));
        this.saveFailed = '';
        return true;
      } catch (e) {
        // hết dung lượng — cắt bớt nhật ký rồi thử lại một lần
        var trimmed = (this.state.events || []).length;
        this.state.events = (this.state.events || []).slice(-500);
        try {
          localStorage.setItem(KEY, JSON.stringify(this.state));
          this.saveFailed = '';
          console.warn('Đã cắt nhật ký từ ' + trimmed + ' xuống 500 mục để lưu được.');
          return true;
        } catch (e2) {
          // Im lặng ở đây là tệ nhất: người học tưởng đang học, thực ra mất sạch
          // khi đóng tab. Đánh dấu để giao diện hiện cảnh báo thường trực.
          this.saveFailed = 'Bộ nhớ trình duyệt đã đầy.';
          console.warn('Không lưu được tiến độ:', e2);
          return false;
        }
      }
    },

    reset: function () {
      try { localStorage.removeItem(KEY); localStorage.removeItem(DECK_KEY); } catch (e) {}
      this.state = null;
      (global.DECKS || []).slice().forEach(function (d) {
        if (d.custom) global.DECKS.splice(global.DECKS.indexOf(d), 1);
      });
      this.load();
    },

    settings: function () { return this.state.settings; },

    setSetting: function (k, v) {
      this.state.settings[k] = v;
      this.save();
    },

    /* ---------------------------------------------------------------- thẻ */

    cardKey: function (deckId, word) { return deckId + ':' + word; },

    getCard: function (deckId, word) {
      return this.state.cards[this.cardKey(deckId, word)] || null;
    },

    putCard: function (card) { this.state.cards[card.id] = card; },

    deck: function (id) {
      return (global.DECKS || []).filter(function (d) { return d.id === id; })[0] || null;
    },

    /** Mọi từ của các bộ đang bật, kèm thẻ tương ứng nếu đã học */
    allItems: function () {
      var decks = this.state.settings.decks;
      var out = [];
      (global.DECKS || []).forEach(function (deck) {
        if (decks.indexOf(deck.id) === -1) return;
        deck.words.forEach(function (w) {
          out.push({ key: deck.id + ':' + w.w, deckId: deck.id, deckName: deck.name, word: w });
        });
      });
      return out;
    },

    /** Mọi từ của mọi bộ, kể cả bộ đang tắt — dùng cho ô tìm kiếm */
    everyItem: function () {
      var out = [];
      (global.DECKS || []).forEach(function (deck) {
        deck.words.forEach(function (w) {
          out.push({ key: deck.id + ':' + w.w, deckId: deck.id, deckName: deck.name, word: w });
        });
      });
      return out;
    },

    /* ----------------------------------------------------- Từ của tôi */

    /** Dựng bộ từ "Từ của tôi" từ state.myWords */
    buildMyDeck: function () {
      var words = this.state.myWords || [];
      global.DECKS = global.DECKS || [];
      var deck = this.deck('mine');
      if (!deck) {
        deck = { id: 'mine', name: 'Từ của tôi', level: 'Tự thêm', words: [], mine: true };
        global.DECKS.push(deck);
      }
      deck.words = words;
      deck.desc = words.length
        ? words.length + ' từ bạn tự thêm hoặc kéo về từ Google Sheet.'
        : 'Chưa có từ nào. Thêm trực tiếp trong app hoặc gõ vào trang TuCuaToi trên Google Sheet.';
      return deck;
    },

    /**
     * Làm sạch một từ trước khi nhận vào sổ tay.
     * Ô trên Google Sheet có thể chứa cả dòng bị dán nhầm vào một ô — một từ
     * dài 80 ký tự kèm ký tự tab thì không phải từ vựng, nhận vào chỉ hỏng thẻ.
     */
    cleanWord: function (raw) {
      var s = String(raw == null ? '' : raw).replace(/[\t\r\n]+/g, ' ').trim();
      if (s.length > 60) throw new Error('Từ quá dài (' + s.length + ' ký tự) — có phải bạn dán nhầm cả dòng vào một ô?');
      return s;
    },

    addMyWord: function (w) {
      w = Object.assign({ w: '', vi: '', ipa: '', pos: '', ex: '', exvi: '', src: 'app' }, w);
      w.w = this.cleanWord(w.w);
      if (!w.w) throw new Error('Thiếu từ tiếng Anh.');
      if (!w.vi) throw new Error('Thiếu nghĩa tiếng Việt.');
      var dup = this.state.myWords.filter(function (x) {
        return x.w.toLowerCase() === w.w.toLowerCase();
      })[0];
      if (dup) { Object.assign(dup, w); }
      else { this.state.myWords.push(w); }
      this.buildMyDeck();
      if (this.state.settings.decks.indexOf('mine') === -1) this.state.settings.decks.push('mine');
      this.save();
      return w;
    },

    removeMyWord: function (word) {
      var lw = String(word).toLowerCase();
      this.state.myWords = this.state.myWords.filter(function (x) {
        return x.w.toLowerCase() !== lw;
      });
      delete this.state.cards['mine:' + word];
      this.buildMyDeck();
      this.save();
    },

    /** Gộp danh sách từ kéo về từ Sheet, trả về số từ MỚI thêm được */
    mergeMyWords: function (list, src) {
      var self = this;
      var have = {};
      this.state.myWords.forEach(function (x) { have[x.w.toLowerCase()] = x; });
      var added = 0;
      var skipped = [];
      (list || []).forEach(function (w) {
        if (!w || !w.w) return;
        var word;
        try { word = self.cleanWord(w.w); }
        catch (e) { skipped.push(String(w.w).slice(0, 30) + '…'); return; }
        var k = word.toLowerCase();
        if (!k) return;
        w = Object.assign({}, w, { w: word });
        if (have[k]) {
          // Sheet là nguồn đúng cho các trường để trống trong máy
          ['vi', 'ipa', 'pos', 'ex', 'exvi'].forEach(function (f) {
            if (w[f] && !have[k][f]) have[k][f] = w[f];
          });
        } else {
          var item = {
            w: String(w.w).trim(), vi: w.vi || '', ipa: w.ipa || '',
            pos: w.pos || '', ex: w.ex || '', exvi: w.exvi || '', src: src || 'sheet'
          };
          self.state.myWords.push(item);
          have[k] = item;
          added++;
        }
      });
      if (added || list) this.buildMyDeck();
      if (added && this.state.settings.decks.indexOf('mine') === -1) {
        this.state.settings.decks.push('mine');
      }
      this.lastSkipped = skipped;
      return added;
    },

    /* ------------------------------------------------------- hàng chờ ngày */

    buildQueue: function (now) {
      now = now || Date.now();
      var st = this.state;
      var set = st.settings;
      var dayLog = st.log[studyDayKey(now)] || { reviews: 0, newCards: 0 };

      var due = [], fresh = [];
      // Hai bộ có thể chứa cùng một từ (bộ cộng đồng nhập vào càng hay chồng nhau).
      // Học song song hai thẻ cùng chữ chỉ tốn lượt mà không thêm gì.
      var seenWord = {};

      this.allItems().forEach(function (item) {
        var card = st.cards[item.key];
        if (!card) {
          var lw = item.word.w.toLowerCase();
          if (seenWord[lw]) return;
          seenWord[lw] = true;
          fresh.push(item);
        } else if (card.due <= now) {
          item.card = card;
          due.push(item);
        }
      });

      due.sort(function (a, b) { return a.card.due - b.card.due; });
      due = due.slice(0, Math.max(0, set.dailyReview - dayLog.reviews));

      fresh = fresh.slice(0, Math.max(0, set.dailyNew - dayLog.newCards));

      // cứ 3 thẻ ôn thì chèn 1 từ mới
      var queue = [], i = 0, j = 0;
      while (i < due.length || j < fresh.length) {
        for (var n = 0; n < 3 && i < due.length; n++) queue.push(due[i++]);
        if (j < fresh.length) queue.push(fresh[j++]);
      }
      return queue;
    },

    /** Hàng chờ riêng cho các từ hay quên — không đụng tới trần ngày */
    leechQueue: function () {
      var st = this.state;
      return this.leeches().map(function (x) {
        return Object.assign({}, x, { card: st.cards[x.key] });
      });
    },

    leeches: function () {
      var st = this.state;
      return this.allItems().filter(function (item) {
        var c = st.cards[item.key];
        return c && (c.lapses || 0) >= LEECH_LAPSES;
      }).sort(function (a, b) {
        return (st.cards[b.key].lapses || 0) - (st.cards[a.key].lapses || 0);
      });
    },

    counts: function (now) {
      now = now || Date.now();
      var st = this.state;
      var set = st.settings;
      var dayLog = st.log[studyDayKey(now)] || { reviews: 0, newCards: 0 };
      var due = 0, fresh = 0, learned = 0, mature = 0, leech = 0;

      // một vòng quét duy nhất: gọi thêm leeches() ở đây là quét lại toàn bộ
      // kèm một lần sắp xếp, tốn gấp đôi trên bộ từ vài nghìn từ
      this.allItems().forEach(function (item) {
        var card = st.cards[item.key];
        if (!card) { fresh++; return; }
        learned++;
        if (card.stability >= 21) mature++;
        if (card.due <= now) due++;
        if ((card.lapses || 0) >= LEECH_LAPSES) leech++;
      });

      var dueToday = Math.min(due,   Math.max(0, set.dailyReview - dayLog.reviews));
      var newToday = Math.min(fresh, Math.max(0, set.dailyNew    - dayLog.newCards));

      return {
        total: learned + fresh, learned: learned, mature: mature,
        dueAll: due, newAll: fresh,
        dueToday: dueToday, newToday: newToday,
        remaining: dueToday + newToday,
        doneToday: dayLog.reviews + dayLog.newCards,
        leeches: leech
      };
    },

    /* ------------------------------------------------------- nhật ký, chuỗi */

    /**
     * Ghi lại một lượt ôn.
     * @param {object} ev {key, word, deck, mode, grade, ok, wasNew, stability, ms}
     */
    recordReview: function (ev, now) {
      now = now || Date.now();
      var day = studyDayKey(now);
      var st = this.state;

      var l = st.log[day] || { reviews: 0, newCards: 0, correct: 0, total: 0, ms: 0 };
      if (ev.wasNew) l.newCards++; else l.reviews++;
      l.total++;
      if (ev.ok) l.correct++;
      l.ms = (l.ms || 0) + Math.min(ev.ms || 0, 120000);  // chặn thời gian bỏ máy đi
      st.log[day] = l;

      st.events.push({
        at: now, key: ev.key, word: ev.word, deck: ev.deck,
        mode: ev.mode, grade: ev.grade, ok: !!ev.ok,
        stability: ev.stability || 0
      });
      this.trimEvents();

      if (st.lastStudyDay !== day) {
        var gap = st.lastStudyDay ? daysBetween(st.lastStudyDay, day) : null;
        st.streak = (gap === 1) ? st.streak + 1 : 1;
        st.lastStudyDay = day;
        if (st.streak > st.bestStreak) st.bestStreak = st.streak;
      }
      this.save();
    },

    /**
     * Chụp lại phần trạng thái mà một lượt chấm sẽ đụng vào, để hoàn tác được.
     * Bấm nhầm "Quên" cho một thẻ đã nhớ vững 6 tháng là mất sạch lịch ôn của nó.
     */
    undoPoint: function (key, now) {
      var st = this.state;
      var day = studyDayKey(now);
      return {
        key: key,
        day: day,
        card: st.cards[key] ? JSON.parse(JSON.stringify(st.cards[key])) : null,
        log: st.log[day] ? JSON.parse(JSON.stringify(st.log[day])) : null,
        streak: st.streak,
        bestStreak: st.bestStreak,
        lastStudyDay: st.lastStudyDay,
        eventsLen: st.events.length
      };
    },

    /** Trả trạng thái về đúng mốc đã chụp */
    undoApply: function (snap) {
      var st = this.state;
      if (snap.card) st.cards[snap.key] = snap.card;
      else delete st.cards[snap.key];
      if (snap.log) st.log[snap.day] = snap.log;
      else delete st.log[snap.day];
      st.streak = snap.streak;
      st.bestStreak = snap.bestStreak;
      st.lastStudyDay = snap.lastStudyDay;
      if (st.events.length > snap.eventsLen) st.events.length = snap.eventsLen;
      // nếu lượt vừa rút lại đã kịp đẩy lên Sheet thì con trỏ phải lùi theo,
      // nếu không lượt tiếp theo sẽ bị coi là đã đồng bộ rồi
      var last = st.events[st.events.length - 1];
      var cursor = last ? last.at : 0;
      if (st.sync.pushedUpTo > cursor) st.sync.pushedUpTo = cursor;
      this.save();
    },

    /** Giữ nhật ký trong giới hạn, nhưng không xoá phần chưa đồng bộ */
    trimEvents: function () {
      var st = this.state;
      if (st.events.length <= MAX_EVENTS) return;
      var overflow = st.events.length - MAX_EVENTS;
      // chưa nối Sheet thì không có gì phải chờ gửi, cắt thẳng phần cũ nhất.
      // Nếu không nhật ký phình mãi tới lúc localStorage đầy rồi mất cả cục.
      if (!st.sync.url) { st.events.splice(0, overflow); return; }
      var keepFrom = st.sync.pushedUpTo || 0;
      var cut = 0;
      while (cut < overflow && st.events[cut] && st.events[cut].at <= keepFrom) cut++;
      if (cut) st.events.splice(0, cut);
    },

    currentStreak: function (now) {
      var st = this.state;
      if (!st.lastStudyDay) return 0;
      var gap = daysBetween(st.lastStudyDay, studyDayKey(now));
      return gap <= 1 ? st.streak : 0;
    },

    /** Hôm nay chưa học và chuỗi sẽ đứt nếu bỏ qua */
    streakAtRisk: function (now) {
      var st = this.state;
      if (!st.lastStudyDay || !st.streak) return false;
      return daysBetween(st.lastStudyDay, studyDayKey(now)) === 1;
    },

    recentDays: function (n, now) {
      now = now || Date.now();
      var out = [];
      for (var i = n - 1; i >= 0; i--) {
        var key = studyDayKey(now - i * DAY);
        var l = this.state.log[key] || { reviews: 0, newCards: 0, correct: 0, total: 0, ms: 0 };
        out.push({ day: key, count: l.reviews + l.newCards, correct: l.correct, total: l.total, ms: l.ms || 0 });
      }
      return out;
    },

    /** Tổng số phút đã học */
    totalMinutes: function () {
      var st = this.state, ms = 0;
      Object.keys(st.log).forEach(function (k) { ms += st.log[k].ms || 0; });
      return Math.round(ms / 60000);
    },

    /**
     * Rút kết luận từ nhật ký lượt ôn: kiểu luyện nào đang yếu, từ nào hay sai.
     * Chỉ tính các kiểu đã làm đủ nhiều, nếu không 1 lần sai trên 2 lượt
     * sẽ hiện thành "50% đúng" và gây hiểu nhầm.
     */
    analysis: function (minSamples) {
      minSamples = minSamples || 5;
      var byMode = {}, byWord = {};

      (this.state.events || []).forEach(function (e) {
        var m = byMode[e.mode] || (byMode[e.mode] = { mode: e.mode, total: 0, ok: 0 });
        m.total++;
        if (e.ok) m.ok++;

        var w = byWord[e.key] || (byWord[e.key] = { key: e.key, word: e.word, total: 0, wrong: 0 });
        w.total++;
        if (!e.ok) w.wrong++;
      });

      var modes = Object.keys(byMode).map(function (k) {
        var m = byMode[k];
        m.rate = m.total ? m.ok / m.total : 0;
        m.enough = m.total >= minSamples;
        return m;
      }).sort(function (a, b) { return a.rate - b.rate; });

      var words = Object.keys(byWord).map(function (k) { return byWord[k]; })
        .filter(function (w) { return w.wrong >= 2; })
        .sort(function (a, b) { return b.wrong - a.wrong || b.total - a.total; })
        .slice(0, 10);

      return { modes: modes, words: words, samples: (this.state.events || []).length };
    },

    tipOfTheDay: function () {
      var tips = global.TIPS || [];
      if (!tips.length) return null;
      var seed = studyDayKey().split('-').join('') | 0;
      return tips[seed % tips.length];
    },

    /* --------------------------------------------------------- xuất / nhập */

    /** Bản sao lưu phải gói kèm bộ từ tự nhập, dù chúng lưu ở khoá riêng */
    exportJSON: function () {
      return JSON.stringify(
        Object.assign({}, this.state, { customDecks: this.customDecks || {} }), null, 2);
    },

    importJSON: function (text) {
      var s = JSON.parse(text);
      if (!s || !s.cards) throw new Error('Tệp không đúng định dạng.');
      this.state = s;
      this.state.settings = Object.assign({}, DEFAULT_SETTINGS, s.settings || {});
      this.state.sync     = Object.assign({}, DEFAULT_SYNC, s.sync || {});
      this.state.events   = s.events  || [];
      this.state.myWords  = s.myWords || [];
      if (s.customDecks) {              // bản sao lưu cũ gói bộ từ chung vào đây
        this.customDecks = Object.assign(this.customDecks || {}, s.customDecks);
        delete this.state.customDecks;
        this.saveCustomDecks();
      }
      this.buildMyDeck();
      this.save();
    },

    /**
     * Nhập bộ từ ngoài theo định dạng qwerty-learner:
     *   [{ "name": "file", "trans": ["n. tệp tin"] }, ...]
     */
    importDeck: function (name, text) {
      var arr = JSON.parse(text);
      if (!Array.isArray(arr)) throw new Error('Cần một mảng JSON.');
      var words = arr.map(function (e) {
        if (typeof e === 'string') return { w: e, vi: '', ipa: '', pos: '' };
        return {
          w:   e.name || e.w || e.word || '',
          vi:  Array.isArray(e.trans) ? e.trans.join('; ') : (e.trans || e.vi || ''),
          ipa: e.ipa || (e.usphone ? '/' + e.usphone + '/' : (e.ukphone ? '/' + e.ukphone + '/' : '')),
          pos: e.pos || '',
          ex:  e.ex || e.sentence || '',
          exvi: e.exvi || ''
        };
      }).filter(function (w) { return w.w; });

      if (!words.length) throw new Error('Không tìm thấy từ nào.');

      var id = 'custom-' + Math.abs(hash(name)).toString(36);
      global.DECKS = global.DECKS || [];
      var deck = { id: id, name: name, desc: words.length + ' từ (bộ tự nhập)',
                   level: 'Tự nhập', words: words, custom: true };
      var existing = this.deck(id);
      if (existing) Object.assign(existing, deck); else global.DECKS.push(deck);

      this.customDecks = this.customDecks || {};
      this.customDecks[id] = deck;
      this.saveCustomDecks();
      if (this.state.settings.decks.indexOf(id) === -1) this.state.settings.decks.push(id);
      this.save();
      return deck;
    },

    /** Xoá một bộ từ tự nhập cùng toàn bộ tiến độ của nó */
    removeDeck: function (id) {
      var deck = this.deck(id);
      if (!deck || !deck.custom) throw new Error('Chỉ xoá được bộ từ tự nhập.');
      var st = this.state;
      var removed = 0;
      deck.words.forEach(function (w) {
        var k = id + ':' + w.w;
        if (st.cards[k]) { delete st.cards[k]; removed++; }
      });
      global.DECKS.splice(global.DECKS.indexOf(deck), 1);
      delete this.customDecks[id];
      this.saveCustomDecks();
      var i = st.settings.decks.indexOf(id);
      if (i !== -1) st.settings.decks.splice(i, 1);
      this.save();
      return { words: deck.words.length, cards: removed };
    },

    restoreCustomDecks: function () {
      var self = this;
      var cd = this.customDecks || {};
      global.DECKS = global.DECKS || [];
      Object.keys(cd).forEach(function (id) {
        if (!self.deck(id)) global.DECKS.push(cd[id]);
      });
      this.buildMyDeck();
    }
  };

  function hash(s) {
    var h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return h;
  }

  global.Store = Store;
  global.studyDayKey = studyDayKey;
  global.LEECH_LAPSES = LEECH_LAPSES;
})(window);
