/* =========================================================================
   app.js — Giao diện & vòng học
   ========================================================================= */
(function (global) {
  'use strict';

  var view  = document.getElementById('view');
  var toast = document.getElementById('toast');
  var sched = null;
  var session = null;
  var current = 'home';
  var toastTimer = null;
  var installPrompt = null;

  /* ------------------------------------------------------------ tiện ích */

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function say(msg, ms) {
    toast.textContent = msg;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.hidden = true; }, ms || 2200);
  }

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function norm(s) {
    return String(s || '').trim().toLowerCase()
      .replace(/[.,!?;:"']/g, '').replace(/\s+/g, ' ');
  }

  /** Khoảng cách Levenshtein — nhận ra lỗi gõ sát nút và chấm phát âm */
  function editDistance(a, b) {
    var m = a.length, n = b.length;
    if (!m) return n;
    if (!n) return m;
    var prev = [], cur = [], i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur[0] = i;
      for (j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1,
          prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
      }
      for (j = 0; j <= n; j++) prev[j] = cur[j];
    }
    return prev[n];
  }

  function speak(text) {
    var s = Store.settings();
    Speech.speak(text, { voice: s.voice, rate: s.rate });
  }

  /** Động từ bất quy tắc có trong câu ví dụ — tiền tố không bắt được dạng chia */
  var IRREGULAR = {
    take: 'took|taken', come: 'came', give: 'gave|given', grow: 'grew|grown',
    make: 'made', bring: 'brought', leave: 'left', pay: 'paid', wake: 'woke|woken',
    go: 'went|gone', get: 'got|gotten', find: 'found', think: 'thought',
    buy: 'bought', catch: 'caught', teach: 'taught', keep: 'kept', sleep: 'slept',
    feel: 'felt', hold: 'held', stand: 'stood', run: 'ran', see: 'saw|seen',
    say: 'said', tell: 'told', send: 'sent', spend: 'spent', lend: 'lent',
    forget: 'forgot|forgotten', understand: 'understood', choose: 'chose|chosen',
    begin: 'began|begun', break: 'broke|broken', hear: 'heard', meet: 'met',
    read: 'read', write: 'wrote|written', lose: 'lost', mean: 'meant', deal: 'dealt'
  };

  /**
   * Bôi đậm từ đang học bên trong câu ví dụ.
   * Khớp theo tiền tố rút dần (identify → identif → "identified") và tra bảng
   * bất quy tắc (grow → "grew"), nếu không 5% câu ví dụ sẽ không bôi được chữ nào.
   */
  function highlight(sentence, word) {
    if (!sentence) return '';
    var safe = esc(sentence);
    // tách cả ở gạch nối: "carry-on" trong câu viết liền gạch, "one-way ticket" thì lẫn lộn
    var tokens = word.trim().split(/[\s-]+/).filter(Boolean);

    // cụm từ: bôi cả cụm nếu nó xuất hiện nguyên vẹn ("put off the trip")
    if (tokens.length > 1) {
      var phrase = tokens.map(function (t) { return t.replace(/[^a-zA-Z]/g, ''); })
                         .filter(Boolean).join('[\\s-]+');
      if (phrase) {
        var hitPhrase = mark(safe, phrase);
        if (hitPhrase) return hitPhrase;
      }
    }

    var stem = tokens[0].replace(/[^a-zA-Z]/g, '').toLowerCase();
    if (stem.length < 2) return safe;

    // gốc đầy đủ trước, rồi rút ngắn dần (identify → identif → "identified"),
    // cuối cùng mới tra bảng bất quy tắc (grow → "grew")
    var alts = [stem];
    for (var n = stem.length - 1; n >= Math.max(4, stem.length - 2); n--) alts.push(stem.slice(0, n));
    if (IRREGULAR[stem]) alts = alts.concat(IRREGULAR[stem].split('|'));

    for (var i = 0; i < alts.length; i++) {
      var hit = mark(safe, alts[i]);
      if (hit) return hit;
    }
    return safe;
  }

  /** Bôi đậm nếu khớp, trả về null nếu không — tránh dựng regex hai lần */
  function mark(html, pattern) {
    var re = new RegExp('\\b(' + pattern + '\\w*)', 'ig');
    return re.test(html) ? html.replace(new RegExp('\\b(' + pattern + '\\w*)', 'ig'), '<mark>$1</mark>') : null;
  }

  function plural(n, word) { return n + ' ' + word; }

  /* ------------------------------------------------------------ điều hướng */

  var SCREENS = {
    home: renderHome, decks: renderDecks, notebook: renderNotebook,
    tips: renderTips, stats: renderStats, settings: renderSettings,
    study: renderStudy, done: renderDone
  };

  function go(screen) {
    current = screen;
    document.querySelectorAll('.nav-btn').forEach(function (b) {
      if (b.dataset.go === screen) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    Speech.stop();
    (SCREENS[screen] || renderHome)();
    window.scrollTo(0, 0);
  }

  function refreshSyncBadge() {
    var el = document.getElementById('syncdot');
    if (!el) return;
    var st = Sheets.status();
    el.hidden = st.kind === 'off';
    el.className = 'syncdot syncdot-' + st.kind;
    el.title = 'Google Sheet — ' + st.text;
  }

  /* ------------------------------------------------------------- màn: HÔM NAY */

  function renderHome() {
    var c = Store.counts();
    var streak = Store.currentStreak();
    var tip = Store.tipOfTheDay();
    var goalTotal = Math.max(1, c.remaining + c.doneToday);
    var pct = Math.round(c.doneToday / goalTotal * 100);
    var R = 52, CIRC = 2 * Math.PI * R;

    view.innerHTML =
      (Store.saveFailed
        ? '<div class="alert alert-bad"><b>Không lưu được tiến độ.</b> ' + esc(Store.saveFailed) +
          ' Hãy vào <b>Bộ từ</b> xoá bớt bộ tự nhập, hoặc <b>Cài đặt → Xuất bản sao</b> rồi ' +
          'xoá tiến độ cũ. Nếu không, những gì bạn học từ giờ sẽ mất khi đóng tab.</div>'
        : '') +
      (Store.streakAtRisk()
        ? '<div class="alert alert-warn">🔥 Chuỗi ' + streak + ' ngày của bạn sẽ đứt nếu hôm nay không học. ' +
          'Chỉ cần vài thẻ là giữ được.</div>'
        : '') +

      '<h1>Hôm nay</h1>' +
      '<p class="sub">' + (c.remaining
        ? 'Còn <b>' + c.remaining + '</b> thẻ cần làm. Khoảng ' + Math.max(1, Math.round(c.remaining * 7 / 60)) + ' phút.'
        : 'Xong hết phần hôm nay rồi. Quay lại vào ngày mai nhé.') + '</p>' +

      '<div class="card">' +
        '<div class="hero">' +
          '<div class="ring">' +
            '<svg width="120" height="120" viewBox="0 0 120 120">' +
              '<circle class="ring-track" cx="60" cy="60" r="' + R + '" fill="none" stroke-width="10"/>' +
              '<circle class="ring-fill" cx="60" cy="60" r="' + R + '" fill="none" stroke-width="10" ' +
                'stroke-dasharray="' + CIRC.toFixed(1) + '" ' +
                'stroke-dashoffset="' + (CIRC * (1 - Math.min(1, pct / 100))).toFixed(1) + '"/>' +
            '</svg>' +
            '<div class="ring-label"><span class="ring-num">' + pct + '%</span><span class="ring-cap">mục tiêu ngày</span></div>' +
          '</div>' +
          '<div class="stat-grid">' +
            '<div class="stat stat-due"><span class="stat-num">' + c.dueToday + '</span><span class="stat-cap">cần ôn</span></div>' +
            '<div class="stat stat-new"><span class="stat-num">' + c.newToday + '</span><span class="stat-cap">từ mới</span></div>' +
            '<div class="stat stat-streak"><span class="stat-num">' + streak + '</span><span class="stat-cap">ngày liên tiếp</span></div>' +
            '<div class="stat"><span class="stat-num">' + c.learned + '</span><span class="stat-cap">đã học</span></div>' +
          '</div>' +
        '</div>' +
        '<div class="row" style="margin-top:1.25rem">' +
          '<button class="btn btn-primary btn-lg btn-block" id="start"' + (c.remaining ? '' : ' disabled') + '>' +
            (c.remaining ? '▶ Bắt đầu học' : '✓ Đã hoàn thành hôm nay') + '</button>' +
        '</div>' +
        '<div class="row" style="margin-top:.5rem">' +
          '<button class="btn btn-sm" id="quick">⚡ Ôn nhanh 1 phút</button>' +
          (c.leeches ? '<button class="btn btn-sm" id="leech">🔁 ' + c.leeches + ' từ hay quên</button>' : '') +
          '<div class="spacer"></div>' +
          (Speech.canListen() && Store.settings().micEnabled
            ? '<button class="btn btn-sm" id="pron">🎙 Luyện phát âm</button>' : '') +
        '</div>' +
      '</div>' +

      (tip ? '<h2>Mẹo cho người Việt</h2>' + tipCard(tip) : '') +

      '<h2>7 ngày gần đây</h2>' +
      '<div class="card">' + barsHTML(Store.recentDays(7)) + '</div>';

    var b;
    if ((b = document.getElementById('start'))) b.onclick = function () { startSession('daily'); };
    if ((b = document.getElementById('quick'))) b.onclick = function () { startSession('quick'); };
    if ((b = document.getElementById('leech'))) b.onclick = function () { startSession('leech'); };
    if ((b = document.getElementById('pron')))  b.onclick = function () { startSession('pron'); };
    refreshSyncBadge();
  }

  function barsHTML(days) {
    var max = Math.max(1, Math.max.apply(null, days.map(function (d) { return d.count; })));
    var names = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    return '<div class="bars">' + days.map(function (d) {
      return '<div title="' + d.day + ': ' + d.count + ' thẻ"><span style="height:' +
        (d.count ? Math.max(6, Math.round(d.count / max * 100)) : 0) + '%"></span></div>';
    }).join('') + '</div><div class="bars-x">' + days.map(function (d) {
      return '<div>' + names[new Date(d.day).getDay()] + '</div>';
    }).join('') + '</div>';
  }

  /* -------------------------------------------------------------- màn: BỘ TỪ */

  function renderDecks() {
    var s = Store.settings();
    var now = Date.now();

    var rows = (global.DECKS || []).map(function (d) {
      var learned = 0, due = 0;
      d.words.forEach(function (w) {
        var card = Store.getCard(d.id, w.w);
        if (card) { learned++; if (card.due <= now) due++; }
      });
      var on = s.decks.indexOf(d.id) !== -1;
      return '<label class="deck">' +
        '<input type="checkbox" data-deck="' + esc(d.id) + '"' + (on ? ' checked' : '') + '>' +
        '<div class="deck-body">' +
          '<div class="deck-name">' + esc(d.name) + (d.mine ? ' <span class="badge">của tôi</span>' : '') + '</div>' +
          '<div class="deck-desc">' + esc(d.desc) + '</div>' +
          '<div class="deck-meta">' + d.words.length + ' từ · ' + esc(d.level) +
            ' · đã học ' + learned + (due ? ' · cần ôn ' + due : '') + '</div>' +
        '</div>' +
        (d.custom
          ? '<button class="btn btn-sm btn-ghost wdel" data-rmdeck="' + esc(d.id) + '" title="Xoá bộ từ này">✕</button>'
          : '') +
      '</label>';
    }).join('');

    view.innerHTML =
      '<h1>Bộ từ</h1>' +
      '<p class="sub">Bật bộ nào thì từ của bộ đó vào hàng chờ học. Nên bật 1–2 bộ một lúc.</p>' +
      '<div class="card">' + rows + '</div>' +

      '<h2>Nhập bộ từ của bạn</h2>' +
      '<div class="card">' +
        '<p class="muted-p">Dán JSON theo định dạng của qwerty-learner — tương thích với hàng trăm bộ từ cộng đồng (CET-4/6, TOEFL, GRE, từ vựng lập trình…):</p>' +
        '<pre class="code">[{ "name": "file", "trans": ["n. tệp tin"] }, …]</pre>' +
        '<div class="field"><label for="dname">Tên bộ từ</label>' +
          '<input type="text" id="dname" placeholder="Ví dụ: TOEFL 3000"></div>' +
        '<div class="field"><label for="djson">Nội dung JSON</label>' +
          '<textarea id="djson" rows="5" placeholder=\'[{"name":"example","trans":["ví dụ"]}]\'></textarea></div>' +
        '<button class="btn btn-primary" id="doimport">Nhập bộ từ</button>' +
      '</div>';

    view.querySelectorAll('input[data-deck]').forEach(function (cb) {
      cb.onchange = function () {
        var set = Store.settings();
        var i = set.decks.indexOf(cb.dataset.deck);
        if (cb.checked && i === -1) set.decks.push(cb.dataset.deck);
        if (!cb.checked && i !== -1) set.decks.splice(i, 1);
        Store.save();
        say(cb.checked ? 'Đã bật bộ từ' : 'Đã tắt bộ từ', 1200);
      };
    });

    view.querySelectorAll('[data-rmdeck]').forEach(function (b) {
      b.onclick = function (e) {
        e.preventDefault();          // nút nằm trong <label>, không được bật/tắt ô chọn
        var d = Store.deck(b.dataset.rmdeck);
        if (!d) return;
        if (!confirm('Xoá bộ "' + d.name + '" (' + d.words.length + ' từ) và toàn bộ tiến độ của nó?\n' +
                     'Không thể hoàn tác.')) return;
        var r = Store.removeDeck(b.dataset.rmdeck);
        say('Đã xoá ' + r.words + ' từ' + (r.cards ? ' và ' + r.cards + ' thẻ đang học' : '') + '.');
        renderDecks();
      };
    });

    document.getElementById('doimport').onclick = function () {
      var name = document.getElementById('dname').value.trim();
      var json = document.getElementById('djson').value.trim();
      if (!name || !json) return say('Nhập cả tên và nội dung JSON.');
      try {
        var d = Store.importDeck(name, json);
        say('Đã nhập ' + d.words.length + ' từ.');
        renderDecks();
      } catch (e) { say('Lỗi: ' + e.message, 3500); }
    };
  }

  /* ------------------------------------------------------------ màn: SỔ TAY */

  var nbQuery = '';

  function renderNotebook() {
    var mine = Store.state.myWords || [];
    var leeches = Store.leeches();

    view.innerHTML =
      '<h1>Sổ tay</h1>' +
      '<p class="sub">Từ bạn tự thêm, từ hay quên, và ô tra cứu toàn bộ từ vựng trong app.</p>' +

      '<div class="card">' +
        '<h3>Thêm từ mới gặp</h3>' +
        '<p class="muted-p">Gặp từ lạ khi đọc hay xem phim thì thêm vào đây — nó sẽ vào hàng chờ học ngay hôm nay. ' +
          'Nếu đã nối Google Sheet, bạn cũng có thể gõ thẳng vào trang <b>TuCuaToi</b> trên điện thoại.</p>' +
        '<div class="grid2">' +
          '<div class="field"><label for="mw">Từ tiếng Anh *</label><input type="text" id="mw" placeholder="resilient"></div>' +
          '<div class="field"><label for="mvi">Nghĩa tiếng Việt *</label><input type="text" id="mvi" placeholder="kiên cường, bật lại nhanh"></div>' +
          '<div class="field"><label for="mipa">Phiên âm</label><input type="text" id="mipa" placeholder="/rɪˈzɪliənt/"></div>' +
          '<div class="field"><label for="mpos">Từ loại</label><input type="text" id="mpos" placeholder="adj"></div>' +
          '<div class="field"><label for="mex">Câu ví dụ</label><input type="text" id="mex" placeholder="She is very resilient."></div>' +
          '<div class="field"><label for="mexvi">Dịch câu ví dụ</label><input type="text" id="mexvi" placeholder="Cô ấy rất kiên cường."></div>' +
        '</div>' +
        '<button class="btn btn-primary" id="addword">+ Thêm vào sổ tay</button>' +
      '</div>' +

      (leeches.length
        ? '<h2>Từ hay quên <span class="badge badge-bad">' + leeches.length + '</span></h2>' +
          '<div class="card">' +
            '<p class="muted-p">Những từ bạn đã quên từ ' + global.LEECH_LAPSES + ' lần trở lên. ' +
              'Mẹo: tự đặt một câu của riêng bạn với từ đó, trí nhớ sẽ bám tốt hơn nhiều.</p>' +
            '<div class="wordlist">' + leeches.slice(0, 30).map(function (x) {
              var c = Store.state.cards[x.key];
              return '<div class="wrow">' +
                '<button class="btn btn-sm btn-ghost" data-speak="' + esc(x.word.w) + '">🔊</button>' +
                '<b>' + esc(x.word.w) + '</b>' +
                '<span class="wvi">' + esc(x.word.vi) + '</span>' +
                '<span class="wmeta">quên ' + c.lapses + ' lần</span>' +
              '</div>';
            }).join('') + '</div>' +
            '<button class="btn btn-primary" id="leech2" style="margin-top:.75rem">🔁 Luyện riêng nhóm này</button>' +
          '</div>'
        : '') +

      '<h2>Từ của tôi <span class="badge">' + mine.length + '</span></h2>' +
      '<div class="card">' +
        (mine.length
          ? '<div class="wordlist">' + mine.map(function (w) {
              return '<div class="wrow">' +
                '<button class="btn btn-sm btn-ghost" data-speak="' + esc(w.w) + '">🔊</button>' +
                '<b>' + esc(w.w) + '</b>' +
                '<span class="wvi">' + esc(w.vi) + '</span>' +
                '<span class="wmeta">' + (w.src === 'sheet' ? 'từ Sheet' : 'tự thêm') + '</span>' +
                '<button class="btn btn-sm btn-ghost" data-edit="' + esc(w.w) + '" title="Sửa">✎</button>' +
                '<button class="btn btn-sm btn-ghost wdel" data-del="' + esc(w.w) + '" title="Xoá">✕</button>' +
              '</div>';
            }).join('') + '</div>'
          : '<p class="empty" style="padding:1rem">Chưa có từ nào.</p>') +
      '</div>' +

      '<h2>Tra cứu</h2>' +
      '<div class="card">' +
        '<div class="field"><input type="text" id="q" placeholder="Gõ từ tiếng Anh hoặc nghĩa tiếng Việt…" value="' + esc(nbQuery) + '"></div>' +
        '<div id="qres"></div>' +
      '</div>';

    document.getElementById('addword').onclick = function () {
      var g = function (id) { return document.getElementById(id).value.trim(); };
      try {
        var w = Store.addMyWord({ w: g('mw'), vi: g('mvi'), ipa: g('mipa'),
                                  pos: g('mpos'), ex: g('mex'), exvi: g('mexvi') });
        say('Đã thêm "' + w.w + '" vào sổ tay.');
        renderNotebook();
      } catch (e) { say(e.message, 3000); }
    };

    var l2 = document.getElementById('leech2');
    if (l2) l2.onclick = function () { startSession('leech'); };

    view.querySelectorAll('[data-del]').forEach(function (b) {
      b.onclick = function () {
        if (!confirm('Xoá "' + b.dataset.del + '" khỏi sổ tay?')) return;
        Store.removeMyWord(b.dataset.del);
        renderNotebook();
      };
    });

    view.querySelectorAll('[data-edit]').forEach(function (b) {
      b.onclick = function () {
        var lw = b.dataset.edit.toLowerCase();
        var w = Store.state.myWords.filter(function (x) { return x.w.toLowerCase() === lw; })[0];
        if (!w) return;
        [['mw', 'w'], ['mvi', 'vi'], ['mipa', 'ipa'],
         ['mpos', 'pos'], ['mex', 'ex'], ['mexvi', 'exvi']].forEach(function (p) {
          document.getElementById(p[0]).value = w[p[1]] || '';
        });
        // addMyWord ghi đè theo từ, nên lưu lại chính là cập nhật
        document.getElementById('addword').textContent = '✓ Lưu thay đổi cho "' + w.w + '"';
        document.getElementById('mvi').focus();
        view.querySelector('.card').scrollIntoView({ behavior: 'smooth', block: 'start' });
      };
    });

    var q = document.getElementById('q');
    var res = document.getElementById('qres');
    function search() {
      nbQuery = q.value.trim();
      var t = norm(nbQuery);
      if (t.length < 2) { res.innerHTML = '<p class="muted-p">Gõ ít nhất 2 ký tự.</p>'; return; }
      var hits = Store.everyItem().filter(function (x) {
        return norm(x.word.w).indexOf(t) !== -1 || norm(x.word.vi).indexOf(t) !== -1;
      }).slice(0, 40);
      res.innerHTML = hits.length
        ? '<div class="wordlist">' + hits.map(function (x) {
            var c = Store.state.cards[x.key];
            var state = c ? (c.stability >= 21 ? 'nhớ vững' : 'đang học') : 'chưa học';
            return '<div class="wrow">' +
              '<button class="btn btn-sm btn-ghost" data-speak="' + esc(x.word.w) + '">🔊</button>' +
              '<b>' + esc(x.word.w) + '</b>' +
              '<span class="wvi">' + esc(x.word.vi) + '</span>' +
              '<span class="wmeta">' + esc(x.deckName) + ' · ' + state + '</span>' +
            '</div>';
          }).join('') + '</div>'
        : '<p class="muted-p">Không tìm thấy từ nào.</p>';
    }
    q.oninput = search;
    if (nbQuery) search();
  }

  /* ---------------------------------------------------------------- màn: MẸO */

  function tipCard(tip) {
    return '<div class="card tip-card">' +
      '<h3>' + esc(tip.title) + '</h3>' +
      '<p style="font-size:.95rem">' + esc(tip.body) + '</p>' +
      (tip.drill && tip.drill.length
        ? '<div class="drill">' + tip.drill.map(function (d) {
            return '<button data-speak="' + esc(d.replace(/ \/ /g, ', ')) + '">🔊 ' + esc(d) + '</button>';
          }).join('') + '</div>'
        : '') +
      (tip.note ? '<p class="tip-note">' + esc(tip.note) + '</p>' : '') +
    '</div>';
  }

  function renderTips() {
    view.innerHTML =
      '<h1>Mẹo cho người Việt</h1>' +
      '<p class="sub">Những lỗi phát âm và ngữ pháp do thói quen tiếng Việt. Bấm vào từ để nghe mẫu.</p>' +
      (global.TIPS || []).map(tipCard).join('');
  }

  /* ------------------------------------------------------------ màn: TIẾN ĐỘ */

  function renderStats() {
    var c = Store.counts();
    var st = Store.state;
    var totalReviews = Object.keys(st.log).reduce(function (s, k) {
      return s + (st.log[k].reviews || 0) + (st.log[k].newCards || 0);
    }, 0);
    var ok = 0, all = 0;
    Object.keys(st.log).forEach(function (k) { ok += st.log[k].correct || 0; all += st.log[k].total || 0; });
    var acc = all ? Math.round(ok / all * 100) : 0;

    view.innerHTML =
      '<h1>Tiến độ</h1>' +
      '<p class="sub">Dữ liệu nằm trong trình duyệt của bạn. Nối Google Sheet để có bản lưu ngoài.</p>' +
      '<div class="card"><div class="stat-grid">' +
        '<div class="stat"><span class="stat-num">' + c.learned + '</span><span class="stat-cap">từ đã học</span></div>' +
        '<div class="stat"><span class="stat-num">' + c.mature + '</span><span class="stat-cap">nhớ vững (21 ngày+)</span></div>' +
        '<div class="stat"><span class="stat-num">' + totalReviews + '</span><span class="stat-cap">lượt ôn</span></div>' +
        '<div class="stat"><span class="stat-num">' + acc + '%</span><span class="stat-cap">tỉ lệ đúng</span></div>' +
        '<div class="stat stat-streak"><span class="stat-num">' + Store.currentStreak() + '</span><span class="stat-cap">chuỗi hiện tại</span></div>' +
        '<div class="stat"><span class="stat-num">' + st.bestStreak + '</span><span class="stat-cap">chuỗi dài nhất</span></div>' +
        '<div class="stat"><span class="stat-num">' + Store.totalMinutes() + '</span><span class="stat-cap">phút đã học</span></div>' +
        '<div class="stat"><span class="stat-num">' + c.leeches + '</span><span class="stat-cap">từ hay quên</span></div>' +
      '</div></div>' +

      analysisHTML() +

      '<h2>Một năm qua</h2>' +
      '<div class="card">' + heatmapHTML() + '</div>' +

      '<h2>14 ngày gần đây</h2>' +
      '<div class="card">' + barsHTML(Store.recentDays(14)) + '</div>' +

      '<h2>Lịch ôn sắp tới</h2>' +
      '<div class="card">' + forecastHTML() + '</div>';
  }

  /** Điểm mạnh điểm yếu rút từ nhật ký lượt ôn */
  function analysisHTML() {
    var a = Store.analysis();
    if (a.samples < 10) return '';

    var rated = a.modes.filter(function (m) { return m.enough; });
    var weakest = rated[0];
    var strongest = rated[rated.length - 1];

    var bars = rated.map(function (m) {
      var pct = Math.round(m.rate * 100);
      var tone = pct >= 85 ? 'ok' : (pct >= 65 ? 'warn' : 'bad');
      return '<div class="mrow">' +
        '<span class="mname">' + esc(MODE_NAME[m.mode] || m.mode) + '</span>' +
        '<span class="mbar"><i class="mbar-' + tone + '" style="width:' + pct + '%"></i></span>' +
        '<span class="mpct">' + pct + '%</span>' +
        '<span class="wmeta">' + m.total + ' lượt</span>' +
      '</div>';
    }).join('');

    var verdict = '';
    if (rated.length >= 2 && weakest && strongest && strongest.rate - weakest.rate >= 0.15) {
      verdict = '<p class="tip-note">Bạn yếu nhất ở <b>' + esc(MODE_NAME[weakest.mode] || weakest.mode) +
        '</b> (' + Math.round(weakest.rate * 100) + '%) và chắc nhất ở <b>' +
        esc(MODE_NAME[strongest.mode] || strongest.mode) + '</b> (' + Math.round(strongest.rate * 100) + '%). ' +
        (weakest.mode === 'listen' ? 'Nghe kém thường là do chưa quen nối âm — xem mẹo “Nối âm”.'
         : weakest.mode === 'speak' ? 'Phát âm cần luyện đều, mỗi ngày vài từ là đủ.'
         : weakest.mode === 'type'  ? 'Gõ sai nhiều nghĩa là bạn nhận ra mặt chữ nhưng chưa nhớ cách viết.'
         : 'Tập trung thêm vào phần này.') + '</p>';
    }

    var words = a.words.length
      ? '<h3 style="margin-top:1.25rem">Từ sai nhiều nhất</h3>' +
        '<div class="wordlist">' + a.words.map(function (w) {
          return '<div class="wrow">' +
            '<button class="btn btn-sm btn-ghost" data-speak="' + esc(w.word) + '">🔊</button>' +
            '<b>' + esc(w.word) + '</b>' +
            '<span class="wvi"></span>' +
            '<span class="wmeta">sai ' + w.wrong + '/' + w.total + '</span>' +
          '</div>';
        }).join('') + '</div>'
      : '';

    return '<h2>Điểm yếu của bạn</h2>' +
      '<div class="card">' +
        (bars ? '<h3>Tỉ lệ đúng theo kiểu luyện</h3>' + bars
              : '<p class="muted-p">Làm thêm vài phiên nữa để có đủ dữ liệu so sánh.</p>') +
        verdict + words +
      '</div>';
  }

  /** Lưới kiểu GitHub: 53 tuần × 7 ngày */
  function heatmapHTML() {
    var DAY = 86400000, now = Date.now();
    var log = Store.state.log;
    var end = new Date(studyDayKey(now));
    // lùi về Chủ nhật của tuần hiện tại
    var start = new Date(end.getTime() - (52 * 7 + end.getDay()) * DAY);
    var max = 1;
    Object.keys(log).forEach(function (k) {
      max = Math.max(max, (log[k].reviews || 0) + (log[k].newCards || 0));
    });

    var cols = [], months = [], lastMonth = -1;
    for (var w = 0; w < 53; w++) {
      var cells = [];
      for (var d = 0; d < 7; d++) {
        var dt = new Date(start.getTime() + (w * 7 + d) * DAY);
        if (dt > end) { cells.push('<i class="hm-pad"></i>'); continue; }
        var key = dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') +
                  '-' + String(dt.getDate()).padStart(2, '0');
        var l = log[key];
        var n = l ? (l.reviews || 0) + (l.newCards || 0) : 0;
        var lvl = n === 0 ? 0 : Math.min(4, Math.ceil(n / max * 4));
        cells.push('<i class="hm-l' + lvl + '" title="' + key + ': ' + n + ' thẻ"></i>');
      }
      cols.push('<div class="hm-col">' + cells.join('') + '</div>');
      var m = new Date(start.getTime() + w * 7 * DAY).getMonth();
      months.push(m !== lastMonth ? '<span>Th' + (m + 1) + '</span>' : '<span></span>');
      lastMonth = m;
    }

    return '<div class="hm-wrap">' +
      '<div class="hm-months">' + months.join('') + '</div>' +
      '<div class="hm">' + cols.join('') + '</div>' +
      '<div class="hm-legend">Ít <i class="hm-l0"></i><i class="hm-l1"></i><i class="hm-l2"></i>' +
        '<i class="hm-l3"></i><i class="hm-l4"></i> Nhiều</div>' +
    '</div>';
  }

  function forecastHTML() {
    var now = Date.now(), DAY = 86400000;
    var buckets = [0, 0, 0, 0, 0, 0, 0];
    Store.allItems().forEach(function (item) {
      var card = Store.state.cards[item.key];
      if (!card) return;
      var d = Math.max(0, Math.floor((card.due - now) / DAY));
      if (d < 7) buckets[d]++;
    });
    var max = Math.max(1, Math.max.apply(null, buckets));
    var labels = ['Hôm nay', 'Mai', '+2', '+3', '+4', '+5', '+6'];
    return '<div class="bars">' + buckets.map(function (n) {
      return '<div title="' + n + ' thẻ"><span style="height:' +
        (n ? Math.max(6, Math.round(n / max * 100)) : 0) + '%"></span></div>';
    }).join('') + '</div><div class="bars-x">' + labels.map(function (l) {
      return '<div>' + l + '</div>';
    }).join('') + '</div>';
  }

  /* ------------------------------------------------------------ màn: CÀI ĐẶT */

  function renderSettings() {
    var s = Store.settings();
    var sy = Store.state.sync;
    var voices = Speech.voiceList();
    var st = Sheets.status();

    view.innerHTML =
      '<h1>Cài đặt</h1>' +
      '<p class="sub">Mục tiêu vừa sức quan trọng hơn mục tiêu lớn. 10 từ mới/ngày là 3.650 từ sau một năm.</p>' +

      '<div class="card">' +
        '<div class="field"><label for="dn">Từ mới mỗi ngày: <b id="dnv">' + s.dailyNew + '</b></label>' +
          '<input type="range" id="dn" min="0" max="50" step="5" value="' + s.dailyNew + '">' +
          '<div class="help">Đặt 0 nếu chỉ muốn ôn lại, không học thêm từ mới.</div></div>' +
        '<div class="field"><label for="dr">Trần số thẻ ôn mỗi ngày: <b id="drv">' + s.dailyReview + '</b></label>' +
          '<input type="range" id="dr" min="10" max="200" step="10" value="' + s.dailyReview + '"></div>' +
        '<div class="field"><label for="rr">Mục tiêu ghi nhớ: <b id="rrv">' + Math.round(s.requestRetention * 100) + '%</b></label>' +
          '<input type="range" id="rr" min="80" max="97" step="1" value="' + Math.round(s.requestRetention * 100) + '">' +
          '<div class="help">Cao hơn = ôn dày hơn, nhớ chắc hơn nhưng tốn thời gian hơn. 90% là mức cân bằng.</div></div>' +
        '<div class="field"><label for="pm">Kiểu luyện</label><select id="pm">' +
          [['auto', 'Tự động theo độ chín của từ (khuyên dùng)']]
            .concat(Object.keys(MODE_NAME).filter(function (k) { return k !== 'intro'; })
              .map(function (k) { return [k, 'Chỉ ' + MODE_NAME[k].toLowerCase()]; }))
            .map(function (o) {
              return '<option value="' + o[0] + '"' + (o[0] === s.practiceMode ? ' selected' : '') + '>' +
                esc(o[1]) + '</option>';
            }).join('') +
        '</select><div class="help">Để tự động thì từ mới sẽ làm quen trước, nhớ chắc dần mới chuyển ' +
          'sang gõ, nghe chép rồi tự chấm. Ép một kiểu khi bạn muốn tập trung vào đúng điểm yếu của mình.</div></div>' +
      '</div>' +

      /* ------------------------------------------------- Google Sheet */
      '<h2>Google Sheet <span class="syncdot syncdot-' + st.kind + '" style="position:static;display:inline-block"></span></h2>' +
      '<div class="card">' +
        '<p class="muted-p">Mỗi từ đã học, mọi lượt ôn và tổng kết từng ngày sẽ được ghi vào Sheet của bạn. ' +
          'Chiều ngược lại: gõ từ mới vào trang <b>TuCuaToi</b> trên điện thoại, app sẽ kéo về.</p>' +
        '<details class="howto"><summary>Hướng dẫn cài (làm một lần, ~3 phút)</summary>' +
          '<ol>' +
            '<li>Mở <a href="https://sheets.new" target="_blank" rel="noopener">sheets.new</a> tạo một Google Sheet mới.</li>' +
            '<li>Menu <b>Tiện ích mở rộng → Apps Script</b>.</li>' +
            '<li>Xoá mã mẫu, dán toàn bộ nội dung tệp <code>google-apps-script.gs</code> trong thư mục app vào, bấm Lưu.</li>' +
            '<li><b>Triển khai → Tạo bản triển khai mới → Ứng dụng web</b>. Đặt <b>Thực thi với tư cách: Tôi</b> và ' +
              '<b>Người có quyền truy cập: Bất kỳ ai</b>. Bấm Triển khai và chấp nhận cấp quyền.</li>' +
            '<li>Copy <b>URL ứng dụng web</b> (kết thúc bằng <code>/exec</code>) rồi dán xuống dưới.</li>' +
          '</ol>' +
          '<p class="tip-note">Nếu mở app bằng <code>file://</code> thì trình duyệt sẽ chặn kết nối. ' +
            'Chạy <code>serve.cmd</code> rồi mở <code>localhost:8731</code>.</p>' +
        '</details>' +
        '<div class="field"><label for="surl">URL ứng dụng web</label>' +
          '<input type="text" id="surl" placeholder="https://script.google.com/macros/s/..../exec" value="' + esc(sy.url) + '"></div>' +
        '<label class="check"><input type="checkbox" id="sauto"' + (sy.auto ? ' checked' : '') + '> ' +
          'Tự động đồng bộ sau mỗi phiên học</label>' +
        '<div class="row" style="margin-top:.85rem">' +
          '<button class="btn" id="stest">Kiểm tra kết nối</button>' +
          '<button class="btn btn-primary" id="ssync">⇅ Đồng bộ ngay</button>' +
          '<div class="spacer"></div>' +
          '<span class="muted-p" id="sstatus" style="margin:0">' + esc(st.text) + '</span>' +
        '</div>' +
        '<div id="sout"></div>' +
      '</div>' +

      /* ------------------------------------------------- phát âm */
      '<h2>Phát âm & micro</h2>' +
      '<div class="card">' +
        (Speech.supported()
          ? '<div class="field"><label for="vo">Giọng đọc</label><select id="vo">' +
              '<option value="">Tự động chọn</option>' +
              voices.map(function (v) {
                return '<option value="' + esc(v.name) + '"' + (v.name === s.voice ? ' selected' : '') + '>' +
                  esc(v.name) + ' (' + esc(v.lang) + ')</option>';
              }).join('') +
            '</select><div class="help">' + voices.length + ' giọng tiếng Anh có sẵn trên máy này.</div></div>' +
            '<div class="field"><label for="ra">Tốc độ đọc: <b id="rav">' + s.rate.toFixed(2) + '×</b></label>' +
              '<input type="range" id="ra" min="0.5" max="1.3" step="0.05" value="' + s.rate + '"></div>' +
            '<button class="btn" id="testvoice">🔊 Nghe thử</button>'
          : '<p>Trình duyệt này không hỗ trợ phát âm. Hãy dùng Chrome hoặc Edge.</p>') +
        '<hr class="rule">' +
        (Speech.canListen()
          ? '<label class="check"><input type="checkbox" id="mic"' + (s.micEnabled ? ' checked' : '') + '> ' +
              'Bật kiểu luyện <b>Nói theo</b> (chấm phát âm bằng micro)</label>' +
            '<p class="tip-note">Đây là ngoại lệ duy nhất của việc chạy offline: Chrome gửi đoạn thu âm lên máy chủ ' +
              'Google để nhận dạng. Tắt ô này thì app không bao giờ chạm tới micro.</p>'
          : '<p class="muted-p">Trình duyệt này không hỗ trợ nhận dạng giọng nói — kiểu luyện “Nói theo” sẽ bị bỏ qua. Chrome có hỗ trợ.</p>') +
      '</div>' +

      /* ------------------------------------------------- nhắc học */
      '<h2>Nhắc học hằng ngày</h2>' +
      '<div class="card">' +
        '<div class="field"><label for="rh">Giờ nhắc</label>' +
          '<select id="rh">' + [0].concat([6,7,8,9,12,17,18,19,20,21,22]).map(function (h) {
            return '<option value="' + h + '"' + (h === s.reminderHour ? ' selected' : '') + '>' +
              (h === 0 ? 'Tắt nhắc' : String(h).padStart(2, '0') + ':00') + '</option>';
          }).join('') + '</select>' +
          '<div class="help">App chỉ nhắc được khi còn mở trong một thẻ trình duyệt hoặc đã cài làm ứng dụng. ' +
            'Trình duyệt không cho trang web gửi thông báo khi đã đóng hẳn.</div></div>' +
        '<div class="row">' +
          '<button class="btn" id="notif">Cho phép thông báo</button>' +
          '<button class="btn" id="install" hidden>⬇ Cài làm ứng dụng</button>' +
        '</div>' +
      '</div>' +

      /* ------------------------------------------------- sao lưu */
      '<h2>Sao lưu dữ liệu</h2>' +
      '<div class="card">' +
        '<p class="muted-p">Toàn bộ tiến độ nằm trong trình duyệt. Xóa lịch sử trình duyệt có thể làm mất dữ liệu.</p>' +
        '<div class="row">' +
          '<button class="btn" id="export">⬇ Xuất bản sao</button>' +
          '<button class="btn" id="importbtn">⬆ Khôi phục</button>' +
          '<div class="spacer"></div>' +
          '<button class="btn btn-ghost" id="wipe" style="color:var(--bad)">Xóa toàn bộ tiến độ</button>' +
        '</div>' +
        '<input type="file" id="importfile" accept="application/json,.json" hidden>' +
      '</div>' +

      '<h2>Về ứng dụng</h2>' +
      '<div class="card"><p class="muted-p" style="margin:0">' +
        'Thuật toán ôn tập giãn cách <b>FSRS-4.5</b> (open-spaced-repetition). ' +
        'Luyện gõ lấy cảm hứng từ <b>qwerty-learner</b>, nghe chép từ <b>Echo-Loop</b>, ghép câu từ <b>earthworm</b>. ' +
        'Định dạng nhập bộ từ tương thích qwerty-learner.' +
      '</p></div>';

    bindSettings(s);
  }

  function bindSettings(s) {
    function bindRange(id, labelId, fmt, apply) {
      var el = document.getElementById(id);
      if (!el) return;
      el.oninput = function () {
        document.getElementById(labelId).textContent = fmt(el.value);
        apply(el.value);
      };
    }

    bindRange('dn', 'dnv', function (v) { return v; }, function (v) { Store.setSetting('dailyNew', +v); });
    bindRange('dr', 'drv', function (v) { return v; }, function (v) { Store.setSetting('dailyReview', +v); });
    bindRange('rr', 'rrv', function (v) { return v + '%'; }, function (v) {
      Store.setSetting('requestRetention', +v / 100);
      sched.requestRetention = +v / 100;
    });
    bindRange('ra', 'rav', function (v) { return (+v).toFixed(2) + '×'; }, function (v) { Store.setSetting('rate', +v); });

    var el;
    if ((el = document.getElementById('vo'))) el.onchange = function () { Store.setSetting('voice', this.value); };
    if ((el = document.getElementById('pm'))) el.onchange = function () { Store.setSetting('practiceMode', this.value); };
    if ((el = document.getElementById('mic'))) el.onchange = function () { Store.setSetting('micEnabled', this.checked); };
    if ((el = document.getElementById('rh'))) el.onchange = function () {
      Store.setSetting('reminderHour', +this.value);
      if (+this.value) askNotify();
    };
    if ((el = document.getElementById('testvoice'))) el.onclick = function () {
      speak('This is how your English sounds today.');
    };
    if ((el = document.getElementById('notif'))) el.onclick = askNotify;

    /* --------- Google Sheet --------- */
    var urlEl = document.getElementById('surl');
    var out   = document.getElementById('sout');
    var stEl  = document.getElementById('sstatus');

    function saveUrl() {
      Store.state.sync.url = urlEl.value.trim();
      Store.state.sync.lastError = '';
      Store.save();
      refreshSyncBadge();
    }
    urlEl.onchange = saveUrl;
    urlEl.onblur = saveUrl;

    document.getElementById('sauto').onchange = function () {
      Store.state.sync.auto = this.checked;
      Store.save();
    };

    function busy(msg) { out.innerHTML = '<p class="muted-p">⏳ ' + esc(msg) + '</p>'; }
    function fail(e)  { out.innerHTML = '<div class="alert alert-bad">' + esc(e.message || e) + '</div>'; refreshSyncBadge(); }

    document.getElementById('stest').onclick = function () {
      saveUrl();
      busy('Đang gọi Apps Script…');
      Sheets.ping().then(function (d) {
        out.innerHTML = '<div class="alert alert-ok">✓ Kết nối được với Sheet “' + esc(d.sheetName) + '”. ' +
          (d.sheetUrl ? '<a href="' + esc(d.sheetUrl) + '" target="_blank" rel="noopener">Mở Sheet</a>' : '') +
          '</div>';
        refreshSyncBadge();
      }).catch(fail);
    };

    document.getElementById('ssync').onclick = function () {
      saveUrl();
      busy('Đang đồng bộ…');
      Sheets.sync().then(function (r) {
        out.innerHTML = '<div class="alert alert-ok">✓ Đã đẩy ' +
          plural(r.pushed.words || 0, 'từ') + ', ' + plural(r.events, 'lượt ôn') + ', ' +
          plural(r.pushed.daily || 0, 'ngày') +
          (r.newWords ? '. Kéo về ' + plural(r.newWords, 'từ mới') + ' từ trang TuCuaToi.' : '.') +
          '</div>' +
          (r.skipped && r.skipped.length
            ? '<div class="alert alert-warn">Bỏ qua ' + plural(r.skipped.length, 'dòng') +
              ' trong TuCuaToi vì ô “Từ” quá dài — có thể bạn dán cả dòng vào một ô: ' +
              esc(r.skipped.join(', ')) + '</div>'
            : '');
        if (stEl) stEl.textContent = Sheets.status().text;
        refreshSyncBadge();
      }).catch(fail);
    };

    /* --------- sao lưu --------- */
    document.getElementById('export').onclick = function () {
      var blob = new Blob([Store.exportJSON()], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'tienganh-moingay-' + studyDayKey() + '.json';
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    };

    var file = document.getElementById('importfile');
    document.getElementById('importbtn').onclick = function () { file.click(); };
    file.onchange = function () {
      var f = file.files[0];
      if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        try {
          Store.importJSON(r.result);
          Store.restoreCustomDecks();
          say('Đã khôi phục tiến độ.');
          go('home');
        } catch (e) { say('Tệp không hợp lệ: ' + e.message, 3500); }
      };
      r.readAsText(f);
    };

    document.getElementById('wipe').onclick = function () {
      if (!confirm('Xóa toàn bộ tiến độ học? Không thể hoàn tác.')) return;
      Store.reset();
      say('Đã xóa.');
      go('home');
    };

    var inst = document.getElementById('install');
    if (installPrompt && inst) {
      inst.hidden = false;
      inst.onclick = function () {
        installPrompt.prompt();
        installPrompt = null;
        inst.hidden = true;
      };
    }
  }

  /* ========================================================= PHIÊN HỌC ===== */

  var SESSION_KINDS = {
    daily: { title: 'Hôm nay' },
    quick: { title: 'Ôn nhanh', limit: 10 },
    leech: { title: 'Từ hay quên' },
    // Luyện thêm: thẻ chưa đến hạn thì chỉ ghi nhật ký, không dời lịch ôn.
    // Ôn sớm rồi đẩy hạn ra xa là cách nhanh nhất làm hỏng lịch FSRS.
    pron:  { title: 'Luyện phát âm', force: 'speak', practiceOnly: true }
  };

  function startSession(kind) {
    kind = kind || 'daily';
    var cfg = SESSION_KINDS[kind] || SESSION_KINDS.daily;
    var queue;

    if (kind === 'leech') {
      queue = Store.leechQueue();
      if (!queue.length) { say('Không có từ nào trong nhóm hay quên. Tốt!'); return; }
    } else if (kind === 'pron') {
      // ưu tiên từ đã học, nếu chưa có thì lấy từ chưa học
      var learned = Store.allItems().filter(function (x) { return Store.state.cards[x.key]; });
      var pool = learned.length >= 5 ? learned : Store.allItems();
      queue = shuffle(pool.slice()).slice(0, 12).map(function (x) {
        return Object.assign({}, x, { card: Store.state.cards[x.key] });
      });
      if (!queue.length) { say('Hãy bật ít nhất một bộ từ trước.'); return; }
      say('Luyện thêm — thẻ chưa đến hạn sẽ không bị dời lịch ôn.', 3500);
    } else {
      queue = Store.buildQueue();
      if (cfg.limit) queue = queue.slice(0, cfg.limit);
      if (!queue.length) { say('Không còn thẻ nào cho hôm nay.'); return; }
    }

    session = {
      kind: kind, cfg: cfg, queue: queue, i: 0,
      answered: 0, correct: 0, newCount: 0,
      startedAt: Date.now(), cardAt: Date.now(),
      again: [], mode: null
    };
    go('study');
  }

  /** Chọn kiểu luyện dựa trên độ chín của thẻ */
  function pickMode(item, idx) {
    if (session.cfg.force) return session.cfg.force;

    // người học ép một kiểu cụ thể (ví dụ hôm nay chỉ muốn luyện nghe)
    var forced = Store.settings().practiceMode;
    if (forced && forced !== 'auto' && MODE_NAME[forced]) {
      // ghép câu cần câu ví dụ đủ dài, không có thì lùi về thẻ lật
      if (forced === 'sentence' &&
          !(item.word.ex && item.word.ex.trim().split(/\s+/).length >= 4)) return 'flash';
      if (forced === 'speak' && !(Speech.canListen() && Store.settings().micEnabled)) return 'flash';
      return forced;
    }

    var c = item.card;
    if (!c || c.state === SRS.State.New) return 'intro';
    var canSpeak = Speech.canListen() && Store.settings().micEnabled;
    var s = c.stability || 0;
    if (s < 2)  return 'choice';
    if (s < 8)  return (canSpeak && idx % 3 === 2) ? 'speak' : 'type';
    // câu dưới 4 từ ghép lại chẳng còn gì để nghĩ
    var longEx = item.word.ex && item.word.ex.trim().split(/\s+/).length >= 4;
    if (s < 25) return (longEx && idx % 2 === 1) ? 'sentence' : 'listen';
    return 'flash';
  }

  var MODE_NAME = {
    intro: 'Làm quen', choice: 'Chọn nghĩa', type: 'Gõ từ',
    listen: 'Nghe chép', sentence: 'Ghép câu', flash: 'Thẻ lật', speak: 'Nói theo'
  };

  function renderStudy() {
    if (!session) return go('home');
    if (session.i >= session.queue.length) {
      if (session.again.length) {
        session.queue = session.again;
        session.again = [];
        session.i = 0;
      } else {
        return go('done');
      }
    }

    var item = session.queue[session.i];
    var mode = pickMode(item, session.i);
    session.mode = mode;
    session.cardAt = Date.now();
    var isNew = !item.card || item.card.state === SRS.State.New;
    var total = session.queue.length;

    view.innerHTML =
      '<div class="study-head">' +
        '<button class="btn btn-sm btn-ghost" id="quit">✕ Thoát</button>' +
        '<div class="progress-bar"><i style="width:' + Math.round(session.i / total * 100) + '%"></i></div>' +
        '<span>' + (session.i + 1) + '/' + total + '</span>' +
        '<span class="badge">' + MODE_NAME[mode] + '</span>' +
        '<span class="badge ' + (isNew ? 'badge-new">mới' : 'badge-due">ôn') + '</span>' +
        (session.undo
          ? '<button class="btn btn-sm btn-ghost" id="undo-btn" title="Rút lại lượt chấm trước (Ctrl+Z)">↶</button>'
          : '') +
      '</div>' +
      '<div class="card qcard" id="qcard"></div>';

    document.getElementById('quit').onclick = function () {
      if (session.answered === 0 || confirm('Thoát phiên học? Tiến độ đã làm vẫn được lưu.')) {
        Sheets.autoSync();
        go('home');
      }
    };

    var ub = document.getElementById('undo-btn');
    if (ub) ub.onclick = undoLast;

    ({
      intro: modeIntro, choice: modeChoice, type: modeType, listen: modeListen,
      sentence: modeSentence, flash: modeFlash, speak: modeSpeak
    }[mode] || modeFlash)(item, document.getElementById('qcard'));
  }

  /** Chấm điểm và sang thẻ tiếp theo */
  function grade(item, rating, correct) {
    var now = Date.now();
    var wasNew = !item.card || item.card.state === SRS.State.New;
    var card = item.card || SRS.newCard(item.key);

    session.undo = {
      snap: Store.undoPoint(item.key, now),
      i: session.i, answered: session.answered, correct: session.correct,
      newCount: session.newCount, againLen: session.again.length,
      word: item.word.w, rating: rating, mode: session.mode
    };

    // luyện thêm một thẻ chưa đến hạn thì giữ nguyên lịch cũ
    var keepSchedule = session.cfg.practiceOnly && item.card && item.card.due > now;
    var res = sched.review(card, rating, now);
    if (!keepSchedule) Store.putCard(res.card);

    var ok = correct !== false && rating >= SRS.Rating.Good;
    Store.recordReview({
      key: item.key, word: item.word.w, deck: item.deckName,
      mode: session.mode, grade: rating, ok: ok, wasNew: wasNew,
      stability: res.card.stability,
      ms: Date.now() - session.cardAt
    });

    session.answered++;
    if (rating >= SRS.Rating.Good) session.correct++;
    if (wasNew) session.newCount++;

    if (rating === SRS.Rating.Again && session.again.length < 20) {
      session.again.push(Object.assign({}, item, { card: res.card }));
    }

    if (Store.saveFailed && !session.warnedSave) {
      session.warnedSave = true;
      say('⚠ Không lưu được tiến độ — ' + Store.saveFailed + ' Xem màn Hôm nay.', 6000);
    }

    session.i++;
    renderStudy();
  }

  /** Rút lại lượt chấm vừa rồi và quay về đúng thẻ đó */
  function undoLast() {
    var u = session && session.undo;
    if (!u) return;
    Store.undoApply(u.snap);
    session.i        = u.i;
    session.answered = u.answered;
    session.correct  = u.correct;
    session.newCount = u.newCount;
    session.again.length = u.againLen;
    session.undo = null;
    say('Đã rút lại lượt chấm “' + u.word + '”.', 2200);
    renderStudy();
  }

  function gradesHTML(item) {
    var card = item.card || SRS.newCard(item.key);
    var p = sched.preview(card);
    var names = { 1: 'Quên', 2: 'Khó', 3: 'Được', 4: 'Dễ' };
    var html = '<div class="grades">';
    for (var g = 1; g <= 4; g++) {
      html += '<button class="grade grade-' + g + '" data-grade="' + g + '">' +
        '<b>' + names[g] + '</b><small>' + p[g].label + '</small></button>';
    }
    return html + '</div><div class="keyhints">Phím tắt: <kbd>1</kbd><kbd>2</kbd><kbd>3</kbd><kbd>4</kbd> để chấm · <kbd>R</kbd> nghe lại</div>';
  }

  function bindGrades(el, item) {
    el.querySelectorAll('[data-grade]').forEach(function (b) {
      b.onclick = function () { grade(item, +b.dataset.grade); };
    });
  }

  function wordHeadHTML(w) {
    return '<div class="word">' + esc(w.w) + '</div>' +
      (w.ipa ? '<div class="ipa">' + esc(w.ipa) + '</div>' : '') +
      (w.pos ? '<div class="pos">' + esc(w.pos) + '</div>' : '');
  }

  function exampleHTML(w) {
    if (!w.ex) return '';
    return '<div class="example">' +
      '<div class="example-en">' + highlight(w.ex, w.w) + '</div>' +
      (w.exvi ? '<div class="example-vi">' + esc(w.exvi) + '</div>' : '') +
    '</div>';
  }

  /** Hiện đáp án rồi cho xác nhận hoặc tự chấm lại */
  function revealThen(el, item, w, autoRating, ok, extra) {
    var box = document.createElement('div');
    box.innerHTML =
      (extra || '') +
      '<div class="vi" style="margin-top:1rem">' + esc(w.vi) + '</div>' +
      exampleHTML(w) +
      '<div class="row" style="margin-top:1rem">' +
        '<button class="btn btn-primary btn-block btn-lg" id="next">' +
          (ok ? '✓ Đúng — tiếp tục' : 'Tiếp tục') + '</button>' +
      '</div>' +
      '<details style="margin-top:.75rem;text-align:left">' +
        '<summary class="summary-sm">Tự chấm khác đi</summary>' + gradesHTML(item) +
      '</details>';
    el.appendChild(box);
    bindGrades(box, item);
    var next = box.querySelector('#next');
    next.onclick = function () { grade(item, autoRating, ok); };
    next.focus();
  }

  /* ------------------------------------------------------ kiểu 1: làm quen */

  function modeIntro(item, el) {
    var w = item.word;
    el.innerHTML =
      wordHeadHTML(w) +
      '<button class="btn speak-btn" data-speak="' + esc(w.w) + '">🔊</button>' +
      '<div class="vi">' + esc(w.vi) + '</div>' +
      exampleHTML(w) +
      '<div class="row" style="margin-top:1.25rem">' +
        '<button class="btn btn-primary btn-block btn-lg" data-grade="3">Đã hiểu — tiếp tục</button>' +
      '</div>' +
      '<div class="keyhints">Từ mới. Đọc to theo một lần trước khi bấm tiếp. <kbd>Enter</kbd> để tiếp tục</div>';
    bindGrades(el, item);
    speak(w.w);
  }

  /* ---------------------------------------------- kiểu 2: chọn nghĩa đúng */

  function modeChoice(item, el) {
    var w = item.word;
    // Loại nghĩa trùng với đáp án: "postpone" và "put off" cùng là "hoãn lại"
    // thì câu hỏi có hai đáp án đúng, người học chọn kiểu gì cũng có thể bị tính sai.
    // Bốc ngẫu nhiên thay vì xáo cả danh sách — bộ từ nhập vào có thể tới vài nghìn từ.
    var all = Store.allItems();
    var seen = {};
    seen[norm(w.vi)] = true;
    var pool = [];
    for (var tries = 0; tries < 200 && pool.length < 3; tries++) {
      var x = all[Math.floor(Math.random() * all.length)];
      if (!x || x.key === item.key || !x.word.vi) continue;
      var k = norm(x.word.vi);
      if (seen[k]) continue;
      seen[k] = true;
      pool.push(x.word.vi);
    }
    var opts = shuffle([w.vi].concat(pool));

    el.innerHTML =
      wordHeadHTML(w) +
      '<button class="btn speak-btn" data-speak="' + esc(w.w) + '">🔊</button>' +
      '<div class="choices">' + opts.map(function (o, i) {
        return '<button class="choice" data-opt="' + esc(o) + '"><kbd>' + (i + 1) + '</kbd><span>' + esc(o) + '</span></button>';
      }).join('') + '</div>' +
      '<div class="keyhints">Chọn nghĩa đúng · phím <kbd>1</kbd>–<kbd>4</kbd></div>';

    el.querySelectorAll('.choice').forEach(function (b) {
      b.onclick = function () {
        var ok = b.dataset.opt === w.vi;
        el.querySelectorAll('.choice').forEach(function (x) {
          x.disabled = true;
          if (x.dataset.opt === w.vi) x.classList.add('is-ok');
        });
        if (!ok) b.classList.add('is-bad');
        Speech.blip(ok);
        speak(w.w);
        revealThen(el, item, w, ok ? SRS.Rating.Good : SRS.Rating.Again, ok);
      };
    });
  }

  /* ------------------------------------------------------- kiểu 3: gõ từ */

  function modeType(item, el) {
    var w = item.word;
    var revealed = 0;

    el.innerHTML =
      '<div class="prompt-vi">' + esc(w.vi) + '</div>' +
      (w.pos ? '<div class="pos">' + esc(w.pos) + '</div>' : '') +
      '<input class="answer-input" id="ans" autocomplete="off" autocapitalize="off" ' +
        'autocorrect="off" spellcheck="false" placeholder="gõ từ tiếng Anh…">' +
      '<div class="hint" id="hint"></div>' +
      '<div class="row" style="margin-top:1rem;justify-content:center">' +
        '<button class="btn btn-sm" id="hintbtn">Gợi ý một chữ</button>' +
        '<button class="btn btn-sm btn-ghost" id="giveup">Chịu, xem đáp án</button>' +
      '</div>' +
      '<div class="keyhints"><kbd>Enter</kbd> để kiểm tra</div>';

    var input = el.querySelector('#ans');
    var hint  = el.querySelector('#hint');
    input.focus();

    function showHint() {
      revealed++;
      hint.textContent = w.w.split('').map(function (ch, i) {
        return i < revealed ? ch : (ch === ' ' ? ' ' : '_');
      }).join('');
    }

    el.querySelector('#hintbtn').onclick = function () { showHint(); input.focus(); };
    el.querySelector('#giveup').onclick = function () {
      input.value = w.w; input.classList.add('is-bad'); finish(SRS.Rating.Again, false);
    };

    function check() {
      var val = norm(input.value), target = norm(w.w);
      if (!val) return;
      if (val === target) {
        input.classList.remove('is-bad');
        input.classList.add('is-ok');
        Speech.blip(true);
        finish(revealed ? SRS.Rating.Hard : SRS.Rating.Good, true);
      } else if (editDistance(val, target) <= 1 && target.length > 3) {
        input.classList.add('is-bad');
        Speech.blip(false);
        say('Sát rồi — sai một ký tự. Gõ lại nhé.', 1600);
        revealed = Math.max(revealed, 1);
        setTimeout(function () { input.classList.remove('is-bad'); input.select(); }, 400);
      } else {
        input.classList.add('is-bad');
        Speech.blip(false);
        setTimeout(function () { input.classList.remove('is-bad'); }, 350);
        revealed++;
        showHint();
        if (revealed >= 3) { input.value = w.w; finish(SRS.Rating.Again, false); }
      }
    }

    function finish(rating, ok) {
      input.disabled = true;
      el.querySelector('#hintbtn').disabled = true;
      el.querySelector('#giveup').disabled = true;
      var head = document.createElement('div');
      head.innerHTML = wordHeadHTML(w) + '<button class="btn speak-btn" data-speak="' + esc(w.w) + '">🔊</button>';
      el.insertBefore(head, el.firstChild);
      speak(w.w);
      revealThen(el, item, w, rating, ok);
    }

    input.onkeydown = function (e) {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      // chặn tại đây, nếu không phím Enter này sẽ chạy tiếp tới trình xử lý
      // toàn cục và bấm luôn nút "tiếp tục" — người học không kịp thấy đáp án
      e.stopPropagation();
      check();
    };
  }

  /* ----------------------------------------------------- kiểu 4: nghe chép */

  function modeListen(item, el) {
    var w = item.word;
    var tries = 0;

    el.innerHTML =
      '<p class="muted-p" style="margin-bottom:.5rem">Nghe và gõ lại từ bạn nghe được</p>' +
      '<button class="btn speak-btn btn-primary" id="replay" style="width:64px;height:64px;font-size:1.5rem">🔊</button>' +
      '<input class="answer-input" id="ans" autocomplete="off" autocapitalize="off" ' +
        'autocorrect="off" spellcheck="false" placeholder="gõ từ bạn nghe được…">' +
      '<div class="row" style="margin-top:1rem;justify-content:center">' +
        '<button class="btn btn-sm" id="slow">🐢 Đọc chậm</button>' +
        '<button class="btn btn-sm btn-ghost" id="giveup">Chịu, xem đáp án</button>' +
      '</div>' +
      '<div class="keyhints"><kbd>R</kbd> nghe lại · <kbd>Enter</kbd> kiểm tra</div>';

    var input = el.querySelector('#ans');
    input.focus();
    speak(w.w);

    el.querySelector('#replay').onclick = function () { speak(w.w); input.focus(); };
    el.querySelector('#slow').onclick = function () {
      Speech.speak(w.w, { voice: Store.settings().voice, rate: 0.55 });
      input.focus();
    };
    el.querySelector('#giveup').onclick = function () {
      input.value = w.w; input.classList.add('is-bad'); finish(SRS.Rating.Again, false);
    };

    function finish(rating, ok) {
      input.disabled = true;
      el.querySelector('#slow').disabled = true;
      el.querySelector('#giveup').disabled = true;
      var head = document.createElement('div');
      head.innerHTML = wordHeadHTML(w);
      el.insertBefore(head, el.firstChild);
      revealThen(el, item, w, rating, ok);
    }

    input.onkeydown = function (e) {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      e.stopPropagation();   // xem ghi chú cùng vấn đề ở modeType
      var val = norm(input.value);
      if (!val) return;
      if (val === norm(w.w)) {
        input.classList.add('is-ok');
        Speech.blip(true);
        finish(tries ? SRS.Rating.Hard : SRS.Rating.Good, true);
      } else {
        tries++;
        input.classList.add('is-bad');
        Speech.blip(false);
        setTimeout(function () { input.classList.remove('is-bad'); input.select(); }, 350);
        if (tries >= 3) { input.value = w.w; finish(SRS.Rating.Again, false); }
        else speak(w.w);
      }
    };
  }

  /* ----------------------------------------------------- kiểu 5: ghép câu */

  function modeSentence(item, el) {
    var w = item.word;
    var words = w.ex.replace(/\s+/g, ' ').trim().split(' ');
    var pool = shuffle(words.slice());
    var placed = [];

    el.innerHTML =
      '<p class="muted-p" style="margin-bottom:.25rem">Ghép thành câu đúng</p>' +
      '<div class="prompt-vi" style="font-size:1.1rem">' + esc(w.exvi || w.vi) + '</div>' +
      '<div class="sentence-slot" id="slot"></div>' +
      '<div class="chips" id="pool"></div>' +
      '<div class="row" style="margin-top:1rem;justify-content:center">' +
        '<button class="btn btn-sm" id="undo">↶ Bỏ từ cuối</button>' +
        '<button class="btn btn-sm btn-primary" id="submit">Kiểm tra</button>' +
        '<button class="btn btn-sm btn-ghost" id="giveup">Chịu</button>' +
      '</div>';

    var slotEl = el.querySelector('#slot');
    var poolEl = el.querySelector('#pool');

    function draw() {
      slotEl.innerHTML = placed.map(function (t, i) {
        return '<button class="chip" data-placed="' + i + '">' + esc(t) + '</button>';
      }).join('');
      poolEl.innerHTML = pool.map(function (t, i) {
        return '<button class="chip" data-pool="' + i + '">' + esc(t) + '</button>';
      }).join('');
      slotEl.querySelectorAll('[data-placed]').forEach(function (b) {
        b.onclick = function () { pool.push(placed.splice(+b.dataset.placed, 1)[0]); draw(); };
      });
      poolEl.querySelectorAll('[data-pool]').forEach(function (b) {
        b.onclick = function () { placed.push(pool.splice(+b.dataset.pool, 1)[0]); draw(); };
      });
    }
    draw();

    el.querySelector('#undo').onclick = function () {
      if (placed.length) { pool.push(placed.pop()); draw(); }
    };
    el.querySelector('#giveup').onclick = function () { finish(SRS.Rating.Again, false); };
    el.querySelector('#submit').onclick = function () {
      var ok = norm(placed.join(' ')) === norm(words.join(' '));
      Speech.blip(ok);
      finish(ok ? SRS.Rating.Good : SRS.Rating.Again, ok);
    };

    function finish(rating, ok) {
      slotEl.style.borderColor = ok ? 'var(--ok)' : 'var(--bad)';
      poolEl.innerHTML = '';
      el.querySelector('#undo').disabled = true;
      el.querySelector('#submit').disabled = true;
      el.querySelector('#giveup').disabled = true;
      var head = document.createElement('div');
      head.innerHTML = wordHeadHTML(w);
      el.insertBefore(head, el.firstChild);
      speak(w.ex);
      revealThen(el, item, w, rating, ok);
    }
  }

  /* -------------------------------------------------- kiểu 6: thẻ lật */

  function modeFlash(item, el) {
    var w = item.word;
    el.innerHTML =
      wordHeadHTML(w) +
      '<button class="btn speak-btn" data-speak="' + esc(w.w) + '">🔊</button>' +
      '<div class="row" style="margin-top:1.5rem">' +
        '<button class="btn btn-primary btn-block btn-lg" id="flip">Hiện nghĩa</button>' +
      '</div>' +
      '<div class="keyhints">Nhớ nghĩa trước rồi mới lật — <kbd>Space</kbd> hoặc <kbd>Enter</kbd></div>';

    speak(w.w);

    el.querySelector('#flip').onclick = function () {
      el.innerHTML =
        wordHeadHTML(w) +
        '<button class="btn speak-btn" data-speak="' + esc(w.w) + '">🔊</button>' +
        '<div class="vi">' + esc(w.vi) + '</div>' +
        exampleHTML(w) +
        gradesHTML(item);
      bindGrades(el, item);
    };
    el._flip = function () { var f = el.querySelector('#flip'); if (f) f.click(); };
  }

  /* --------------------------------------------------- kiểu 7: nói theo */

  function modeSpeak(item, el) {
    var w = item.word;
    var handle = null, listening = false;

    el.innerHTML =
      wordHeadHTML(w) +
      '<div class="vi">' + esc(w.vi) + '</div>' +
      '<div class="row" style="justify-content:center;margin-top:.5rem">' +
        '<button class="btn btn-sm" data-speak="' + esc(w.w) + '">🔊 Nghe mẫu</button>' +
      '</div>' +
      '<button class="mic-btn" id="mic" title="Bấm rồi đọc to">🎙</button>' +
      '<div class="mic-state" id="mstate">Bấm micro rồi đọc to từ này</div>' +
      '<div class="row" style="margin-top:1rem;justify-content:center">' +
        '<button class="btn btn-sm btn-ghost" id="skip">Bỏ qua phần nói</button>' +
      '</div>';

    var micBtn = el.querySelector('#mic');
    var state  = el.querySelector('#mstate');

    el.querySelector('#skip').onclick = function () {
      if (handle) handle.stop();
      // không chấm điểm phát âm thì để người học tự chấm bằng thẻ lật
      el.innerHTML = '';
      modeFlash(item, el);
    };

    micBtn.onclick = function () {
      if (listening) { handle && handle.stop(); return; }
      listening = true;
      micBtn.classList.add('is-live');
      state.textContent = '🔴 Đang nghe… đọc to “' + w.w + '”';

      handle = Speech.listen({
        timeout: 6000,
        onResult: function (alts) {
          var r = scoreSpeech(alts, w.w);
          finish(r);
        },
        onError: function (msg) {
          listening = false;
          micBtn.classList.remove('is-live');
          if (msg) state.innerHTML = '<span class="bad-text">' + esc(msg) + '</span>';
          else state.textContent = 'Bấm micro rồi đọc to từ này';
        },
        onEnd: function () {
          listening = false;
          micBtn.classList.remove('is-live');
        }
      });
    };

    function finish(r) {
      listening = false;
      micBtn.classList.remove('is-live');
      micBtn.disabled = true;
      el.querySelector('#skip').disabled = true;

      var rating, verdict;
      if (r.ratio >= 0.99)      { rating = SRS.Rating.Good; verdict = '✓ Chuẩn'; }
      else if (r.ratio >= 0.7)  { rating = SRS.Rating.Hard; verdict = '≈ Gần đúng'; }
      else                      { rating = SRS.Rating.Again; verdict = '✕ Chưa khớp'; }

      var ok = rating >= SRS.Rating.Good;
      Speech.blip(ok);
      state.innerHTML =
        '<span class="' + (ok ? 'ok-text' : (rating === SRS.Rating.Hard ? 'warn-text' : 'bad-text')) + '">' +
        verdict + ' — ' + Math.round(r.ratio * 100) + '% khớp</span>';

      var extra = '<div class="heard">Máy nghe thành: <b>' + esc(r.heard || '(không rõ)') + '</b><br>' +
        'Cần đọc: <b>' + esc(w.w) + '</b>' +
        (r.ratio < 0.99 ? '<br><span class="muted-p">Nghe lại mẫu rồi thử lại ở lần ôn sau. ' +
          'Chú ý phụ âm cuối — đây là chỗ người Việt hay nuốt mất.</span>' : '') + '</div>';

      speak(w.w);
      revealThen(el, item, w, rating, ok, extra);
    }
  }

  /** So khớp những gì máy nghe được với từ cần đọc */
  function scoreSpeech(alts, target) {
    var t = norm(target);
    var best = alts[0] || '', bestD = Infinity;
    alts.forEach(function (a) {
      var n = norm(a);
      var d = editDistance(n, t);
      n.split(' ').forEach(function (wd) {       // từ đích có thể nằm trong một câu
        d = Math.min(d, editDistance(wd, t));
      });
      if (d < bestD) { bestD = d; best = n; }
    });
    return { heard: best, distance: bestD, ratio: Math.max(0, 1 - bestD / Math.max(1, t.length)) };
  }

  /* ---------------------------------------------------------- màn: XONG */

  function renderDone() {
    var mins = Math.max(1, Math.round((Date.now() - session.startedAt) / 60000));
    var acc = session.answered ? Math.round(session.correct / session.answered * 100) : 0;
    var streak = Store.currentStreak();
    var c = Store.counts();
    var syncing = Sheets.configured() && Store.state.sync.auto;

    view.innerHTML =
      '<div class="card" style="text-align:center">' +
        '<span class="big-emoji">' + (acc >= 80 ? '🎉' : '💪') + '</span>' +
        '<h1>Xong ' + esc(session.cfg.title.toLowerCase()) + '</h1>' +
        '<p class="sub">Chuỗi ' + streak + ' ngày liên tiếp. ' +
          (streak >= 7 ? 'Giữ nhịp này là bạn đang đi rất đúng hướng.' : 'Quay lại ngày mai để giữ chuỗi nhé.') + '</p>' +
        '<div class="stat-grid">' +
          '<div class="stat"><span class="stat-num">' + session.answered + '</span><span class="stat-cap">thẻ đã làm</span></div>' +
          '<div class="stat stat-new"><span class="stat-num">' + session.newCount + '</span><span class="stat-cap">từ mới</span></div>' +
          '<div class="stat"><span class="stat-num">' + acc + '%</span><span class="stat-cap">đúng</span></div>' +
          '<div class="stat"><span class="stat-num">' + mins + '</span><span class="stat-cap">phút</span></div>' +
        '</div>' +
        (syncing ? '<p class="muted-p" id="syncline" style="margin-top:1rem">⏳ Đang ghi lên Google Sheet…</p>' : '') +
        '<div class="row" style="margin-top:1.25rem">' +
          (c.remaining
            ? '<button class="btn btn-primary btn-block btn-lg" id="more">Học tiếp ' + c.remaining + ' thẻ</button>'
            : '<button class="btn btn-block btn-lg" data-go="stats">Xem tiến độ</button>') +
        '</div>' +
      '</div>';

    var more = document.getElementById('more');
    if (more) more.onclick = function () { startSession('daily'); };

    if (syncing) {
      Sheets.sync(true).then(function (r) {
        var line = document.getElementById('syncline');
        if (!line) return;
        line.textContent = r
          ? '✓ Đã ghi lên Google Sheet' + (r.newWords ? ' · kéo về ' + plural(r.newWords, 'từ mới') : '')
          : '⚠ Chưa ghi được lên Sheet: ' + (Sheets.lastError || 'lỗi không rõ');
        refreshSyncBadge();
      });
    }
  }

  /* --------------------------------------------------------- sự kiện chung */

  document.addEventListener('click', function (e) {
    if (!e.target.closest) return;
    var g = e.target.closest('[data-go]');
    if (g) { go(g.dataset.go); return; }
    var sp = e.target.closest('[data-speak]');
    if (sp) speak(sp.dataset.speak);
  });

  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z') && current === 'study') {
      if (session && session.undo) { e.preventDefault(); undoLast(); }
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var ae = document.activeElement;
    var typing = ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName);
    var card = document.getElementById('qcard');

    if (e.key === 'Escape' && current === 'study') { Sheets.autoSync(); go('home'); return; }
    if (!card) return;

    if (!typing && (e.key === 'r' || e.key === 'R')) {
      var sp = card.querySelector('[data-speak]');
      if (sp) { speak(sp.dataset.speak); e.preventDefault(); }
      return;
    }

    if (!typing && /^[1-4]$/.test(e.key)) {
      var choices = card.querySelectorAll('.choice:not(:disabled)');
      if (choices.length) {
        var pick = choices[+e.key - 1];
        if (pick) { pick.click(); e.preventDefault(); }
      } else {
        var gb = card.querySelector('[data-grade="' + e.key + '"]');
        if (gb) { gb.click(); e.preventDefault(); }
      }
      return;
    }

    if (!typing && (e.key === 'Enter' || e.key === ' ')) {
      if (card._flip && card.querySelector('#flip')) { card._flip(); e.preventDefault(); return; }
      var next = card.querySelector('#next');
      if (next) { next.click(); e.preventDefault(); return; }
      var cont = card.querySelector('[data-grade="3"]');
      if (cont) { cont.click(); e.preventDefault(); }
    }
  });

  /* --------------------------------------------------------- giao diện */

  var THEMES = ['auto', 'light', 'dark'];
  var THEME_ICON = { auto: '◐', light: '☀', dark: '☾' };
  var THEME_NAME = { auto: 'theo hệ thống', light: 'nền sáng', dark: 'nền tối' };

  function applyTheme(t) {
    if (t === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', t);
    var b = document.getElementById('theme');
    if (b) { b.textContent = THEME_ICON[t]; b.title = 'Giao diện: ' + THEME_NAME[t]; }
  }

  function initTheme() {
    applyTheme(Store.settings().theme || 'auto');
    var b = document.getElementById('theme');
    if (!b) return;
    b.onclick = function () {
      var cur = Store.settings().theme || 'auto';
      var next = THEMES[(THEMES.indexOf(cur) + 1) % THEMES.length];
      Store.setSetting('theme', next);
      applyTheme(next);
      say('Giao diện: ' + THEME_NAME[next], 1400);
    };
  }

  /* ------------------------------------------------- nhắc học & cài app */

  function askNotify() {
    if (!('Notification' in global)) return say('Trình duyệt không hỗ trợ thông báo.');
    Notification.requestPermission().then(function (p) {
      say(p === 'granted' ? 'Đã bật thông báo nhắc học.' : 'Bạn đã từ chối thông báo.');
    });
  }

  function reminderTick() {
    var s = Store.settings();
    if (!s.reminderHour) return;
    if (!('Notification' in global) || Notification.permission !== 'granted') return;
    var c = Store.counts();
    if (c.doneToday > 0 || c.remaining === 0) return;
    if (new Date().getHours() < s.reminderHour) return;
    var mark = 'notified:' + studyDayKey();
    if (sessionStorage.getItem(mark)) return;
    sessionStorage.setItem(mark, '1');
    try {
      new Notification('Tiếng Anh Mỗi Ngày', {
        body: 'Còn ' + c.remaining + ' thẻ hôm nay. Khoảng ' +
              Math.max(1, Math.round(c.remaining * 7 / 60)) + ' phút là xong.',
        tag: 'hocanh-daily'
      });
    } catch (e) { /* một số trình duyệt chỉ cho qua service worker */ }
  }

  global.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    installPrompt = e;
    var b = document.getElementById('install');
    if (b) b.hidden = false;
  });

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(function () { /* không bắt buộc */ });
  }

  /* ------------------------------------------------------------- khởi động */

  Store.load();
  Store.restoreCustomDecks();
  sched = new SRS.Scheduler({ requestRetention: Store.settings().requestRetention });
  initTheme();
  go('home');

  reminderTick();
  setInterval(reminderTick, 10 * 60000);

  // kéo "Từ của tôi" về khi mở app, nếu đã nối Sheet
  if (Sheets.configured() && Store.state.sync.auto) {
    Sheets.sync(true).then(function (r) {
      if (r && r.newWords) { say('Kéo về ' + plural(r.newWords, 'từ mới') + ' từ Google Sheet.'); }
      if (r && current === 'home') renderHome();
      refreshSyncBadge();
    });
  }

  global.App = {
    go: go, startSession: startSession, refreshSyncBadge: refreshSyncBadge,
    undoLast: undoLast,
    // để ngoài cho việc kiểm thử
    scoreSpeech: scoreSpeech, highlight: highlight
  };
})(window);
