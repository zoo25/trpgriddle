(function () {
  'use strict';

  var CFG = window.NAZO_CONFIG;
  var $ = function (s) { return document.querySelector(s); };
  var stage = $('#stage');
  var title = $('#title');
  var cracksSvg = $('#cracks');
  var abyss = $('#abyss');
  var ocForm = $('#oc-form'), ocInput = $('#oc'), ocMsg = $('#oc-msg');
  var keyForm = $('#key-form'), keyInput = $('#key'), keyMsg = $('#key-msg');
  var clueCode = $('#clue-code'), clueText = $('#clue-text');
  var subtitle = $('#subtitle'), bars = $('#bars');
  var current = null;
  var locked = false;

  // ---------- 共通 ----------
  function cursed() { return NazoCurse.isCursed(); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function vibrate(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }

  function normalize(s) {
    return (s || '')
      .normalize('NFKC')
      .replace(/[\s　]/g, '')
      .toLowerCase()
      .replace(/[ァ-ヶ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0x60); });
  }

  function showMsg(el, text) {
    el.classList.remove('show');
    void el.offsetWidth;
    el.textContent = text;
    el.classList.add('show');
  }
  function shakeEl(el) {
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
  }

  function show(name) {
    document.querySelectorAll('.view').forEach(function (v) {
      v.classList.toggle('active', v.id === 'view-' + name);
    });
    ocMsg.textContent = '';
    keyMsg.textContent = '';
  }
  document.querySelectorAll('[data-go]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (locked) return;
      stopVoice();
      show(b.getAttribute('data-go'));
    });
  });

  var sfxInst = null;
  function sfx() {
    if (!sfxInst) sfxInst = createSfx();
    return sfxInst;
  }

  // 顕現のあと、タイトルがときどき化ける
  (function titleGlitch() {
    setTimeout(function () {
      if (cursed() && !locked && document.body.className.indexOf('broken') < 0) {
        var orig = 'オカルト装置';
        scramble(title, CFG.cursed.glitchTitle, 350).then(function () {
          return wait(500);
        }).then(function () {
          if (!locked) title.textContent = orig;
        });
      }
      titleGlitch();
    }, rand(3500, 7000));
  })();

  // ---------- OC番号 ----------
  ocForm.addEventListener('submit', function (e) {
    e.preventDefault();
    if (locked) return;
    var code = (ocInput.value || '').normalize('NFKC').replace(/\D/g, '');
    var entry = CFG.codes[code];
    if (!entry) {
      showMsg(ocMsg, code ? pick(cursed() ? CFG.cursed.ocWrong : CFG.messages.ocWrong) : 'OC番号を入力してください');
      shakeEl(ocInput);
      return;
    }
    current = entry;
    ocInput.value = '';
    ocInput.blur();
    clueCode.textContent = 'OC-' + code;
    clueText.textContent = entry.clue;
    keyInput.value = '';
    show('clue');
  });

  // ---------- キーワード ----------
  keyForm.addEventListener('submit', function (e) {
    e.preventDefault();
    if (locked || !current) return;
    var v = normalize(keyInput.value);
    if (!v) { showMsg(keyMsg, 'キーワードを入力してください'); return; }
    var ok = current.keys.some(function (k) { return normalize(k) === v; });
    if (!ok) {
      showMsg(keyMsg, pick(cursed() ? CFG.cursed.keyWrong : CFG.messages.keyWrong));
      shakeEl(keyInput);
      return;
    }
    keyInput.blur();
    if (current.result === 'hastur') runHastur();
    else if (current.result === 'voice') { show('voice'); playVoice(); }
    else if (current.result === 'badend') runBadEnd();
    else if (current.result === 'clear') runClear();
  });

  // ---------- 謎の男の声 ----------
  var stopRadio = null, voiceAudio = null;

  function voiceStart() {
    subtitle.textContent = '';
    subtitle.classList.remove('show');
    bars.classList.add('on');
    var s = sfx();
    if (s) stopRadio = s.radio();
  }
  function voiceDone() {
    bars.classList.remove('on');
    if (stopRadio) { stopRadio(); stopRadio = null; }
    if (CFG.voice.showSubtitle) {
      subtitle.textContent = '「' + CFG.voice.text + '」';
      subtitle.classList.add('show');
    }
  }
  function stopVoice() {
    try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) {}
    if (voiceAudio) { voiceAudio.pause(); voiceAudio = null; }
    bars.classList.remove('on');
    if (stopRadio) { stopRadio(); stopRadio = null; }
  }

  function speak() {
    if (!('speechSynthesis' in window)) { setTimeout(voiceDone, 1500); return; }
    speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(CFG.voice.text);
    u.lang = 'ja-JP';
    u.pitch = 0.1;
    u.rate = 0.7;
    u.volume = 1;
    var ja = (speechSynthesis.getVoices() || []).filter(function (x) { return /^ja/i.test(x.lang); });
    if (ja.length) u.voice = ja[0];
    u.onend = voiceDone;
    u.onerror = voiceDone;
    speechSynthesis.speak(u);
  }

  // 「入力」「もう一度聞く」のタップの中で呼ぶ（スマホはタップなしで音を出せないため）
  function playVoice() {
    stopVoice();
    voiceStart();
    if (CFG.voice.file) {
      voiceAudio = new Audio(CFG.voice.file);
      voiceAudio.onended = voiceDone;
      var p = voiceAudio.play();
      if (p && p.catch) p.catch(function () { voiceDone(); });
    } else {
      speak();
    }
  }
  $('#replay').addEventListener('click', playVoice);
  if (window.speechSynthesis && speechSynthesis.getVoices) speechSynthesis.getVoices();

  // ---------- クリア ----------
  async function runClear() {
    locked = true;
    var s = sfx();
    var wasCursed = cursed();
    NazoCurse.clear();
    if (wasCursed) {
      document.body.classList.add('cleansing');
      await wait(700);
      document.documentElement.classList.remove('cursed');
      await wait(300);
    } else {
      document.documentElement.classList.remove('cursed');
    }
    title.textContent = 'オカルト装置';
    show('clear');
    if (s) s.chime();
    vibrate(80);
    await wait(1200);
    document.body.classList.remove('cleansing');
    locked = false;

    // 結末の文
    var C = CFG.clear, ending = $('#ending');
    ending.innerHTML = '';
    for (var i = 0; i < C.paragraphs.length; i++) {
      var p = document.createElement('p');
      p.textContent = C.paragraphs[i];
      ending.appendChild(p);
      await wait(1800);
    }
    if (C.credit) {
      var c = document.createElement('p');
      c.className = 'credit';
      c.textContent = C.credit;
      ending.appendChild(c);
    }

    // 最後の余韻（一度だけ、うっすら）
    if (C.afterglow) {
      await wait(C.afterglowDelay || 15000);
      var ag = $('#afterglow');
      ag.textContent = C.afterglow;
      ag.classList.add('show');
    }
  }

  // ---------- ハスター顕現 ----------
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

  async function runHastur() {
    locked = true;
    keyInput.setAttribute('value', keyInput.value);
    NazoCurse.set();
    var s = sfx();
    if (s) s.drone();
    vibrate([60, 40, 100]);

    // 1. 画面がおかしくなる
    keyMsg.textContent = '';
    document.body.classList.add('glitching');
    scramble(title, CFG.hastur.title, 1300);
    await wait(700);
    document.body.classList.add('glitching-hard');
    await wait(700);

    // 2. ひびが入る
    document.body.classList.remove('glitching', 'glitching-hard');
    document.body.classList.add('broken');
    var geo = makeGeometry();
    drawCracks(geo);
    if (s) s.crack();
    vibrate(180);
    await wait(1300);

    // 3. 割れて落ちる
    abyss.classList.add('show');
    shatter(geo);
    if (s) s.shatter();
    vibrate([300, 60, 200]);
    await wait(900);

    // 4. 言葉
    var box = $('#abyss-lines');
    var lines = CFG.hastur.lines;
    for (var i = 0; i < lines.length; i++) {
      var p = document.createElement('p');
      p.className = 'abyss-line';
      p.textContent = lines[i];
      box.appendChild(p);
      if (s) s.hit();
      await wait(900);
    }
    await wait(900);

    // 5. ハスターが現れる
    box.classList.add('fade');
    abyss.classList.add('risen');
    if (s) s.hit();
    vibrate([400, 100, 400]);
    await wait(3500);
    var btn = $('#back-device');
    btn.textContent = CFG.hastur.back;
    btn.classList.add('show');
  }

  // ---------- バッドエンド → 別の人物から通知 ----------
  async function runBadEnd() {
    locked = true;
    var B = CFG.badend;
    var s = sfx();
    var stopDrone = s ? s.drone() : null;
    vibrate([60, 40, 100]);

    // 1. 装置が乗っ取られる
    keyMsg.textContent = '';
    document.body.classList.add('glitching');
    scramble(title, CFG.hastur.title, 900);
    await wait(1000);
    document.body.classList.remove('glitching');

    // 2. ハスター側の言葉
    var be = $('#badend'), box = $('#badend-lines');
    box.innerHTML = '';
    be.classList.remove('sink');
    be.classList.add('show');
    await wait(1000);
    for (var i = 0; i < B.lines.length; i++) {
      var p = document.createElement('p');
      p.className = 'badend-line';
      p.textContent = B.lines[i];
      box.appendChild(p);
      if (s) s.hit();
      vibrate(120);
      await wait(1900);
    }
    await wait(1500);

    // 3. 暗転して静かになる
    be.classList.add('sink');
    if (stopDrone) stopDrone(2.5);
    await wait(3200);

    // 4. 別の人物から通知
    $('#notify-name').textContent = B.sender;
    $('#notify-text').textContent = B.messages[0];
    $('#notify').classList.add('show');
    if (s) s.pling();
    vibrate([100, 60, 100]);
  }

  async function openDm() {
    var n = $('#notify');
    if (!n.classList.contains('show')) return;
    n.classList.remove('show');
    var B = CFG.badend, s = sfx();
    var dm = $('#dm'), log = $('#dm-log');
    $('#dm-name').textContent = B.sender;
    log.innerHTML = '';
    $('#dm-back').textContent = B.back;
    $('#dm-back').classList.remove('show');
    dm.classList.add('show');
    await wait(600);
    for (var i = 0; i < B.messages.length; i++) {
      var typing = document.createElement('div');
      typing.className = 'dm-bubble typing';
      typing.innerHTML = '<i></i><i></i><i></i>';
      log.appendChild(typing);
      await wait(Math.min(800 + B.messages[i].length * 60, 2400));
      typing.remove();
      var b = document.createElement('div');
      b.className = 'dm-bubble';
      b.textContent = B.messages[i];
      log.appendChild(b);
      if (s) s.pling();
      await wait(500);
    }
    await wait(800);
    $('#dm-back').classList.add('show');
  }
  $('#notify').addEventListener('click', openDm);

  $('#dm-back').addEventListener('click', function () {
    $('#dm').classList.remove('show');
    $('#badend').classList.remove('show');
    setTimeout(function () {
      $('#badend').classList.remove('sink');
      $('#badend-lines').innerHTML = '';
    }, 1100);
    title.textContent = 'オカルト装置';
    keyInput.value = '';
    show('top');
    locked = false;
  });

  $('#back-device').addEventListener('click', function () {
    location.href = location.pathname;
  });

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
        var oscs = [55, 58.3, 110.9, 164].map(function (f) {
          var o = ctx.createOscillator();
          o.type = 'sawtooth'; o.frequency.value = f;
          o.connect(lp); o.start(t);
          return o;
        });
        lp.connect(g); g.connect(master);
        return function (fade) {
          var e = ctx.currentTime, d = fade || 1.5;
          g.gain.cancelScheduledValues(e);
          g.gain.setValueAtTime(Math.max(g.gain.value, 0.0001), e);
          g.gain.exponentialRampToValueAtTime(0.0001, e + d);
          oscs.forEach(function (o) { o.stop(e + d + 0.1); });
        };
      },
      pling: function () {
        var t = ctx.currentTime;
        [880, 1320].forEach(function (f, i) {
          var o = ctx.createOscillator();
          o.type = 'sine'; o.frequency.value = f;
          o.connect(env(0.22, t + i * 0.09, 0.3));
          o.start(t + i * 0.09); o.stop(t + i * 0.09 + 0.35);
        });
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
      radio: function () {
        // ラジオの雑音（止める関数を返す）
        var t = ctx.currentTime, n = noise(30), f = ctx.createBiquadFilter(), g = ctx.createGain();
        f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.7;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.09, t + 0.3);
        n.loop = true; n.connect(f); f.connect(g); g.connect(master); n.start(t);
        burst(t, 0.25, 'highpass', 1500, 0.5);
        return function () {
          var e = ctx.currentTime;
          g.gain.cancelScheduledValues(e);
          g.gain.setValueAtTime(g.gain.value, e);
          g.gain.exponentialRampToValueAtTime(0.0001, e + 0.6);
          n.stop(e + 0.7);
        };
      },
      chime: function () {
        var t = ctx.currentTime;
        [523.3, 659.3, 784, 1046.5].forEach(function (f, i) {
          var o = ctx.createOscillator();
          o.type = 'sine'; o.frequency.value = f;
          o.connect(env(0.25, t + i * 0.12, 1.6));
          o.start(t + i * 0.12); o.stop(t + i * 0.12 + 1.7);
        });
      },
    };
  }
})();
