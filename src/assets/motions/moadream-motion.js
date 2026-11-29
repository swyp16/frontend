/*!
 * MOADREAM motion — 모아드림 화면 모션 모듈 (v1.1.0)
 * 모션 미리보기(모아드림_모션_미리보기.html)의 시간·이징을 그대로 옮긴 실서비스용 코드예요.
 *
 * - 프레임워크 없이 동작해요(Web Animations API). React·Vue에서는 ref로 요소를 넘기면 돼요.
 * - transform과 opacity만 움직여요.
 * - '동작 줄이기'(prefers-reduced-motion: reduce)면 움직임은 빼고 투명도만 150ms로 바꿔요.
 *   반복 모션(모구 둥실 · 선물상자 흔들기)과 컨페티는 재생하지 않아요.
 * - 컨페티는 moadream-confetti.js가 같이 로드돼 있으면 사용해요.
 *
 * 요소를 보이게/숨기게 하는 건(display, 렌더링 여부) 화면 코드에서 해요.
 * 이 모듈은 '움직임'만 담당하고, 끝나는 시점을 Promise로 알려 줘요.
 *
 *   MoadreamMotion.modal.open(modalEl, dimEl);                 // 열기
 *   MoadreamMotion.modal.close(modalEl, dimEl).then(hide);     // 닫은 뒤 숨기기
 */
