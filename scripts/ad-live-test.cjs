// בדיקה על האתר החי: פותח את המודעה, ומדווח אם הסרטון נטען ומתנגן (בדפדפן אמיתי עם גישה לרשת)
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  const log = [];
  p.on("response", (r) => { if (/\/media\/ad-/.test(r.url())) log.push(`media ${r.status()} ${r.headers()["content-type"]} len=${r.headers()["content-length"]} range=${r.headers()["content-range"] || "-"}`); });
  p.on("requestfailed", (r) => { if (/\/media\/ad-/.test(r.url())) log.push("media FAILED " + (r.failure() || {}).errorText); });
  await p.addInitScript(() => { localStorage.setItem("nayes_user", "demo"); localStorage.setItem("nayes_since", "0"); });
  await p.goto(process.env.URL || "https://www.nayesstatus.com/", { waitUntil: "networkidle" });
  await p.waitForTimeout(1500);
  const rows = await p.evaluate(() => [...document.querySelectorAll("#chans .chan")].map((x) => (x.dataset.ad !== undefined ? "AD" : "ch")).join(","));
  console.log("rows:", rows);
  const ad = await p.$("#chans [data-ad]");
  if (ad) { await ad.click(); await p.waitForTimeout(4000); }
  const info = await p.evaluate(() => { const v = document.getElementById("s-video"); return v ? { readyState: v.readyState, error: v.error && v.error.code, networkState: v.networkState, w: v.videoWidth, t: v.currentTime, dur: v.duration, paused: v.paused, src: v.currentSrc } : null; });
  console.log(JSON.stringify(info));
  console.log(log.join("\n"));
  await p.screenshot({ path: "ad-live.png" });
  await b.close();
})();
