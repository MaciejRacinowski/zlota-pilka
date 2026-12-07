// Tryb gali – prezentacja do udostępnienia ekranu na Discordzie.
// Sterowanie: strzałki / spacja, F pełny ekran, L liczba głosów, M dźwięk, Esc zamyka klip.
(() => {
  const { C, DEMO, esc, pl } = ZP;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const cats = ZP.galaOrder();
  const regular = cats.filter((c) => !c.glowna).length;

  const steps = [{ t: "intro" }];
  cats.forEach((cat, k) => steps.push({ t: "title", cat, k }, { t: "noms", cat }, { t: cat.glowna ? "trophy" : "envelope", cat }));
  steps.push({ t: "credits" });

  let i = Math.min(Math.max(parseInt(location.hash.slice(1)) || 0, 0), steps.length - 1);
  let results = null, user = null, authMsg = "", showCounts = false, busy = false, trophy = null, sb = null;
  const phase = {};   // kategoria -> "closed" | "won"
  const played = new Set();
  try { FX.sound.muted = localStorage.getItem("zp-mute") === "1"; } catch {}

  async function init() {
    document.title = `Gala – ${C.nazwa} ${C.edycja}`;
    if (DEMO) results = ZP.demoResults();
    else {
      sb = ZP.client();
      if (sb) {
        const { data } = await sb.auth.getSession();
        user = ZP.userFrom(data.session);
        if (location.hash.includes("access_token")) history.replaceState(null, "", location.pathname);
        if (user) {
          const r = await sb.rpc("get_results");
          if (r.error) authMsg = `${r.error.message} Sprawdź, czy twoje Discord ID jest w tabeli admins.`;
          else results = ZP.groupResults(r.data);
        }
      } else authMsg = "Brak połączenia z bazą.";
    }
    if (results) {
      const ids = ZP.computeFinalists(results);
      ZP.setFinalists(ids);
      // przy każdym finaliście zapamiętujemy, którą kategorię wygrał
      for (const c of cats) {
        if (c.final) continue;
        const st = standings(c);
        const top = st.counts.length ? st.counts[0].v : 0;
        if (top > 0) st.counts.filter((x) => x.v === top).forEach((x) => (wonIn[x.n.id] = (wonIn[x.n.id] || []).concat(c.nazwa)));
      }
    }
    render();
  }
  const wonIn = {};

  // ---------- render ----------
  function render() {
    if (trophy) { trophy.dispose(); trophy = null; }
    document.body.classList.remove("tension", "dark");
    const s = steps[i];
    $("#stage").innerHTML = `<div class="slide">${slide(s)}</div>`;
    $("#c-pos").textContent = `${i + 1} / ${steps.length}`;
    $("#progress").style.width = `${(i / (steps.length - 1)) * 100}%`;
    $("#c-counts").classList.toggle("on", showCounts);
    $("#c-sound").classList.toggle("off", FX.sound.muted);
    history.replaceState(null, "", "#" + i);
    const lg = $("#g-login"); if (lg) lg.onclick = () => ZP.loginDiscord(sb, location.origin + location.pathname);
    const env = $(".env"); if (env) env.onclick = next;
    $$(".arc-card .frame, .env-card").forEach((f) => FX.holo(f, { tilt: 0 }));
    if (s.t === "trophy") mountTrophy(s.cat);
    ZP.lazy($("#stage"));
    setTimeout(() => $$(".tally .meter i[data-w]").forEach((m) => (m.style.width = m.dataset.w + "%")), 900);
  }

  function slide(s) {
    switch (s.t) {
      case "intro": return intro();
      case "title": return title(s.cat, s.k);
      case "noms": return noms(s.cat);
      case "envelope": return envelope(s.cat);
      case "trophy": return trophySlide(s.cat);
      case "credits": return credits();
    }
  }

  function intro() {
    let host;
    if (DEMO) host = `<span>Tryb demo: wyniki są losowe. Uzupełnij config.js, żeby były prawdziwe.</span>`;
    else if (results) host = `<span class="ok">Wyniki wczytane. Prowadzi ${esc(user.name)}.</span>`;
    else if (!user) host = `<button class="btn btn-line" id="g-login">Zaloguj się jako prowadzący</button><span>żeby wczytać wyniki</span>`;
    else host = `<span class="err">${esc(authMsg)}</span>`;
    const total = (C.klipy || []).length || cats.reduce((a, c) => a + c.nominowani.length, 0);
    return `<div class="g-huge fade-in">Gala</div>
      <div class="g-sub fade-in d1">${esc(C.nazwa)} ${esc(C.edycja)}</div>
      <p class="g-text fade-in d2">${regular} ${pl(regular, "kategoria", "kategorie", "kategorii")}, ${total} ${pl(total, "klip", "klipy", "klipów")}, jedna ${esc(C.nazwa)}.</p>
      <div class="g-host fade-in d3">${host}</div>
      <p class="g-keys fade-in d3"><kbd>→</kbd> dalej <kbd>←</kbd> wstecz <kbd>F</kbd> pełny ekran <kbd>L</kbd> liczba głosów <kbd>M</kbd> dźwięk</p>`;
  }

  function title(cat, k) {
    const count = cat.glowna ? "Nagroda główna" : `${k + 1} / ${regular}`;
    return `<p class="g-count fade-in">${count}</p>
      <h1 class="g-cat ${cat.glowna ? "main" : ""}">${esc(cat.nazwa)}</h1>
      <div class="g-rule"></div>
      ${cat.opis ? `<p class="g-text fade-in d3">${esc(cat.opis)}</p>` : ""}`;
  }

  // w kategoriach „otwartych” finalistami jest 5 klipów z największą liczbą głosów (pokazanych w losowej kolejności)
  function finalists(cat) {
    if (!cat.open || !results) return null;
    const st = standings(cat);
    return st.counts.filter((c) => c.v > 0).slice(0, 5).map((c) => c.n).sort((a, b) => ZP.hash(cat.id + a.id) - ZP.hash(cat.id + b.id));
  }

  function noms(cat) {
    const fin = finalists(cat);
    const list = fin && fin.length ? fin : cat.nominowani;
    const n = list.length;
    if (n > 7) return wall(cat);
    const w = Math.min(340, Math.max(240, (innerWidth * 0.82) / n - 30));
    const R = 640;
    const step = ((w + 46) / R) * (180 / Math.PI);
    const cards = list.map((nm, j) => {
      const a = ((j - (n - 1) / 2) * step * Math.PI) / 180;
      const pos = `--x:${(R * Math.sin(a)).toFixed(1)}px;--z:${(R * (1 - Math.cos(a))).toFixed(1)}px;--ry:${((-a * 180) / Math.PI).toFixed(2)}deg;animation-delay:${j * 0.1}s`;
      return `<button class="arc-card ${played.has(cat.id + "/" + nm.id) ? "played" : ""}" style="${pos}" data-cat="${esc(cat.id)}" data-nom="${esc(nm.id)}">
        <div class="frame"><div class="th">${ZP.thumb(nm.wideo)}<span class="play">▶</span></div></div>
        <h3>${esc(nm.tytul)}</h3>${nm.autor ? `<p>${esc(nm.autor)}</p>` : ""}${cat.final && wonIn[nm.id] ? `<p class="won-in">${esc(wonIn[nm.id].join(", "))}</p>` : ""}</button>`;
    }).join("");
    if (!n) return `<h2 class="arc-title fade-in">Finał: ${esc(cat.nazwa)}</h2><p class="g-text fade-in d1">Brak finalistów: w kategoriach nie oddano jeszcze głosów.</p>`;
    const sub = cat.final ? `${n} ${pl(n, "zwycięzca", "zwycięzców", "zwycięzców")} kategorii walczy o nagrodę główną`
      : fin && fin.length ? `${n} ${pl(n, "klip", "klipy", "klipów")} z największą liczbą głosów` : "";
    return `<h2 class="arc-title fade-in">${cat.final || (fin && fin.length) ? "Finaliści" : "Nominowani"}: ${esc(cat.nazwa)}</h2>
      ${sub ? `<p class="g-text fade-in d1">${sub}</p>` : ""}
      <div class="arc"><div class="arc-in" style="--R:${R}px;--w:${w}px">${cards}</div></div>`;
  }

  // dużo nominacji (np. wszystkie klipy roku): ściana miniatur, zapalają się w losowej kolejności
  function wall(cat) {
    const n = cat.nominowani.length;
    const order = cat.nominowani.map((_, j) => j).sort((a, b) => ZP.hash(cat.id + a) - ZP.hash(cat.id + b));
    const delay = {}; order.forEach((j, k) => (delay[j] = (k * Math.min(0.06, 2.4 / n)).toFixed(2)));
    const W = Math.min(1400, innerWidth - 120), H = innerHeight * 0.58;
    let cols = 2;
    while (cols < n && Math.ceil(n / cols) * ((W / cols - 8) * 9 / 16 + 8) > H) cols++;
    const tiles = cat.nominowani.map((nm, j) => `<button class="tile ${played.has(cat.id + "/" + nm.id) ? "played" : ""}" style="animation-delay:${delay[j]}s" data-cat="${esc(cat.id)}" data-nom="${esc(nm.id)}" title="${esc(nm.tytul)}${nm.autor ? ", " + esc(nm.autor) : ""}">
        <span class="th">${ZP.thumb(nm.wideo)}</span><span class="tl">${esc(nm.tytul)}</span>${cat.final && wonIn[nm.id] ? `<span class="tw">${esc(wonIn[nm.id].join(", "))}</span>` : ""}</button>`).join("");
    const head = cat.final
      ? `<h2 class="arc-title fade-in">Finaliści: ${esc(cat.nazwa)}</h2>
      <p class="g-text fade-in d1">${n} ${pl(n, "zwycięzca", "zwycięzców", "zwycięzców")} kategorii walczy o nagrodę główną</p>`
      : `<h2 class="arc-title fade-in">Nominowani: ${esc(cat.nazwa)}</h2>
      <p class="g-text fade-in d1">${n} ${pl(n, "klip", "klipy", "klipów")} z całego roku</p>`;
    return `${head}
      <div class="wall" style="--cols:${cols}">${tiles}</div>`;
  }

  const standings = (cat) => ZP.standings(cat, results && results[cat.id]);

  function envelope(cat) {
    const st = standings(cat);
    const won = phase[cat.id] === "won";
    if (!won) {
      const w = st.winners[0];
      const card = !results ? `<small>Brak wyników</small><b>Zaloguj się na pierwszym slajdzie</b>`
        : !w ? `<small>W tej kategorii</small><b>nikt nie zagłosował</b>`
        : `<small>${st.winners.length > 1 ? "Ex aequo" : "Zwycięzca"}</small><b>${esc(w.n.tytul)}</b>${w.n.autor ? `<span>${esc(w.n.autor)}</span>` : ""}`;
      return `<h2 class="g-lead fade-in">A zwycięzcą zostaje…</h2>
        <div class="env idle fade-in d1" title="Otwórz kopertę">
          <div class="env-back"></div><div class="env-card">${card ? `<div>${card}</div>` : ""}</div>
          <div class="env-front"></div><div class="env-flap"></div><div class="seal">${esc(String(C.nazwa).charAt(0))}</div>
        </div>
        <p class="g-text fade-in d2">${esc(cat.nazwa)}</p>`;
    }
    return winner(cat, st);
  }

  // tekst zwycięzcy: przy remisie wielu klipów krócej
  function winText(st) {
    if (!st.winners.length) return "Brak głosów";
    if (st.winners.length > 2) return `Ex aequo: ${st.winners.length} ${pl(st.winners.length, "klip", "klipy", "klipów")}`;
    return st.winners.map((w) => w.n.tytul).join(" i ");
  }
  function letters(t) { return [...t].map((ch, j) => (ch === " " ? " " : `<span style="--l:${j}">${esc(ch)}</span>`)).join(""); }

  function winner(cat, st) {
    if (!st.winners.length) return `<h2 class="g-lead">Brak głosów</h2><p class="g-text">Nikt nie zagłosował w tej kategorii.</p>`;
    const names = winText(st);
    const who = st.winners.map((w) => w.n.autor).filter(Boolean).join(", ");
    const votes = st.winners[0].v;
    const main = `<div>
        <p class="g-count fade-in">${esc(cat.nazwa)}${st.winners.length > 1 ? ", ex aequo" : ""}</p>
        <h1 class="win-name">${letters(names)}</h1>
        <p class="win-who fade-in d3">${esc([who, showCounts ? `${votes} ${pl(votes, "głos", "głosy", "głosów")}` : ""].filter(Boolean).join(", "))}</p>
        <div class="win-play fade-in d3">${st.winners.slice(0, 3).map((w) => `<button class="btn btn-line playable" data-cat="${esc(cat.id)}" data-nom="${esc(w.n.id)}">Odtwórz klip${st.winners.length > 1 ? `: ${esc(w.n.tytul)}` : ""}</button>`).join(" ")}</div>
      </div>`;
    const TOP = 8, rest = st.counts.length - TOP;
    const tally = showCounts ? `<div class="tally">${st.counts.slice(0, TOP).map((c, j) => `<div class="${st.winners.includes(c) ? "is-win" : ""}" style="--i:${j}">
        <div class="row">${esc(c.n.tytul)}<span>${c.v}, ${st.total ? Math.round((c.v / st.total) * 100) : 0}%</span></div>
        <div class="meter"><i data-w="${st.top ? (c.v / st.top) * 100 : 0}"></i></div></div>`).join("")}${rest > 0 ? `<p class="g-text" style="margin:0">i ${rest} ${pl(rest, "inny klip", "inne klipy", "innych klipów")}</p>` : ""}</div>` : "";
    return `<div class="win-wrap ${showCounts ? "counts" : ""}">${main}${tally}</div>`;
  }

  function trophySlide(cat) {
    const st = standings(cat);
    const won = phase[cat.id] === "won";
    const bottom = won
      ? `<p class="win-who fade-in">${esc([st.winners.map((w) => w.n.autor).filter(Boolean).join(", "), showCounts && st.winners.length ? `${st.winners[0].v} ${pl(st.winners[0].v, "głos", "głosy", "głosów")}` : ""].filter(Boolean).join(", "))}</p>
         <div class="win-play fade-in d1">${st.winners.slice(0, 3).map((w) => `<button class="btn btn-line playable" data-cat="${esc(cat.id)}" data-nom="${esc(w.n.id)}">Odtwórz klip</button>`).join(" ")}</div>`
      : `<p class="g-text fade-in d2">${results ? "Naciśnij strzałkę w prawo, żeby wręczyć nagrodę" : "Brak wyników. Zaloguj się na pierwszym slajdzie."}</p>`;
    return `<h2 class="trophy-lead fade-in" id="trophy-lead">${won ? esc(cat.nazwa) : `${esc(cat.nazwa)} ${esc(C.edycja)} trafia do…`}</h2>
      <div class="g-trophy" id="g-trophy"></div>${bottom}`;
  }

  function mountTrophy(cat) {
    const st = standings(cat);
    const won = phase[cat.id] === "won";
    const text = won && st.winners.length ? winText(st) : "";
    trophy = ZP.mountTrophy($("#g-trophy"), { plaque: text, lit: won, interactive: true });
    document.body.classList.add("dark");
  }

  function credits() {
    const items = results ? cats.map((cat) => {
      const st = standings(cat);
      const t = st.winners.length ? st.winners.map((w) => esc(w.n.tytul)).join(" i ") : "brak głosów";
      const a = st.winners.map((w) => w.n.autor).filter(Boolean).map(esc).join(", ");
      return `<div class="c-item ${cat.glowna ? "main" : ""}"><small>${esc(cat.nazwa)}</small><b>${t}</b>${a ? `<span>${a}</span>` : ""}</div>`;
    }).join("") : `<div class="c-item"><b>Brak wyników</b></div>`;
    const dur = 8 + cats.length * 3.2;
    return `<div class="credits"><div class="roll" style="--dur:${dur}s">
      <div class="c-head">${esc(C.nazwa)} ${esc(C.edycja)}</div>${items}
      <div class="c-end">Dziękujemy<small>Do zobaczenia${Number(C.edycja) ? ` w ${Number(C.edycja) + 1}` : " za rok"}</small></div>
    </div></div>`;
  }

  // ---------- akcje ----------
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const overlayOpen = () => $("#overlay").classList.contains("open");

  async function openEnvelope(cat) {
    busy = true;
    const env = $(".env");
    env.classList.remove("idle");
    document.body.classList.add("tension");
    FX.sound.drumroll(2.6);
    await wait(2600);
    document.body.classList.remove("tension");
    FX.sound.paper();
    env.classList.add("open");
    const lead = $(".g-lead"); if (lead) lead.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, fill: "forwards" });
    await wait(1500);
    const f = $("#flash"); f.classList.remove("go"); void f.offsetWidth; f.classList.add("go");
    phase[cat.id] = "won";
    FX.sound.fanfare(false);
    FX.sound.applause(4);
    busy = false;
    render();
    setTimeout(() => FX.confetti({ count: 260 }), 300);
  }

  async function awardTrophy(cat) {
    busy = true;
    const st = standings(cat);
    const text = winText(st);
    FX.sound.clunk();
    if (trophy) trophy.lightOn();
    await wait(1200);
    document.body.classList.add("tension");
    FX.sound.drumroll(2.6);
    await wait(2600);
    document.body.classList.remove("tension");
    FX.sound.engrave(2.6);
    if (trophy) await trophy.engrave(text, 2600); else await wait(2600);
    const lead = $("#trophy-lead");
    if (lead) lead.innerHTML = `<span class="win-name" style="font-size:inherit">${letters(text)}</span>`;
    const f = $("#flash"); f.classList.remove("go"); void f.offsetWidth; f.classList.add("go");
    FX.sound.fanfare(true);
    FX.sound.applause(6, true);
    FX.confetti({ count: 420, cannons: true });
    setTimeout(() => FX.confetti({ count: 300 }), 1600);
    phase[cat.id] = "won";
    await wait(1400);
    // dopisz autora i przycisk pod trofeum, bez przeładowania sceny
    const slideEl = $(".slide");
    const extra = document.createElement("div");
    extra.innerHTML = `<p class="win-who fade-in">${esc(st.winners.map((w) => w.n.autor).filter(Boolean).join(", "))}</p>
      <div class="win-play fade-in d1">${st.winners.slice(0, 3).map((w) => `<button class="btn btn-line playable" data-cat="${esc(cat.id)}" data-nom="${esc(w.n.id)}">Odtwórz klip</button>`).join(" ")}</div>`;
    const hint = $(".g-text", slideEl); if (hint) hint.remove();
    slideEl.appendChild(extra);
    busy = false;
  }

  function next() {
    if (overlayOpen() || busy) return;
    const s = steps[i];
    if (s.t === "envelope" && phase[s.cat.id] !== "won" && results) return openEnvelope(s.cat);
    if (s.t === "trophy" && phase[s.cat.id] !== "won" && results) return awardTrophy(s.cat);
    if (i < steps.length - 1) { i++; if (steps[i].t === "title") FX.sound.whoosh(); render(); }
  }
  function prev() {
    if (overlayOpen() || busy) return;
    if (i > 0) { i--; render(); }
  }

  function openClip(catId, nomId) {
    const cat = cats.find((c) => c.id === catId);
    const n = cat && cat.nominowani.find((x) => x.id === nomId);
    if (!n) return;
    played.add(catId + "/" + nomId);
    $("#ov-frame").innerHTML = ZP.player(n.wideo);
    $("#ov-title").textContent = n.autor ? `${n.tytul}, ${n.autor}` : n.tytul;
    $("#overlay").classList.add("open");
    $("#overlay").setAttribute("aria-hidden", "false");
  }
  function closeClip() {
    $("#ov-frame").innerHTML = "";
    $("#overlay").classList.remove("open");
    $("#overlay").setAttribute("aria-hidden", "true");
    $$(".arc-card, .tile").forEach((b) => b.classList.toggle("played", played.has(b.dataset.cat + "/" + b.dataset.nom)));
  }

  document.addEventListener("click", (e) => {
    const c = e.target.closest(".arc-card, .tile, .playable");
    if (c) return openClip(c.dataset.cat, c.dataset.nom);
    if (e.target.id === "overlay") closeClip();
  });
  $("#c-next").onclick = next;
  $("#c-prev").onclick = prev;
  $("#c-fs").onclick = fullscreen;
  $("#c-counts").onclick = toggleCounts;
  $("#c-sound").onclick = toggleSound;
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && overlayOpen()) return closeClip();
    if (overlayOpen()) return;
    if (["ArrowRight", " ", "PageDown", "Enter"].includes(e.key)) { e.preventDefault(); next(); }
    else if (["ArrowLeft", "PageUp"].includes(e.key)) { e.preventDefault(); prev(); }
    else if (e.key.toLowerCase() === "f") fullscreen();
    else if (e.key.toLowerCase() === "l") toggleCounts();
    else if (e.key.toLowerCase() === "m") toggleSound();
  });
  function toggleCounts() { showCounts = !showCounts; if (!busy && steps[i].t !== "trophy") render(); else $("#c-counts").classList.toggle("on", showCounts); }
  function toggleSound() {
    FX.sound.muted = !FX.sound.muted;
    try { localStorage.setItem("zp-mute", FX.sound.muted ? "1" : "0"); } catch {}
    $("#c-sound").classList.toggle("off", FX.sound.muted);
    if (!FX.sound.muted) FX.sound.chime();
  }
  function fullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => {});
  }

  init();
})();
