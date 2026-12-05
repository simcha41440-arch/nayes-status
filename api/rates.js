// GET /api/rates → שערי מטבע חיים (שוק, מתעדכנים כל דקה), השער היציג של בנק ישראל, ומטבעות דיגיטליים
const FIAT = [
  ["USD", "דולר אמריקאי", "🇺🇸", "ILS=X", 1], ["EUR", "אירו", "🇪🇺", "EURILS=X", 1], ["GBP", "לירה שטרלינג", "🇬🇧", "GBPILS=X", 1],
  ["CHF", "פרנק שוויצרי", "🇨🇭", "CHFILS=X", 1], ["JPY", "ין יפני", "🇯🇵", "JPYILS=X", 100], ["CAD", "דולר קנדי", "🇨🇦", "CADILS=X", 1],
  ["AUD", "דולר אוסטרלי", "🇦🇺", "AUDILS=X", 1], ["CNY", "יואן סיני", "🇨🇳", "CNYILS=X", 1], ["RUB", "רובל רוסי", "🇷🇺", "RUBILS=X", 1],
  ["TRY", "לירה טורקית", "🇹🇷", "TRYILS=X", 1], ["DKK", "כתר דני", "🇩🇰", "DKKILS=X", 1], ["NOK", "כתר נורבגי", "🇳🇴", "NOKILS=X", 1],
  ["SEK", "כתר שוודי", "🇸🇪", "SEKILS=X", 1], ["ZAR", "ראנד דרום אפריקאי", "🇿🇦", "ZARILS=X", 1], ["JOD", "דינר ירדני", "🇯🇴", "JODILS=X", 1],
  ["EGP", "לירה מצרית", "🇪🇬", "EGPILS=X", 1],
];
const COMMODITIES = [["GOLD", "זהב (אונקיה)", "🥇", "GC=F"], ["SILVER", "כסף (אונקיה)", "🥈", "SI=F"], ["OIL", "נפט ברנט (חבית)", "🛢️", "BZ=F"]];
const CRYPTO = [
  ["bitcoin", "ביטקוין", "BTC"], ["ethereum", "את'ריום", "ETH"], ["tether", "טת'ר", "USDT"], ["binancecoin", "BNB", "BNB"],
  ["solana", "סולנה", "SOL"], ["ripple", "XRP", "XRP"], ["usd-coin", "USDC", "USDC"], ["dogecoin", "דוג'קוין", "DOGE"],
  ["cardano", "קרדנו", "ADA"], ["tron", "טרון", "TRX"], ["litecoin", "לייטקוין", "LTC"], ["avalanche-2", "אבלאנץ'", "AVAX"],
];
const UA = { "User-Agent": "Mozilla/5.0 (compatible; NayesStatus/1.0)" };

async function yahoo(sym) {
  const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=1d&range=1d`, { headers: UA });
  if (!r.ok) return null;
  const m = (await r.json()).chart?.result?.[0]?.meta;
  if (!m || !m.regularMarketPrice) return null;
  // השינוי היומי: לעומת סגירת יום המסחר הקודם
  if (typeof m.regularMarketChangePercent === "number") {
    return { price: m.regularMarketPrice, change: m.regularMarketChangePercent, time: m.regularMarketTime ? new Date(m.regularMarketTime * 1000).toISOString() : null };
  }
  const prev = m.previousClose || m.chartPreviousClose;
  return {
    price: m.regularMarketPrice,
    change: prev ? ((m.regularMarketPrice - prev) / prev) * 100 : 0,
    time: m.regularMarketTime ? new Date(m.regularMarketTime * 1000).toISOString() : null,
  };
}

const RANGES = { "1d": ["1d", "5m", 1], "5d": ["5d", "30m", 7], "1mo": ["1mo", "1d", 30], "6mo": ["6mo", "1d", 180], "1y": ["1y", "1d", 365] };
async function series(sym, range) {
  const [rg, iv] = RANGES[range] || RANGES["1mo"];
  let r = null;
  for (let i = 0; i < 3; i++) {
    r = await fetch(`https://query${i % 2 ? 2 : 1}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=${iv}&range=${rg}`, { headers: UA }).catch(() => null);
    if (r && r.ok) break;
    await new Promise((x) => setTimeout(x, 400 * (i + 1)));
  }
  if (!r || !r.ok) return [];
  const res = (await r.json()).chart?.result?.[0];
  const ts = res?.timestamp || [], cl = res?.indicators?.quote?.[0]?.close || [];
  const out = [];
  ts.forEach((t, i) => { if (cl[i] != null) out.push([t * 1000, cl[i]]); });
  return out;
}

