/*!
 * MOADREAM confetti — 히어로 배너용 4초 축하 효과
 * - 투명 캔버스, pointer-events: none, 한 번만 재생, 끝나면 캔버스 제거
 * - prefers-reduced-motion: reduce 이면 재생하지 않음
 *
 * 사용법
 *   <div class="hero" style="position:relative">…</div>
 *   <script src="moadream-confetti.js"></script>
 *   <script>MoadreamConfetti.play(document.querySelector('.hero'));</script>
 *
 * 또는 자동 재생: <div class="hero" data-moadream-confetti>…</div>
 *   (data-confetti-count="20" data-confetti-duration="4000" data-confetti-origin="0.5,0.5" 로 조절)
 */
(function (global) {
  'use strict';

  var DEFAULTS = {
    count: 20,            // 조각 수 (15~25 권장)
    duration: 4000,       // 전체 재생 시간(ms). 타임라인 비율은 그대로 유지돼요
    origin: { x: 0.5, y: 0.6 }, // 퍼지기 시작하는 위치 (컨테이너 기준 0~1)
    spread: 1.4,          // 퍼지는 거리 배율
    size: 1,              // 조각 크기 배율
    fall: 1,              // 떨어지는 속도 배율
    colors: ['#C9B8FF', '#F7D84A', '#FF9EC4', '#8EE3C1'], // 보라 · 노랑 · 분홍 · 민트
    zIndex: 3,            // 기본: 제목·모구 위에서 재생. 뒤에 깔려면 콘텐츠보다 낮은 값
    respectReducedMotion: true,
    seed: null            // 숫자를 주면 매번 같은 배치로 재생
  };

  // 화면 종류별 프리셋. play(el, { preset: 'fullscreen' })처럼 쓰고, 다른 옵션을 같이 넘기면 그 값이 우선해요
  var PRESETS = {
    banner: {},           // 홈 히어로 배너처럼 작은 영역 (기본값 그대로)
    fullscreen: {         // F03 · F03-1처럼 화면 전체에서 터질 때
      count: 36, spread: 2.8, size: 1.5, fall: 2.6,
      origin: { x: 0.5, y: 0.5 }
    }
  };

  // 첨부 PNG의 비율을 기준으로 한 모양 (단위: 360px 너비 기준 px)
  var SHAPES = [
    { type: 'rect',  w: [7, 10],  h: [5, 7],   weight: 4 },   // 작은 직사각형
    { type: 'strip', w: [10, 13], h: [3, 4],   weight: 3 },   // 짧은 띠
    { type: 'curl',  r: [5, 7.5], lw: [2, 2.6], sweep: [70, 110], weight: 3 } // 짧은 리본(곡선)
  ];

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function smooth(e0, e1, x) { var t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }

  function pickShape(rnd) {
    var total = SHAPES.reduce(function (s, x) { return s + x.weight; }, 0);
    var r = rnd() * total;
    for (var i = 0; i < SHAPES.length; i++) { r -= SHAPES[i].weight; if (r <= 0) return SHAPES[i]; }
    return SHAPES[0];
  }

  function makePieces(opt, rnd) {
    var n = opt.count, pieces = [];
    for (var i = 0; i < n; i++) {
      var s = pickShape(rnd);
      // 방향을 고르게 나눠서 한곳에 몰리지 않게 (위쪽 + 좌우, -165° ~ -15°)
      var slot = (i + 0.5) / n;
      var ang = lerp(-165, -15, slot) + lerp(-6, 6, rnd());
      ang = ang * Math.PI / 180;
      var p = {
        shape: s.type,
        color: opt.colors[i % opt.colors.length],
        ang: ang,
        dist: lerp(50, 112, (i % 3) / 2 * 0.6 + rnd() * 0.4), // 가까운/중간/먼 조각을 섞기
        lift: lerp(6, 20, rnd()),           // 위로 살짝 더 올라가는 정도
        fallV: lerp(34, 62, rnd()),          // 낙하 속도(종단속도)
        swayA: lerp(3, 9, rnd()),
        swayW: lerp(1.6, 3.2, rnd()),
        swayP: rnd() * Math.PI * 2,
        rot0: lerp(-40, 40, rnd()),
        rotV: lerp(-80, 80, rnd()),          // 작은 회전 (deg/s)
        flip0: rnd() * Math.PI * 2,
        flipV: lerp(1.5, 3.5, rnd()),        // 미세한 뒤집힘
        delay: rnd() * 0.12
      };
      if (s.type === 'curl') {
        p.r = lerp(s.r[0], s.r[1], rnd());
        p.lw = lerp(s.lw[0], s.lw[1], rnd());
        p.sweep = lerp(s.sweep[0], s.sweep[1], rnd()) * Math.PI / 180;
      } else {
        p.w = lerp(s.w[0], s.w[1], rnd());
        p.h = lerp(s.h[0], s.h[1], rnd());
      }
      pieces.push(p);
    }
    return pieces;
  }

  // t: 4초 기준 시간(초). 반환: {x, y, rot, sx, a, k}
  function stateAt(p, t, W, H, u, opt) {
    var tt = Math.max(0, t - p.delay);
    // 0~1.5s: 가볍게 퍼지고(처음 0.5s는 부드럽게) 1.5s에 거의 멈춤
    var e = 1 - Math.pow(1 - clamp(tt / 1.5, 0, 1), 2.6);
    var start = smooth(0, 0.5, tt);              // 등장 구간은 천천히
    var reach = e * (0.35 + 0.65 * start);
    var d = p.dist * u * opt.spread * reach;
    var x = opt.origin.x * W + Math.cos(p.ang) * d;
    var y = opt.origin.y * H + Math.sin(p.ang) * d - p.lift * u * reach;
    // 1.5s~: 중력으로 천천히 낙하 (종단속도로 부드럽게)
    var tf = Math.max(0, tt - 1.2), k = 1.4;
    y += p.fallV * opt.fall * u * (tf - (1 - Math.exp(-k * tf)) / k);
    // 흔들림: 퍼질 때 조금, 떨어질 때 더
    x += Math.sin(p.swayW * tt + p.swayP) * p.swayA * u * smooth(0.5, 1.8, tt);
    var rot = (p.rot0 + p.rotV * tt) * Math.PI / 180;
    var sx = 0.45 + 0.55 * Math.abs(Math.cos(p.flip0 + p.flipV * tt));
    // 등장 0~0.3s 페이드인 + 살짝 커짐, 3~4s 천천히 사라짐
    var a = smooth(0, 0.3, tt) * (1 - smooth(3.0, 4.0, t));
    var scale = 0.6 + 0.4 * smooth(0, 0.4, tt);
    return { x: x, y: y, rot: rot, sx: sx, a: a, k: scale };
  }

  function drawPiece(ctx, p, s, u, size) {
    if (s.a <= 0.001) return;
    ctx.save();
    ctx.globalAlpha = s.a;
    ctx.translate(s.x, s.y);
    ctx.rotate(s.rot);
    ctx.scale(s.sx * s.k * u * size, s.k * u * size);
    if (p.shape === 'curl') {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = p.lw;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.arc(0, p.r * 0.6, p.r, -Math.PI / 2 - p.sweep / 2, -Math.PI / 2 + p.sweep / 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    }
    ctx.restore();
  }

  function reducedMotion() {
    return global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function play(container, options) {
    options = options || {};
    var preset = PRESETS[options.preset] || {};
    var opt = Object.assign({}, DEFAULTS, preset, options);
    opt.origin = Object.assign({}, DEFAULTS.origin, preset.origin || {}, options.origin || {});
    return new Promise(function (resolve) {
      if (!container) return resolve('no-container');
      if (opt.respectReducedMotion && reducedMotion()) return resolve('reduced-motion');
      if (container.__moadreamConfetti) container.__moadreamConfetti.stop();

      if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
      var canvas = document.createElement('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;' +
        'background:transparent;z-index:' + opt.zIndex + ';';
      container.appendChild(canvas);
      var ctx = canvas.getContext('2d');

      var W = 0, H = 0, u = 1, dpr = Math.min(global.devicePixelRatio || 1, 2);
      function fit() {
        var r = container.getBoundingClientRect();
        W = r.width; H = r.height; u = W / 360;
        canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      fit();
      var ro = global.ResizeObserver ? new ResizeObserver(fit) : null;
      if (ro) ro.observe(container);

      var rnd = mulberry32(opt.seed != null ? opt.seed : Math.floor(Math.random() * 1e9));
      var pieces = makePieces(opt, rnd);
      var t0 = null, raf = 0, done = false;

      function finish(reason) {
        if (done) return; done = true;
        cancelAnimationFrame(raf);
        if (ro) ro.disconnect();
        ctx.clearRect(0, 0, W, H);
        canvas.remove();
        container.__moadreamConfetti = null;
        resolve(reason || 'done');
      }
      function frame(now) {
        if (t0 === null) t0 = now;
        var elapsed = now - t0;
        if (elapsed >= opt.duration) return finish('done'); // 정확히 duration 후 종료 (마지막 = 빈 화면)
        var t = elapsed / opt.duration * 4;                // 4초 타임라인으로 정규화
        ctx.clearRect(0, 0, W, H);
        for (var i = 0; i < pieces.length; i++) {
          drawPiece(ctx, pieces[i], stateAt(pieces[i], t, W, H, u, opt), u, opt.size);
        }
        raf = requestAnimationFrame(frame);
      }
      container.__moadreamConfetti = { stop: function () { finish('stopped'); } };
      raf = requestAnimationFrame(frame);
    });
  }

  function autoInit() {
    var els = document.querySelectorAll('[data-moadream-confetti]');
    Array.prototype.forEach.call(els, function (el) {
      if (el.__moadreamConfettiPlayed) return;
      el.__moadreamConfettiPlayed = true;
      var o = {};
      if (el.dataset.confettiPreset) o.preset = el.dataset.confettiPreset;
      if (el.dataset.confettiCount) o.count = +el.dataset.confettiCount;
      if (el.dataset.confettiDuration) o.duration = +el.dataset.confettiDuration;
      if (el.dataset.confettiOrigin) {
        var xy = el.dataset.confettiOrigin.split(',').map(Number);
        o.origin = { x: xy[0], y: xy[1] };
      }
      play(el, o);
    });
  }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', autoInit);
    else autoInit();
  }

  global.MoadreamConfetti = { play: play, defaults: DEFAULTS, presets: PRESETS };
})(typeof window !== 'undefined' ? window : this);
