// כלים שימושיים במסך העדכונים: זמני היום, פיקוד העורף, העיר שלי, צרכנות, היום לפני שנה,
// והתרעות בראש המסך (מצב חירום, פיקוד העורף, מזג אוויר קיצוני, שבת שלום).

(function () {
  const $ = (id) => document.getElementById(id);
  const Z = window.Zmanim;
  const fmt = (d) => (d ? d.toLocaleTimeString("he-IL", { timeZone: Z.TZ, hour: "2-digit", minute: "2-digit" }) : "--:--");

  let state = { emergency: null, oref: [] };
  let articles = [];
  let lastYear = [];

  // ---------- התרעות בראש המסך ----------
  function renderAlerts() {
    const box = $("alerts");
    if (!box) return;
    const out = [];
    const holy = Z.holyNow();
    if (holy) out.push(`<div class="alert-bar calm">${icon("zmanim", 20)}<span><b>${holy === "שבת" ? "שבת שלום!" : "חג שמח!"}</b> העדכונים יחזרו במוצאי ${holy === "שבת" ? "שבת" : "החג"}.</span></div>`);

    if (state.emergency) {
      out.push(`<button class="alert-bar red" data-open="oref">${icon("alert", 20)}<span><b>${esc(state.emergency.title)}</b>${state.emergency.text ? ` ${esc(state.emergency.text)}` : ""}</span><i>הנחיות</i></button>`);
    }
    const o = state.oref[0];
    if (o && Date.now() - Date.parse(o.date) < 30 * 60 * 1000) {
      out.push(`<button class="alert-bar red" data-open="oref">${icon("oref", 20)}<span><b>פיקוד העורף · ${esc(timeAgo(o.date))}</b> ${esc(o.text.slice(0, 160))}${o.text.length > 160 ? "…" : ""}</span><i>לפרטים</i></button>`);
    }
    const wx = articles.find((a) => a.category === "weather" && a.is_breaking && Date.now() - Date.parse(a.published_at) < 12 * 3600 * 1000);
    if (wx) out.push(`<button class="alert-bar blue" data-slug="${esc(wx.slug)}">${icon("weather", 20)}<span><b>התרעת מזג אוויר:</b> ${esc(wx.title)}</span><i>לפרטים</i></button>`);

    box.innerHTML = out.join("");
    box.querySelectorAll("[data-open=oref]").forEach((b) => (b.onclick = openOref));
    box.querySelectorAll("[data-slug]").forEach((b) => (b.onclick = () => window.nayesStatus.openList([wx])));
  }

  // ---------- שורת הכלים ----------
  function nextZman() {
    const city = getPrefs().city || "ירושלים";
    const t = Z.dayTimes(city, Z.israelYMD(new Date()));
    const list = [["הנץ", t.sunrise], ['סוף ק"ש', t.shmaGra], ["חצות", t.chatzos], ["שקיעה", t.sunset], ["צאה\"כ", t.tzeis]];
    const n = list.find(([, d]) => d && d > new Date());
    return n ? `${n[0]} ${fmt(n[1])}` : `הנץ מחר ${fmt(Z.dayTimes(city, Z.nextYMD(Z.israelYMD(new Date()))).sunrise)}`;
  }

  // שני ערוצים נעוצים בראש רשימת הערוצים (כמו צ'אט נעוץ): זמני היום ופיקוד העורף
  // שורת כלי נעוץ (זמני היום / שער הדולר / פיקוד העורף). מסך הבית מסדר את כל הנעוצים יחד.
  function toolRow(k) {
    const o = state.oref[0];
    const row = (key, ic, name, last, end) => `<button class="chan" data-tool="${key}">
      <div class="av plain" style="--s:52px"><span class="face ic" style="--ic:${CHANNEL_COLORS[ic]}">${icon(ic, 24, 1.7)}</span></div>
      <span class="mid"><b>${esc(name)}</b><span class="last">${esc(last)}</span></span>
      <span class="end"><span class="t">${esc(end)}</span><span class="pin-ic">${icon("pin", 16, 1.8)}</span></span></button>`;
    const city = getPrefs().city || "ירושלים";
    const usd = rates.find((r) => r.code === "USD"), eur = rates.find((r) => r.code === "EUR");
    const arrow = (c) => (c > 0 ? "▲" : c < 0 ? "▼" : "•");
    const rows = {
      zmanim: () => row("zmanim", "zmanim", `זמני היום · ${city}`, nextZman(), ""),
      rates: () => row("rates", "economy", "שער הדולר והמטבעות", usd ? `דולר ${usd.rate.toFixed(3)} ${arrow(usd.change)}${Math.abs(usd.change).toFixed(2)}%${eur ? ` · אירו ${eur.rate.toFixed(3)}` : ""}` : "השער היציג של בנק ישראל", usd ? clock(usd.updated) : ""),
      oref: () => row("oref", "oref", "פיקוד העורף", o ? o.text.replace(/\s+/g, " ").slice(0, 90) : "הנחיות וטלפונים לשעת חירום", o ? timeAgo(o.date) : ""),
    };
    return rows[k] ? rows[k]() : "";
  }
  function renderPinned() {
    if (window.nayesStatus) window.nayesStatus.rerender();
  }

  // "גלו עוד": כרטיסים בסגנון "ערוצים מומלצים" בסטטוס, עם כפתור בתחתית
  function renderTools() {
    renderPinned();
    const box = $("tools");
    if (!box) return;
    const city = getPrefs().city || "ירושלים";
    const card = (key, ic, name, sub, btn) => `<div class="disc">
      <span class="d-ic" style="--ic:${CHANNEL_COLORS[ic] || CHANNEL_COLORS.general}">${icon(ic, 34, 1.9)}</span>
      <b>${esc(name)}</b><small>${esc(sub)}</small>
      <button class="follow" data-tool="${key}">${esc(btn)}</button></div>`;
    const pinnedNow = getPrefs().pinned || [];
    const toolCards = [["zmanim", "zmanim", "זמני היום", "לפי העיר שלך"], ["forecast", "weather", "תחזית", "מזג אוויר ל-7 ימים"], ["rates", "economy", "שער הדולר", "מטבעות וקריפטו"], ["oref", "oref", "פיקוד העורף", "הנחיות וחירום"]]
      .filter(([k]) => !pinnedNow.includes(k)).map(([k, ic, n, sub]) => card(k, ic, n, sub, "פתיחה"));
    box.innerHTML = [
      ...toolCards,
      card("city", "city", city, "מבזקים מהעיר", "פתיחה"),
      card("consumer", "consumer", "צרכנות", "ריקולים ומחירים", "פתיחה"),
      lastYear.length ? card("memory", "memory", "היום לפני שנה", `${lastYear.length} מבזקים`, "צפייה") : "",
      card("share", "share", "שיתוף", "וואטסאפ, מייל ועוד", "שיתוף"),
    ].join("");
    box.querySelectorAll("[data-tool]").forEach((b) => (b.onclick = () => TOOLS[b.dataset.tool]()));
  }

  // ---------- שערי מטבע: שוק חי (כל דקה), יציג של בנק ישראל, זהב ונפט, ומטבעות דיגיטליים ----------
  let rates = [], commodities = [], crypto = [];
  async function loadRates() {
    try {
      const r = await fetch("/api/rates");
      if (!r.ok) return;
      const d = await r.json();
      rates = d.rates || []; commodities = d.commodities || []; crypto = d.crypto || [];
      renderPinned();
      const sh = $("tool-sheet");
      if (sh && sh.dataset.kind === "rates" && sh.classList.contains("open")) openRates(true);
    } catch {}
  }
  const fmtN = (n) => (n >= 1000 ? n.toLocaleString("he-IL", { maximumFractionDigits: 0 }) : n.toFixed(n < 1 ? 4 : n < 100 ? 3 : 2));
  const chg = (c) => `<small class="${c > 0 ? "up" : c < 0 ? "down" : ""}">${c > 0 ? "▲" : c < 0 ? "▼" : "•"} ${Math.abs(c || 0).toFixed(2)}%</small>`;
  // סמלים עגולים בסגנון סטטוס: עיגול צבעוני עם סימן המטבע
  const SYM = { USD: ["$", "#1f8f4e"], EUR: ["€", "#2b5fd9"], GBP: ["£", "#7b3fbf"], CHF: ["Fr", "#d6303a"], JPY: ["¥", "#c2185b"],
    CAD: ["C$", "#e2412f"], AUD: ["A$", "#0d7c8c"], CNY: ["元", "#c62828"], RUB: ["₽", "#3f51b5"], TRY: ["₺", "#d84315"],
    DKK: ["kr", "#b71c1c"], NOK: ["kr", "#1565c0"], SEK: ["kr", "#00838f"], ZAR: ["R", "#2e7d32"], JOD: ["JD", "#455a64"], EGP: ["E£", "#8d6e63"],
    BTC: ["₿", "#f7931a"], ETH: ["Ξ", "#627eea"], USDT: ["₮", "#26a17b"], BNB: ["B", "#d4a20b"], SOL: ["S", "#9945ff"], XRP: ["X", "#23292f"],
    USDC: ["$", "#2775ca"], DOGE: ["Ð", "#c2a633"], ADA: ["₳", "#0033ad"], TRX: ["T", "#ef0027"], LTC: ["Ł", "#345d9d"], AVAX: ["A", "#e84142"] };
  const METAL = { GOLD: ["Au", "linear-gradient(135deg,#f6d365,#c9932b)"], SILVER: ["Ag", "linear-gradient(135deg,#e6e9ee,#8e98a5)"], OIL: ["", "#37474f"] };
  const av = (code) => {
    if (METAL[code]) return `<span class="rf" style="background:${METAL[code][1]}">${code === "OIL" ? `<svg width="20" height="20" viewBox="0 0 24 24"><path fill="#fff" d="M12 2.7S5.5 10 5.5 14.5a6.5 6.5 0 0 0 13 0C18.5 10 12 2.7 12 2.7z"/></svg>` : METAL[code][0]}</span>`;
    const [s, c] = SYM[code] || [code.slice(0, 2), "#607d8b"];
    return `<span class="rf${s.length > 1 ? " sm" : ""}" style="background:${c}">${s}</span>`;
  };
  function openRates(refresh) {
    const row = (flag, name, sub, val, c, code) => `<div class="rate-row${code === chartSel ? " sel" : ""}" data-code="${code}"><span class="rf">${flag}</span><span class="rn"><b>${esc(name)}</b><small>${sub}</small></span>
      <span class="spark" data-sp="${code}">${sparkSvg(sparks[code], c)}</span>
      <span class="rv"><b>₪${fmtN(val)}</b>${chg(c)}</span></div>`;
    const html = rates.length ? `
      <div class="live-note"><i></i> מתעדכן כל דקה · ${esc(clock(new Date().toISOString()))}</div>
      <div class="chart-card" id="chart-card">${chartHtml()}</div>
      <h3 class="sheet-h">מטבעות</h3>
      <div class="rates">${rates.map((r) => row(av(r.code), r.name, `${r.unit > 1 ? r.unit + " " : ""}${r.code}${r.official ? ` · יציג ${fmtN(r.official)}` : ""}`, r.rate, r.change, r.code)).join("")}</div>
      ${commodities.length ? `<h3 class="sheet-h">זהב, כסף ונפט</h3><div class="rates">${commodities.map((c) => row(av(c.code), c.name, `$${fmtN(c.usd)}`, c.rate, c.change, c.code)).join("")}</div>` : ""}
      ${crypto.length ? `<h3 class="sheet-h">מטבעות דיגיטליים</h3><div class="rates">${crypto.map((c) => row(av(c.code), c.name, `${c.code} · $${fmtN(c.usd)}`, c.rate, c.change, c.code)).join("")}</div>` : ""}
      <p class="zm-note">שערי השוק מתעדכנים כל דקה. "יציג" הוא השער היציג הרשמי של בנק ישראל, שמתפרסם פעם ביום עסקים.
      במטבעות דיגיטליים: השינוי ב-24 השעות האחרונות. בבנק ובצ'יינג' השער בפועל יכול להיות שונה מעט.</p>`
      : `<div class="empty">לא הצלחנו לקבל את השערים כרגע. נסו שוב בעוד דקה.</div>`;
    if (refresh) { const body = $("tool-sheet").querySelector(".sheet-body"); if (body) { const keep = body.scrollTop; body.innerHTML = html; body.scrollTop = keep; wireCharts(); } return; }
    const s = sheet("שער הדולר והמטבעות", html);
    s.dataset.kind = "rates";
    wireCharts();
    setTimeout(loadSparks, 900);
  }

  // ---------- גרפים: גרף ראשי לנכס שנבחר + גרף קטן בכל שורה ----------
  let chartSel = "USD", chartRange = "1mo", sparks = {}, chartData = null;
  const RANGE_NAMES = { "1d": "יום", "5d": "שבוע", "1mo": "חודש", "6mo": "חצי שנה", "1y": "שנה" };
  function sparkSvg(arr, c) {
    if (!arr || arr.length < 2) return "";
    const w = 64, h = 26, mn = Math.min(...arr), mx = Math.max(...arr), d = mx - mn || 1;
    const pts = arr.map((v, i) => `${(i / (arr.length - 1) * w).toFixed(1)},${(h - 2 - ((v - mn) / d) * (h - 4)).toFixed(1)}`).join(" ");
    const up = arr[arr.length - 1] >= arr[0];
    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${up ? "#1f9d55" : "#d64545"}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }
  function assetName(code) {
    const a = rates.find((x) => x.code === code) || commodities.find((x) => x.code === code) || crypto.find((x) => x.code === code);
    return a ? a.name : code;
  }
  function chartHtml() {
    const tabs = Object.entries(RANGE_NAMES).map(([k, n]) => `<button class="${k === chartRange ? "on" : ""}" data-range="${k}">${n}</button>`).join("");
    return `<div class="ch-top"><div><b class="ch-name">${esc(assetName(chartSel))}</b><small class="ch-code">${esc(chartSel)}</small></div>
      <div class="ch-val"><b id="ch-v">—</b><small id="ch-d"></small></div></div>
      <div class="ch-svgwrap" id="ch-wrap"><div class="ch-load">טוען גרף…</div></div>
      <div class="ch-tabs">${tabs}</div>`;
  }
  function drawChart() {
    const wrap = $("ch-wrap");
    if (!wrap || !chartData) return;
    const pts = chartData.points;
    if (!pts || pts.length < 2) { wrap.innerHTML = `<div class="ch-load">אין נתונים לגרף כרגע</div>`; return; }
    const W = 600, H = 220, pl = 8, pr = 54, pt = 14, pb = 22;
    const vs = pts.map((p) => p[1]), mn = Math.min(...vs), mx = Math.max(...vs), pad = (mx - mn) * 0.12 || mx * 0.01 || 1;
    const lo = mn - pad, hi = mx + pad;
    const X = (i) => pl + (i / (pts.length - 1)) * (W - pl - pr);
    const Y = (v) => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
    const line = pts.map((p, i) => `${X(i).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(" ");
    const up = vs[vs.length - 1] >= vs[0], col = up ? "#1f9d55" : "#d64545";
    const cur = chartData.currency;
    const grid = [0, 0.5, 1].map((t) => { const v = hi - t * (hi - lo), y = Y(v); return `<line x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}" class="gl"/><text x="${W - pr + 6}" y="${y + 4}" class="gt">${fmtN(v)}</text>`; }).join("");
    const fmtT = (t) => new Date(t).toLocaleString("he-IL", chartRange === "1d" ? { hour: "2-digit", minute: "2-digit" } : chartRange === "5d" ? { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "short", year: chartRange === "1y" || chartRange === "6mo" ? "2-digit" : undefined });
    wrap.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" id="ch-svg">
      <defs><linearGradient id="chg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".32"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>
      ${grid}<polygon points="${X(0)},${H - pb} ${line} ${X(pts.length - 1)},${H - pb}" fill="url(#chg)"/>
      <polyline points="${line}" fill="none" stroke="${col}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
      <g id="ch-cur" style="display:none"><line id="ch-vl" y1="${pt}" y2="${H - pb}" class="vl"/><circle id="ch-dot" r="5" fill="${col}" stroke="#fff" stroke-width="2"/></g></svg>
      <div class="ch-tip" id="ch-tip" hidden></div>`;
    const first = vs[0], last = vs[vs.length - 1], dp = ((last - first) / first) * 100;
    $("ch-v").textContent = cur + fmtN(last);
    $("ch-d").className = dp > 0 ? "up" : dp < 0 ? "down" : "";
    $("ch-d").textContent = `${dp > 0 ? "▲" : dp < 0 ? "▼" : "•"} ${Math.abs(dp).toFixed(2)}% · ${RANGE_NAMES[chartRange]}`;
    const svg = $("ch-svg"), tip = $("ch-tip"), g = $("ch-cur");
    const move = (ev) => {
      const r = svg.getBoundingClientRect();
      const px = ((ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left) / r.width * W;
      const i = Math.max(0, Math.min(pts.length - 1, Math.round(((px - pl) / (W - pl - pr)) * (pts.length - 1))));
      const x = X(i), y = Y(pts[i][1]);
      g.style.display = ""; $("ch-vl").setAttribute("x1", x); $("ch-vl").setAttribute("x2", x);
      $("ch-dot").setAttribute("cx", x); $("ch-dot").setAttribute("cy", y);
      tip.hidden = false; tip.innerHTML = `<b>${cur}${fmtN(pts[i][1])}</b><small>${esc(fmtT(pts[i][0]))}</small>`;
      tip.style.left = Math.max(4, Math.min(r.width - 110, (x / W) * r.width - 50)) + "px";
    };
    const leave = () => { g.style.display = "none"; tip.hidden = true; };
    svg.addEventListener("pointermove", move); svg.addEventListener("pointerdown", move);
    svg.addEventListener("pointerleave", leave); svg.addEventListener("touchmove", move, { passive: true }); svg.addEventListener("touchend", leave);
  }
  async function loadChart() {
    const wrap = $("ch-wrap"); if (wrap) wrap.innerHTML = `<div class="ch-load">טוען גרף…</div>`;
    const key = chartSel + chartRange;
    chartData = { points: [] };
    for (let i = 0; i < 3; i++) {
      try {
        const r = await fetch(`/api/rates?hist=${encodeURIComponent(chartSel)}&range=${chartRange}&_=${i ? Date.now() : ""}`);
        if (r.ok) { chartData = await r.json(); break; }
      } catch {}
      await new Promise((x) => setTimeout(x, 800));
      if (key !== chartSel + chartRange) return;
    }
    if (key === chartSel + chartRange) drawChart();
  }
  async function loadSparks() {
    try {
      const r = await fetch("/api/rates?spark=1");
      if (!r.ok) return;
      sparks = await r.json();
      document.querySelectorAll("[data-sp]").forEach((el) => {
        const row = el.closest(".rate-row"), a = rates.find((x) => x.code === el.dataset.sp) || commodities.find((x) => x.code === el.dataset.sp) || crypto.find((x) => x.code === el.dataset.sp);
        el.innerHTML = sparkSvg(sparks[el.dataset.sp], a ? a.change : 0);
      });
    } catch {}
  }
  function wireCharts() {
    const card = $("chart-card");
    if (card) {
      card.innerHTML = chartHtml();
      card.querySelectorAll("[data-range]").forEach((b) => (b.onclick = () => { chartRange = b.dataset.range; card.innerHTML = chartHtml(); wireCharts(); loadChart(); }));
      if (chartData && chartData.code === chartSel && chartData.range === chartRange) drawChart(); else loadChart();
    }
    document.querySelectorAll(".rate-row[data-code]").forEach((r) => (r.onclick = () => {
      chartSel = r.dataset.code;
      document.querySelectorAll(".rate-row.sel").forEach((x) => x.classList.remove("sel")); r.classList.add("sel");
      const c = $("chart-card"); if (c) { c.innerHTML = chartHtml(); wireCharts(); c.scrollIntoView({ behavior: "smooth", block: "nearest" }); }
    }));
  }

  // ---------- תחזית מזג אוויר ----------
  const WX = (c) => c === 0 ? "בהיר" : c <= 2 ? "מעונן חלקית" : c === 3 ? "מעונן" : c <= 48 ? "ערפל" : c <= 57 ? "טפטוף" : c <= 67 ? "גשם" : c <= 77 ? "שלג" : c <= 82 ? "ממטרים" : c <= 86 ? "ברד" : "סופת רעמים";
  const DAYN = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];
  async function openForecast(cityArg) {
    const city = cityArg || getPrefs().city || "ירושלים";
    const s = sheet(`תחזית · ${city}`, `<div class="empty">טוען תחזית...</div>`);
    const body = () => s.querySelector(".sheet-body");
    try {
      const r = await fetch(`/api/rates?forecast=${encodeURIComponent(city)}`);
      if (!r.ok) throw new Error();
      const j = await r.json();
      const c = j.current, d = j.daily;
      const now = Date.now();
      const nowIl = new Date(now - 3600e3).toLocaleString("sv-SE", { timeZone: "Asia/Jerusalem" }).replace(" ", "T").slice(0, 13);
      const hrs = j.hourly.time.map((t, i) => ({ t: t, i })).filter((x) => x.t.slice(0, 13) >= nowIl).slice(0, 24);
      const days = d.time.map((t, i) => {
        const dt = new Date(t + "T12:00:00");
        return `<div class="fc-day"><b>${i === 0 ? "היום" : "יום " + DAYN[dt.getDay()]}</b><span class="fc-w">${WX(d.weather_code[i])}</span>
          <span class="fc-p">${d.precipitation_probability_max[i] != null ? d.precipitation_probability_max[i] + "%" : ""}</span>
          <span class="fc-t"><b>${Math.round(d.temperature_2m_max[i])}°</b> ${Math.round(d.temperature_2m_min[i])}°</span></div>`;
      }).join("");
      const hours = hrs.filter((_, k) => k % 3 === 0).map((x) => `<div class="fc-h"><small>${x.t.slice(11, 16)}</small><b>${Math.round(j.hourly.temperature_2m[x.i])}°</b><small>${j.hourly.precipitation_probability[x.i]}%</small></div>`).join("");
      body().innerHTML = `<div class="fc-now"><div class="fc-big">${Math.round(c.temperature_2m)}°</div><div><b>${WX(c.weather_code)}</b><small>מורגש ${Math.round(c.apparent_temperature)}° · לחות ${c.relative_humidity_2m}% · רוח ${Math.round(c.wind_speed_10m)} קמ"ש</small></div></div>
        <h3 class="sheet-h">בשעות הקרובות</h3><div class="fc-hours">${hours}</div>
        <h3 class="sheet-h">7 ימים קדימה</h3><div class="fc-days">${days}</div>
        <p class="zm-note">התחזית ממודל Open-Meteo ומתעדכנת כל כמה דקות. העיר נבחרת בהגדרות.</p>`;
    } catch { body().innerHTML = `<div class="empty">לא הצלחנו לקבל תחזית כרגע. נסו שוב בעוד דקה.</div>`; }
  }

  const TOOLS = {
    zmanim: openZmanim,
    forecast: () => openForecast(),
    rates: openRates,
    oref: openOref,
    city: async () => {
      const city = getPrefs().city;
      if (!city) return chooseCity(() => TOOLS.city());
      const res = await api({ city, limit: 30 });
      const list = res.articles || [];
      if (!list.length) return snack(`עוד אין מבזקים מ${city}. נעדכן כשיהיו.`, "החלפת עיר", () => chooseCity());
      window.nayesStatus.openList(list.slice(0, 20));
    },
    consumer: async () => {
      const res = await api({ category: "consumer", limit: 20 });
      const list = res.articles || [];
      if (!list.length) return snack("עוד אין מבזקים במדור הצרכנות. הם יופיעו כאן אוטומטית.");
      window.nayesStatus.openList(list);
    },
    memory: () => window.nayesStatus.openList(lastYear),
    share: shareSite,
    ads: () => { location.href = "/about?topic=ads#contact"; },
  };

  // ---------- שיתוף האתר ----------
  function shareSite() {
    openShare({ title: "נייעס סטטוס", text: "נייעס סטטוס: המבזקים הכי חשובים לציבור החרדי, בסטטוסים קצרים. רק מה ששווה לדעת." });
  }

  // ---------- חלון מלא (כמו מסך החיפוש) ----------
  function sheet(title, html) {
    let s = $("tool-sheet");
    if (!s) {
      s = document.createElement("div");
      s.id = "tool-sheet";
      s.className = "search";
      s.setAttribute("role", "dialog");
      document.body.appendChild(s);
    }
    s.innerHTML = `<div class="search-bar"><button class="menu-btn" id="sheet-back" aria-label="חזרה">${icon("back", 24)}</button>
      <h2 style="margin:0;font-size:20px;font-weight:600;flex:1">${esc(title)}</h2></div><div class="sheet-body">${html}</div>`;
    s.classList.add("open");
    s.dataset.kind = "";
    $("sheet-back").onclick = () => s.classList.remove("open");
    return s;
  }

  // ---------- זמני היום ----------
  const ZROWS = [
    ["alos", "עלות השחר"], ["misheyakir", "זמן טלית ותפילין (משיכיר)"], ["sunrise", "הנץ החמה"],
    ["shmaMga", 'סוף זמן קריאת שמע (מג"א)'], ["shmaGra", 'סוף זמן קריאת שמע (גר"א)'],
    ["tfilaMga", 'סוף זמן תפילה (מג"א)'], ["tfilaGra", 'סוף זמן תפילה (גר"א)'],
    ["chatzos", "חצות היום"], ["minchaGedola", "מנחה גדולה"], ["minchaKetana", "מנחה קטנה"], ["plag", "פלג המנחה"],
    ["sunset", "שקיעת החמה"], ["tzeis", "צאת הכוכבים"], ["tzeisRt", 'צאת הכוכבים לר"ת'],
  ];

  function openZmanim(offset = 0) {
    const city = getPrefs().city || "ירושלים";
    const today = Z.israelYMD(new Date());
    const ymd = Z.nextYMD(today, offset);
    const date = new Date(Date.UTC(ymd.y, ymd.m - 1, ymd.d, 10));
    const t = Z.dayTimes(city, ymd);
    const now = new Date();
    const nextKey = offset === 0 ? (ZROWS.find(([k]) => t[k] && t[k] > now) || [])[0] : null;

    // כניסת שבת / חג: רק ביום שישי ובערב חג (היום חול, ומחר שבת או חג)
    const tomorrowHoly = !Z.holyName(ymd) && Z.holyName(Z.nextYMD(ymd));
    let entry = "";
    if (tomorrowHoly) {
      let last = Z.nextYMD(ymd);
      const names = [Z.holyName(last)];
      while (Z.holyName(Z.nextYMD(last))) { last = Z.nextYMD(last); names.push(Z.holyName(last)); }
      const holyLabel = [...new Set(names)].join(" ו");
      const isShabbat = names.length === 1 && names[0] === "שבת";
      const te = Z.dayTimes(city, last);
      const word = isShabbat ? "השבת" : "החג";
      entry = `<div class="zm-shabbat">
        <h3>${icon("zmanim", 18)} ${isShabbat ? "כניסת שבת" : `כניסת ${esc(holyLabel)}`} ב${esc(city)}</h3>
        <div class="zm-row"><span>הדלקת נרות (${t.candlesMin} דקות לפני השקיעה)</span><b>${fmt(t.candles)}</b></div>
        <div class="zm-row"><span>צאת ${word}</span><b>${fmt(te.tzeis)}</b></div>
        <div class="zm-row"><span>צאת ${word} לר"ת</span><b>${fmt(te.tzeisRt)}</b></div>
      </div>`;
    }

    const s = sheet("זמני היום", `
      <div class="zm-top">
        <button class="zm-city" id="zm-city">${icon("local", 18)} ${esc(city)} ▾</button>
        <div class="zm-days">
          ${["היום", "מחר"].map((l, i) => `<button class="${offset === i ? "on" : ""}" data-off="${i}">${l}</button>`).join("")}
        </div>
      </div>
      <div class="zm-date">${esc(hebrewDate(date))}</div>
      <div class="zm-list">${ZROWS.map(([k, label]) => `<div class="zm-row ${k === nextKey ? "next" : ""}"><span>${esc(label)}</span><b>${fmt(t[k])}</b></div>`).join("")}</div>
      ${entry}
      <button class="btn zm-share" id="zm-share">${icon("share", 20)} שליחת הזמנים</button>
      <p class="zm-note zm-warn">שימו לב: הזמנים מחושבים באופן ממוחשב ועלולים לסטות בכמה דקות. אין לסמוך עליהם בדיוק רב,
      ובפרט לא בדקות האחרונות שלפני סוף הזמן. יש להחמיר ולהקדים, ולעיין בלוח המקובל בקהילתכם.</p>
      <p class="zm-note">החישוב לפי מיקום העיר, בגובה פני הים. מג"א: מעלות השחר ועד צאת הכוכבים (16.1 מעלות).
      צאת הכוכבים: 8.5 מעלות מתחת לאופק.</p>`);

    s.querySelectorAll("[data-off]").forEach((b) => (b.onclick = () => openZmanim(Number(b.dataset.off))));
    $("zm-city").onclick = () => chooseCity(() => openZmanim(offset));
    $("zm-share").onclick = () => {
      const lines = ZROWS.map(([k, label]) => `${label}: ${fmt(t[k])}`).join("\n");
      const text = `זמני היום ב${city}\n${hebrewDate(date)}\n\n${lines}${tomorrowHoly ? `\nהדלקת נרות: ${fmt(t.candles)}` : ""}\n\n(הזמנים ממוחשבים ועלולים לסטות בכמה דקות)\nנייעס סטטוס:`;
      openShare({ title: `זמני היום ב${city}`, text, url: location.origin + "/" });
    };
  }

  // ---------- פיקוד העורף ----------
  const GUIDES = [
    ["בשמיעת אזעקה בבית", "להיכנס למרחב המוגן (ממ\"ד, ממ\"ק או מקלט), לסגור את הדלת והחלונות, ולהישאר בפנים עד להודעה של פיקוד העורף שאפשר לצאת."],
    ["אין מרחב מוגן", "לעבור לחדר מדרגות פנימי (לא בקומה העליונה), או לחדר פנימי בלי חלונות, הרחק מחלונות ודלתות חיצוניות."],
    ["בחוץ, בשטח פתוח", "להיכנס למבנה הקרוב. אם אין, לשכב על הקרקע ולהגן על הראש בידיים."],
    ["ברכב", "לעצור בצד הדרך, לצאת ולהיכנס למבנה קרוב. אם אין, לצאת מהרכב, לשכב על הקרקע ולהגן על הראש."],
    ["אחרי האזעקה", "לא להתקרב לחפצים חשודים או לשברי טילים, ולהתקשר למשטרה. להתעדכן רק מגורמים רשמיים."],
    ["להיות מוכנים", "מים, פנס, סוללות ומטען נייד, תרופות קבועות ומסמכים חשובים. לבדוק מראש איפה המרחב המוגן הקרוב, ובכמה זמן צריך להגיע אליו באזור שלכם."],
  ];
  const PHONES = [["מד\"א", "101"], ["משטרה", "100"], ["כבאות והצלה", "102"], ["מוקד פיקוד העורף", "104"]];

  function openOref() {
    const em = state.emergency;
    sheet("פיקוד העורף", `
      ${em ? `<div class="alert-bar red static">${icon("alert", 20)}<span><b>${esc(em.title)}</b>${em.text ? ` ${esc(em.text)}` : ""}</span></div>` : ""}
      <h3 class="sheet-h">הודעות אחרונות מפיקוד העורף</h3>
      <div class="oref-list">${state.oref.length
        ? state.oref.map((p) => `<div class="oref-item"><small>${esc(timeAgo(p.date))}${Date.now() - Date.parse(p.date) < 864e5 ? ` · ${esc(clock(p.date))}` : ""}</small><p>${esc(p.text)}</p></div>`).join("")
        : `<div class="empty" style="padding:18px">אין הודעות חדשות מפיקוד העורף ב-24 השעות האחרונות.</div>`}</div>
      <p class="zm-note">ההודעות מועתקות אוטומטית מהערוץ הרשמי של פיקוד העורף. בזמן אמת, ההתרעה הקובעת היא זו שבאפליקציה הרשמית ובאזעקה עצמה.</p>
      <h3 class="sheet-h">איך מתנהגים באזעקה</h3>
      <div class="guide">${GUIDES.map(([h, p]) => `<div><b>${esc(h)}</b><p>${esc(p)}</p></div>`).join("")}</div>
      <h3 class="sheet-h">טלפונים לשעת חירום</h3>
      <div class="phones">${PHONES.map(([n, num]) => `<a href="tel:${num}"><b>${num}</b><span>${esc(n)}</span></a>`).join("")}</div>`);
  }

  // ---------- בחירת עיר ----------
  function chooseCity(after) {
    const cur = getPrefs().city;
    const back = document.createElement("div");
    back.className = "dlg-back";
    back.innerHTML = `<div class="dlg" role="dialog" aria-modal="true"><h3>העיר שלי</h3>
      <p>נציג לך ערוץ אישי עם המבזקים מהעיר, וזמני היום לפי העיר.</p>
      <div class="city-list">${CITIES.map((c) => `<label><input type="radio" name="city" value="${esc(c)}" ${c === cur ? "checked" : ""}>${esc(c)}</label>`).join("")}</div>
      <div class="btns"><button data-cancel>ביטול</button><button data-ok>אישור</button></div></div>`;
    const close = () => back.remove();
    back.addEventListener("click", (e) => { if (e.target === back) close(); });
    back.querySelector("[data-cancel]").onclick = close;
    back.querySelector("[data-ok]").onclick = () => {
      const v = back.querySelector("input:checked");
      close();
      if (!v) return;
      setPref("city", v.value);
      renderTools();
      if (window.nayesStatus) window.nayesStatus.rerender();
      if (after) after();
    };
    document.body.appendChild(back);
  }

  function snack(text, actionLabel, action) {
    document.querySelectorAll(".snack").forEach((s) => s.remove());
    const s = document.createElement("div");
    s.className = "snack";
    s.innerHTML = `${esc(text)}${actionLabel ? ` <button class="snack-act">${esc(actionLabel)}</button>` : ""}`;
    if (actionLabel) s.querySelector("button").onclick = () => { s.remove(); action(); };
    document.body.appendChild(s);
    setTimeout(() => s.remove(), 3500);
  }

  // ---------- טעינה ----------
  async function loadState() {
    try {
      const r = await fetch("/api/state");
      if (r.ok) state = await r.json();
    } catch {}
    renderAlerts();
    renderTools();
  }

  document.addEventListener("nayes:articles", (e) => { articles = e.detail || []; renderAlerts(); });
  renderTools();
  renderAlerts();
  loadState();
  loadRates();
  setInterval(() => { if (!document.hidden) loadRates(); }, 60 * 1000);
  api({ onthisday: 1 }).then((r) => { if (DEMO_MODE) return; lastYear = (r && r.articles) || []; if (lastYear.length) renderTools(); }).catch(() => {});
  setInterval(() => { if (!document.hidden) loadState(); }, 60000);
  window.nayesTools = { openZmanim, openOref, chooseCity, shareSite, toolRow, open: (k) => TOOLS[k] && TOOLS[k]() };
  renderPinned();
})();
