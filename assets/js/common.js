// Wspólne funkcje dla strony głosowania i trybu gali. Nie musisz tu nic zmieniać.
window.ZP = (() => {
  const C = window.GALA;

  // klipy wpisane raz w C.klipy, kategorie wskazują je po id (albo "wszystkie")
  (function normalize() {
    const byId = {};
    for (const k of C.klipy || []) byId[k.id] = k;
    for (const cat of C.kategorie) {
      let list = cat.nominowani;
      cat.final = list === "zwyciezcy";
      if (cat.final) { cat.nominowani = []; continue; } // uzupełniane po zamknięciu kategorii
      cat.open = list === "wszystkie" || list === "*";
      if (cat.open) list = (C.klipy || []).slice();
      cat.nominowani = (list || []).map((x) => {
        if (typeof x !== "string") return x;
        if (!byId[x]) console.warn(`config.js: kategoria "${cat.id}" wskazuje klip "${x}", którego nie ma na liście klipy`);
        return byId[x];
      }).filter(Boolean);
    }
  })();
  const DEMO = !(C.supabase && C.supabase.url && C.supabase.anonKey);
  const DEMO_KEY = "zp-demo-votes";

  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const hash = (s) => {
    let h = 2166136261;
    for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };

  // polska odmiana: 1 osoba, 2 osoby, 5 osób
  const pl = (n, one, few, many) =>
    n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many;

  const fmtDate = (d) =>
    new Date(d).toLocaleString("pl-PL", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

  // ---------- wideo ----------
  function parse(url) {
    if (!url) return { type: "none" };
    const yt = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/))([\w-]{11})/);
    if (yt) return { type: "yt", id: yt[1] };
    const st = url.match(/streamable\.com\/(?:e\/)?([a-z0-9]+)/i);
    if (st) return { type: "streamable", id: st[1] };
    if (/\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(url)) return { type: "file", url };
    return { type: "link", url };
  }

  // odtwarzacz na stronie głosowania (YouTube ładuje się dopiero po kliknięciu – szybsza strona)
  function media(url) {
    const v = parse(url);
    switch (v.type) {
      case "yt":
        return `<button class="yt" data-yt="${v.id}" style="background-image:url('https://i.ytimg.com/vi/${v.id}/hqdefault.jpg')" aria-label="Odtwórz klip"><span class="play">▶</span></button>`;
      case "streamable":
        return `<iframe src="https://streamable.com/e/${v.id}" allow="fullscreen" allowfullscreen loading="lazy"></iframe>`;
      case "file":
        return `<video src="${esc(v.url)}#t=0.1" controls preload="metadata" playsinline></video>`;
      case "link":
        return `<a class="placeholder ext" href="${esc(v.url)}" target="_blank" rel="noopener">Otwórz klip ↗</a>`;
      default:
        return `<div class="placeholder">Tu będzie klip</div>`;
    }
  }

  // miniatura (tryb gali)
  function thumb(url) {
    const v = parse(url);
    if (v.type === "yt") return `<img src="https://i.ytimg.com/vi/${v.id}/mqdefault.jpg" alt="" loading="lazy">`;
    if (v.type === "file") return `<video data-src="${esc(v.url)}#t=0.5" muted preload="none" playsinline></video>`;
    return `<div class="placeholder"></div>`;
  }

  // duży odtwarzacz z autoodtwarzaniem (tryb gali)
  function player(url) {
    const v = parse(url);
    switch (v.type) {
      case "yt":
        return `<iframe src="https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&rel=0" allow="autoplay; fullscreen; encrypted-media" allowfullscreen></iframe>`;
      case "streamable":
        return `<iframe src="https://streamable.com/e/${v.id}?autoplay=1" allow="autoplay; fullscreen" allowfullscreen></iframe>`;
      case "file":
        return `<video src="${esc(v.url)}" controls autoplay playsinline></video>`;
      case "link":
        return `<a class="placeholder ext" href="${esc(v.url)}" target="_blank" rel="noopener">Otwórz klip w nowej karcie ↗</a>`;
      default:
        return `<div class="placeholder">Brak klipu — dodaj link w config.js</div>`;
    }
  }

  // ---------- Supabase / użytkownik ----------
  function client() {
    if (DEMO || !window.supabase) return null;
    return window.supabase.createClient(C.supabase.url, C.supabase.anonKey);
  }

  function userFrom(session) {
    if (!session) return null;
    const m = session.user.user_metadata || {};
    return {
      id: session.user.id,
      name: (m.custom_claims && m.custom_claims.global_name) || m.full_name || m.name || "Ty",
      avatar: m.avatar_url || null,
      discordId: m.provider_id || m.sub || ""
    };
  }

  function loginDiscord(sb, redirect) {
    return sb.auth.signInWithOAuth({
      provider: "discord",
      options: { redirectTo: redirect || location.origin + location.pathname }
    });
  }

  // ---------- wyniki ----------
  function groupResults(rows) {
    const r = {};
    for (const row of rows || []) (r[row.category] ??= {})[row.nominee] = Number(row.votes);
    return r;
  }

  function demoVotes() {
    try { return JSON.parse(localStorage.getItem(DEMO_KEY)) || {}; } catch { return {}; }
  }
  function saveDemoVotes(v) {
    try { localStorage.setItem(DEMO_KEY, JSON.stringify(v)); } catch {}
  }
  // udawane wyniki do testów (zawsze te same dla danej konfiguracji)
  function demoResults() {
    const mine = demoVotes();
    const r = {};
    for (const cat of C.kategorie) {
      if (cat.final) continue;
      r[cat.id] = {};
      let best = null;
      for (const n of cat.nominowani) {
        const h = hash(cat.id + n.id) % 1000;
        r[cat.id][n.id] = Math.floor(h / (cat.nominowani.length > 10 ? 90 : 110)) + (cat.nominowani.length > 10 ? 0 : 1) + (mine[cat.id] === n.id ? 1 : 0);
        if (!best || h > best.h) best = { id: n.id, h };
      }
      if (best) r[cat.id][best.id] += 3; // w demo każda kategoria ma jednego wyraźnego zwycięzcę

    }
    const main = C.kategorie.find((c) => c.final);
    if (main) {
      r[main.id] = {};
      for (const id of computeFinalists(r)) r[main.id][id] = Math.floor((hash(main.id + id) % 1000) / 60) + 1 + (mine[main.id] === id ? 1 : 0);
    }
    return r;
  }

  // zwycięzca/zwycięzcy kategorii (obsługuje remis)
  function standings(cat, res) {
    const counts = cat.nominowani
      .map((n) => ({ n, v: (res && res[n.id]) || 0 }))
      .sort((a, b) => b.v - a.v);
    const total = counts.reduce((s, c) => s + c.v, 0);
    const top = counts.length ? counts[0].v : 0;
    return { counts, total, top, winners: top > 0 ? counts.filter((c) => c.v === top) : [] };
  }

  // złota piłka w SVG
  function ballSVG() {
    const pent = (cx, cy, r, rot = -90) =>
      Array.from({ length: 5 }, (_, i) => {
        const a = ((rot + i * 72) * Math.PI) / 180;
        return `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`;
      }).join(" ");
    let out = `<polygon points="${pent(50, 50, 15)}"/>`;
    for (let i = 0; i < 5; i++) {
      const a = ((-90 + i * 72) * Math.PI) / 180;
      const x1 = 50 + 15 * Math.cos(a), y1 = 50 + 15 * Math.sin(a);
      const x2 = 50 + 33 * Math.cos(a), y2 = 50 + 33 * Math.sin(a);
      out += `<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}"/>`;
      out += `<polygon points="${pent(50 + 46 * Math.cos(a), 50 + 46 * Math.sin(a), 11, -90 + i * 72 + 36)}"/>`;
    }
    return `<svg viewBox="0 0 100 100" aria-hidden="true"><defs><clipPath id="bc"><circle cx="50" cy="50" r="50"/></clipPath></defs><g clip-path="url(#bc)" fill="rgba(60,40,5,.32)" stroke="rgba(60,40,5,.32)" stroke-width="1.6" stroke-linejoin="round">${out}</g></svg>`;
  }

  // finaliści nagrody głównej = zwycięzcy pozostałych kategorii (przy remisie wszyscy remisujący)
  function computeFinalists(res) {
    const ids = new Set();
    for (const cat of C.kategorie) {
      if (cat.final || !res || !res[cat.id]) continue;
      const counts = Object.entries(res[cat.id]).filter(([, v]) => v > 0);
      if (!counts.length) continue;
      const mx = Math.max(...counts.map(([, v]) => v));
      counts.filter(([, v]) => v === mx).forEach(([id]) => ids.add(id));
    }
    return [...ids];
  }
  function setFinalists(ids) {
    const main = C.kategorie.find((c) => c.final);
    if (!main) return [];
    const byId = {};
    for (const k of C.klipy || []) byId[k.id] = k;
    main.nominowani = ids.map((id) => byId[id]).filter(Boolean).sort((a, b) => hash(main.id + a.id) - hash(main.id + b.id));
    return main.nominowani;
  }

  // plik .ics z galą (dodanie do kalendarza)
  function downloadICS() {
    const start = new Date(C.gala), end = new Date(start.getTime() + 2 * 36e5);
    const f = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ZlotaPilka//PL", "BEGIN:VEVENT",
      `UID:gala-${C.edycja}-${hash(C.nazwa + C.kanal)}@zlota-pilka`, `DTSTAMP:${f(new Date())}`,
      `DTSTART:${f(start)}`, `DTEND:${f(end)}`, `SUMMARY:Gala – ${C.nazwa} ${C.edycja}`,
      `DESCRIPTION:Gala klipów roku z ${C.kanal}. Wejdź na kanał głosowy na Discordzie.`,
      `LOCATION:Discord – ${C.kanal}`, "BEGIN:VALARM", "TRIGGER:-PT30M", "ACTION:DISPLAY", "DESCRIPTION:Za 30 min gala!", "END:VALARM",
      "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    a.download = "gala-zlota-pilka.ics";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // montuje trofeum 3D, a gdy WebGL nie działa – prostą złotą kulę z CSS
  function mountTrophy(el, opts) {
    let t = null;
    try { t = window.ZPTrophy && window.ZPTrophy.mountTrophy(el, opts); } catch (e) { t = null; }
    if (!t) { el.classList.add("trophy-fallback"); el.innerHTML = '<div class="tf-ball"></div><div class="tf-base"></div>'; }
    return t;
  }

  // miniatury z plików mp4 ładują się dopiero, gdy są na ekranie
  const lazyIO = "IntersectionObserver" in window ? new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    const v = e.target; v.preload = "metadata"; v.src = v.dataset.src; v.removeAttribute("data-src"); lazyIO.unobserve(v);
  }), { rootMargin: "300px" }) : null;
  function lazy(root = document) { root.querySelectorAll("video[data-src]").forEach((v) => (lazyIO ? lazyIO.observe(v) : (v.src = v.dataset.src))); }

  // posortowane kategorie: nagroda główna na końcu (gala)
  const galaOrder = () => [...C.kategorie].sort((a, b) => (a.glowna ? 1 : 0) - (b.glowna ? 1 : 0));

  return { C, DEMO, esc, hash, pl, fmtDate, parse, media, thumb, player, client, userFrom, loginDiscord,
           groupResults, demoVotes, saveDemoVotes, demoResults, standings, ballSVG, galaOrder, downloadICS, mountTrophy, lazy, computeFinalists, setFinalists };
})();
