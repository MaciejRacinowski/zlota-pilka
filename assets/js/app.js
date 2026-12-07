// Strona głosowania. Nie musisz tu nic zmieniać – wszystko ustawiasz w config.js.
(() => {
  const { C, DEMO, esc, pl } = ZP;
  const LIMIT = 12; // tyle klipów widać od razu w dużej kategorii
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const cats = ZP.galaOrder(); // nagroda główna zawsze na końcu
  const galaDate = new Date(C.gala);
  const nomById = {};
  for (const cat of cats) for (const n of cat.nominowani) nomById[cat.id + "/" + n.id] = n;
  // kategorie „otwarte” (wszystkie klipy) obsługuje jedna wspólna galeria
  const openCats = (C.klipy || []).length ? cats.filter((c) => c.open) : [];
  const ALL = { id: "__all", nazwa: "Wszystkie klipy", nominowani: C.klipy || [] };
  for (const n of ALL.nominowani) nomById["__all/" + n.id] = n;

  const mainCat = cats.find((c) => c.final) || null;   // finał: zwycięzcy pozostałych kategorii
  const subCats = cats.filter((c) => c !== mainCat);
  const state = { user: null, member: false, votes: {}, votingEnds: new Date(C.glosowanieDo), finalEnds: new Date(C.finalDo || C.glosowanieDo), resultsPublic: false, results: null, turnout: null };
  let sb = null, trophy = null;
  // etap: 1 = kategorie, 2 = finał, 3 = po głosowaniu
  const phase = () => Date.now() <= state.votingEnds.getTime() ? 1 : mainCat && Date.now() <= state.finalEnds.getTime() ? 2 : 3;
  const catClosed = (id) => (mainCat && id === mainCat.id ? phase() !== 2 : phase() !== 1);
  const closed = () => phase() === 3;
  const phaseCats = () => (phase() === 2 && mainCat ? [mainCat] : mainCat ? subCats : cats);
  const done = () => phaseCats().filter((c) => state.votes[c.id]).length;
  function useFinalists(ids) {
    ZP.setFinalists(ids);
    if (mainCat) for (const n of mainCat.nominowani) nomById[mainCat.id + "/" + n.id] = n;
  }
  const day = (d) => d.toLocaleDateString("pl-PL", { day: "numeric", month: "long" });
  const time = (d) => d.toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" });

  // =========================================================
  async function init() {
    document.title = `${C.nazwa} ${C.edycja} – głosowanie`;
    renderStatic();
    trophy = ZP.mountTrophy($("#trophy"), { pedestal: false, interactive: true });
    setTimeout(() => { if (trophy) trophy.lightOn(); document.body.classList.add("on"); }, 500);

    if (DEMO) {
      state.user = { name: "Tryb demo", avatar: null, discordId: "" };
      state.member = true;
      state.votes = ZP.demoVotes();
      const q = new URLSearchParams(location.search);
      state.resultsPublic = q.has("wyniki");
      if (q.has("final")) { state.votingEnds = new Date(Date.now() - 36e5); state.finalEnds = new Date(Date.now() + 5 * 864e5); }
      if (state.resultsPublic || phase() > 1) useFinalists(ZP.computeFinalists(ZP.demoResults()));
      if (state.resultsPublic) state.results = ZP.demoResults();
    } else {
      sb = ZP.client();
      if (!sb) return note("Brak połączenia z bazą", "Odśwież stronę. Jeśli to nie pomoże, sprawdź adres i klucz w config.js.");
      const { data } = await sb.auth.getSession();
      state.user = ZP.userFrom(data.session);
      if (location.hash.includes("access_token")) history.replaceState(null, "", location.pathname + location.search);
      await loadPublic();
      if (state.user) await loadMine();
      if (mainCat && phase() > 1) {
        const f = await sb.rpc("get_finalists");
        if (!f.error) useFinalists((f.data || []).map((r) => r.nominee));
      }
      if (state.resultsPublic) await loadResults();
    }
    renderAll();
  }

  async function loadPublic() {
    const { data, error } = await sb.rpc("get_public_info");
    if (error || !data) return console.warn("get_public_info", error);
    state.votingEnds = new Date(data.voting_ends);
    if (data.final_ends) state.finalEnds = new Date(data.final_ends);
    state.resultsPublic = !!data.results_public;
    state.turnout = data.turnout;
  }
  async function loadMine() {
    const [m, v] = await Promise.all([
      sb.from("members").select("user_id").eq("user_id", state.user.id).maybeSingle(),
      sb.from("votes").select("category, nominee").eq("user_id", state.user.id)
    ]);
    state.member = !!m.data;
    state.votes = {};
    for (const row of v.data || []) state.votes[row.category] = row.nominee;
  }
  async function loadResults() {
    const { data, error } = await sb.rpc("get_results");
    if (!error) state.results = ZP.groupResults(data);
  }

  // =========================================================
  //  SCENA
  // =========================================================
  function renderStatic() {
    $("#brand-year").textContent = C.edycja;
    const t = $("#title");
    t.textContent = C.nazwa;
    t.dataset.text = C.nazwa;
    t.setAttribute("aria-label", `${C.nazwa} ${C.edycja}`);
    $("#when-date").textContent = `Gala ${day(galaDate)}, ${time(galaDate)}`;
    $("#gala-date").textContent = `${day(galaDate)}, ${time(galaDate)}`;
    $("#gala-where").textContent = `Kanał głosowy na Discordzie. Prowadzący otwiera koperty po kolei, a ${C.nazwa} wręczamy na samym końcu.`;
    $("#foot-text").textContent = `${C.nazwa} ${C.edycja}, ${C.kanal}`;
    $("#ics-btn").onclick = ZP.downloadICS;
    $("#invite-ics").onclick = ZP.downloadICS;
    tickLeft();
    setInterval(tickLeft, 30000);

    const hero = $("#hero");
    new IntersectionObserver(([e]) => {
      $("#top").classList.toggle("solid", !e.isIntersecting);
      $("#rail").classList.toggle("show", !e.isIntersecting);
    }, { rootMargin: "-64px 0px 0px 0px" }).observe(hero);

    // przewijanie: trofeum lekko odjeżdża w górę i gaśnie
    const tr = $("#trophy");
    addEventListener("scroll", () => {
      const k = Math.min(1, scrollY / innerHeight);
      tr.style.transform = `translateX(-50%) translateY(${-k * 18}vh) scale(${1 - k * 0.12})`;
      tr.style.opacity = String(1 - k * 0.9);
    }, { passive: true });

    $("#trophy").addEventListener("click", () => { if (trophy) trophy.spin(3); });
  }

  function tickLeft() {
    const d = galaDate - Date.now();
    const el = $("#when-left");
    if (d <= 0) { el.textContent = "Trwa albo już się odbyła"; return; }
    const days = Math.floor(d / 864e5), hours = Math.floor((d / 36e5) % 24), mins = Math.floor((d / 6e4) % 60);
    el.textContent = days > 0
      ? `Za ${days} ${pl(days, "dzień", "dni", "dni")} i ${hours} ${pl(hours, "godzinę", "godziny", "godzin")}`
      : `Za ${hours} ${pl(hours, "godzinę", "godziny", "godzin")} i ${mins} min`;
  }

  // =========================================================
  //  RENDER
  // =========================================================
  function renderAll() {
    renderUser();
    renderHero();
    renderStatus();
    renderLead();
    renderPanels();
    renderCats();
    renderRail();
    updateUI();
    $("#count").hidden = !(state.member && !state.resultsPublic);
  }

  function renderUser() {
    const el = $("#userbar");
    if (DEMO) {
      el.innerHTML = `<div class="user"><span class="ph">D</span><span class="name">Tryb demo</span></div>`;
    } else if (state.user) {
      const av = state.user.avatar ? `<img src="${esc(state.user.avatar)}" alt="">` : `<span class="ph">${esc(state.user.name.charAt(0).toUpperCase())}</span>`;
      el.innerHTML = `<div class="user">${av}<span class="name">${esc(state.user.name)}</span><button class="out" id="logout">Wyloguj</button></div>`;
      $("#logout").onclick = async () => { await sb.auth.signOut(); location.reload(); };
    } else {
      el.innerHTML = `<button class="btn btn-line btn-sm" id="login">Zaloguj przez Discord</button>`;
      $("#login").onclick = login;
    }
  }

  function renderHero() {
    let lead, cta;
    if (state.resultsPublic) {
      lead = "Gala za nami. Zobacz, kto wygrał w każdej kategorii i ile było głosów.";
      cta = `<a class="btn btn-gold" href="#nominacje">Zobacz zwycięzców</a>`;
    } else if (closed()) {
      lead = "Głosowanie jest zamknięte. Wyniki poznamy na gali.";
      cta = `<a class="btn btn-line" href="#nominacje">Przejrzyj finalistów</a>`;
    } else if (phase() === 2) {
      lead = "Głosowanie w kategoriach zamknięte. Teraz finał o nagrodę główną: walczą w nim klipy, które wygrały swoje kategorie.";
      cta = !DEMO && !state.user
        ? `<button class="btn btn-gold" id="login3">Zaloguj się i głosuj w finale</button>`
        : `<a class="btn btn-gold" href="#nominacje">Głosuj w finale</a>`;
    } else {
      lead = C.opis || "Obejrzyj nominacje i oddaj po jednym głosie w każdej kategorii.";
      cta = !DEMO && !state.user
        ? `<button class="btn btn-gold" id="login3">Zaloguj się i głosuj</button><a class="btn btn-line" href="#nominacje">Najpierw obejrzę</a>`
        : `<a class="btn btn-gold" href="#nominacje">Przejdź do głosowania</a>`;
    }
    $("#lead").textContent = lead;
    $("#cta").innerHTML = cta;
    const l3 = $("#login3"); if (l3) l3.onclick = login;
  }

  function renderStatus() {
    const t = state.turnout;
    const who = t != null ? `, głosowało już ${t} ${pl(t, "osoba", "osoby", "osób")}` : "";
    const el = $("#status");
    if (state.resultsPublic) el.innerHTML = `<span class="dot off"></span>Wyniki są już jawne`;
    else if (closed()) el.innerHTML = `<span class="dot off"></span>Głosowanie zamknięte${esc(who)}`;
    else if (phase() === 2) el.innerHTML = `<span class="dot"></span><span>Finał do <b>${esc(ZP.fmtDate(state.finalEnds))}</b>${esc(who)}</span>`;
    else el.innerHTML = `<span class="dot"></span><span>Kategorie do <b>${esc(ZP.fmtDate(state.votingEnds))}</b>${mainCat ? `, finał do <b>${esc(ZP.fmtDate(state.finalEnds))}</b>` : ""}${esc(who)}</span>`;
  }

  function renderLead() {
    const clips = (C.klipy || []).length || cats.reduce((a, c) => a + c.nominowani.length, 0);
    const n = subCats.length;
    const base = `${n} ${pl(n, "kategoria", "kategorie", "kategorii")} i ${clips} ${pl(clips, "klip", "klipy", "klipów")}.`;
    let t;
    if (state.resultsPublic) t = `${base} Zwycięzca każdej kategorii stoi w świetle reflektora.`;
    else if (phase() === 1) t = `${base} W każdej kategorii masz jeden głos i możesz go zmienić do ${ZP.fmtDate(state.votingEnds)}.${mainCat ? " Zwycięzcy kategorii przechodzą do finału o nagrodę główną." : ""} Nikt nie widzi, na kogo głosujesz.`;
    else if (phase() === 2) t = `Głosowanie w kategoriach zamknięte. W finale walczą klipy, które wygrały swoje kategorie. Masz jeden głos i możesz go zmienić do ${ZP.fmtDate(state.finalEnds)}.`;
    else t = "Głosowanie zakończone. Wyniki poznamy na gali.";
    $("#noms-lead").textContent = t;
  }

  function note(title, text, extra = "", id = "") {
    $("#panels").innerHTML = `<div class="note" ${id ? `id="${id}"` : ""}><div><h3>${esc(title)}</h3><p>${text}</p></div>${extra}</div>`;
  }
  function renderPanels() {
    $("#panels").innerHTML = "";
    if (DEMO) {
      note("Tryb demo", `Głosy zapisują się tylko w tej przeglądarce. Żeby działało naprawdę, uzupełnij <code>supabase</code> w config.js (instrukcja w README). ${state.resultsPublic ? `<a href="${location.pathname}">Wróć do głosowania</a>` : `<a href="?wyniki=1">Podgląd wyników</a>`}`);
    } else if (!state.user && !state.resultsPublic) {
      note("Zaloguj się, żeby głosować", "Logowanie przez Discord pilnuje, żeby każdy miał jeden głos w kategorii.", `<button class="btn btn-discord" id="login2">Zaloguj przez Discord</button>`);
      $("#login2").onclick = login;
    } else if (state.user && !state.member && !state.resultsPublic) {
      note("Wpisz kod z kanału", `Kod jest przypięty na ${esc(C.kanal)}. Wpisujesz go tylko raz.`, `<form id="code-form"><input name="code" maxlength="64" placeholder="Kod" required autocomplete="off" aria-label="Kod dostępu"><button class="btn btn-gold">Wejdź</button></form>`, "code-note");
      $("#code-form").onsubmit = joinWithCode;
    }
  }

  function renderCats() {
    let sections, gal = "", teaser = "";
    if (state.results) sections = cats;
    else if (phase() === 1 || !mainCat) {
      sections = subCats.filter((c) => !openCats.includes(c));
      gal = openCats.length ? gallery() : "";
      teaser = mainCat ? finalTeaser() : "";
    } else sections = [mainCat];
    $("#cats").innerHTML = gal + sections.map((cat) => {
      const res = state.results ? ZP.standings(cat, state.results[cat.id]) : null;
      const list = res ? res.counts.map((c) => c.n) : cat.nominowani;
      const big = list.length > LIMIT;
      return `<section class="cat ${cat.glowna ? "main" : ""} ${big ? "big" : ""}" id="k-${esc(cat.id)}" data-cat="${esc(cat.id)}">
        <header class="cat-head">
          <div>${cat.glowna ? `<p class="main-mark">${cat.final ? "Finał" : "Nagroda główna"}</p>` : ""}<h3>${esc(cat.nazwa)}</h3>${cat.opis ? `<p>${esc(cat.opis)}</p>` : ""}</div>
          ${res ? "" : `<p class="cat-state" data-state="${esc(cat.id)}"></p>`}
        </header>
        ${big ? `<div class="cat-tools"><input type="search" class="search" data-search="${esc(cat.id)}" placeholder="Szukaj po tytule albo autorze" aria-label="Szukaj klipu w kategorii ${esc(cat.nazwa)}"><span class="cat-count">${list.length} ${pl(list.length, "klip", "klipy", "klipów")}</span></div>` : ""}
        <div class="grid ${big ? "dense" : ""}">${list.map((n, idx) => nomHTML(cat, n, res, idx >= LIMIT)).join("")}</div>
        ${!list.length ? `<p class="no-match">${cat.final ? "W żadnej kategorii nie ma jeszcze głosów, więc finał jest pusty." : "Brak klipów w tej kategorii."}</p>` : ""}
        ${big ? `<p class="no-match" hidden></p><button class="btn btn-line show-all" data-more="${esc(cat.id)}">${res ? "Pokaż pełne wyniki" : `Pokaż wszystkie ${list.length}`}</button>` : ""}
      </section>`;
    }).join("") + teaser;
    $$(".frame").forEach((f) => FX.holo(f, { tilt: 0 }));
    ZP.lazy($("#cats"));
    if (state.results) {
      const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.style.width = e.target.dataset.w + "%"; io.unobserve(e.target); } }), { threshold: 0.6 });
      $$(".meter i").forEach((i) => io.observe(i));
    }
  }

  function finalTeaser() {
    return `<section class="cat main teaser" id="k-${esc(mainCat.id)}" data-cat="${esc(mainCat.id)}">
      <header class="cat-head"><div><p class="main-mark">Finał</p><h3>${esc(mainCat.nazwa)}</h3>
        <p>Do finału przechodzą klipy, które wygrają swoje kategorie. Głosowanie w finale potrwa od ${esc(ZP.fmtDate(state.votingEnds))} do ${esc(ZP.fmtDate(state.finalEnds))}.</p></div></header>
    </section>`;
  }

  function gallery() {
    const list = ALL.nominowani, big = list.length > LIMIT;
    const slots = openCats.map((c) => `<button class="slot" data-slot="${esc(c.id)}"><span class="slot-cat">${esc(c.nazwa)}</span><span class="slot-pick"></span></button>`).join("");
    return `<section class="cat gallery big" id="galeria" data-cat="__all">
      <header class="cat-head"><div><h3>Klipy roku</h3>
        <p>Otwórz klip i zaznacz, w której kategorii na niego głosujesz. W każdej kategorii masz jeden głos, a ten sam klip możesz wybrać w kilku kategoriach. Na gali w każdej kategorii walczy pięć klipów z największą liczbą głosów.</p></div></header>
      <div class="ballot-slots">${slots}</div>
      <div class="cat-tools"><input type="search" class="search" data-search="__all" placeholder="Szukaj po tytule albo autorze" aria-label="Szukaj klipu"><span class="cat-count">${list.length} ${pl(list.length, "klip", "klipy", "klipów")}</span></div>
      <div class="grid dense">${list.map((n, i) => nomHTML(ALL, n, null, i >= LIMIT)).join("")}</div>
      ${big ? `<p class="no-match" hidden></p><button class="btn btn-line show-all" data-more="__all">Pokaż wszystkie ${list.length}</button>` : `<p class="no-match" hidden></p>`}
    </section>`;
  }

  function nomHTML(cat, n, res, more) {
    let extra, cls = more ? "more" : "", mark = "";
    if (cat.id === "__all") {
      extra = `<div class="tags" data-tags="${esc(n.id)}"></div><button class="btn btn-line pick-btn open-clip" data-cat="__all" data-nom="${esc(n.id)}">Obejrzyj i zagłosuj</button>`;
    } else if (res) {
      const c = res.counts.find((x) => x.n === n);
      const pct = res.total ? Math.round((c.v / res.total) * 100) : 0;
      if (res.winners.includes(c)) { cls += " winner"; mark = `<span class="winner-mark">${res.winners.length > 1 ? "Ex aequo" : "Zwycięzca"}</span>`; }
      extra = `<div class="result"><div class="row"><span>${c.v} ${pl(c.v, "głos", "głosy", "głosów")}</span><b>${pct}%</b></div><div class="meter"><i data-w="${res.top ? (c.v / res.top) * 100 : 0}"></i></div></div>`;
    } else {
      extra = `<button class="btn vote" data-cat="${esc(cat.id)}" data-nom="${esc(n.id)}">Głosuję</button>`;
    }
    const q = `${n.tytul} ${n.autor || ""}`.toLowerCase();
    return `<article class="nom ${cls}" data-key="${esc(cat.id)}/${esc(n.id)}" data-q="${esc(q)}">
      <button class="frame open-clip" data-cat="${esc(cat.id)}" data-nom="${esc(n.id)}" aria-label="Obejrzyj: ${esc(n.tytul)}">
        <span class="media">${ZP.thumb(n.wideo)}<span class="play" aria-hidden="true">▶</span></span>
      </button>
      <div class="nom-info">${mark}<h4>${esc(n.tytul)}</h4>${n.autor ? `<span>${esc(n.autor)}</span>` : ""}</div>
      ${extra}
    </article>`;
  }

  // wyszukiwanie i „pokaż wszystkie” w dużych kategoriach
  function filterCat(catId, query) {
    const sec = $(`.cat[data-cat="${CSS.escape(catId)}"]`);
    const q = query.trim().toLowerCase();
    sec.classList.toggle("searching", !!q);
    let shown = 0;
    $$(".nom", sec).forEach((el) => { const hit = !q || el.dataset.q.includes(q); el.classList.toggle("hide", !hit); if (hit) shown++; });
    const nm = $(".no-match", sec);
    nm.hidden = !(q && !shown);
    nm.textContent = `Żaden klip nie pasuje do „${query.trim()}”.`;
  }

  function renderRail() {
    const rail = $("#rail");
    const list = state.results || phase() === 1 || !mainCat ? cats : [mainCat];
    rail.innerHTML = list.map((c) => `<a href="${!state.results && openCats.includes(c) ? "#galeria" : `#k-${esc(c.id)}`}" data-rail="${esc(c.id)}"><i></i><span>${esc(c.nazwa)}</span></a>`).join("");
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) $$("[data-rail]", rail).forEach((a) => a.classList.toggle("active", a.dataset.rail === e.target.dataset.cat));
    }), { rootMargin: "-45% 0px -50% 0px" });
    $$(".cat").forEach((s) => io.observe(s));
  }

  function isOwn(n) { return !!(n && n.autorDiscordId && state.user && state.user.discordId && String(n.autorDiscordId) === String(state.user.discordId)); }

  function updateUI() {
    // przyciski kategorii w odtwarzaczu (galeria)
    $$(".chip-vote").forEach((b) => {
      const { cat, nom } = b.dataset;
      const mine = state.votes[cat] === nom;
      b.classList.toggle("mine", mine);
      b.classList.toggle("taken", !mine && !!state.votes[cat]);
      b.disabled = catClosed(cat) || isOwn(nomById["__all/" + nom]);
      b.title = mine ? "Twój głos w tej kategorii" : state.votes[cat] ? "Przenieś głos w tej kategorii na ten klip" : "Głosuj na ten klip w tej kategorii";
    });
    if (openCats.length) {
      $$("[data-tags]").forEach((t) => {
        const id = t.dataset.tags, mine = openCats.filter((c) => state.votes[c.id] === id);
        t.innerHTML = mine.map((c) => `<span class="tag">${esc(c.nazwa)}</span>`).join("");
        const card = t.closest(".nom"); if (card) card.classList.toggle("picked", mine.length > 0);
      });
      $$("[data-slot]").forEach((sl) => {
        const n = state.votes[sl.dataset.slot] && nomById["__all/" + state.votes[sl.dataset.slot]];
        sl.classList.toggle("filled", !!n);
        $(".slot-pick", sl).textContent = n ? n.tytul : catClosed(sl.dataset.slot) ? "Brak głosu" : "Jeszcze nie wybrano";
      });
    }
    $$(".vote:not(.chip-vote)").forEach((b) => {
      const { cat, nom } = b.dataset;
      const n = nomById[cat + "/" + nom];
      const mine = state.votes[cat] === nom;
      const card = b.closest(".nom"); if (card) card.classList.toggle("picked", mine);
      b.classList.toggle("mine", mine);
      b.disabled = false;
      if (mine) b.textContent = "Twój głos";
      else if (isOwn(n)) { b.textContent = "To twój klip"; b.disabled = true; }
      else if (catClosed(cat)) { b.textContent = "Głosowanie zamknięte"; b.disabled = true; }
      else b.textContent = state.votes[cat] ? "Przenieś głos tutaj" : b.id === "lb-vote" ? "Głosuję na ten klip" : "Głosuję";
    });
    $$(".cat").forEach((s) => s.classList.toggle("has-pick", !!state.votes[s.dataset.cat] && !state.results));
    $$("[data-state]").forEach((p) => {
      const n = state.votes[p.dataset.state] && nomById[p.dataset.state + "/" + state.votes[p.dataset.state]];
      p.innerHTML = n ? `Twój głos: <b>${esc(n.tytul)}</b>` : catClosed(p.dataset.state) ? "Głosowanie zamknięte" : "Jeszcze nie głosujesz w tej kategorii";
    });
    $$("[data-rail]").forEach((a) => a.classList.toggle("done", !!state.votes[a.dataset.rail]));
    $("#count").textContent = phase() === 2 ? (done() ? "Głos w finale oddany" : "Finał trwa") : `${done()} z ${phaseCats().length}`;
  }

  // =========================================================
  //  GŁOSOWANIE
  // =========================================================
  async function vote(catId, nomId, btn) {
    if (!state.user) return login();
    if (!state.member) {
      const p = $("#code-note");
      if (p) { p.scrollIntoView({ behavior: "smooth", block: "center" }); p.classList.remove("shake"); void p.offsetWidth; p.classList.add("shake"); $("input", p).focus(); }
      return toast("Najpierw wpisz kod z kanału");
    }
    if (catClosed(catId)) return toast(mainCat && catId === mainCat.id && phase() === 1 ? "Finał jeszcze się nie zaczął" : "Głosowanie w tej kategorii jest zamknięte");
    if (state.votes[catId] === nomId) return;
    const n = nomById[catId + "/" + nomId];
    if (isOwn(n)) return toast("Na swój klip nie można głosować");

    const before = done(), prev = state.votes[catId];
    state.votes[catId] = nomId;
    updateUI();
    const card = $(`.nom[data-key="${CSS.escape(catId + "/" + nomId)}"]`) || $(`.nom[data-key="${CSS.escape("__all/" + nomId)}"]`);
    if (card) { card.classList.remove("more"); card.classList.remove("just"); void card.offsetWidth; card.classList.add("just"); }
    const r = btn.getBoundingClientRect();
    FX.puff(r.left + r.width / 2, r.top, 26);
    FX.sound.chime();

    if (DEMO) ZP.saveDemoVotes(state.votes);
    else {
      const { error } = await sb.rpc("cast_vote", { p_category: catId, p_nominee: nomId });
      if (error) {
        if (prev) state.votes[catId] = prev; else delete state.votes[catId];
        updateUI();
        return toast(error.message);
      }
      if (before === 0 && state.turnout != null) { state.turnout++; renderStatus(); }
    }
    const cname = (cats.find((c) => c.id === catId) || {}).nazwa;
    toast(openCats.some((c) => c.id === catId) ? `${cname}: ${n.tytul}` : prev ? `Głos przeniesiony na: ${n.tytul}` : `Głos oddany na: ${n.tytul}`);
    if (phase() === 1 && before < phaseCats().length && done() === phaseCats().length) setTimeout(() => { FX.confetti({ count: 260 }); FX.sound.applause(4); openInvite(); }, 700);
  }

  function openInvite() {
    const name = state.user ? state.user.name : "Gość";
    const card = $("#invite-card");
    card.innerHTML = `
      <p class="inv-small">${esc(C.nazwa)} ${esc(C.edycja)}: zaproszenie na galę</p>
      <p class="inv-name">${esc(name)}</p>
      <p class="inv-text">Głos oddany we wszystkich ${phaseCats().length} kategoriach.${mainCat ? `<br>Finał ${esc(mainCat.nazwa)} rusza ${esc(ZP.fmtDate(state.votingEnds))}.` : ""}<br>Twoje miejsce na sali czeka.</p>
      <p class="inv-date">${esc(day(galaDate))}, ${esc(time(galaDate))}</p>
      <div class="inv-rule"></div>
      <p class="inv-foot">Kanał głosowy na Discordzie, ${esc(C.kanal)}</p>`;
    FX.holo(card, { tilt: 10 });
    $("#invite").classList.add("open");
    $("#invite").setAttribute("aria-hidden", "false");
    document.body.classList.add("lock");
    setTimeout(() => FX.sound.engrave(2), 700);
  }
  function closeInvite() { $("#invite").classList.remove("open"); $("#invite").setAttribute("aria-hidden", "true"); document.body.classList.remove("lock"); }

  async function joinWithCode(e) {
    e.preventDefault();
    const code = e.target.code.value.trim();
    const { data, error } = await sb.rpc("join_gala", { code });
    if (error) return toast(error.message);
    if (!data) { const p = $("#code-note"); p.classList.remove("shake"); void p.offsetWidth; p.classList.add("shake"); return toast("Ten kod nie pasuje. Sprawdź przypiętą wiadomość na kanale."); }
    state.member = true;
    renderPanels();
    $("#count").hidden = false;
    updateUI();
    toast("Kod przyjęty. Możesz głosować.");
  }
  function login() {
    if (DEMO) return toast("W trybie demo logowanie jest wyłączone. Uzupełnij config.js.");
    ZP.loginDiscord(sb);
  }

  // =========================================================
  document.addEventListener("click", (e) => {
    const vb = e.target.closest(".vote");
    if (vb) return vote(vb.dataset.cat, vb.dataset.nom, vb);
    const sl = e.target.closest("[data-slot]");
    if (sl) { const pick = state.votes[sl.dataset.slot]; if (pick) return openLB("__all", pick); const g = $("#galeria .grid"); if (g) g.scrollIntoView({ behavior: "smooth", block: "start" }); return toast("Otwórz dowolny klip i zaznacz tę kategorię"); }
    const oc = e.target.closest(".open-clip");
    if (oc) return openLB(oc.dataset.cat, oc.dataset.nom);
    const sm = e.target.closest("[data-more]");
    if (sm) { const sec = sm.closest(".cat"); sec.classList.add("expanded"); sm.remove(); return; }
    if (e.target.closest("#lb-x") || e.target.id === "lb") return closeLB();
    if (e.target.closest("#lb-prev")) return stepLB(-1);
    if (e.target.closest("#lb-next")) return stepLB(1);
    if (e.target.id === "invite" || e.target.closest("#invite-close")) closeInvite();
  });
  document.addEventListener("input", (e) => { if (e.target.dataset.search) filterCat(e.target.dataset.search, e.target.value); });
  document.addEventListener("keydown", (e) => {
    if (lb.open) {
      if (e.key === "Escape") return closeLB();
      if (e.key === "ArrowRight") return stepLB(1);
      if (e.key === "ArrowLeft") return stepLB(-1);
      return;
    }
    if (e.key === "Escape") closeInvite();
  });

  // przesuwanie palcem w odtwarzaczu (telefon)
  let tx0 = null;
  addEventListener("touchstart", (e) => { if (lb.open) tx0 = e.touches[0].clientX; }, { passive: true });
  addEventListener("touchend", (e) => {
    if (!lb.open || tx0 == null) return;
    const dx = e.changedTouches[0].clientX - tx0; tx0 = null;
    if (Math.abs(dx) > 60) stepLB(dx < 0 ? 1 : -1);
  }, { passive: true });

  // ---------- odtwarzacz w okienku ----------
  const lb = { open: false, cat: null, list: [], i: 0 };
  function openLB(catId, nomId) {
    const cat = catId === "__all" ? ALL : cats.find((c) => c.id === catId);
    const sec = $(`.cat[data-cat="${CSS.escape(catId)}"]`);
    // kolejność taka jak na stronie (po wyszukaniu – tylko pasujące)
    lb.list = $$(".nom", sec).filter((el) => !el.classList.contains("hide")).map((el) => el.dataset.key.split("/")[1]);
    if (!lb.list.includes(nomId)) lb.list = cat.nominowani.map((n) => n.id);
    lb.cat = cat; lb.i = lb.list.indexOf(nomId); lb.open = true;
    $("#lb").classList.add("open"); $("#lb").setAttribute("aria-hidden", "false");
    document.body.classList.add("lock");
    showLB();
  }
  function showLB() {
    const n = lb.cat.nominowani.find((x) => x.id === lb.list[lb.i]);
    $("#lb-frame").innerHTML = ZP.player(n.wideo);
    $("#lb-cat").textContent = lb.cat.nazwa;
    $("#lb-title").textContent = n.tytul;
    $("#lb-author").textContent = n.autor || "";
    $("#lb-pos").textContent = `${lb.i + 1} z ${lb.list.length}`;
    const v = $("#lb-vote");
    v.dataset.cat = lb.cat.id; v.dataset.nom = n.id;
    const gal = lb.cat.id === "__all";
    v.hidden = !!state.resultsPublic || gal;
    $("#lb-chips").innerHTML = gal ? `<span class="chips-label">Głosuję na ten klip w kategorii:</span>` + openCats.map((c) => `<button class="vote chip-vote" data-cat="${esc(c.id)}" data-nom="${esc(n.id)}">${esc(c.nazwa)}</button>`).join("") : "";
    if (gal) $("#lb-cat").textContent = "Klipy roku";
    if (state.results) {
      const st = ZP.standings(lb.cat, state.results[lb.cat.id]); const c = st.counts.find((x) => x.n === n);
      $("#lb-pos").textContent = `${c.v} ${pl(c.v, "głos", "głosy", "głosów")}`;
    }
    $("#lb-prev").disabled = lb.i === 0; $("#lb-next").disabled = lb.i === lb.list.length - 1;
    updateUI();
  }
  function stepLB(d) { const j = lb.i + d; if (j < 0 || j >= lb.list.length) return; lb.i = j; showLB(); }
  function closeLB() {
    lb.open = false; $("#lb-frame").innerHTML = "";
    $("#lb").classList.remove("open"); $("#lb").setAttribute("aria-hidden", "true");
    document.body.classList.remove("lock");
  }

  let toastT;
  function toast(msg) {
    const el = $("#toast");
    el.textContent = msg; el.classList.add("show");
    clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove("show"), 2800);
  }

  init();
})();