(function (global) {
  'use strict';

  /* ------------------------------------------------------------------ 토큰 */
  var EASE = {
    out: 'cubic-bezier(0.22, 1, 0.36, 1)',   // 나타날 때 · 등장 · 스와이프 후 붙기 (기본)
    in: 'cubic-bezier(0.4, 0, 1, 1)',        // 사라질 때
    pop: 'cubic-bezier(0.34, 1.32, 0.64, 1)', // 살짝 튀어나오는 강조
    inOut: 'ease-in-out',                     // 반복 모션
    linear: 'linear'
  };
  var DUR = { fast: 160, base: 240, slow: 320, gentle: 520 };
  // PC(넓은 화면)에서만 조금 느리게 쓰는 공통 UI 값
  var DESKTOP = { modalIn: 300, modalOut: 220, sheetIn: 380, sheetOut: 280, pageForward: 360, pageBack: 300 };

  var config = {
    speed: 1,                        // 미리보기·테스트용 배속(0.25 = 4배 느리게)
    forceReducedMotion: null,        // true/false로 강제. null이면 기기 설정을 따름
    desktopQuery: '(min-width: 768px)'
  };

  function reduced() {
    if (config.forceReducedMotion != null) return !!config.forceReducedMotion;
    return !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function isDesktop() {
    return !!(global.matchMedia && global.matchMedia(config.desktopQuery).matches);
  }
  function assign(t) {
    for (var i = 1; i < arguments.length; i++) {
      var s = arguments[i]; if (!s) continue;
      for (var k in s) if (Object.prototype.hasOwnProperty.call(s, k)) t[k] = s[k];
    }
    return t;
  }

  /* -------------------------------------------------------------- 기본 함수 */
  /**
   * el.animate 래퍼. 동작 줄이기면 opacity만 150ms로 바꾸고,
   * opacity가 없는 키프레임은 마지막 상태로 바로 맞춰요(fill: 'none'이면 아무것도 안 함).
   * 반환: Animation 또는 null
   */
  function animate(el, keyframes, opts) {
    if (!el || !el.animate) return null;
    opts = assign({ duration: DUR.base, easing: EASE.out, delay: 0, fill: 'both' }, opts);
    if (reduced()) {
      if (opts.iterations === Infinity) return null;
      var hasOpacity = keyframes.some(function (k) { return 'opacity' in k; });
      if (!hasOpacity) {
        if (opts.fill !== 'none') commit(el, keyframes[keyframes.length - 1]);
        return null;
      }
      keyframes = keyframes.map(function (k) { return { opacity: k.opacity }; });
      opts = assign({}, opts, { duration: 150, easing: 'linear' });
    }
    opts.duration = opts.duration / config.speed;
    opts.delay = (opts.delay || 0) / config.speed;
    return el.animate(keyframes, opts);
  }
  function commit(el, frame) {
    for (var k in frame) if (k !== 'offset' && k !== 'easing' && k !== 'composite') el.style[k] = frame[k];
  }
  function done(anims) {
    var list = (Array.isArray(anims) ? anims : [anims]).filter(Boolean);
    return Promise.all(list.map(function (a) { return a.finished.catch(function () {}); })).then(function () {});
  }
  function wait(ms) {
    return new Promise(function (r) { setTimeout(r, Math.max(0, ms) / config.speed); });
  }
  /** 요소(와 하위 요소)에 걸린 애니메이션을 모두 취소해요. 화면을 벗어날 때·다시 재생할 때 */
  function cancel(el) {
    if (!el || !el.getAnimations) return;
    el.getAnimations({ subtree: true }).forEach(function (a) { a.cancel(); });
  }

  /** 아래에서 올라오며 나타나기 (제목·설명·버튼 등) */
  function fadeUp(el, o) {
    o = assign({ y: 8, duration: DUR.slow, delay: 0, easing: EASE.out }, o);
    return animate(el, [{ opacity: 0, transform: 'translateY(' + o.y + 'px)' }, { opacity: 1, transform: 'none' }],
      { duration: o.duration, delay: o.delay, easing: o.easing });
  }
  /** 버튼 눌림 (scale 0.97) */
  function press(el) {
    return animate(el, [{ transform: 'scale(1)' }, { transform: 'scale(0.97)' }, { transform: 'scale(1)' }],
      { duration: 200, easing: 'ease-out', fill: 'none' });
  }

  /* ----------------------------------------------------------- 숫자 · 진행 바 */
  function bezier(x1, y1, x2, y2) {
    return function (t) {
      var lo = 0, hi = 1, m, x;
      for (var i = 0; i < 22; i++) {
        m = (lo + hi) / 2;
        x = 3 * (1 - m) * (1 - m) * m * x1 + 3 * (1 - m) * m * m * x2 + m * m * m;
        if (x < t) lo = m; else hi = m;
      }
      m = (lo + hi) / 2;
      return 3 * (1 - m) * (1 - m) * m * y1 + 3 * (1 - m) * m * m * y2 + m * m * m;
    };
  }
  var easeOutFn = bezier(0.22, 1, 0.36, 1);

  /**
   * 0~1 진행값을 ease-out 곡선으로 fn에 넘겨요. 반환: { promise, stop() }
   * 동작 줄이기면 바로 fn(1)
   */
  function tween(duration, delay, fn) {
    var stopped = false, raf = 0, timer = 0;
    var promise = new Promise(function (resolve) {
      if (reduced()) { fn(1); resolve(); return; }
      timer = setTimeout(function () {
        var t0 = null, D = duration / config.speed;
        function step(now) {
          if (stopped) return resolve();
          if (t0 === null) t0 = now;
          var p = Math.min(1, (now - t0) / D);
          fn(easeOutFn(p));
          if (p < 1) raf = requestAnimationFrame(step); else resolve();
        }
        raf = requestAnimationFrame(step);
      }, (delay || 0) / config.speed);
    });
    return { promise: promise, stop: function () { stopped = true; clearTimeout(timer); cancelAnimationFrame(raf); } };
  }

  /** 100원 단위로 반올림해 '87,000원' 형태로 */
  function formatWon(n) { return (Math.round(n / 100) * 100).toLocaleString('ko-KR') + '원'; }

  /**
   * 진행 바 + 숫자. fill 요소는 width 100%로 두고 transform: scaleX로 늘려요(transform-origin: left).
   * o: { from(0~1), to(0~1), duration=800, delay=200, onUpdate(p 0~1) }
   * 처음 들어올 때: from 0 · 800ms · 200ms 뒤 / 값이 바뀔 때: 이전 값 → 새 값 · 600ms
   */
  function progress(fill, o) {
    o = assign({ from: 0, to: 0, duration: 800, delay: 200, onUpdate: null }, o);
    if (fill) { fill.style.transformOrigin = 'left center'; fill.style.transform = 'scaleX(' + o.from + ')'; }
    return tween(o.duration, o.delay, function (p) {
      if (fill) fill.style.transform = 'scaleX(' + (o.from + (o.to - o.from) * p) + ')';
      if (o.onUpdate) o.onUpdate(p);
    });
  }
  /** 숫자 올라가기. o: { from, to, duration=800, delay=200, format(n) } */
  function countUp(el, o) {
    o = assign({ from: 0, to: 0, duration: 800, delay: 200, format: formatWon }, o);
    el.textContent = o.format(o.from);
    return tween(o.duration, o.delay, function (p) {
      el.textContent = p >= 1 ? o.format(o.to) : o.format(o.from + (o.to - o.from) * p);
    });
  }

  /* ------------------------------------------------------------------ 공통 UI */
  var modal = {
    /** 딤 0 → 0.5, 모달 scale 0.96 → 1 + 페이드인. 모바일 240ms / PC 300ms */
    open: function (modalEl, dimEl) {
      var d = isDesktop() ? DESKTOP.modalIn : DUR.base;
      return done([
        dimEl && animate(dimEl, [{ opacity: 0 }, { opacity: 0.5 }], { duration: d }),
        animate(modalEl, [{ opacity: 0, transform: 'scale(0.96)' }, { opacity: 1, transform: 'none' }], { duration: d })
      ]);
    },
    /** 모바일 160ms / PC 220ms, ease-in */
    close: function (modalEl, dimEl) {
      var d = isDesktop() ? DESKTOP.modalOut : DUR.fast;
      return done([
        dimEl && animate(dimEl, [{ opacity: 0.5 }, { opacity: 0 }], { duration: d, easing: EASE.in }),
        animate(modalEl, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(0.98)' }], { duration: d, easing: EASE.in })
      ]);
    }
  };

  var sheet = {
    /** 아래에서 올라옴. 모바일 320ms / PC 380ms */
    open: function (sheetEl, dimEl) {
      var d = isDesktop() ? DESKTOP.sheetIn : DUR.slow;
      return done([
        dimEl && animate(dimEl, [{ opacity: 0 }, { opacity: 0.5 }], { duration: d }),
        animate(sheetEl, [{ transform: 'translateY(100%)' }, { transform: 'translateY(0)' }], { duration: d })
      ]);
    },
    /** 모바일 240ms / PC 280ms, ease-in */
    close: function (sheetEl, dimEl, fromY) {
      var d = isDesktop() ? DESKTOP.sheetOut : DUR.base;
      return done([
        dimEl && animate(dimEl, [{ opacity: 0.5 }, { opacity: 0 }], { duration: d, easing: EASE.in }),
        animate(sheetEl, [{ transform: 'translateY(' + (fromY || 0) + 'px)' }, { transform: 'translateY(100%)' }], { duration: d, easing: EASE.in })
      ]);
    },
    /**
     * 손잡이를 아래로 끌어 닫기. 시트 높이의 30% 넘게 끌면 onClose(현재 위치) 호출,
     * 아니면 240ms ease-out으로 제자리. 반환: 해제 함수
     */
    dragToClose: function (sheetEl, o) {
      o = assign({ handle: sheetEl, onClose: null }, o);
      var h = o.handle, down = false, y0 = 0, dy = 0;
      function onDown(e) { down = true; y0 = e.clientY; dy = 0; cancel(sheetEl); h.setPointerCapture && h.setPointerCapture(e.pointerId); }
      function onMove(e) { if (!down) return; dy = Math.max(0, e.clientY - y0); sheetEl.style.transform = 'translateY(' + dy + 'px)'; }
      function onUp() {
        if (!down) return; down = false;
        if (dy > sheetEl.offsetHeight * 0.3) { if (o.onClose) o.onClose(dy); }
        else {
          animate(sheetEl, [{ transform: 'translateY(' + dy + 'px)' }, { transform: 'translateY(0)' }], { duration: DUR.base, fill: 'none' });
          sheetEl.style.transform = '';
        }
      }
      h.addEventListener('pointerdown', onDown); h.addEventListener('pointermove', onMove);
      h.addEventListener('pointerup', onUp); h.addEventListener('pointercancel', onUp);
      return function () {
        h.removeEventListener('pointerdown', onDown); h.removeEventListener('pointermove', onMove);
        h.removeEventListener('pointerup', onUp); h.removeEventListener('pointercancel', onUp);
      };
    }
  };

  var toast = {
    /**
     * 아래 16px에서 올라와 나타남(240ms) → 유지 → 아래 8px로 내려가며 사라짐(160ms).
     * 유지: 2.5초, 버튼 있는 토스트는 { hasAction: true }로 4초.
     * 반환: { promise(사라진 뒤 resolve), dismiss() }
     */
    show: function (el, o) {
      o = assign({ hasAction: false, hold: null }, o);
      var hold = o.hold != null ? o.hold : (o.hasAction ? 4000 : 2500);
      var timer, resolveFn, closed = false;
      var promise = new Promise(function (r) { resolveFn = r; });
      animate(el, [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: DUR.base });
      function close() {
        if (closed) return; closed = true; clearTimeout(timer);
        done(animate(el, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(8px)' }],
          { duration: DUR.fast, easing: EASE.in })).then(resolveFn);
      }
      timer = setTimeout(close, (DUR.base + hold) / config.speed);
      return { promise: promise, dismiss: close };
    }
  };

  var page = {
    /** 새 화면이 오른쪽에서 들어오고 이전 화면은 왼쪽으로 25% 밀림. 모바일 320ms / PC 360ms */
    forward: function (nextEl, prevEl) {
      var d = isDesktop() ? DESKTOP.pageForward : DUR.slow;
      if (reduced()) return done(animate(nextEl, [{ opacity: 0 }, { opacity: 1 }], {}));
      return done([
        animate(nextEl, [{ transform: 'translateX(100%)' }, { transform: 'translateX(0)' }], { duration: d }),
        prevEl && animate(prevEl, [{ transform: 'none' }, { transform: 'translateX(-25%)' }], { duration: d })
      ]);
    },
    /** 뒤로 가기: 반대 방향. 모바일 260ms / PC 300ms */
    back: function (currentEl, prevEl) {
      var d = isDesktop() ? DESKTOP.pageBack : 260;
      if (reduced()) return done(animate(currentEl, [{ opacity: 1 }, { opacity: 0 }], {}));
      return done([
        animate(currentEl, [{ transform: 'translateX(0)' }, { transform: 'translateX(100%)' }], { duration: d }),
        prevEl && animate(prevEl, [{ transform: 'translateX(-25%)' }, { transform: 'none' }], { duration: d })
      ]);
    }
  };

  /* ----------------------------------------------------------------- 컨페티 */
  function confetti(container, opts) {
    if (!container || !global.MoadreamConfetti) return Promise.resolve('no-confetti');
    if (config.forceReducedMotion === true) return Promise.resolve('reduced-motion');
    opts = assign({}, opts);
    if (opts.duration == null) opts.duration = 4000;
    opts.duration = opts.duration / config.speed;
    if (config.forceReducedMotion === false) opts.respectReducedMotion = false;
    return global.MoadreamConfetti.play(container, opts);
  }

  /* --------------------------------------------------------------- 반복 모션 */
  /** 위로 y px 갔다가 제자리, 무한 반복 (모구 둥실). 반환: { stop() } */
  function float(el, o) {
    o = assign({ y: 4, duration: 3200 }, o);
    var a = animate(el, [{ transform: 'translateY(0)' }, { transform: 'translateY(-' + o.y + 'px)' }, { transform: 'translateY(0)' }],
      { duration: o.duration, iterations: Infinity, easing: EASE.inOut, fill: 'none', composite: 'add' });
    return { stop: function () { if (a) a.cancel(); } };
  }
  /** 0 → −5° → 5° → −3° → 0 (720ms) 후 쉼, period 주기 무한 반복 (선물상자 흔들기). 반환: { stop() } */
  function wiggle(el, o) {
    o = assign({ period: 3000 }, o);
    var a = animate(el, [
      { transform: 'rotate(0deg)', offset: 0 }, { transform: 'rotate(-5deg)', offset: 0.06 },
      { transform: 'rotate(5deg)', offset: 0.12 }, { transform: 'rotate(-3deg)', offset: 0.18 },
      { transform: 'rotate(0deg)', offset: 0.24 }, { transform: 'rotate(0deg)', offset: 1 }
    ], { duration: o.period, iterations: Infinity, easing: EASE.inOut, fill: 'none', composite: 'add' });
    return { stop: function () { if (a) a.cancel(); } };
  }

  /* -------------------------------------------------------- 처음 한 번만 연출 */
  /**
   * 이 세션에서 key로 처음 호출되면 true.
   * ※ 지금 기준(11/28)은 선물 공개 · 롤링페이퍼 도착도 들어올 때마다 연출해요. 이 함수는 쓰지 않아도 돼요.
   */
  function once(key) {
    try {
      var k = 'moadream-motion:' + key;
      if (global.sessionStorage.getItem(k)) return false;
      global.sessionStorage.setItem(k, '1'); return true;
    } catch (e) { return true; }
  }

  /* ------------------------------------------------------------------ 화면별 */
  var screens = {
    /**
     * B01 홈 배너. r: { text, mogu, hero }
     * 글자 400 → 모구 200ms 뒤 680 ease-pop → 컨페티 520ms 뒤 → 모구 둥실 1600ms 뒤부터
     * 반환: { stop() } (화면을 벗어날 때 둥실 멈춤)
     */
    home: function (r, o) {
      o = assign({ confetti: true }, o);
      var floatCtl = null, t;
      fadeUp(r.text, { duration: 400 });
      animate(r.mogu, [{ opacity: 0, transform: 'translateY(16px) scale(0.9)' }, { opacity: 1, transform: 'none' }],
        { duration: 680, delay: 200, easing: EASE.pop });
      if (o.confetti && r.hero) setTimeout(function () { confetti(r.hero, { seed: o.seed }); }, 520 / config.speed);
      t = setTimeout(function () { floatCtl = float(r.mogu); }, 1600 / config.speed);
      return { stop: function () { clearTimeout(t); if (floatCtl) floatCtl.stop(); } };
    },

    /** A01-C 1/3. r: { text, chips: [+20,000, +15,000, +30,000 순서], gift } · 약 1.4초 */
    onboarding1: function (r) {
      var a = [fadeUp(r.text, { duration: 400 })];
      (r.chips || []).forEach(function (c, i) { a.push(fadeUp(c, { y: 10, duration: 420, delay: 150 + i * 160 })); });
      a.push(animate(r.gift, [{ opacity: 0, transform: 'translateY(18px) scale(0.96)' }, { opacity: 1, transform: 'none' }],
        { duration: 640, delay: 720 }));
      return done(a);
    },

    /** A01-C 2/3. r: { text, card, chars: [글자 요소 6개], badge } · 약 1.6초 */
    onboarding2: function (r) {
      var a = [fadeUp(r.text, { duration: 400 }), fadeUp(r.card, { y: 12, duration: 400 })];
      (r.chars || []).forEach(function (c, i) { a.push(fadeUp(c, { y: 6, duration: 320, delay: 300 + i * 120 })); });
      a.push(animate(r.badge, [{ opacity: 0 }, { opacity: 1 }], { duration: 320, delay: 1260 }));
      return done(a);
    },

    /**
     * A01-C 3/3 카드 펼치기. r: { text, stage, left, right, confettiContainer }
     * 겹친 상태 → 피그마 3/3 배치. 위치값은 o.rest / o.fan으로 바꿀 수 있어요.
     */
    onboarding3: function (r, o) {
      o = assign({
        rest: { left: 'translate(0px,4px) rotate(-4deg)', right: 'translate(0px,4px) rotate(3deg)' },
        fan: { left: 'translate(-58px,7px) rotate(-10deg)', right: 'translate(47px,5px) rotate(10deg)' },
        confetti: true
      }, o);
      if (r.left) r.left.style.transform = o.fan.left;
      if (r.right) r.right.style.transform = o.fan.right;
      var a = [
        fadeUp(r.text),
        animate(r.stage, [{ opacity: 0, transform: 'translateY(24px)' }, { opacity: 1, transform: 'none' }], { duration: 400 }),
        animate(r.left, [{ transform: o.rest.left }, { transform: o.fan.left }], { duration: DUR.gentle, delay: 350 }),
        animate(r.right, [{ transform: o.rest.right }, { transform: o.fan.right }], { duration: DUR.gentle, delay: 410 })
      ];
      if (o.confetti && r.confettiContainer) setTimeout(function () {
        confetti(r.confettiContainer, { preset: 'fullscreen', origin: { x: 0.5, y: 0.47 }, zIndex: 1, seed: o.seed });
      }, 350 / config.speed);
      return done(a);
    },

    /**
     * F03 진입. r: { pill, title, gift, cta }
     * 반환: { stop() } — 상자를 누르면 stop() 후 giftOpen 호출
     */
    giftIntro: function (r) {
      var w = null, t;
      fadeUp(r.pill); fadeUp(r.title, { delay: 40 });
      animate(r.gift, [{ opacity: 0, transform: 'translateY(20px) scale(0.92)' }, { opacity: 1, transform: 'none' }],
        { duration: DUR.gentle, delay: 160, easing: EASE.pop });
      fadeUp(r.cta, { duration: DUR.base, delay: 600 });
      t = setTimeout(function () { w = wiggle(r.gift); }, 1400 / config.speed);
      return { stop: function () { clearTimeout(t); if (w) w.stop(); } };
    },

    /**
     * F03 → F03-1 선물 열기.
     * r: { gift, button, from(F03 화면), to(F03-1 화면), pill, title, card, cta, confettiContainer(기본 to) }
     * 들어올 때마다 연출해요(firstTime 기본 true). firstTime=false를 넘기면 연출 없이 F03-1만 보여 줘요.
     * 화면 전환 시점에 o.onSwap()을 불러요(라우팅·렌더링을 여기서). 반환: Promise(끝까지 끝나면)
     */
    giftOpen: function (r, o) {
      o = assign({ firstTime: true, onSwap: null, seed: null }, o);
      if (!o.firstTime) { if (o.onSwap) o.onSwap(); return Promise.resolve(); }
      if (r.button) press(r.button);
      if (r.gift) { cancel(r.gift); }
      animate(r.gift, [
        { transform: 'scale(1)', opacity: 1 },
        { transform: 'scale(0.9)', opacity: 1, offset: 0.33, easing: EASE.out },
        { transform: 'scale(1.12)', opacity: 0 }
      ], { duration: 360, easing: EASE.in });
      return wait(300).then(function () {
        var a = [];
        if (r.from) a.push(animate(r.from, [{ opacity: 1 }, { opacity: 0 }], { duration: DUR.fast, easing: EASE.in }));
        if (o.onSwap) o.onSwap();
        if (r.to) a.push(animate(r.to, [{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: 100, easing: 'linear' }));
        return wait(100).then(function () {
          confetti(r.confettiContainer || r.to, { preset: 'fullscreen', origin: { x: 0.5, y: 0.3 }, seed: o.seed });
          a.push(fadeUp(r.pill), fadeUp(r.title, { delay: 40 }));
          a.push(animate(r.card, [{ opacity: 0, transform: 'translateY(24px) scale(0.9)' }, { opacity: 1, transform: 'none' }],
            { duration: 420, delay: 120, easing: EASE.pop }));
          a.push(fadeUp(r.cta, { duration: DUR.base, delay: 600 }));
          return done(a);
        });
      });
    },

    /** F04-V2_1 롤링페이퍼 도착. r: { title, cards: [가운데, 옆], dots } · 들어올 때마다 */
    rollingIntro: function (r) {
      var a = [fadeUp(r.title)];
      (r.cards || []).slice(0, 2).forEach(function (c, i) {
        a.push(animate(c, [{ opacity: 0, transform: 'translateY(32px)' }, { opacity: 1, transform: 'none' }],
          { duration: DUR.gentle, delay: 120 + i * 70 }));
      });
      a.push(animate(r.dots, [{ opacity: 0 }, { opacity: 1 }], { duration: DUR.base, delay: 420 }));
      return done(a);
    },

    /**
     * 완료 화면 체크 (E05 · E05-M · C04 · F01 · F06). r: { circle, check(SVG path), items: [제목 묶음, 내역 박스], cta } · 0.8초
     */
    completion: function (r) {
      var a = [animate(r.circle, [{ opacity: 0, transform: 'scale(0.6)' }, { opacity: 1, transform: 'none' }],
        { duration: 360, easing: EASE.pop })];
      if (r.check && r.check.getTotalLength) {
        var L = Math.ceil(r.check.getTotalLength());
        r.check.style.strokeDasharray = L;
        a.push(animate(r.check, [{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: DUR.slow, delay: 220 }));
      }
      (r.items || []).forEach(function (el, i) { a.push(fadeUp(el, { delay: 360 + i * 80 })); });
      a.push(fadeUp(r.cta, { duration: DUR.base, delay: 560 }));
      return done(a);
    },

    /**
     * A04-E 참여코드 오류. r: { cells(6칸 묶음), helper }
     * cells에 errorClass를 붙여 오류 색으로 바꿔요(CSS에서 border-color·background 160ms 트랜지션).
     */
    codeError: function (r, o) {
      o = assign({ errorClass: 'err' }, o);
      if (r.cells) r.cells.classList.add(o.errorClass);
      return done([
        animate(r.cells, [
          { transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' },
          { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-3px)' },
          { transform: 'translateX(0)' }
        ], { duration: 420, easing: 'linear', fill: 'none' }),
        animate(r.helper, [{ opacity: 0, transform: 'translateY(-4px)' }, { opacity: 1, transform: 'none' }],
          { duration: DUR.base, delay: 120 })
      ]);
    },

    /** 배지 교체: 같은 자리에서 이전 배지 페이드아웃 + 새 배지 페이드인 (200ms) */
    swapBadge: function (fromEl, toEl, o) {
      o = assign({ delay: 0 }, o);
      return done([
        animate(fromEl, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, delay: o.delay }),
        animate(toEl, [{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: o.delay })
      ]);
    },

    /**
     * E02-2 남은 금액 초과. r: { amount(금액 숫자), helper(빨간 안내), banner(노란 안내 박스) }
     * 금액 흔들기(320 linear) + 안내 문구 위 4px → 0(240, 60ms 뒤) + 안내 박스 아래 8px → 0(240, 120ms 뒤).
     * 금액·버튼 색은 CSS 상태 클래스로 바꾸고 160ms 트랜지션.
     */
    amountOver: function (r) {
      return done([
        shake(r.amount),
        r.helper && animate(r.helper, [{ opacity: 0, transform: 'translateY(-4px)' }, { opacity: 1, transform: 'none' }], { duration: DUR.base, delay: 60 }),
        r.banner && fadeUp(r.banner, { duration: DUR.base, delay: 120 })
      ]);
    },

    /**
     * 목록에서 줄 빼기: 줄 페이드아웃(200 ease-in) → o.remove()로 제거 → 아래 줄이 제거된 높이만큼 아래에서 올라옴(280).
     * o.remove 기본값은 display:none. React라면 상태를 바꿔 지우는 함수를 넘기세요.
     */
    removeRow: function (row, o) {
      o = assign({ remove: null, delay: 0 }, o);
      var following = [], n = row.nextElementSibling;
      while (n) { following.push(n); n = n.nextElementSibling; }
      return done(animate(row, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, delay: o.delay, easing: EASE.in }))
        .then(function () {
          var h = row.getBoundingClientRect().height;
          if (o.remove) o.remove(); else row.style.display = 'none';
          return new Promise(function (r) { requestAnimationFrame(r); }).then(function () {
            return done(following.filter(function (el) { return el.isConnected; }).map(function (el) {
              return animate(el, [{ transform: 'translateY(' + h + 'px)' }, { transform: 'none' }], { duration: 280, fill: 'none' });
            }));
          });
        });
    }
  };

  /* -------------------------------------------------- 입력 · 피드백 (v1.1) */
  /**
   * 커스텀 키패드 눌림 (E02 · Form/Keypad Key State=Pressed)
   * 누르는 순간 하이라이트(color/primary-light, radius 12)를 바로 보이고, 뗄 때 160ms ease-in으로 사라져요.
   * 숫자는 손을 뗄 때가 아니라 누르는 순간 입력해요. 반환: { release() } — pointerup · pointerleave · pointercancel에서 호출
   */
  function keyPress(highlightEl) {
    cancel(highlightEl);
    highlightEl.style.opacity = '1';
    return {
      release: function () {
        highlightEl.style.opacity = '0';
        return animate(highlightEl, [{ opacity: 1 }, { opacity: 0 }], { duration: DUR.fast, easing: EASE.in, fill: 'none' });
      }
    };
  }

  /** 값이 바뀐 숫자(입력 금액 등)를 아래 4px에서 살짝 올리며 바꿔요. 160ms ease-out. 글자는 화면 코드에서 먼저 바꾸고 호출 */
  function valueTick(el) {
    return animate(el, [{ opacity: 0.4, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: DUR.fast, fill: 'none' });
  }

  /** 좌우로 짧게 흔들기 (오류). 0 → −d → d → −0.66d → 0.33d → 0, 320ms linear. o: { distance=6, duration=320 } */
  function shake(el, o) {
    o = assign({ distance: 6, duration: 320 }, o);
    var d = o.distance;
    return animate(el, [
      { transform: 'translateX(0)' }, { transform: 'translateX(' + (-d) + 'px)' }, { transform: 'translateX(' + d + 'px)' },
      { transform: 'translateX(' + (-d * 0.66) + 'px)' }, { transform: 'translateX(' + (d * 0.33) + 'px)' }, { transform: 'translateX(0)' }
    ], { duration: o.duration, easing: 'linear', fill: 'none' });
  }

  /**
   * 체크박스 (D01-2 · D01-5 · C03-F · Form/Confirm Check). r: { box, check(SVG path) }, on: true/false
   * 켜기: 상자 scale 0.85 → 1(240 ease-pop) + 체크 선 그리기(200, 60ms 뒤). 끄기: 체크 페이드아웃(160 ease-in).
   * 상자 색과 '버튼 활성'은 CSS 상태 클래스 + 160ms 트랜지션으로 바꿔요.
   */
  function check(r, on) {
    var a = [];
    if (on) {
      a.push(animate(r.box, [{ transform: 'scale(0.85)' }, { transform: 'none' }], { duration: DUR.base, easing: EASE.pop, fill: 'none' }));
      if (r.check && r.check.getTotalLength) {
        var L = Math.ceil(r.check.getTotalLength());
        r.check.style.strokeDasharray = L;
        r.check.style.opacity = '1';
        a.push(animate(r.check, [{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: 200, delay: 60 }));
      }
    } else if (r.check) {
      a.push(animate(r.check, [{ opacity: 1 }, { opacity: 0 }], { duration: DUR.fast, easing: EASE.in }));
    }
    return done(a);
  }

  /**
   * 탭 표시 이동 (B03 내 활동 탭). indicator(흰 알약)는 tablist 안 position:absolute; left:0.
   * from 탭 → to 탭 위치로 translateX + 폭 차이는 scaleX(transform-origin: left). 240ms ease-out
   */
  function tabMove(indicator, fromTab, toTab) {
    var fx = fromTab.offsetLeft, fw = fromTab.offsetWidth, tx = toTab.offsetLeft, tw = toTab.offsetWidth;
    indicator.style.width = tw + 'px';
    indicator.style.transformOrigin = 'left center';
    indicator.style.transform = 'translateX(' + tx + 'px)';
    return animate(indicator, [
      { transform: 'translateX(' + fx + 'px) scaleX(' + (fw / tw) + ')' }, { transform: 'translateX(' + tx + 'px) scaleX(1)' }
    ], { duration: DUR.base, fill: 'none' });
  }

  /**
   * 내용 바꾸기 (탭 목록 등). 이전 내용 페이드아웃(120 ease-in) → o.onSwap()(화면 코드에서 내용 교체) → 새 내용 아래 8px에서 올라오며(240).
   * 반환: Promise
   */
  function swapContent(fromEl, toEl, o) {
    o = assign({ onSwap: null }, o);
    return done(animate(fromEl, [{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: EASE.in })).then(function () {
      if (o.onSwap) o.onSwap();
      cancel(fromEl);
      return done(fadeUp(toEl, { duration: DUR.base }));
    });
  }

  /** 고른 표시 톡 나타나기 (C02-D 날짜 · 선택 칩). 동그라미 scale 0.6 → 1, opacity 0.6 → 1, 240ms ease-pop */
  function select(el) {
    return animate(el, [{ opacity: 0.6, transform: 'scale(0.6)' }, { opacity: 1, transform: 'none' }], { duration: DUR.base, easing: EASE.pop, fill: 'none' });
  }

  /**
   * 스켈레톤 반짝임 (S-7). shine 요소(부모 overflow:hidden, 폭 100%)를 왼쪽 밖 → 오른쪽 밖으로 1200ms linear 반복.
   * 동작 줄이기면 반짝임 없이 회색 칸만. 반환: { stop() }
   */
  function shimmer(el, o) {
    o = assign({ duration: 1200 }, o);
    var a = animate(el, [{ transform: 'translateX(-100%)' }, { transform: 'translateX(100%)' }],
      { duration: o.duration, iterations: Infinity, easing: 'linear', fill: 'none' });
    return { stop: function () { if (a) a.cancel(); } };
  }

  /* ---------------------------------------------------------------- 캐러셀 */
  /**
   * 롤링페이퍼 카드 넘기기 (F04-V2_1 · 크게 보기).
   * viewport 안의 track에 카드가 가로로 놓여 있어야 해요.
   * o: { count, cardWidth=272, gap=12, startIndex=0, onChange(index) }
   * - 손가락 따라 1:1, 첫·마지막 카드에서 바깥으로 끌면 35%만 따라옴
   * - 카드 폭의 25% 넘게 끌었거나 0.4px/ms 이상으로 튕기면 다음 카드, 아니면 제자리 (360ms ease-out)
   * 반환: { goTo(i), index(), destroy() }
   */
  function carousel(viewport, track, o) {
    o = assign({ count: track.children.length, cardWidth: 272, gap: 12, startIndex: 0, onChange: null }, o);
    var idx = o.startIndex, step = o.cardWidth + o.gap;
    function pad() { return (viewport.clientWidth - o.cardWidth) / 2; }
    function x(i, dx) { return pad() - i * step + (dx || 0); }
    function set(px) { track.style.transform = 'translateX(' + px + 'px)'; }
    function goTo(next, fromDx) {
      var from = x(idx, fromDx || 0);
      idx = Math.max(0, Math.min(o.count - 1, next));
      var to = x(idx, 0);
      cancel(track);
      animate(track, [{ transform: 'translateX(' + from + 'px)' }, { transform: 'translateX(' + to + 'px)' }],
        { duration: 360, fill: 'none' });
      set(to);
      if (o.onChange) o.onChange(idx);
    }
    set(x(idx, 0));
    var down = false, x0 = 0, t0 = 0, dx = 0;
    function onDown(e) { cancel(track); down = true; x0 = e.clientX; t0 = performance.now(); dx = 0; viewport.setPointerCapture && viewport.setPointerCapture(e.pointerId); }
    function onMove(e) {
      if (!down) return;
      dx = e.clientX - x0;
      if ((idx === 0 && dx > 0) || (idx === o.count - 1 && dx < 0)) dx *= 0.35;
      set(x(idx, dx));
    }
    function onUp(e) {
      if (!down) return; down = false;
      var v = (e.clientX - x0) / Math.max(1, performance.now() - t0), next = idx;
      if (dx < -o.cardWidth * 0.25 || v < -0.4) next = idx + 1;
      else if (dx > o.cardWidth * 0.25 || v > 0.4) next = idx - 1;
      goTo(next, dx);
    }
    viewport.style.touchAction = 'pan-y';
    viewport.addEventListener('pointerdown', onDown); viewport.addEventListener('pointermove', onMove);
    viewport.addEventListener('pointerup', onUp); viewport.addEventListener('pointercancel', onUp);
    return {
      goTo: function (i) { goTo(i, 0); },
      index: function () { return idx; },
      destroy: function () {
        viewport.removeEventListener('pointerdown', onDown); viewport.removeEventListener('pointermove', onMove);
        viewport.removeEventListener('pointerup', onUp); viewport.removeEventListener('pointercancel', onUp);
      }
    };
  }

  global.MoadreamMotion = {
    version: '1.1.0',
    config: config, EASE: EASE, DUR: DUR, DESKTOP: DESKTOP,
    reduced: reduced, isDesktop: isDesktop,
    animate: animate, done: done, wait: wait, cancel: cancel, fadeUp: fadeUp, press: press,
    tween: tween, progress: progress, countUp: countUp, formatWon: formatWon,
    modal: modal, sheet: sheet, toast: toast, page: page,
    confetti: confetti, float: float, wiggle: wiggle, once: once,
    screens: screens, carousel: carousel,
    keyPress: keyPress, valueTick: valueTick, shake: shake, check: check,
    tabMove: tabMove, swapContent: swapContent, select: select, shimmer: shimmer
  };
})(typeof window !== 'undefined' ? window : this);
