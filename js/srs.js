/* =========================================================================
   srs.js — Bộ lập lịch ôn tập giãn cách (FSRS-4.5)
   Tham khảo: open-spaced-repetition/fsrs4anki, ts-fsrs
   Không phụ thuộc thư viện ngoài.
   ========================================================================= */
(function (global) {
  'use strict';

  // 17 trọng số mặc định của FSRS-4.5
  var W_DEFAULT = [
    0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.0310,
    1.6474, 0.1367, 1.0461, 2.1072, 0.0793, 0.3246, 1.5870, 0.2272, 2.8755
  ];

  var DECAY  = -0.5;
  var FACTOR = Math.pow(0.9, 1 / DECAY) - 1; // ≈ 19/81

  // Thang điểm người học tự chấm
  var Rating = { Again: 1, Hard: 2, Good: 3, Easy: 4 };
  var State  = { New: 0, Learning: 1, Review: 2, Relearning: 3 };

  var DAY = 86400000;

  function clampD(d) { return Math.min(10, Math.max(1, d)); }
  function clampS(s) { return Math.min(36500, Math.max(0.01, s)); }

  /** Thẻ mới toanh */
  function newCard(id) {
    return {
      id: id,
      state: State.New,
      due: 0,          // timestamp ms; 0 = sẵn sàng học ngay
      stability: 0,
      difficulty: 0,
      reps: 0,
      lapses: 0,
      lastReview: 0,
      elapsed: 0
    };
  }

  /** Độ nhớ R(t,S): xác suất nhớ lại sau t ngày */
  function retrievability(card, now) {
    if (card.state === State.New || !card.stability) return 0;
    var t = Math.max(0, (now - card.lastReview) / DAY);
    return Math.pow(1 + FACTOR * t / card.stability, DECAY);
  }

  /** Khoảng cách ngày để độ nhớ rơi xuống mức mong muốn */
  function intervalFor(stability, requestRetention) {
    var i = (stability / FACTOR) * (Math.pow(requestRetention, 1 / DECAY) - 1);
    return Math.max(1, Math.round(i));
  }

  function Scheduler(opts) {
    opts = opts || {};
    this.w = opts.w || W_DEFAULT;
    this.requestRetention = opts.requestRetention || 0.9; // mục tiêu nhớ 90%
    this.maximumInterval  = opts.maximumInterval  || 365;
    // Các bước học trong ngày (phút) cho thẻ mới / thẻ quên
    this.learningSteps    = opts.learningSteps    || [1, 10];
    this.relearningSteps  = opts.relearningSteps  || [10];
  }

  // FSRS-4.5 dùng dạng tuyến tính; dạng mũ là của FSRS-5 với bộ trọng số khác
  Scheduler.prototype._initDifficulty = function (g) {
    var w = this.w;
    return clampD(w[4] - (g - 3) * w[5]);
  };

  Scheduler.prototype._initStability = function (g) {
    return clampS(this.w[g - 1]);
  };

  Scheduler.prototype._nextDifficulty = function (d, g) {
    var w = this.w;
    var delta = d - w[6] * (g - 3);
    // hồi quy về trung bình, kéo độ khó về mức của lần chấm "Easy"
    return clampD(w[7] * this._initDifficulty(4) + (1 - w[7]) * delta);
  };

  Scheduler.prototype._stabilityAfterRecall = function (d, s, r, g) {
    var w = this.w;
    var hardPenalty = (g === Rating.Hard) ? w[15] : 1;
    var easyBonus   = (g === Rating.Easy) ? w[16] : 1;
    return clampS(s * (1 + Math.exp(w[8]) *
      (11 - d) *
      Math.pow(s, -w[9]) *
      (Math.exp(w[10] * (1 - r)) - 1) *
      hardPenalty * easyBonus));
  };

  Scheduler.prototype._stabilityAfterForget = function (d, s, r) {
    var w = this.w;
    return clampS(w[11] *
      Math.pow(d, -w[12]) *
      (Math.pow(s + 1, w[13]) - 1) *
      Math.exp(w[14] * (1 - r)));
  };

  /**
   * Chấm điểm một thẻ.
   * @returns {{card: object, log: object}} thẻ đã cập nhật + nhật ký ôn tập
   */
  Scheduler.prototype.review = function (card, grade, now) {
    now = now || Date.now();
    var c = Object.assign({}, card);
    var r = retrievability(card, now);

    c.elapsed = card.lastReview ? (now - card.lastReview) / DAY : 0;
    c.reps    = (card.reps || 0) + 1;

    if (card.state === State.New) {
      c.difficulty = this._initDifficulty(grade);
      c.stability  = this._initStability(grade);
      if (grade === Rating.Again) {
        c.state = State.Learning;
        c.due   = now + this.learningSteps[0] * 60000;
      } else if (grade === Rating.Hard) {
        // giữa hai bước học, để 4 nút cho ra 4 khoảng khác nhau
        c.state = State.Learning;
        var mid = this.learningSteps.length > 1
          ? (this.learningSteps[0] + this.learningSteps[1]) / 2
          : this.learningSteps[0] * 5;
        c.due = now + mid * 60000;
      } else if (grade === Rating.Good) {
        c.state = State.Learning;
        c.due   = now + (this.learningSteps[this.learningSteps.length - 1]) * 60000;
      } else { // Easy -> tốt nghiệp luôn
        c.state = State.Review;
        c.due   = now + this._interval(c.stability) * DAY;
      }
    } else if (card.state === State.Learning || card.state === State.Relearning) {
      c.difficulty = this._nextDifficulty(card.difficulty, grade);
      if (grade === Rating.Again) {
        c.stability = this._stabilityAfterForget(c.difficulty, card.stability, r);
        c.due = now + this.relearningSteps[0] * 60000;
      } else if (grade === Rating.Hard) {
        c.stability = card.stability;
        c.due = now + (this.relearningSteps[0] || 10) * 1.5 * 60000;
      } else {
        c.stability = this._stabilityAfterRecall(c.difficulty, card.stability, r, grade);
        c.state = State.Review;
        c.due   = now + this._interval(c.stability) * DAY;
      }
    } else { // State.Review
      c.difficulty = this._nextDifficulty(card.difficulty, grade);
      if (grade === Rating.Again) {
        c.lapses    = (card.lapses || 0) + 1;
        c.stability = this._stabilityAfterForget(c.difficulty, card.stability, r);
        c.state     = State.Relearning;
        c.due       = now + this.relearningSteps[0] * 60000;
      } else {
        c.stability = this._stabilityAfterRecall(c.difficulty, card.stability, r, grade);
        c.state     = State.Review;
        c.due       = now + this._interval(c.stability) * DAY;
      }
    }

    c.lastReview = now;

    return {
      card: c,
      log: {
        id: card.id, grade: grade, at: now,
        state: card.state, elapsed: c.elapsed,
        stability: c.stability, difficulty: c.difficulty
      }
    };
  };

  Scheduler.prototype._interval = function (stability) {
    return Math.min(this.maximumInterval, intervalFor(stability, this.requestRetention));
  };

  /** Xem trước khoảng cách ứng với từng nút chấm — hiển thị trên UI */
  Scheduler.prototype.preview = function (card, now) {
    now = now || Date.now();
    var out = {};
    for (var g = 1; g <= 4; g++) {
      var res = this.review(card, g, now);
      var ms  = res.card.due - now;
      out[g] = { due: res.card.due, label: humanize(ms) };
    }
    return out;
  };

  /** Đổi mili-giây thành chuỗi tiếng Việt ngắn gọn */
  function humanize(ms) {
    var m = ms / 60000;
    if (m < 60)  return Math.max(1, Math.round(m)) + ' phút';
    var h = m / 60;
    if (h < 24)  return Math.round(h) + ' giờ';
    var d = h / 24;
    if (d < 31)  return Math.round(d) + ' ngày';
    var mo = d / 30.44;
    if (mo < 12) return Math.round(mo) + ' tháng';
    return (d / 365).toFixed(1) + ' năm';
  }

  global.SRS = {
    Scheduler: Scheduler,
    Rating: Rating,
    State: State,
    newCard: newCard,
    retrievability: retrievability,
    humanize: humanize,
    W_DEFAULT: W_DEFAULT
  };
})(window);