// היסטוריה לגרפים: ?hist=USD&range=1mo   |   ?spark=1 (גרף קטן לכל שורה)
async function historyApi(req, res) {
  const { hist, range = "1mo", spark } = req.query;
  if (spark) {
    const items = [...FIAT.map((f) => [f[0], f[3], f[4]]), ...COMMODITIES.map((c) => [c[0], c[3], 1])];
    const [ys, cg] = await Promise.all([
      Promise.all(items.map(([, sym, unit]) => series(sym, "1mo").then((a) => a.map((x) => +(x[1] * unit).toFixed(4))).catch(() => []))),
      fetch(`https://api.coingecko.com/api/v3/coins/markets?vs_currency=ils&ids=${CRYPTO.map((c) => c[0]).join(",")}&sparkline=true`, { headers: UA }).then((r) => r.json()).catch(() => []),
    ]);
    const out = {};
    items.forEach(([code], i) => { if (ys[i].length) out[code] = ys[i]; });
    for (const c of Array.isArray(cg) ? cg : []) {
      const meta = CRYPTO.find((x) => x[0] === c.id);
      if (meta && c.sparkline_in_7d?.price) out[meta[2]] = c.sparkline_in_7d.price.filter((_, i) => i % 4 === 0).map((v) => +v.toFixed(6));
    }
    res.setHeader("Cache-Control", Object.keys(out).length > 5 ? "public, s-maxage=600, stale-while-revalidate=1200" : "no-store");
    return res.status(200).json(out);
  }
  const code = String(hist);
  let points = [], cur = "₪";
  const f = FIAT.find((x) => x[0] === code), m = COMMODITIES.find((x) => x[0] === code), c = CRYPTO.find((x) => x[2] === code);
  if (f) points = (await series(f[3], range).catch(() => [])).map(([t, v]) => [t, v * f[4]]);
  else if (m) { points = await series(m[3], range).catch(() => []); cur = "$"; }
  else if (c) {
    const days = (RANGES[range] || RANGES["1mo"])[2];
    const d = await fetch(`https://api.coingecko.com/api/v3/coins/${c[0]}/market_chart?vs_currency=ils&days=${days}`, { headers: UA }).then((r) => r.json()).catch(() => ({}));
    points = d.prices || [];
    // CoinGecko מגביל קצב לפעמים: גיבוי מ-Yahoo (מטבע-דולר) כפול שער הדולר
    if (!points.length) {
      const [usd, ils] = await Promise.all([series(`${c[2]}-USD`, range).catch(() => []), series(FIAT[0][3], "5d").catch(() => [])]);
      const k = ils.length ? ils[ils.length - 1][1] * FIAT[0][4] : 0;
      if (usd.length && k) points = usd.map(([t, v]) => [t, v * k]);
    }
  }
  // דילול: עד כ-240 נקודות
  const step = Math.max(1, Math.ceil(points.length / 240));
  points = points.filter((_, i) => i % step === 0 || i === points.length - 1).map(([t, v]) => [t, +v.toFixed(5)]);
  // תשובה ריקה לא נשמרת במטמון (כדי שכשל רגעי לא יישאר)
  res.setHeader("Cache-Control", points.length ? `public, s-maxage=${range === "1d" ? 120 : 600}, stale-while-revalidate=600` : "no-store");
  res.status(points.length ? 200 : 404).json({ code, currency: cur, range, points });
}

