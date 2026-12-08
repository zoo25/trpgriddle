(function () {
  'use strict';

  var CFG = window.NAZO_CONFIG;
  var $ = function (s) { return document.querySelector(s); };
  var form = $('#answer-form');
  var input = $('#answer');
  var msg = $('#message');
  var title = $('#title');
  var stage = $('#stage');
  var cracksSvg = $('#cracks');
  var abyss = $('#abyss');
  var locked = false;

  if (NazoCurse.isCursed()) {
    title.textContent = CFG.cursed.title;
    input.placeholder = CFG.cursed.placeholder;
  }

  // ---------- 判定 ----------
  function normalize(s) {
    return (s || '')
      .normalize('NFKC')
      .replace(/[\s　]/g, '')
      .toLowerCase()
      .replace(/[ァ-ヶ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0x60); });
  }

  function findAnswer(value) {
    var v = normalize(value);
    for (var i = 0; i < CFG.answers.length; i++) {
      var a = CFG.answers[i];
      for (var j = 0; j < a.keys.length; j++) {
        if (normalize(a.keys[j]) === v) return a;
      }
    }
    return null;
  }

  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  function showMsg(text) {
    msg.classList.remove('show');
    void msg.offsetWidth;
    msg.textContent = text;
    msg.classList.add('show');
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (locked) return;
    if (!normalize(input.value)) { showMsg(CFG.messages.empty); return; }

    var hit = findAnswer(input.value);
    if (!hit) {
      showMsg(pick(NazoCurse.isCursed() ? CFG.cursed.wrong : CFG.messages.wrong));
      input.classList.remove('shake');
      void input.offsetWidth;
      input.classList.add('shake');
      return;
    }
    locked = true;
    if (hit.horror && !NazoCurse.isCursed()) {
      runHorror(hit);
    } else {
      location.href = hit.page;
    }
  });

  // ---------- ホラー演出 ----------
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function vibrate(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }

  function scramble(el, finalText, duration) {
    var pool = '黄王印呪死見憑影幕ヲヌゝ〆¿§†‡░▒';
    var start = performance.now();
    return new Promise(function (resolve) {
      (function tick(now) {
        var t = (now - start) / duration;
        if (t >= 1) { el.textContent = finalText; resolve(); return; }
        var len = Math.max(finalText.length, 4);
        var s = '';
        for (var i = 0; i < len; i++) {
          s += (Math.random() < t && finalText[i]) ? finalText[i] : pool[Math.floor(Math.random() * pool.length)];
        }
        el.textContent = s;
        requestAnimationFrame(tick);
      })(start);
    });
  }

  async function runHorror(entry) {
    input.blur();
    input.setAttribute('value', input.value);
    NazoCurse.set();
    var sfx = createSfx();
    if (sfx) sfx.drone();
    vibrate([60, 40, 100]);

    // 1. 画面がおかしくなる
    msg.textContent = '';
    document.body.classList.add('glitching');
    scramble(title, CFG.horror.title, 1300);
    await wait(700);
    document.body.classList.add('glitching-hard');
    await wait(700);

    // 2. ひびが入る
    document.body.classList.remove('glitching', 'glitching-hard');
    document.body.classList.add('broken');
    var geo = makeGeometry();
    drawCracks(geo);
    if (sfx) sfx.crack();
    vibrate(180);
    await wait(1300);

    // 3. 割れて落ちる
    abyss.classList.add('show');
    shatter(geo);
    if (sfx) sfx.shatter();
    vibrate([300, 60, 200]);
    await wait(900);

    // 4. 不気味な文字
    var lines = CFG.horror.lines;
    for (var i = 0; i < lines.length; i++) {
      var p = document.createElement('p');
      p.className = 'abyss-line';
      p.textContent = lines[i];
      abyss.appendChild(p);
      if (sfx) sfx.hit();
      await wait(900);
    }
    await wait(1600);
    location.href = entry.page;
  }

  // ひびと破片の形（衝撃点から放射状＋2重の輪）
  function makeGeometry() {
    var W = window.innerWidth, H = window.innerHeight;
    var c = { x: W * rand(0.42, 0.58), y: H * rand(0.42, 0.55) };
    var P = 2 * (W + H);
    var corners = [0, W, W + H, 2 * W + H];

    function edge(t) {
      t = ((t % P) + P) % P;
      if (t < W) return { x: t, y: 0 };
      if (t < W + H) return { x: W, y: t - W };
      if (t < 2 * W + H) return { x: W - (t - W - H), y: H };
      return { x: 0, y: H - (t - 2 * W - H) };
    }
    function lerp(a, b, f) { return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }; }

    var N = 11, step = P / N, base = Math.random() * P, ts = [];
    for (var i = 0; i < N; i++) ts.push(base + i * step + rand(-0.3, 0.3) * step);

    var wedges = [];
    for (var k = 0; k < N; k++) {
      var a = ts[k], b = k + 1 < N ? ts[k + 1] : ts[0] + P;
      var pts = [edge(a)];
      [0, 1, 2].forEach(function (lap) {
        corners.forEach(function (cn) {
          var ct = cn + lap * P;
          if (ct > a && ct < b) pts.push(edge(ct));
        });
      });
      pts.push(edge(b));
      wedges.push({ pts: pts, f1: rand(0.18, 0.32), f2: rand(0.45, 0.65) });
    }

    var polys = [], rings = [];
    wedges.forEach(function (w) {
      var r1 = w.pts.map(function (p) { return lerp(c, p, w.f1); });
      var r2 = w.pts.map(function (p) { return lerp(c, p, w.f2); });
      polys.push({ pts: [c].concat(r1), ring: 0 });
      polys.push({ pts: r1.concat(r2.slice().reverse()), ring: 1 });
      polys.push({ pts: r2.concat(w.pts.slice().reverse()), ring: 2 });
      rings.push(r1, r2);
    });

    return { W: W, H: H, c: c, rays: ts.map(edge), rings: rings, polys: polys };
  }

  function drawCracks(geo) {
    var NS = 'http://www.w3.org/2000/svg';
    cracksSvg.setAttribute('viewBox', '0 0 ' + geo.W + ' ' + geo.H);
    cracksSvg.innerHTML = '';

    function addPath(d, delay, dur) {
      ['crack-shadow', 'crack-line'].forEach(function (cls) {
        var p = document.createElementNS(NS, 'path');
        p.setAttribute('d', d);
        p.setAttribute('class', cls);
        cracksSvg.appendChild(p);
        var len = p.getTotalLength();
        p.style.strokeDasharray = len;
        p.style.strokeDashoffset = len;
        p.getBoundingClientRect();
        p.style.transition = 'stroke-dashoffset ' + dur + 'ms ease-out ' + delay + 'ms';
        p.style.strokeDashoffset = 0;
      });
    }

    var c = geo.c;
    geo.rays.forEach(function (e, i) {
      // 少しガタつかせた放射状のひび
      var d = 'M' + c.x + ' ' + c.y;
      var segs = 5;
      for (var s = 1; s < segs; s++) {
        var f = s / segs;
        var x = c.x + (e.x - c.x) * f, y = c.y + (e.y - c.y) * f;
        var nx = -(e.y - c.y), ny = e.x - c.x, nl = Math.hypot(nx, ny) || 1;
        var j = rand(-5, 5);
        d += ' L' + (x + nx / nl * j).toFixed(1) + ' ' + (y + ny / nl * j).toFixed(1);
      }
      d += ' L' + e.x + ' ' + e.y;
      addPath(d, i * 18, 260);

      // 枝分かれ
      if (Math.random() < 0.6) {
        var f0 = rand(0.3, 0.7);
        var bx = c.x + (e.x - c.x) * f0, by = c.y + (e.y - c.y) * f0;
        var ang = Math.atan2(e.y - c.y, e.x - c.x) + rand(-0.9, 0.9);
        var bl = rand(20, 60);
        addPath('M' + bx + ' ' + by + ' L' + (bx + Math.cos(ang) * bl) + ' ' + (by + Math.sin(ang) * bl), 200 + i * 18, 150);
      }
    });
    geo.rings.forEach(function (r, i) {
      addPath('M' + r.map(function (p) { return p.x.toFixed(1) + ' ' + p.y.toFixed(1); }).join(' L'), 280 + i * 22, 200);
    });

    var flash = document.createElement('div');
    flash.className = 'impact';
    flash.style.left = c.x + 'px';
    flash.style.top = c.y + 'px';
    stage.appendChild(flash);
  }

  function shatter(geo) {
    var flash = document.createElement('div');
    flash.className = 'flash';
    document.body.appendChild(flash);

    geo.polys.forEach(function (poly) {
      var shard = document.createElement('div');
      shard.className = 'shard';
      var cp = 'polygon(' + poly.pts.map(function (p) { return p.x.toFixed(1) + 'px ' + p.y.toFixed(1) + 'px'; }).join(',') + ')';
      shard.style.clipPath = cp;
      shard.style.webkitClipPath = cp;

      var clone = stage.cloneNode(true);
      clone.removeAttribute('id');
      clone.querySelectorAll('[id]').forEach(function (n) { n.removeAttribute('id'); });
      clone.classList.add('stage-clone');
      shard.appendChild(clone);
      document.body.appendChild(shard);

      var cx = 0, cy = 0;
      poly.pts.forEach(function (p) { cx += p.x; cy += p.y; });
      cx /= poly.pts.length; cy /= poly.pts.length;
      var dx = cx - geo.c.x, dy = cy - geo.c.y, dl = Math.hypot(dx, dy) || 1;
      var push = rand(40, 160);
      var tx = dx / dl * push, ty = geo.H * 1.15 + rand(0, 250);
      var rot = rand(-90, 90);
      shard.style.transformOrigin = cx + 'px ' + cy + 'px';

      shard.animate([
        { transform: 'translate(0,0) rotate(0deg)', filter: 'brightness(1)' },
        { transform: 'translate(' + (dx / dl * 10) + 'px,' + (dy / dl * 10) + 'px) rotate(' + rot * 0.04 + 'deg)', filter: 'brightness(1.3)', offset: 0.1 },
        { transform: 'translate(' + tx + 'px,' + ty + 'px) rotate(' + rot + 'deg)', filter: 'brightness(0.5)' },
      ], {
        duration: rand(1100, 1700),
        delay: poly.ring * 90 + rand(0, 180),
        easing: 'cubic-bezier(.55,0,.9,.55)',
        fill: 'forwards',
      });
    });
    stage.style.visibility = 'hidden';
  }

  // ---------- 効果音（音声ファイルなしで合成） ----------
  function createSfx() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    var ctx;
    try { ctx = new AC(); if (ctx.resume) ctx.resume(); } catch (e) { return null; }
    var master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);

    function noise(sec) {
      var b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * sec), ctx.sampleRate);
      var d = b.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      var s = ctx.createBufferSource();
      s.buffer = b;
      return s;
    }
    function env(peak, at, len) {
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(peak, at + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, at + len);
      g.connect(master);
      return g;
    }
    function burst(at, len, type, freq, peak) {
      var n = noise(len + 0.05), f = ctx.createBiquadFilter();
      f.type = type; f.frequency.value = freq;
      n.connect(f); f.connect(env(peak, at, len));
      n.start(at);
    }
    function thump(at, peak) {
      var o = ctx.createOscillator();
      o.frequency.setValueAtTime(90, at);
      o.frequency.exponentialRampToValueAtTime(28, at + 0.5);
      o.connect(env(peak, at, 0.6));
      o.start(at); o.stop(at + 0.7);
    }

    return {
      drone: function () {
        var t = ctx.currentTime, g = ctx.createGain(), lp = ctx.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.value = 380;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.22, t + 1.4);
        [55, 58.3, 110.9, 164].forEach(function (f) {
          var o = ctx.createOscillator();
          o.type = 'sawtooth'; o.frequency.value = f;
          o.connect(lp); o.start(t);
        });
        lp.connect(g); g.connect(master);
      },
      crack: function () {
        var t = ctx.currentTime;
        burst(t, 0.12, 'highpass', 2200, 0.9);
        burst(t + 0.07, 0.08, 'highpass', 3000, 0.6);
        burst(t + 0.18, 0.1, 'highpass', 2600, 0.5);
        thump(t, 0.5);
      },
      shatter: function () {
        var t = ctx.currentTime;
        burst(t, 1.2, 'bandpass', 3800, 0.9);
        thump(t, 0.8);
        for (var i = 0; i < 14; i++) {
          var at = t + rand(0, 0.9), o = ctx.createOscillator();
          o.type = 'sine'; o.frequency.value = rand(2400, 6500);
          o.connect(env(rand(0.05, 0.15), at, rand(0.08, 0.25)));
          o.start(at); o.stop(at + 0.3);
        }
      },
      hit: function () { thump(ctx.currentTime, 0.6); },
    };
  }
})();
