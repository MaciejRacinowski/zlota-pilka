// Efekty: złote konfetti, połysk metalu za kursorem, dźwięki gali (generowane w przeglądarce, bez plików).
window.FX = (() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const PAPER = ["#c9a24a", "#e8d5a0", "#fff3d1", "#a8802f", "#f2c76b", "#6e5320"];
  const rnd = (a, b) => a + Math.random() * (b - a);

  // ---------- warstwa z konfetti ----------
  let cv, ctx, parts = [], running = false;
  function layer() {
    if (cv) return;
    cv = document.createElement("canvas");
    cv.setAttribute("aria-hidden", "true");
    cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:90";
    document.body.appendChild(cv);
    ctx = cv.getContext("2d");
    const s = () => { const d = Math.min(devicePixelRatio || 1, 2); cv.width = innerWidth * d; cv.height = innerHeight * d; ctx.setTransform(d, 0, 0, d, 0, 0); };
    s(); addEventListener("resize", s);
  }
  function run() {
    if (running) return;
    running = true;
    let last = performance.now();
    (function frame(now) {
      const dt = Math.min((now - last) / 16.7, 3); last = now;
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      parts = parts.filter((p) => p.life > 0 && p.y < innerHeight + 50);
      for (const p of parts) {
        p.vx *= p.drag; p.vy = p.vy * p.drag + p.g * dt;
        p.x += (p.vx + Math.sin(p.ph + p.y / 60) * p.flutter) * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.life -= dt;
        ctx.save();
        ctx.globalAlpha = Math.min(1, p.life / 30);
        ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.rot * 1.3)) + 0.6);
        ctx.restore();
      }
      if (parts.length) requestAnimationFrame(frame); else { running = false; ctx.clearRect(0, 0, innerWidth, innerHeight); }
    })(last);
  }
  function piece(x, y, vx, vy, o = {}) {
    parts.push(Object.assign({ x, y, vx, vy, g: 0.18, drag: 0.985, rot: rnd(0, 6), vr: rnd(-0.25, 0.25), ph: rnd(0, 6), flutter: rnd(0.2, 1.1),
      w: rnd(7, 14), h: rnd(5, 9), c: PAPER[(Math.random() * PAPER.length) | 0], life: rnd(180, 280) }, o));
  }
  // złote konfetti: deszcz z góry (jak na scenie gali)
  function confetti({ count = 240, cannons = false } = {}) {
    if (reduce) return;
    layer();
    for (let i = 0; i < count; i++) {
      if (cannons && i % 2) {
        const side = i % 4 === 1, a = side ? rnd(-1.35, -1.05) : rnd(-2.1, -1.8), s = rnd(15, 25);
        piece(side ? -10 : innerWidth + 10, innerHeight * 0.95, Math.cos(a) * s, Math.sin(a) * s);
      } else {
        piece(rnd(0, innerWidth), rnd(-innerHeight * 0.7, -10), rnd(-0.6, 0.6), rnd(0.5, 2.5), { g: 0.04, drag: 0.995, life: rnd(260, 380), flutter: rnd(0.6, 1.6) });
      }
    }
    run();
  }
  // garść papierków z jednego punktu
  function puff(x, y, count = 22) {
    if (reduce) return;
    layer();
    for (let i = 0; i < count; i++) {
      const a = rnd(0, 6.283), s = rnd(2, 7);
      piece(x, y, Math.cos(a) * s, Math.sin(a) * s - 3, { w: rnd(4, 8), h: rnd(3, 6), life: rnd(50, 90), g: 0.25, flutter: 0.3 });
    }
    run();
  }

  // ---------- folia holo: śledzi kursor/palec ----------
  function holo(el, { tilt = 14 } = {}) {
    if (!el) return;
    const set = (px, py) => {
      el.style.setProperty("--px", px);
      el.style.setProperty("--py", py);
      el.style.setProperty("--rx", `${(0.5 - py) * tilt}deg`);
      el.style.setProperty("--ry", `${(px - 0.5) * tilt}deg`);
    };
    set(0.5, 0.5);
    if (reduce) return;
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      set(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)));
      el.classList.add("live");
    });
    el.addEventListener("pointerleave", () => { el.classList.remove("live"); set(0.5, 0.5); });
  }

  // ---------- dźwięki ----------
  let ac, master, muted = false;
  function audio() {
    if (!ac) {
      const A = window.AudioContext || window.webkitAudioContext;
      if (!A) return null;
      ac = new A(); master = ac.createGain(); master.gain.value = 0.75; master.connect(ac.destination);
    }
    if (ac.state === "suspended") ac.resume();
    return ac;
  }
  function noise(sec) {
    const b = ac.createBuffer(1, Math.max(1, ac.sampleRate * sec), ac.sampleRate), d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.04 * w) / 1.04; d[i] = w * 0.6 + last * 3; }
    return b;
  }
  function env(g, t, peak, a, dur) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); }
  const ok = () => !muted && audio();

  const sound = {
    get muted() { return muted; },
    set muted(v) { muted = v; },
    // dzwoneczek przy oddaniu głosu
    chime() {
      if (!ok()) return;
      const t = ac.currentTime;
      [[1568, 0, 0.12], [2093, 0.06, 0.09], [3136, 0.12, 0.05]].forEach(([f, d, v]) => {
        const o = ac.createOscillator(), g = ac.createGain(); o.type = "sine"; o.frequency.value = f;
        env(g, t + d, v, 0.004, 1.1); o.connect(g).connect(master); o.start(t + d); o.stop(t + d + 1.2);
      });
    },
    // werbel z narastaniem
    drumroll(sec = 2.6) {
      if (!ok()) return;
      const t0 = ac.currentTime, buf = noise(0.1), bp = ac.createBiquadFilter();
      bp.type = "bandpass"; bp.frequency.value = 2000; bp.Q.value = 0.7; bp.connect(master);
      let t = 0;
      while (t < sec) {
        const k = t / sec, s = ac.createBufferSource(), g = ac.createGain();
        s.buffer = buf; env(g, t0 + t, (0.1 + 0.55 * k * k) * (0.8 + Math.random() * 0.3), 0.002, 0.07);
        s.connect(g).connect(bp); s.start(t0 + t);
        t += 0.06 - 0.025 * k;
      }
    },
    // talerz + akord dęciaków
    fanfare(big = false) {
      if (!ok()) return;
      const t = ac.currentTime;
      const s = ac.createBufferSource(), g = ac.createGain(), hp = ac.createBiquadFilter();
      s.buffer = noise(2.5); hp.type = "highpass"; hp.frequency.value = 5000; env(g, t, 0.45, 0.004, 2.4);
      s.connect(hp).connect(g).connect(master); s.start(t);
      const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2200; lp.connect(master);
      const seq = big ? [[392, 0], [523.25, 0.18], [659.25, 0.36], [783.99, 0.54], [1046.5, 0.54], [523.25, 0.54]] : [[523.25, 0], [659.25, 0.13], [783.99, 0.26], [1046.5, 0.26]];
      for (const [f, d] of seq) {
        const o = ac.createOscillator(), o2 = ac.createOscillator(), og = ac.createGain();
        o.type = "sawtooth"; o2.type = "sawtooth"; o.frequency.value = f; o2.frequency.value = f * 1.006;
        og.gain.setValueAtTime(0.0001, t + d); og.gain.exponentialRampToValueAtTime(0.06, t + d + 0.05); og.gain.exponentialRampToValueAtTime(0.0001, t + d + (big ? 2 : 1.3));
        o.connect(og); o2.connect(og); og.connect(lp); o.start(t + d); o2.start(t + d); o.stop(t + d + 2.1); o2.stop(t + d + 2.1);
      }
    },
    // oklaski
    applause(sec = 4, big = false) {
      if (!ok()) return;
      const t0 = ac.currentTime, buf = noise(0.03), bp = ac.createBiquadFilter(), g = ac.createGain();
      bp.type = "bandpass"; bp.frequency.value = 1400; bp.Q.value = 0.6; g.gain.value = big ? 0.9 : 0.6; bp.connect(g).connect(master);
      const n = Math.round(sec * (big ? 260 : 170));
      for (let i = 0; i < n; i++) {
        const t = rnd(0, sec), k = t < 0.3 ? t / 0.3 : Math.max(0, 1 - (t - 0.3) / (sec - 0.3)) ** 1.5;
        const s = ac.createBufferSource(), cg = ac.createGain(); s.buffer = buf; s.playbackRate.value = rnd(0.7, 1.4);
        env(cg, t0 + t, 0.05 + 0.35 * k * Math.random(), 0.001, 0.03); s.connect(cg).connect(bp); s.start(t0 + t);
      }
    },
    // rylec po metalu (grawerowanie)
    engrave(sec = 2.4) {
      if (!ok()) return;
      const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = noise(sec); f.type = "bandpass"; f.frequency.value = 4200; f.Q.value = 6;
      g.gain.setValueAtTime(0.0001, t);
      for (let k = 0; k < sec; k += 0.09) g.gain.setValueAtTime(0.05 + Math.random() * 0.22, t + k);
      g.gain.exponentialRampToValueAtTime(0.0001, t + sec);
      s.connect(f).connect(g).connect(master); s.start(t);
    },
    // otwieranie koperty
    paper() {
      if (!ok()) return;
      const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = noise(0.5); f.type = "bandpass"; f.frequency.setValueAtTime(900, t); f.frequency.linearRampToValueAtTime(2600, t + 0.4); f.Q.value = 1.2;
      env(g, t, 0.5, 0.05, 0.45); s.connect(f).connect(g).connect(master); s.start(t);
    },
    // włączenie reflektora
    clunk() {
      if (!ok()) return;
      const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
      o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.25); env(g, t, 0.6, 0.003, 0.3);
      o.connect(g).connect(master); o.start(t); o.stop(t + 0.35);
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), sg = ac.createGain();
      s.buffer = noise(0.1); f.type = "lowpass"; f.frequency.value = 1500; env(sg, t, 0.5, 0.002, 0.08); s.connect(f).connect(sg).connect(master); s.start(t);
    },
    whoosh() {
      if (!ok()) return;
      const t = ac.currentTime, s = ac.createBufferSource(), g = ac.createGain(), bp = ac.createBiquadFilter();
      s.buffer = noise(0.6); bp.type = "bandpass"; bp.Q.value = 1.2;
      bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(2400, t + 0.4);
      env(g, t, 0.22, 0.15, 0.55); s.connect(bp).connect(g).connect(master); s.start(t);
    }
  };

  return { confetti, puff, holo, sound, reduce };
})();