const GEO = {
  "ירושלים": [31.7683, 35.2137], "בני ברק": [32.0809, 34.8338], "בית שמש": [31.7304, 34.9886], "מודיעין עילית": [31.9335, 35.0425],
  "ביתר עילית": [31.6962, 35.1131], "אלעד": [32.0526, 34.9507], "אשדוד": [31.8044, 34.6553], "חריש": [32.4584, 35.0488],
  "רכסים": [32.7457, 35.1021], "צפת": [32.9646, 35.4960], "טבריה": [32.7922, 35.5312], "נתיבות": [31.4200, 34.5880],
  "ערד": [31.2589, 35.2128], "פתח תקווה": [32.0841, 34.8878], "חיפה": [32.7940, 34.9896],
};
async function forecastApi(req, res) {
  const city = GEO[req.query.forecast] ? req.query.forecast : "ירושלים";
  const [lat, lon] = GEO[city];
  try {
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&timezone=Asia%2FJerusalem&forecast_days=7`
      + "&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code"
      + "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,sunrise,sunset"
      + "&hourly=temperature_2m,precipitation_probability,weather_code";
    const r = await fetch(u, { headers: UA });
    if (!r.ok) throw new Error("upstream " + r.status);
    const j = await r.json();
    res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=1200");
    return res.status(200).json({ city, current: j.current, daily: j.daily, hourly: j.hourly });
  } catch {
    res.setHeader("Cache-Control", "no-store");
    return res.status(502).json({ error: "unavailable" });
  }
}

export default async function handler(req, res) {
  if (req.query && req.query.forecast) return forecastApi(req, res);
  if (req.query && (req.query.hist || req.query.spark)) return historyApi(req, res);
  const [live, comm, boi, cg] = await Promise.all([
    Promise.all(FIAT.map((f) => yahoo(f[3]).catch(() => null))),
    Promise.all(COMMODITIES.map((c) => yahoo(c[3]).catch(() => null))),
    fetch("https://boi.org.il/PublicApi/GetExchangeRates?asJson=true").then((r) => r.json()).catch(() => ({})),
    fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${CRYPTO.map((c) => c[0]).join(",")}&vs_currencies=ils,usd&include_24hr_change=true&include_last_updated_at=true`, { headers: UA })
      .then((r) => r.json()).catch(() => ({})),
  ]);
  const official = Object.fromEntries((boi.exchangeRates || []).map((x) => [x.key, x]));
  const usdIls = (live[0] && live[0].price) || (official.USD && official.USD.currentExchangeRate) || 0;

  const rates = FIAT.map(([code, name, flag, , unit], i) => {
    const l = live[i], o = official[code];
    if (!l && !o) return null;
    const off = o ? o.currentExchangeRate * (unit / (o.unit || 1)) : null;
    return {
      code, name, flag, unit,
      rate: l ? l.price * unit : off, change: l ? l.change : o.currentChange, updated: (l && l.time) || (o && o.lastUpdate),
      official: off, officialUpdated: o ? o.lastUpdate : null,
    };
  }).filter(Boolean);

  const commodities = COMMODITIES.map(([code, name, flag], i) => comm[i] && {
    code, name, flag, usd: comm[i].price, rate: comm[i].price * usdIls, change: comm[i].change, updated: comm[i].time,
  }).filter(Boolean);

  const crypto = CRYPTO.map(([id, name, code]) => cg[id] && {
    code, name, rate: cg[id].ils, usd: cg[id].usd, change: cg[id].ils_24h_change || 0,
    updated: cg[id].last_updated_at ? new Date(cg[id].last_updated_at * 1000).toISOString() : null,
  }).filter(Boolean);

  res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=120");
  res.status(rates.length ? 200 : 502).json({ rates, commodities, crypto, fetched: new Date().toISOString() });
}
