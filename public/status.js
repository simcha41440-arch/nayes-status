// נייעס סטטוס: מסך העדכונים וצופה הסטטוס במסך מלא.

(function () {
  const $ = (id) => document.getElementById(id);

  // צבע רקע אחיד לכל ערוץ, כמו בסטטוס טקסט
  const COLORS = CHANNEL_COLORS;
  const QUICK = ["😍", "😂", "😮", "😢", "🙏", "👏", "🎉", "💯"];
  // אימוג'י כתמונה אחידה (בסגנון אנדרואיד/וואטסאפ), כך שייראה אותו דבר בכל מכשיר
  const EMOJI_IMG = { "❤️": "2764-fe0f", "😍": "1f60d", "😂": "1f602", "😮": "1f62e", "😢": "1f622", "🙏": "1f64f", "👏": "1f44f", "🎉": "1f389", "💯": "1f4af" };
  const emo = (e, cls = "emo") => (EMOJI_IMG[e] ? `<img class="${cls}" src="/emoji/${EMOJI_IMG[e]}.png" alt="${e}" draggable="false">` : e);
  const HEART = "❤️";

  const ICON_BACK = `<svg viewBox="0 0 24 24"><path d="M4 11h12.2l-5.6-5.6L12 4l8 8-8 8-1.4-1.4 5.6-5.6H4z"/></svg>`;
  const ICON_DOTS = `<svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>`;
  const ICON_HEART = `<svg viewBox="0 0 24 24"><path d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 7.9 3.6 4.5 7 4.5c2 0 3.5 1.1 5 2.9 1.5-1.8 3-2.9 5-2.9 3.4 0 5.6 3.4 4.3 6.8-1.8 4.6-9.3 9.2-9.3 9.2z" fill="none" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
  const ICON_CHEV = `<svg viewBox="0 0 26 16"><path d="M3 13l10-9 10 9"/></svg>`;

  let articles = [];
  let ads = [];
  let seen = new Set(load("nayes_seen", []));
  // מבזק שפורסם לפני הכניסה הראשונה של הקורא נחשב כנקרא (לא מסומן כחדש)
  const _has = seen.has.bind(seen);
  seen.has = (key) => {
    if (_has(key)) return true;
    let since = 0;
    try { since = Date.parse(localStorage.getItem("nayes_since") || "") || 0; } catch {}
    const t = Date.parse(String(key).split("@")[1] || "");
    return since > 0 && t > 0 && t <= since;
  };
  // מבזק שעודכן (אירוע מתגלגל) נחשב חדש שוב, כי מפתח הצפייה כולל את זמן העדכון
  const sk = (a) => `${a.slug}@${a.published_at || ""}`;
  let myRx = load("nayes_rx", {});

  function load(key, def) {
    try { return JSON.parse(localStorage.getItem(key)) ?? def; } catch { return def; }
  }
  function save(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
  }

  $("v-x").innerHTML = icon("close", 26);
  $("arr-prev").innerHTML = icon("chevRight", 26);
  $("arr-next").innerHTML = icon("chevLeft", 26);
  $("search-btn").innerHTML = icon("search", 24);
  $("search-back").innerHTML = icon("back", 24);
  $("fab-mini").innerHTML = icon("pencil", 20, 2);
  $("fab-mini").onclick = () => { $("bell-btn").click(); setTimeout(() => { const t = $("bell-text"); if (t) { t.scrollIntoView({ block: "center" }); t.focus(); } }, 300); };
  $("fab").innerHTML = icon("play", 26);
  $("nav-updates").innerHTML = icon("updates", 24, 1.8);
  $("nav-search-ic").innerHTML = icon("search", 24);
  $("nav-settings").innerHTML = icon("gear", 24);
  $("fab").onclick = () => openChannel("all");
  $("menu-btn").innerHTML = icon("dots", 24);
  $("menu-btn").onclick = (e) => { e.stopPropagation(); $("menu").classList.toggle("open"); };
  document.addEventListener("click", () => $("menu").classList.remove("open"));
  $("menu-share").onclick = () => window.nayesTools && window.nayesTools.shareSite();
  $("menu-seen").onclick = () => {
    recentOnly(articles).forEach((a) => seen.add(sk(a)));
    save("nayes_seen", [...seen].slice(-400));
    renderHome();
    seoList();
  };

  const SPEED = { slow: 1.5, normal: 1, fast: 0.65 };
  const speedFactor = () => SPEED[getPrefs().speed] || 1;
  const isMuted = (a) => {
    const m = getPrefs().muted;
    return m.includes(a.category) || (a.is_breaking && m.includes("hot"));
  };
  let knownSlugs = null;
  $("year").textContent = new Date().getFullYear();

  init();

  // רשימת מבזקים עם קישורים אמיתיים (לגוגל ולקוראי מסך): כותרת וסיכום לכל מבזק, ונראית מתחת לדף
  function seoList() {
    const host = document.querySelector(".seo-intro");
    if (!host) return;
    let ul = document.getElementById("seo-list");
    if (!ul) { ul = document.createElement("ul"); ul.id = "seo-list"; ul.className = "seo-list"; host.appendChild(ul); }
    ul.innerHTML = articles.filter((a) => a.slug && !/^summary-/.test(a.slug)).slice(0, 30)
      .map((a) => `<li><a href="/article/${encodeURIComponent(a.slug)}">${esc(a.title)}</a>${a.summary ? ` <span>${esc(a.summary)}</span>` : ""}</li>`).join("");
  }

  async function init() {
    const [res, adList] = await Promise.all([api({ limit: 150 }), loadAds()]);
    articles = res.articles || [];
    ads = adList;
    if (DEMO_MODE) {
      const b = document.createElement("div");
      b.className = "demo-banner";
      b.textContent = "מצב תצוגה: המבזקים והמודעות כאן הם לדוגמה בלבד, עד שיחובר מסד הנתונים.";
      document.body.prepend(b);
    }
    renderHome();
    knownSlugs = new Set(articles.map((a) => a.slug));
    announce();

    const m = location.pathname.match(/^\/article\/([^/]+)/);
    if (m) {
      const slug = decodeURIComponent(m[1]);
      if (!articles.find((x) => x.slug === slug)) {
        const r = await api({ slug });
        if (r.article) articles.push(r.article);
      }
      // רענון בתוך הצופה לא מחזיר לאמצע: תמיד מתחילים מהחדש. קישור שמישהו שלח פותח את הידיעה עצמה.
      let reload = false;
      try { reload = performance.getEntriesByType("navigation")[0]?.type === "reload"; } catch {}
      if (articles.find((x) => x.slug === slug)) openChannel("all", reload ? undefined : slug);
    }
    const sp = new URLSearchParams(location.search);
    if (sp.get("topic")) openSearch(sp.get("topic"));
    else if (sp.get("search")) openSearch();
    setInterval(refresh, 60000);
    // "יש חדש?": בדיקה קלה כל 8 שניות כשהאתר פתוח לפני הקורא, כך שהנקודה האדומה מופיעה מיד בלי רענון
    setInterval(peek, 8000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
    window.addEventListener("focus", () => refresh());
    window.addEventListener("online", () => refresh());
  }

  const latestPub = () => articles.reduce((m, a) => Math.max(m, Date.parse(a.published_at) || 0), 0);
  let peeking = false;
  async function peek() {
    if (document.hidden || peeking || DEMO_MODE) return;
    peeking = true;
    try {
      const r = await api({ after: new Date(latestPub()).toISOString(), limit: 5 });
      if (r.articles && r.articles.length) await refresh();
    } finally { peeking = false; }
  }

  // רענון כל דקה, גם כשהלשונית ברקע, כדי שהסימון על האייקון יתעדכן
  async function refresh() {
    const res = await api({ limit: 150 });
    if (!res.articles || !res.articles.length) return;
    const fresh = res.articles.filter((a) => knownSlugs && !knownSlugs.has(a.slug));
    articles = res.articles;
    knownSlugs = new Set(articles.map((a) => a.slug));
    const nc = getPrefs().notifyCats || [];
    alertHot(fresh.filter((a) => (a.is_breaking || nc.includes(a.category)) && !seen.has(sk(a)) && !isMuted(a)));
    announce();
    if (viewer.open) updateBadge();
    else renderHome();
  }

  // התראה קופצת על מבזק דחוף (אם הקורא הפעיל זאת בהגדרות)
  async function alertHot(list) {
    if (!list.length || !getPrefs().hotAlerts || !("Notification" in window) || Notification.permission !== "granted") return;
    const reg = navigator.serviceWorker ? await navigator.serviceWorker.getRegistration().catch(() => null) : null;
    for (const a of list.slice(0, 3)) {
      const opts = { body: a.summary || "", icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", tag: a.slug, data: { url: articleUrl(a) }, lang: "he", dir: "rtl" };
      try {
        if (reg) await reg.showNotification(a.is_breaking ? `דחוף: ${a.title}` : a.title, opts);
        else new Notification(a.is_breaking ? `דחוף: ${a.title}` : a.title, opts).onclick = () => { window.focus(); location.href = articleUrl(a); };
      } catch {}
    }
  }

  // מודיע לשאר חלקי האתר (כלים, התרעות) שהמבזקים התעדכנו
  function announce() {
    document.dispatchEvent(new CustomEvent("nayes:articles", { detail: articles }));
  }
  window.nayesStatus = {
    openList: (list, slug) => {
      const seq = [...list].sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at)).map((a) => ({ type: "news", a }));
      openSeq(seq, Math.max(0, slug ? seq.findIndex((s) => s.a.slug === slug) : 0));
    },
    openChannel: (key) => openChannel(key),
    articles: () => articles,
    rerender: () => renderHome(),
  };

  function updateBadge() {
    const unread = recentOnly(articles).filter((a) => !seen.has(sk(a)) && !isMuted(a)).length;
    setUnreadBadge(viewer.open ? 0 : unread);
  }

  // ---------- ערוצים ----------
  function recentOnly(list) {
    const day = Date.now() - 72 * 3600 * 1000;
    // שירים חדשים (סרטונים) נשארים; כל השאר נעלמים אחרי 24 שעות, כמו בסטטוס
    return list.filter((a) => Date.parse(a.published_at) > day);
  }

  function channels() {
    const recent = recentOnly(articles);
    const muted = getPrefs().muted;
    const out = [{ key: "all", name: "נייעס סטטוס", face: "נ", logo: true, items: recent }];
    // ערוץ אישי: העיר שלי (נבחרת בהגדרות). כולל מבזקים מקומיים מהיומיים האחרונים.
    const myCity = getPrefs().city;
    if (myCity) {
      const since = Date.now() - 48 * 3600 * 1000;
      const items = articles.filter((a) => a.city === myCity && Date.parse(a.published_at) > since);
      if (items.length) out.push({ key: "city", name: myCity, icon: "city", items });
    }
    const sums = recent.filter((a) => /^summary-/.test(a.slug || ""));
    if (sums.length) out.push({ key: "summary", name: "סיכומי היום", icon: "general", items: sums });
    const hot = recent.filter((a) => a.is_breaking);
    if (hot.length) out.push({ key: "hot", name: "דחוף", icon: "hot", items: hot, muted: muted.includes("hot") });
    for (const [key, c] of Object.entries(CATEGORIES)) {
      // שירים חדשים: מקום נפרד שבו הסרטונים נשארים; בערוץ הכללי הם רק ב-24 השעות הראשונות
      const items = key === "music" || key === "musicbox" ? articles.filter((a) => a.category === key) : recent.filter((a) => a.category === key);
      if (items.length) out.push({ key, name: c.name, icon: key, items, muted: muted.includes(key) });
    }
    return out;
  }

  const unseen = (items) => items.filter((a) => !seen.has(sk(a))).length;

  // טבעת מחולקת לקטעים: קטע צבעוני לכל עדכון שלא נצפה, אפור למה שנצפה
  function ring(total, seenN, size) {
    const r = size / 2 - 2;
    const c = 2 * Math.PI * r;
    const n = Math.max(1, Math.min(total, 30));
    const gap = n > 1 ? Math.min(6, c / n / 3) : 0;
    const seg = c / n - gap;
    const seenSegs = Math.round((seenN / Math.max(1, total)) * n);
    let s = `<svg viewBox="0 0 ${size} ${size}"><defs><linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff5a36"/><stop offset="1" stop-color="#ff2d6f"/></linearGradient></defs>`;
    for (let i = 0; i < n; i++) {
      const color = i < seenSegs ? "var(--seen)" : "url(#rg)";
      s += `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="2.6" stroke-linecap="round"
        stroke-dasharray="${seg} ${c - seg}" stroke-dashoffset="${-(i * c) / n - gap / 2}"/>`;
    }
    return s + "</svg>";
  }

  function avatar(ch, size, plain) {
    const total = ch.items.length;
    return `<div class="av ${plain ? "plain" : ""}" style="--s:${size}px">${plain ? "" : ring(total, total - unseen(ch.items), size)}
      ${ch.logo
        ? `<span class="face logo">${esc(ch.face)}</span>`
        : `<span class="face ic" style="--ic:${COLORS[ch.icon] || COLORS.general}">${icon(ch.icon, Math.round(size * 0.46), 1.7)}</span>`}</div>`;
  }

  function timeLabel(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    const t = clock(iso);
    const today = new Date();
    const y = new Date(); y.setDate(today.getDate() - 1);
    if (d.toDateString() === today.toDateString()) return `היום, ${t}`;
    if (d.toDateString() === y.toDateString()) return `אתמול, ${t}`;
    return d.toLocaleDateString("he-IL", { day: "numeric", month: "long" }) + `, ${t}`;
  }

  // ---------- מסך העדכונים ----------
  function renderHome() {
    const all = channels();
    const chs = all.filter((c) => !c.muted);
    const mutedChs = all.filter((c) => c.muted);
    // כמו בסטטוס: הערוץ שעודכן אחרון ראשון (קודם מה שלא נצפה, אחר כך מה שנצפה)
    const last = (c) => (c.items[0] ? Date.parse(c.items[0].published_at) || 0 : 0);
    const byRecent = (list) => [...list].sort((a, b) => last(b) - last(a));
    const ordered = [...byRecent(chs.filter((c) => unseen(c.items))), ...byRecent(chs.filter((c) => !unseen(c.items)))];

    const cardHtml = (ch) => {
      const latest = ch.items[0];
      const color = ch.key === "hot" ? COLORS.hot : COLORS[ch.key] || (latest ? (latest.is_breaking ? COLORS.hot : COLORS[latest.category]) : COLORS.general);
      return `<button class="card" data-ch="${ch.key}" style="--c:${color}" aria-label="${esc(ch.name)}">
        ${latest && latest.image_url && !/^summary-/.test(latest.slug || "") ? `<img class="prev-img" src="${esc(latest.image_url)}" alt="">` : `<span class="prev-txt">${esc(latest ? latest.title : "")}</span>`}
        ${avatar(ch, 40)}<span class="nm">${esc(ch.name)}</span></button>`;
    };
    const adCard = (ad, i) => `<button class="card" data-ad="${i}" style="--c:${esc(ad.color || "#0a7d5a")}" aria-label="ממומן: ${esc(ad.advertiser)}">
        ${ad.image_url ? `<img class="prev-img" src="${esc(ad.image_url)}" alt="">` : `<span class="prev-txt">${esc(ad.title)}</span>`}
        <div class="av plain" style="--s:40px"><span class="face" style="background:#fff;color:${esc(ad.color || "#0a7d5a")};font-weight:800;font-size:17px">${esc((ad.advertiser || "?").trim()[0])}</span></div>
        <span class="spon">ממומן</span><span class="nm">${esc(ad.advertiser)}</span></button>`;

    const cards = ordered.map(cardHtml);
    // כרטיס ממומן במקום השני בשורה, הכי בולט
    $("cards").innerHTML = cards.join("");

    const chanRow = (ch) => {
      const latest = ch.items[0];
      const n = ch.muted ? 0 : unseen(ch.items);
      return `<button class="chan" data-ch="${ch.key}">
        ${avatar(ch, 52, true)}
        <span class="mid"><b>${esc(ch.name)}</b><span class="last">${esc(latest ? latest.title : "")}</span></span>
        <span class="end"><span class="t ${n ? "new" : ""}">${esc(latest ? clock(latest.published_at) : "")}</span>${n ? `<span class="badge">${n}</span>` : ""}${ch.muted ? `<span style="color:var(--muted)">${icon("bellOff", 18)}</span>` : ""}${(getPrefs().pinned || []).includes(ch.key) ? `<span class="pin-ic">${icon("pin", 16, 1.8)}</span>` : ""}</span>
      </button>`;
    };
    // ערוצים נעוצים קודם, ואחריהם השאר לפי הסדר שהקורא בחר (ובלי סדר: קודם מה שחדש)
    const pinnedKeys = getPrefs().pinned || [];
    // נעוצים למעלה בסדר שהקורא קבע; כל השאר: מה שעודכן אחרון ראשון, בדיוק כמו בסטטוס
    // כל הנעוצים (כלים וערוצים) ברשימה אחת, בסדר שהקורא קבע
    const pinnedHtml = byUserOrder(pinnedKeys.map((k) => ({ key: k })))
      .map(({ key }) => (TOOL_CHANNELS[key] ? (window.nayesTools ? window.nayesTools.toolRow(key) : "") : (chs.find((c) => c.key === key) ? chanRow(chs.find((c) => c.key === key)) : "")))
      .join("");
    if ($("pinned")) {
      $("pinned").innerHTML = pinnedHtml;
      $("pinned").querySelectorAll("[data-tool]").forEach((b) => (b.onclick = () => window.nayesTools.open(b.dataset.tool)));
    }
    const listChs = byRecent(chs.filter((c) => !pinnedKeys.includes(c.key)));
    // מודעה ממומנת: שורה ברשימה (כמו "ממומן" בסטטוס של וואטסאפ), במקום השלישי
    const adRow = (ad, i) => `<button class="chan" data-ad="${i}" aria-label="ממומן: ${esc(ad.advertiser)}">
        <div class="av plain" style="--s:52px"><span class="face" style="background:${esc(ad.color || "#0a7d5a")};color:#fff;font-weight:800;font-size:22px">${esc((ad.advertiser || "?").trim()[0])}</span></div>
        <span class="mid"><b>${esc(ad.advertiser)}</b><span class="last">${esc(ad.title)}</span></span>
        <span class="end"><span class="t spon-tag">ממומן</span></span></button>`;
    const rowsHtml = listChs.map(chanRow);
    if (ads.length) rowsHtml.splice(Math.min(2, rowsHtml.length), 0, adRow(ads[0], 0));
    $("chans").innerHTML = rowsHtml.join("") + (mutedChs.length
      ? `<button class="muted-toggle" id="muted-toggle">ערוצים מושתקים (${mutedChs.length}) ${icon("chevLeft", 18)}</button>
         <div class="muted-list" id="muted-list">${mutedChs.map(chanRow).join("")}</div>`
      : "");
    if (mutedChs.length) {
      $("muted-toggle").querySelector(".i").style.transform = "rotate(-90deg)";
      $("muted-toggle").onclick = () => {
        const open = $("muted-list").classList.toggle("open");
        $("muted-toggle").querySelector(".i").style.transform = open ? "rotate(90deg)" : "rotate(-90deg)";
      };
    }
    updateBadge();
    paintMissed();

    document.querySelectorAll("[data-ch]").forEach((b) => (b.onclick = () => openChannel(b.dataset.ch)));
    document.querySelectorAll("[data-ad]").forEach((b) => (b.onclick = () => openSeq([{ type: "ad", ad: ads[Number(b.dataset.ad)] }], 0)));
  }

  // ---------- חיפוש ----------

  // ---------- "מה פספסתי": אחרי היעדרות של כמה שעות, כפתור לצפייה בכל מה שלא נראה ----------
  const LAST_KEY = "nayes_last_visit";
  const prevVisit = (() => { try { return Number(localStorage.getItem(LAST_KEY)) || 0; } catch { return 0; } })();
  const touchVisit = () => { try { localStorage.setItem(LAST_KEY, String(Date.now())); } catch {} };
  window.addEventListener("pagehide", touchVisit);
  document.addEventListener("visibilitychange", () => { if (document.hidden) touchVisit(); });
  let missedDismissed = false;
  function paintMissed() {
    const b = $("missed");
    if (!b) return;
    const away = prevVisit && Date.now() - prevVisit > 3 * 3600 * 1000;
    const list = recentOnly(articles).filter((a) => !seen.has(sk(a)) && !isMuted(a) && !/^summary-/.test(a.slug || ""));
    if (!away || missedDismissed || viewer.open || list.length < 2) { b.hidden = true; return; }
    const hrs = Math.round((Date.now() - prevVisit) / 3600000);
    b.hidden = false;
    b.textContent = `${list.length} עדכונים חדשים מאז ${hrs >= 24 ? "אתמול" : `לפני ${hrs} שעות`}: לחצו לצפייה`;
    b.onclick = () => { missedDismissed = true; b.hidden = true; window.nayesStatus.openList(list); };
  }
  // מצב אופליין: הודעה קטנה כשאין חיבור (העדכונים האחרונים נשמרים במכשיר)
  function paintOffline() { const n = $("offline-note"); if (n) n.hidden = navigator.onLine !== false; }
  window.addEventListener("online", paintOffline);
  window.addEventListener("offline", paintOffline);
  paintOffline();

  // ---------- חיפוש בכל העדכונים (שרת) + עמוד נושא ----------
  let searchList = [];
  let searchTimer = 0;
  let searchSeq = 0;
  function openSearch(term) {
    $("search").classList.add("open");
    $("search-input").value = typeof term === "string" ? term : "";
    const sel = $("s-cat");
    if (!sel.options.length) {
      sel.innerHTML = `<option value="">כל הערוצים</option>` + Object.entries(CATEGORIES).map(([k, c]) => `<option value="${k}">${esc(c.name)}</option>`).join("");
    }
    runSearch();
    if (!term) setTimeout(() => $("search-input").focus(), 50);
  }
  function closeSearch() {
    $("search").classList.remove("open");
    if (/[?&]topic=/.test(location.search)) history.replaceState(null, "", location.pathname);
  }
  $("search-btn").onclick = () => openSearch();
  $("nav-search").onclick = () => openSearch();
  $("search-back").onclick = closeSearch;
  $("search-input").oninput = () => { clearTimeout(searchTimer); searchTimer = setTimeout(runSearch, 250); };
  $("s-cat").onchange = runSearch;
  $("s-date").onchange = runSearch;
  $("s-play").onclick = () => { if (searchList.length) { closeSearch(); window.nayesStatus.openList(searchList); } };
  $("s-share").onclick = async () => {
    const term = $("search-input").value.trim();
    const url = `${location.origin}/?topic=${encodeURIComponent(term)}`;
    try { if (navigator.share) await navigator.share({ title: `נייעס סטטוס: ${term}`, url }); else { await navigator.clipboard.writeText(url); $("s-share").textContent = "✓ הקישור הועתק"; setTimeout(() => ($("s-share").textContent = "🔗 שיתוף נושא"), 2000); } } catch {}
  };

  function localMatches(q, cat, days) {
    const since = days ? Date.now() - days * 864e5 : 0;
    return articles.filter((a) => (!q || `${a.title} ${a.summary || ""} ${a.body || ""} ${(CATEGORIES[a.category] || {}).name || ""} ${a.city || ""}`.includes(q))
      && (!cat || a.category === cat) && (!since || Date.parse(a.published_at) > since));
  }
  async function runSearch() {
    const q = $("search-input").value.trim(), cat = $("s-cat").value, days = Number($("s-date").value) || 0;
    const my = ++searchSeq;
    if (!q && !cat && !days) { paintResults(articles.slice(0, 12), "", false); return; }
    paintResults(localMatches(q, cat, days), q, true); // מיד, מהמטמון המקומי
    const params = { limit: 100 };
    if (q) params.q = q;
    if (cat) params.category = cat;
    if (days) params.after = new Date(Date.now() - days * 864e5).toISOString();
    const r = await api(params);
    if (my !== searchSeq) return;
    const list = (r.articles || []);
    paintResults(list.length ? list : localMatches(q, cat, days), q, false);
  }
  function paintResults(list, q, loading) {
    searchList = list;
    const filtered = Boolean(q || $("s-cat").value || Number($("s-date").value));
    $("s-play").hidden = !list.length;
    $("s-share").hidden = !q;
    $("search-results").innerHTML = `<div class="sec-h" style="font-size:14px;color:var(--muted)">${filtered ? `${list.length}${loading ? "+" : ""} תוצאות` : "עדכונים אחרונים"}</div>` +
      (list.length ? list.map((a) => {
        const key = a.is_breaking ? "hot" : a.category;
        return `<button class="chan" data-slug="${esc(a.slug)}">
          <div class="av plain" style="--s:46px"><span class="face ic" style="--ic:${COLORS[key] || COLORS.general}">${icon(key, 21, 1.7)}</span></div>
          <span class="mid"><b>${esc(a.title)}</b><span class="last">${esc(a.summary || "")}</span></span>
          <span class="end"><span class="t">${esc(timeLabel(a.published_at))}</span></span></button>`;
      }).join("") : `<div class="empty">${loading ? "מחפש..." : "לא נמצאו עדכונים"}</div>`);
    $("search-results").querySelectorAll("[data-slug]").forEach((b) => (b.onclick = () => {
      const i = searchList.findIndex((x) => x.slug === b.dataset.slug);
      closeSearch();
      if (filtered && searchList.length > 1) window.nayesStatus.openList(searchList, b.dataset.slug); else openArticle(b.dataset.slug);
    }));
  }

  function openArticle(slug) {
    const inRecent = recentOnly(articles).some((a) => a.slug === slug);
    if (inRecent) return openChannel("all", slug);
    const a = articles.find((x) => x.slug === slug);
    if (a) openSeq([{ type: "news", a }], 0);
  }

  // ---------- הצופה ----------
  const ICON_PAUSE = `<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>`;
  const ICON_PLAY = `<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5v14l12-7z"/></svg>`;
  const viewer = { open: false, seq: [], idx: 0, start: 0, elapsed: 0, dur: 7000, paused: false, raf: 0 };

  function openChannel(chKey, slug) {
    const ch = channels().find((c) => c.key === chKey) || channels()[0];
    // קודם העדכון הכי חדש, ואז מהחדש לישן
    const news = [...ch.items].sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at));
    // המודעה החדשה ביותר אחרונה (כסטטוס חדש שעלה עכשיו); מודעות ישנות יותר משולבות בין הסטטוסים
    const pool = ads.slice(1);
    const seq = [];
    let k = Math.floor(Math.random() * Math.max(1, pool.length)); // כל פתיחה מתחילה במודעה אחרת
    news.forEach((a, i) => {
      seq.push({ type: "news", a });
      if (pool.length && (i + 1) % 10 === 0 && i < news.length - 1) seq.push({ type: "ad", ad: pool[k++ % pool.length] });
    });
    if (ads.length) seq.push({ type: "ad", ad: ads[0] });
    let start = 0;
    if (slug) start = seq.findIndex((x) => x.a && x.a.slug === slug);
    else start = 0;
    openSeq(seq, Math.max(0, start));
  }

  function openSeq(seq, start) {
    if (!seq.length) return;
    viewer.seq = seq;
    viewer.open = true;
    updateBadge();
    $("viewer").classList.add("open");
    document.body.style.overflow = "hidden";
    $("bars").innerHTML = seq.map(() => "<i><b></b></i>").join("");
    $("bars").classList.toggle("many", seq.length > 20);
    renderSide();
    show(start);
  }

  // מצב בדיקה: כתובת עם ?debug=1 (נשמר במכשיר) מציג מעל הסטטוס מה קורה עם הסרטון והתמונה
  // כבוי כברירת מחדל ולא נשמר: מנקים כל מצב בדיקה ישן, ומציגים רק כשיש ?debug=1 בכתובת הנוכחית
  try { localStorage.removeItem("nayes_debug"); } catch {}
  const dbgOn = /[?&]debug=1/.test(location.search);
  if (dbgOn) {
    const probe = {};
    const test = (u) => {
      if (!u || probe[u]) return;
      probe[u] = "בודק...";
      fetch(u, { headers: { Range: "bytes=0-1023" }, cache: "no-store" })
        .then(async (r) => { const b = await r.arrayBuffer(); probe[u] = `${r.status} ${r.headers.get("content-type")} ${b.byteLength}B`; })
        .catch((e) => { probe[u] = "שגיאה: " + e.message; });
    };
    setInterval(() => {
      const st = $("stage"); if (!st || !viewer.open) return;
      let pre = $("dbg"); if (!pre) { pre = document.createElement("pre"); pre.id = "dbg"; pre.style.cssText = "position:absolute;left:0;right:0;top:96px;z-index:50;margin:0;padding:6px;background:rgba(0,0,0,.85);color:#7CFC7C;font:11px/1.35 monospace;white-space:pre-wrap;direction:ltr;text-align:left;max-height:45%;overflow:auto;pointer-events:none"; st.appendChild(pre); }
      const v = $("s-video"), it = viewer.seq[viewer.idx], a2 = it && it.a;
      if (a2) { test(a2.video_url); test(a2.image_url); if (a2.video_url && /\.mp4$/.test(a2.video_url)) test(a2.video_url.replace(/\.mp4$/, "s.mp4")); }
      const fr = [...st.querySelectorAll("iframe,embed,object")].map((x) => x.tagName + " " + (x.getAttribute("src") || x.getAttribute("data") || "").slice(0, 90));
      pre.textContent = [
        "video el: " + (v ? `src=${(v.currentSrc || v.src || "").slice(0, 50)} rs=${v.readyState} ns=${v.networkState} err=${v.error ? v.error.code + " " + (v.error.message || "") : "-"} muted=${v.muted} t=${v.currentTime.toFixed(1)}` : "none"),
        a2 && a2.video_url ? "mp4 fetch: " + probe[a2.video_url] : "",
        a2 && a2.video_url && /\.mp4$/.test(a2.video_url) ? "silent fetch: " + probe[a2.video_url.replace(/\.mp4$/, "s.mp4")] : "",
        a2 && a2.image_url ? "poster fetch: " + probe[a2.image_url] : "",
        "frames: " + (fr.length ? fr.join(" | ") : "none"),
        "media children: " + [...st.querySelectorAll("#s-media *")].slice(0, 8).map((x) => x.tagName.toLowerCase()).join(","),
        "ua: " + navigator.userAgent.slice(0, 90),
      ].filter(Boolean).join("\n");
    }, 1000);
  }

  // כשהחלק העליון של התמונה בהיר: הכיתוב והאייקונים למעלה הופכים לשחורים, כדי שתמיד יראו אותם
  function adaptHead() {
    const stage = $("stage");
    if (!stage) return;
    stage.classList.remove("lt");
    const media = $("s-media");
    const el = media && media.querySelector(".s-img img, .s-img video");
    if (!el) return;
    const src = el.tagName === "VIDEO" ? el.getAttribute("poster") : el.getAttribute("src");
    if (!src) return;
    const token = ++adaptHead.n;
    const im = new Image();
    im.onload = () => {
      if (token !== adaptHead.n || !el.isConnected || !im.naturalWidth) return;
      try {
        const sr = stage.getBoundingClientRect(), box = el.parentElement.getBoundingClientRect();
        const k = Math.min(box.width / im.naturalWidth, box.height / im.naturalHeight);
        const dw = im.naturalWidth * k, dh = im.naturalHeight * k;
        const left = box.left + (box.width - dw) / 2 - sr.left, top = box.top + (box.height - dh) / 2 - sr.top;
        const H = 70; // גובה אזור הפסים והכותרת
        const y0 = Math.max(0, top), y1 = Math.min(H, top + dh);
        const x0 = Math.max(0, left), x1 = Math.min(sr.width, left + dw);
        if (y1 - y0 < H * 0.5 || x1 - x0 < sr.width * 0.6) return; // התמונה לא מגיעה לאזור הכותרת: רקע כהה
        const c = document.createElement("canvas"); c.width = 48; c.height = 16;
        const g = c.getContext("2d", { willReadFrequently: true });
        g.drawImage(im, (x0 - left) / k, (y0 - top) / k, (x1 - x0) / k, (y1 - y0) / k, 0, 0, c.width, c.height);
        const d = g.getImageData(0, 0, c.width, c.height).data;
        let sum = 0, n = 0;
        for (let i = 0; i < d.length; i += 4) { sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; n++; }
        stage.classList.toggle("lt", sum / n > 150);
      } catch {}
    };
    im.src = src;
  }
  adaptHead.n = 0;
  window.addEventListener("resize", () => { if (viewer.open) adaptHead(); });

  // הרחבה: אותו מסך בדיוק, רק מתפרס על כל המסך (וגם מסך מלא של הדפדפן כשאפשר)
  function setWide(on) {
    const vw = $("viewer");
    if (!vw) return;
    vw.classList.toggle("wide", on);
    setTimeout(adaptHead, 80);
    const z = $("v-zoom");
    if (z) { z.setAttribute("aria-pressed", on ? "true" : "false"); z.title = on ? "חזרה לגודל רגיל" : "הגדלה למסך מלא"; }
    try {
      if (on && !document.fullscreenElement && vw.requestFullscreen) vw.requestFullscreen().catch(() => {});
      if (!on && document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
    } catch {}
  }
  document.addEventListener("fullscreenchange", () => {
    const vw = $("viewer");
    if (!document.fullscreenElement && vw && vw.classList.contains("wide")) setWide(false);
  });
  function closeViewer() {
    setWide(false);
    viewer.open = false;
    updateBadge();
    cancelAnimationFrame(viewer.raf);
    $("viewer").classList.remove("open");
    $("panel").classList.remove("open");
    document.body.style.overflow = "";
    if (location.pathname !== "/") history.replaceState(null, "", "/");
    renderHome();
  }

  function show(i) {
    if (i < 0) i = 0;
    if (i >= viewer.seq.length) return closeViewer();
    viewer.idx = i;
    viewer.elapsed = 0;
    yt.on = false;
    setPaused(false);
    $("panel").classList.remove("open");
    [...$("bars").children].forEach((bar, j) => (bar.firstChild.style.width = j < i ? "100%" : "0"));
    const item = viewer.seq[i];
    viewer.curAd = null;
    item.type === "news" ? renderNews(item.a) : renderAd(item.ad);
    viewer.start = performance.now();
    cancelAnimationFrame(viewer.raf);
    viewer.raf = requestAnimationFrame(tick);
  }

  // טוענים מראש את הסרטונים הבאים בשקט, כדי שבדיקת הסינון והטעינה יסתיימו עוד לפני שמגיעים אליהם
  const pre = new Map();
  function preloadAhead(i) {
    for (const x of viewer.seq.slice(i + 1, i + 4)) {
      const u = x.type === "news" && x.a.video_url && !/youtube/.test(x.a.video_url) ? x.a.video_url : "";
      if (!u || pre.has(u)) continue;
      const el = document.createElement("video");
      el.preload = "auto"; el.muted = true; el.src = u; el.style.display = "none";
      document.body.appendChild(el); pre.set(u, el);
      if (pre.size > 8) { const [k, old] = pre.entries().next().value; old.remove(); pre.delete(k); }
    }
  }

  function tick(now) {
    if (!viewer.open) return;
    if (viewer.paused || document.hidden) viewer.start = now - viewer.elapsed;
    else {
      viewer.elapsed = now - viewer.start;
      const p = Math.min(1, viewer.elapsed / viewer.dur);
      $("bars").children[viewer.idx].firstChild.style.width = p * 100 + "%";
      if (p >= 1 && !(yt.on && yt.info)) return show(viewer.idx + 1);
    }
    viewer.raf = requestAnimationFrame(tick);
  }

  // כיתוב בתחתית תמונה או סרטון, כמו בסטטוס: עד 3 שורות, ו"עוד" פותח את כל הטקסט.
  function caption(titleHtml, summary, credit, body) {
    return `<div class="s-caption" id="cap"><div class="cap-text" id="cap-text"><b>${titleHtml}</b>${summary ? ` ${esc(summary)}` : ""}</div>${body ? `<div class="cap-body">${esc(body).replace(/\n/g, "<br>")}</div>` : ""}
      <button class="cap-more" id="cap-more" hidden>עוד</button></div>`;
  }
  function setupCaption() {
    const cap = $("cap"), txt = $("cap-text"), more = $("cap-more");
    if (!cap) return;
    requestAnimationFrame(() => { if (txt.scrollHeight > txt.clientHeight + 2 || cap.querySelector(".cap-body")) more.hidden = false; });
    const toggle = (e) => {
      e.stopPropagation();
      const open = cap.classList.toggle("open");
      more.textContent = open ? "פחות" : "עוד";
      setPaused(open);
    };
    more.onclick = toggle;
    txt.onclick = (e) => { if (!more.hidden) toggle(e); };
  }

  // סרטון: משך הסטטוס לפי אורך הסרטון (עד דקה). קול רק בסרטון שהמנהל שמע ואישר.
  let soundOn = true;
  function setupVideo(a) {
    const v = $("s-video");
    if (!v) return;
    viewer.dur = 15000;
    // כמו בהתחלה: הסרטון לא נטען (חסימת סינון/רשת) — מציגים מיד את תמונת הסרטון (נעה) במקומו, בלי תיבה שבורה
    let shown = false;
    const showImage = () => {
      if (shown) return; shown = true;
      const box = v.parentElement;
      if (box && a.image_url) { box.innerHTML = `<img src="${esc(a.image_url)}" alt="">`; const sb = $("sound-btn"); if (sb) sb.remove(); }
    };
    v.onerror = showImage;
    v.addEventListener("error", showImage, { once: true });
    // נחסם בשקט ולא מתחיל להתנגן: אחרי 4 שניות מציגים את התמונה הנעה
    setTimeout(() => { const cur = $("s-video"); if (cur === v && v.isConnected && v.readyState < 3 && v.currentTime === 0 && !v.ended) showImage(); }, 4000);
    const srcEl = v;
    v.onloadedmetadata = () => {
      if (isFinite(v.duration) && v.duration > 0) viewer.dur = Math.min(v.duration, 60) * 1000;
    };
    const btn = $("sound-btn");
    const paint = () => { if (btn) btn.innerHTML = icon(v.muted ? "soundOff" : "soundOn", 24); };
    const play = async () => {
      v.muted = !(soundOn);
      try { await v.play(); }
      catch { v.muted = true; try { await v.play(); } catch {} } // הדפדפן חסם קול: מנגנים בשקט
      paint();
      // הדפדפן חסם את הקול: מסמנים בבירור איך מפעילים אותו
      if (btn && v.muted) { btn.classList.add("hint"); btn.setAttribute("aria-label", "הפעלת קול"); btn.insertAdjacentHTML("beforeend", '<span class="snd-lbl">הפעלת קול</span>'); }
    };
    // הדפדפן חסם קול ברגע הפתיחה: המגע הראשון של הקורא על המסך מפעיל את הקול מיד
    document.addEventListener("pointerdown", (e) => {
      if (!v.isConnected || !v.muted || !soundOn || (e.target.closest && e.target.closest("#sound-btn"))) return;
      v.muted = false; v.play().catch(() => {}); paint();
      if (btn) { btn.classList.remove("hint"); const l = btn.querySelector(".snd-lbl"); if (l) l.remove(); }
    }, { once: true, capture: true });
    if (btn) btn.onclick = (e) => {
      e.stopPropagation();
      soundOn = v.muted;
      v.muted = !soundOn;
      btn.classList.remove("hint"); const l = btn.querySelector(".snd-lbl"); if (l) l.remove();
      if (!v.muted) v.play().catch(() => {});
      paint();
    };
    play();
  }

  // ---------- סרטון מיוטיוב (דרך ה-API של הנגן המוטמע) ----------
  const yt = { on: false, info: false, dur: 0, t: 0, fallback: 0 };
  function ytCmd(func, args = []) {
    const f = $("s-yt");
    if (f && f.contentWindow) f.contentWindow.postMessage(JSON.stringify({ event: "command", func, args, id: "s-yt", channel: "widget" }), "*");
  }
  function setupYt() {
    Object.assign(yt, { on: true, info: false, dur: 0, t: 0 });
    viewer.dur = 30000; // עד שהנגן מדווח על אורך הסרטון
    const f = $("s-yt");
    // מבקשים מהנגן לדווח על מצב וזמן (כמה פעמים, עד שהוא עונה)
    const hello = () => { if (f.contentWindow) f.contentWindow.postMessage(JSON.stringify({ event: "listening", id: "s-yt", channel: "widget" }), "*"); };
    if (f) {
      f.addEventListener("load", () => { hello(); ytCmd("playVideo"); });
      let n = 0; const iv = setInterval(() => { if (!yt.on || yt.info || ++n > 20) return clearInterval(iv); hello(); }, 500);
    }
  }
  window.addEventListener("message", (e) => {
    if (!yt.on || !/^https:\/\/(www\.)?youtube(-nocookie)?\.com$/.test(e.origin || "")) return;
    let d; try { d = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch { return; }
    const info = d && d.info;
    if (!info) return;
    if (info.duration > 0) { yt.dur = info.duration; yt.info = true; }
    if (typeof info.currentTime === "number") yt.t = info.currentTime;
    if (yt.info && yt.dur > 0) {
      viewer.dur = yt.dur * 1000;
      viewer.elapsed = yt.t * 1000;
      viewer.start = performance.now() - viewer.elapsed;
    }
    const last = !info.playlist || info.playlistIndex == null || info.playlistIndex >= info.playlist.length - 1;
    if (info.playerState === 0 && last && viewer.open) show(viewer.idx + 1);
  });

  function setPaused(p) {
    const v = $("s-video");
    if (v) { if (p) v.pause(); else v.play().catch(() => {}); }
    if (yt.on && $("s-yt")) ytCmd(p ? "pauseVideo" : "playVideo");
    const adAu = $("ad-audio");
    if (adAu) { if (p) adAu.pause(); else adAu.play().catch(() => {}); }
    const pb = $("v-pause");
    if (pb) { pb.innerHTML = p ? ICON_PLAY : ICON_PAUSE; pb.setAttribute("aria-label", p ? "המשך" : "עצירה"); }
    viewer.paused = p;
    $("stage").classList.toggle("paused", p && !$("panel").classList.contains("open"));
  }

  function head(face, name, sub, extraClass = "") {
    return `<button class="ico" id="v-back" aria-label="חזרה">${ICON_BACK}</button>
      ${face}<div class="who"><b>${name}</b><small class="${extraClass}">${sub}</small></div>
      <button class="ico" id="v-zoom" aria-label="הגדלה למסך מלא" title="הגדלה למסך מלא">${icon("expand", 22, 2)}</button>
      <button class="ico" id="v-list" aria-label="כל העדכונים" title="כל העדכונים">${icon("list", 22, 2)}</button>
      <button class="ico" id="v-pause" aria-label="עצירה">${ICON_PAUSE}</button>
      <button class="ico" id="v-menu" aria-label="אפשרויות">${ICON_DOTS}</button>`;
  }

  // ---------- סטטוס של מבזק ----------
  function renderNews(a) {
    const cat = CATEGORIES[a.category] || CATEGORIES.general;
    const len = (a.title || "").length + (a.summary || "").length + (a.impact || "").length;
    viewer.dur = Math.max(6000, Math.min(14000, 4000 + len * 40)) * speedFactor();
    seen.add(sk(a));
    save("nayes_seen", [...seen].slice(-400));
    updateBadge();
    history.replaceState(null, "", articleUrl(a));

    $("stage").style.setProperty("--solid", a.is_breaking ? COLORS.hot : COLORS[a.category] || COLORS.general);
    $("s-head").innerHTML = head(
      `<div class="av plain" style="--s:38px"><span class="face logo">נ</span></div>`,
      "נייעס סטטוס",
      `${esc(timeLabel(a.published_at))} · ${esc(cat.name)}`,
    );

    const sumBody = /^summary-/.test(a.slug || "") ? a.body : "";
    const title = esc(a.title);
    const hotTag = a.is_breaking ? `<span class="hot-pill">${icon("hot", 15, 2)} דחוף</span>` : "";
    const yt = /^https:\/\/www\.youtube-nocookie\.com\/embed\/([A-Za-z0-9_-]{11}(\?playlist=[A-Za-z0-9_,-]+)?|videoseries\?list=[A-Za-z0-9_-]+)$/.test(a.video_url || "");
    document.getElementById("stage").classList.toggle("has-yt", yt);
    const isSum = /^summary-/.test(a.slug || "");
    const sumLines = (a.body || "").split(/\n+/).map((t) => t.trim()).filter(Boolean);
    const sumParas = sumLines.map((t) => /^\d{1,2}:\d{2}\s*[-–]\s*\d{1,2}:\d{2}$/.test(t) ? `<h3>${esc(t)}</h3>` : `<p>${esc(t)}</p>`).join("");
    if (isSum) viewer.dur = Math.max(25000, 3000 + sumLines.join(" ").length * 45) * speedFactor();
    $("s-media").innerHTML = isSum
      ? `<div class="s-text sum"><h2>${title}</h2>${a.summary ? `<p class="sum-lead">${esc(a.summary)}</p>` : ""}${sumParas}</div>`
      : yt
      ? `<div class="s-img s-yt"><iframe id="s-yt" src="${esc(a.video_url)}${a.video_url.includes("?") ? "&" : "?"}rel=0&modestbranding=1&playsinline=1&autoplay=1&enablejsapi=1&origin=${encodeURIComponent(location.origin)}" title="${title}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>
         ${caption(title, a.summary, a.image_credit, sumBody)}`
      : a.video_url
      ? `<div class="s-img"><video id="s-video" src="${esc(a.video_url)}" ${a.image_url ? `poster="${esc(a.image_url)}"` : ""} playsinline muted preload="auto"></video></div>
         <button class="ico sound-btn" id="sound-btn" aria-label="קול"></button>
         ${caption(title, a.summary, a.image_credit, sumBody)}`
      : a.image_url
      ? `<div class="s-img"><img src="${esc(a.image_url)}" alt=""></div>
         ${caption(title, a.summary, a.image_credit, sumBody)}`
      : `<div class="s-text fade">${hotTag}<h2>${title}</h2>${a.summary ? `<p>${esc(a.summary)}</p>` : ""}
         ${a.impact ? `<p class="tip">מה זה אומר עליך? ${esc(a.impact)}</p>` : ""}</div>`;
    setupVideo(a);
    setupCaption();
    adaptHead();
    { const z = $("v-zoom"); if (z) z.hidden = false; }
    if (yt) setupYt(); // סרטון מיוטיוב: מתנגן לבד, הפס מתקדם לפי הסרטון, ובסופו עוברים לסטטוס הבא

    $("s-foot").innerHTML = `
      <button class="chev" id="chev" aria-label="עוד">${ICON_CHEV}</button>
      <div class="reply-row">
        <button class="reply" id="reply"><span class="em">${icon("smile", 24, 1.6)}</span>השב</button>
        <button class="heart" id="rpt" aria-label="דיווח" title="דיווח על העדכון"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/></svg></button>
        <button class="heart" id="fwd" aria-label="שיתוף">${icon("share", 24, 1.8)}</button>
        <button class="heart ${myRx[a.slug] === HEART ? "on" : ""}" id="heart" aria-label="אהבתי">${ICON_HEART}</button>
      </div>`;

    const paragraphs = String(a.body || "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
    $("panel").innerHTML = `
      <div class="quick">${QUICK.map((e) => `<button class="${myRx[a.slug] === e ? "mine" : ""}" data-e="${e}" aria-label="${e}">${emo(e)}</button>`).join("")}</div>
      ${paragraphs.length || a.source_name || a.image_credit ? `<div class="details">
        ${paragraphs.map((p) => `<p>${esc(p).replace(/https:\/\/[^\s<"]+/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer" dir="ltr" style="color:#53bdeb;text-decoration:underline;word-break:break-all">${u.replace(/^https:\/\/(www\.)?/, "")}</a>`)}</p>`).join("")}
        ${a.source_name ? `<div class="src">מקור: ${esc(a.source_name)}</div>` : ""}
        ${a.image_credit ? `<div class="src" style="opacity:.6;font-size:12px">${esc(a.image_credit)}</div>` : ""}
      </div>` : ""}
      <div class="acts">
        <button id="wa">${icon("whatsapp", 20)}<span>וואטסאפ</span></button>
        <button id="send">${icon("share", 20)}<span>מייל ועוד</span></button>
        <button id="copy">${icon("link", 20)}<span>העתקת קישור</span></button>
        <button id="report"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/></svg><span>דיווח</span></button>
        <button id="p-close">${icon("close", 20)}<span>סגירה</span></button>
      </div>`;

    wire();
    $("reply").onclick = openPanel;
    $("chev").onclick = openPanel;
    $("v-menu").onclick = openPanel;
    $("heart").onclick = (e) => { e.stopPropagation(); reactWith(a, HEART); };
    $("panel").querySelectorAll("[data-e]").forEach((b) => (b.onclick = () => reactWith(a, b.dataset.e)));
    $("rpt").onclick = (e) => { e.stopPropagation(); openPanel(); $("report").click(); };
    $("report").onclick = (e) => {
      e.stopPropagation();
      const REASONS = ["טעות בעובדות", "התמונה או הסרטון לא קשורים", "תוכן לא הולם", "כפילות", "אחר"];
      $("panel").innerHTML = `<div class="details" style="display:block">
        <p style="font-weight:700;margin:0 0 8px">דיווח על העדכון</p>
        <div id="rp-reasons" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px">${REASONS.map((r, i) => `<button type="button" class="rp-r" data-r="${esc(r)}" style="background:rgba(255,255,255,.12);color:#fff;border:1px solid rgba(255,255,255,.25);border-radius:14px;padding:6px 12px;font-size:14px;cursor:pointer">${esc(r)}</button>`).join("")}</div>
        <textarea id="rp-text" maxlength="500" placeholder="פרטים (לא חובה)" style="width:100%;min-height:56px;border-radius:10px;border:0;padding:8px;font:inherit;box-sizing:border-box"></textarea>
        <div class="acts" style="margin-top:8px"><button id="rp-send">שליחה</button><button id="rp-cancel">ביטול</button></div>
        <p id="rp-msg" style="margin:6px 0 0;font-size:14px"></p></div>`;
      let reason = "";
      $("panel").querySelectorAll(".rp-r").forEach((b) => (b.onclick = (ev) => { ev.stopPropagation(); reason = b.dataset.r; $("panel").querySelectorAll(".rp-r").forEach((x) => (x.style.background = x === b ? "#1f9d55" : "rgba(255,255,255,.12)")); }));
      $("rp-cancel").onclick = (ev) => { ev.stopPropagation(); show(viewer.idx); setTimeout(openPanel, 50); };
      $("rp-send").onclick = async (ev) => {
        ev.stopPropagation();
        if (!reason) { $("rp-msg").textContent = "נא לבחור סיבה"; return; }
        $("rp-msg").textContent = "שולח...";
        try {
          const r = await fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ topic: "report", body: `דיווח: ${reason}\nעדכון: ${a.title}\nhttps://${location.host}/article/${a.slug}\n${$("rp-text").value}` }) });
          const d = await r.json().catch(() => ({}));
          $("rp-msg").textContent = r.ok ? "תודה, הדיווח התקבל ✓" : (d.error || "השליחה נכשלה, נסו שוב");
          if (r.ok) setTimeout(closePanel, 1500);
        } catch { $("rp-msg").textContent = "השליחה נכשלה, נסו שוב"; }
      };
    };
    $("copy").onclick = async (e) => {
      try { await navigator.clipboard.writeText(location.origin + articleUrl(a)); e.currentTarget.querySelector("span").textContent = "הועתק"; } catch {}
    };
    $("p-close").onclick = closePanel;
    $("send").onclick = () => shareArticle(a);
    $("wa").onclick = () => shareWhatsApp(a);
    $("fwd").onclick = (e) => { e.stopPropagation(); setPaused(true); shareArticle(a); };
  }

  // ---------- שיתוף ----------
  const shareOpts = (a) => ({ title: a.title, text: `${a.title}${a.summary ? "\n" + a.summary : ""}\n\nנייעס סטטוס, רק מה ששווה לדעת:`, url: location.origin + articleUrl(a) });
  function shareWhatsApp(a) {
    const o = shareOpts(a);
    window.open(`https://wa.me/?text=${encodeURIComponent(o.text + "\n" + o.url)}`, "_blank", "noopener");
  }
  async function shareArticle(a) { openShare(shareOpts(a)); }

  function reactWith(a, emoji) {
    flyer(emoji);
    closePanel();
    const prev = myRx[a.slug];
    const h = $("heart");
    if (emoji === HEART && h) { h.classList.add("on", "pop"); setTimeout(() => h.classList.remove("pop"), 450); }
    if (prev) return; // תגובה אחת לכל סטטוס
    myRx[a.slug] = emoji;
    save("nayes_rx", myRx);
    react(a.slug, emoji).catch(() => {});
  }

  function flyer(emoji) {
    const f = document.createElement("span");
    f.className = "flyer";
    f.innerHTML = emo(emoji, "emo fly");
    $("stage").appendChild(f);
    setTimeout(() => f.remove(), 1100);
  }

  // ---------- סטטוס ממומן ----------
  function renderAd(ad) {
    setTimeout(() => { const z = $("v-zoom"); if (z) z.hidden = true; }, 0);
    viewer.dur = 7000 * speedFactor();
    const color = ad.color || "#243640";
    $("stage").style.setProperty("--solid", color);
    $("s-head").innerHTML = head(
      `<div class="av plain" style="--s:38px"><span class="face" style="background:#fff;color:${esc(color)};font-weight:800;font-size:16px">${esc((ad.advertiser || "?").trim()[0])}</span></div>`,
      esc(ad.advertiser),
      "ממומן",
      "spon-tag",
    );
    const isAnim = /-anim\.webp(\?|$)/i.test(ad.image_url || "");
    const audioUrl = isAnim ? ad.image_url.replace(/\.webp(\?.*)?$/i, ".mp4") : "";
    const isVideo = /\.(mp4|webm)(\?|$)/i.test(ad.image_url || "");
    const poster = isVideo ? ad.image_url.replace(/\.(mp4|webm)(\?.*)?$/i, ".jpg") : "";
    const host = (() => { try { return new URL(ad.link).host.replace(/^www\./, ""); } catch { return ""; } })();
    const cap = `<div class="s-caption"><b>${esc(ad.title)}</b>${ad.text ? `<span>${esc(ad.text)}</span>` : ""}${host ? `<a class="ad-link" href="${esc(adHref(ad))}" target="_blank" rel="noopener sponsored">${esc(host)} ↗</a>` : ""}</div>`;
    viewer.curAd = ad;
    $("s-media").innerHTML = isAnim
      ? `<div class="s-img ad-pan"><img src="${esc(ad.image_url)}" alt=""></div>
         <audio id="ad-audio" src="${esc(audioUrl)}" loop preload="auto"></audio>
         <button class="ico sound-btn" id="sound-btn" aria-label="קול"></button>
         <div class="ad-tap" id="ad-tap"></div>${cap}`
      : isVideo
      ? `<div class="s-img"><video id="s-video" src="${esc(ad.image_url)}" poster="${esc(poster)}" playsinline muted preload="auto"></video></div>
         <button class="ico sound-btn" id="sound-btn" aria-label="קול"></button>
         <div class="ad-tap" id="ad-tap"></div>${cap}`
      : ad.image_url
      ? `<div class="s-img"><img src="${esc(ad.image_url)}" alt=""></div><div class="ad-tap" id="ad-tap"></div>${cap}`
      : `<div class="s-text fade"><h2>${esc(ad.title)}</h2>${ad.text ? `<p>${esc(ad.text)}</p>` : ""}${host ? `<p class="ad-link">${esc(host)} ↗</p>` : ""}</div><div class="ad-tap" id="ad-tap"></div>`;
    if (isAnim) {
      // תמונה מונפשת + שיר ברקע: הקורא פתח את המודעה בלחיצה, ולכן הדפדפן מאשר ניגון
      viewer.dur = 17200 * speedFactor();
      const au = $("ad-audio"), btn = $("sound-btn");
      const paint = () => { if (btn) btn.innerHTML = icon(au.muted || au.paused ? "soundOff" : "soundOn", 24); };
      au.addEventListener("loadedmetadata", () => { if (isFinite(au.duration) && au.duration > 0) viewer.dur = Math.min(au.duration, 60) * 1000; });
      au.play().then(paint, () => { au.muted = true; au.play().catch(() => {}); paint(); });
      if (btn) btn.onclick = (e) => { e.stopPropagation(); au.muted = !au.muted; if (!au.muted) au.play().catch(() => {}); paint(); };
      paint();
    }
    if (isVideo) {
      setupVideo({ video_sound: true }); // מודעת וידאו: מתנגנת עם הקול שלה (נפתחת בלחיצה של הקורא)
      // אם הסרטון לא נטען (חסימה, רשת): מציגים את התמונה של המודעה במקום תיבה שבורה
      const v = $("s-video");
      v.addEventListener("error", () => {
        const box = v.parentElement; const sb = $("sound-btn"); if (sb) sb.remove();
        box.innerHTML = `<img src="${esc(poster)}" alt="">`;
        viewer.dur = 7000 * speedFactor();
      });
    }
    $("s-foot").innerHTML = ""; // בלי כפתור: כל לחיצה על המודעה פותחת את האתר
    $("panel").innerHTML = "";
    wire();
    $("v-menu").onclick = (e) => e.stopPropagation();
  }

  // בסטטוס אין מודעות בצד המסך
  function renderSide() {
    $("v-side").style.display = "none";
    $("v-side").innerHTML = "";
  }

  // ---------- שליטה ----------
  function wire() {
    $("v-back").onclick = (e) => { e.stopPropagation(); closeViewer(); };
  }
  function openPanel() {
    if (!$("panel").innerHTML) return;
    $("panel").classList.add("open");
    setPaused(true);
  }
  function closePanel() {
    $("panel").classList.remove("open");
    setPaused(false);
  }


  // ---------- הגדלה למסך מלא: תמונה/סרטון, עם זום, גרירה וסגירה נגישה ----------
  const lb = { el: null, scale: 1, x: 0, y: 0, pts: new Map(), pinch0: 0, scale0: 1, drag: null, wasPaused: false };
  function openLightbox() {
    const item = viewer.seq[viewer.idx];
    if (!item || item.type !== "news") return;
    const a = item.a;
    const media = a.video_url && !/youtube/.test(a.video_url)
      ? `<video id="lb-media" src="${esc(a.video_url)}" ${a.image_url ? `poster="${esc(a.image_url)}"` : ""} controls autoplay playsinline></video>`
      : a.image_url ? `<img id="lb-media" src="${esc(a.image_url)}" alt="${esc(a.title)}" draggable="false">` : "";
    if (!media) return;
    lb.wasPaused = viewer.paused; setPaused(true);
    let el = $("lb");
    if (!el) { el = document.createElement("div"); el.id = "lb"; el.className = "lb"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "תצוגה מוגדלת"); document.body.appendChild(el); }
    el.innerHTML = `<div class="lb-card" id="lb-card">
        <div class="lb-title" id="lb-title" title="גררו להזזת החלון"><span>${esc(a.title)}</span>
          <button class="lb-x" id="lb-x" aria-label="סגירה">${icon("close", 22, 2.2)}</button></div>
        <div class="lb-stage" id="lb-stage">${media}</div>
        <div class="lb-bar" role="toolbar" aria-label="כלי תצוגה">
          <button id="lb-out" aria-label="הקטנה">${icon("minus", 24, 2.2)}</button>
          <button id="lb-reset" aria-label="גודל מקורי" class="lb-pct">100%</button>
          <button id="lb-in" aria-label="הגדלה">${icon("plus", 24, 2.2)}</button>
          <button id="lb-full" aria-label="מסך מלא">${icon("expand", 22, 2)}</button>
        </div></div>`;
    el.classList.add("open"); lb.el = el; lb.scale = 1; lb.x = 0; lb.y = 0; lbApply();
    $("lb-x").focus();
    $("lb-x").onclick = closeLightbox;
    el.onclick = (e) => { if (e.target === el) closeLightbox(); };
    $("lb-full").onclick = () => { const c = $("lb-card"); c.classList.toggle("full"); c.style.transform = ""; lb.cx = lb.cy = 0; };
    lb.cx = lb.cy = 0;
    $("lb-title").addEventListener("pointerdown", (e) => {
      if (e.target.closest("button") || $("lb-card").classList.contains("full")) return;
      const sx = e.clientX - lb.cx, sy = e.clientY - lb.cy, t = $("lb-title");
      t.setPointerCapture(e.pointerId); t.classList.add("grab");
      const mv = (ev) => { lb.cx = ev.clientX - sx; lb.cy = ev.clientY - sy; $("lb-card").style.transform = `translate(${lb.cx}px, ${lb.cy}px)`; };
      const end = () => { t.classList.remove("grab"); t.removeEventListener("pointermove", mv); t.removeEventListener("pointerup", end); t.removeEventListener("pointercancel", end); };
      t.addEventListener("pointermove", mv); t.addEventListener("pointerup", end); t.addEventListener("pointercancel", end);
    });
    $("lb-in").onclick = () => lbZoom(1.4);
    $("lb-out").onclick = () => lbZoom(1 / 1.4);
    $("lb-reset").onclick = () => { lb.scale = 1; lb.x = 0; lb.y = 0; lbApply(); };
    { const c = $("lb-card"); if (c) { c.classList.add("full", "pop"); setTimeout(() => c.classList.remove("pop"), 400); } }
    $("lb-stage").addEventListener("click", (e) => { if (e.target.id === "lb-stage" && lb.scale === 1) closeLightbox(); });
    const st = $("lb-stage");
    
    st.ondblclick = (e) => { if (e.target.tagName === "VIDEO") return; if (lb.scale > 1) { lb.scale = 1; lb.x = lb.y = 0; } else lb.scale = 2.5; lbApply(); };
    st.addEventListener("wheel", (e) => { e.preventDefault(); lbZoom(e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });
    st.addEventListener("pointerdown", (e) => {
      if (e.target.tagName === "VIDEO" && lb.scale === 1) return;
      lb.pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (lb.pts.size === 2) { const [p, q] = [...lb.pts.values()]; lb.pinch0 = Math.hypot(p[0] - q[0], p[1] - q[1]); lb.scale0 = lb.scale; lb.drag = null; }
      else if (lb.scale > 1) lb.drag = { x: e.clientX - lb.x, y: e.clientY - lb.y };
    });
    st.addEventListener("pointermove", (e) => {
      if (!lb.pts.has(e.pointerId)) return;
      lb.pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (lb.pts.size === 2 && lb.pinch0) { const [p, q] = [...lb.pts.values()]; lb.scale = Math.min(6, Math.max(1, lb.scale0 * Math.hypot(p[0] - q[0], p[1] - q[1]) / lb.pinch0)); lbApply(); }
      else if (lb.drag && lb.scale > 1) { lb.x = e.clientX - lb.drag.x; lb.y = e.clientY - lb.drag.y; lbApply(); }
    });
    const up = (e) => { lb.pts.delete(e.pointerId); if (lb.pts.size < 2) lb.pinch0 = 0; if (!lb.pts.size) lb.drag = null; if (lb.scale === 1) { lb.x = lb.y = 0; lbApply(); } };
    st.addEventListener("pointerup", up); st.addEventListener("pointercancel", up);
  }
  function lbApply() {
    const m = $("lb-media"); if (!m) return;
    m.style.transform = `translate(${lb.x}px, ${lb.y}px) scale(${lb.scale})`;
    const pct = $("lb-reset"); if (pct) pct.textContent = Math.round(lb.scale * 100) + "%";
  }
  function lbZoom(f) { lb.scale = Math.min(6, Math.max(1, lb.scale * f)); if (lb.scale === 1) { lb.x = lb.y = 0; } lbApply(); }
  function closeLightbox() {
    const el = $("lb"); if (!el || !el.classList.contains("open")) return;
    el.classList.remove("open"); el.innerHTML = "";
    if (!lb.wasPaused) setPaused(false);
  }

  // ---------- מעבר מהיר בין העדכונים: רשימת כל הסטטוסים, פס התקדמות לחיץ וגלגלת ----------
  function openQuickList() {
    let el = $("qlist");
    if (!el) { el = document.createElement("div"); el.id = "qlist"; el.className = "qlist"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "כל העדכונים"); $("viewer").appendChild(el); }
    el.innerHTML = `<div class="ql-head"><b>כל העדכונים</b><span>${viewer.seq.filter((x) => x.type === "news").length}</span><button class="ico" id="ql-x" aria-label="סגירה">${icon("close", 24, 2)}</button></div>
      <div class="ql-list">${viewer.seq.map((x, i) => {
        if (x.type !== "news") return `<button class="ql-row ql-ad" data-i="${i}"><span class="ql-th"></span><span class="ql-t"><b>מודעה</b></span></button>`;
        const a = x.a; const unseen = !seen.has(sk(a));
        return `<button class="ql-row${i === viewer.idx ? " cur" : ""}" data-i="${i}" ${i === viewer.idx ? 'aria-current="true"' : ""}>
          <span class="ql-th">${a.image_url ? `<img src="${esc(a.image_url)}" alt="" loading="lazy">` : ""}${a.video_url ? '<i class="ql-play"></i>' : ""}</span>
          <span class="ql-t"><b>${esc(a.title)}</b><small>${esc(timeLabel(a.published_at))}${unseen ? ' · <em>חדש</em>' : ""}</small></span></button>`;
      }).join("")}</div>`;
    el.classList.add("open"); setPaused(true);
    const cur = el.querySelector(".cur"); if (cur) cur.scrollIntoView({ block: "center" });
    $("ql-x").onclick = closeQuickList;
    el.querySelectorAll(".ql-row").forEach((b) => (b.onclick = () => { closeQuickList(true); show(Number(b.dataset.i)); }));
  }
  function closeQuickList(jumped) { const el = $("qlist"); if (!el || !el.classList.contains("open")) return; el.classList.remove("open"); if (jumped !== true) setPaused(false); }
  $("bars").addEventListener("click", (e) => { const i = e.target.closest("i"); if (!i) return; e.stopPropagation(); show([...$("bars").children].indexOf(i)); });
  let wheelAt = 0;
  $("stage").addEventListener("wheel", (e) => { if (e.target.closest && e.target.closest(".s-text.sum")) { setPaused(true); return; } if (!viewer.open || $("panel").classList.contains("open") || Date.now() - wheelAt < 450 || Math.abs(e.deltaY) < 8) return; wheelAt = Date.now(); show(viewer.idx + (e.deltaY > 0 ? 1 : -1)); }, { passive: true });
  $("v-x").onclick = closeViewer;
  // כפתור עצירה / המשך (גם רווח במקלדת, או לחיצה ארוכה על המסך)
  document.addEventListener("click", (e) => {
    if (e.target.closest && e.target.closest("#v-pause")) { e.stopPropagation(); setPaused(!viewer.paused); $("stage").classList.remove("paused"); }
    else if (e.target.closest && e.target.closest("#v-zoom")) { e.stopPropagation(); setWide(!$("viewer").classList.contains("wide")); }
    else if (e.target.closest && e.target.closest("#v-list")) { e.stopPropagation(); openQuickList(); }
  }, true);
  $("arr-prev").onclick = () => show(viewer.idx - 1);
  $("arr-next").onclick = () => show(viewer.idx + 1);

  let downAt = 0, downY = 0, downX = 0, held = false, holdTimer = 0;
  const stage = $("stage");

  stage.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button, a, .panel, #bars, #qlist")) return;
    if (e.target.closest(".s-text.sum")) { downAt = 0; setPaused(true); return; }
    downAt = Date.now(); downY = e.clientY; downX = e.clientX; held = false;
    holdTimer = setTimeout(() => { held = true; setPaused(true); }, 200);
  });
  stage.addEventListener("pointerup", (e) => {
    clearTimeout(holdTimer);
    if (!downAt) return;
    const dy = e.clientY - downY, dx = e.clientX - downX;
    downAt = 0;
    if (held) { setPaused(false); return; }
    if ($("panel").classList.contains("open")) { if (!e.target.closest(".panel")) closePanel(); return; }
    if (dy > 90 && Math.abs(dx) < 80) return closeViewer();
    if (dy < -70 && Math.abs(dx) < 80) return openPanel();
    if (Math.abs(dx) > 60) return show(viewer.idx + (dx > 0 ? 1 : -1));
    if (viewer.curAd) { window.open(adHref(viewer.curAd), "_blank", "noopener"); return; }
    if (!viewer.curAd && !e.target.closest("button, a, input, textarea, .s-yt, .s-caption, .panel, #s-head, #s-foot, #bars, .qlist, .s-text") && (e.target.closest("#s-media") || e.target.closest(".tap") && Math.abs(dx) < 10 && e.clientX > innerWidth * 0.16 && e.clientX < innerWidth * 0.84 || e.target.id === "stage")) { const it = viewer.seq[viewer.idx]; if (it && it.type === "news" && (it.a.image_url || (it.a.video_url && !/youtube/.test(it.a.video_url)))) return openLightbox(); }
        if (e.target.closest("#tap-prev")) show(viewer.idx - 1);
    else if (e.target.closest("#tap-next")) show(viewer.idx + 1);
  });
  stage.addEventListener("pointercancel", () => { clearTimeout(holdTimer); downAt = 0; if (held) setPaused(false); });

  // חלון עזרה לקיצורי מקלדת
  const help = document.createElement("div");
  help.className = "kbd-help";
  help.innerHTML = `<div role="dialog" aria-label="קיצורי מקלדת"><h3>קיצורי מקלדת</h3>
    <div><kbd>←</kbd> / <kbd>J</kbd> הבא</div><div><kbd>→</kbd> / <kbd>K</kbd> הקודם</div>
    <div><kbd>רווח</kbd> השהיה / המשך</div><div><kbd>F</kbd> מסך מלא</div>
    <div><kbd>↑</kbd> פתיחת הידיעה המלאה</div><div><kbd>Home</kbd> / <kbd>End</kbd> ראשון / אחרון</div>
    <div><kbd>/</kbd> או <kbd>Ctrl+K</kbd> חיפוש</div><div><kbd>Esc</kbd> סגירה</div><div><kbd>?</kbd> חלון זה</div></div>`;
  help.onclick = () => help.classList.remove("open");
  document.body.appendChild(help);
  document.addEventListener("keydown", (e) => {
    const t = e.target, typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
    if (help.classList.contains("open")) { help.classList.remove("open"); e.preventDefault(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openSearch(); return; }
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "?") { help.classList.add("open"); return; }
    if (e.key === "/" && !viewer.open) { e.preventDefault(); openSearch(); return; }
    if ((e.key === "f" || e.key === "F" || e.key === "ב") && viewer.open) { e.preventDefault(); setWide(!$("viewer").classList.contains("wide")); return; }
  });
  document.addEventListener("keydown", (e) => {
    if (!viewer.open) return;
    if ($("lb") && $("lb").classList.contains("open")) {
      if (e.key === "Escape") closeLightbox(); else if (e.key === "+" || e.key === "=") lbZoom(1.4); else if (e.key === "-") lbZoom(1 / 1.4); else if (e.key === "0") { lb.scale = 1; lb.x = lb.y = 0; lbApply(); }
      return;
    }
    if ($("qlist") && $("qlist").classList.contains("open")) { if (e.key === "Escape") closeQuickList(); return; }
    if (e.key === "PageDown" || e.key === "j") return show(viewer.idx + 1);
    if (e.key === "PageUp" || e.key === "k") return show(viewer.idx - 1);
    if (e.key === "Home") return show(0);
    if (e.key === "End") return show(viewer.seq.length - 1);
    if (e.key === "Escape") $("panel").classList.contains("open") ? closePanel() : closeViewer();
    else if (e.key === "ArrowLeft") show(viewer.idx + 1);
    else if (e.key === "ArrowRight") show(viewer.idx - 1);
    else if (e.key === " ") { e.preventDefault(); setPaused(!viewer.paused); }
    else if (e.key === "ArrowUp") openPanel();
  });
})();
