// מקליט גלילה חלקה באתר נגינה (במסך טלפון) לסרטון: node scripts/ad-record.cjs <תיקיית פלט> [כתובת] [שניות]
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const out = process.argv[2] || "rec";
const url = process.argv[3] || "https://www.neginamusic.com/";
const secs = Number(process.argv[4] || 19.4);

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: { width: 540, height: 960 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    locale: "he-IL",
    recordVideo: { dir: out, size: { width: 540, height: 960 } },
  });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    try { localStorage.setItem("negina.appban", String(Date.now() + 864e5 * 30)); } catch {}
  });
  await page.goto(url, { waitUntil: "networkidle", timeout: 60000 });
  await page.addStyleTag({ content: "#appBan,.appban,#a11yBtn,.ct-float,#cookie{display:none!important}" });
  await page.waitForTimeout(2500);

  // מי הוא אלמנט הגלילה: .main (אפליקציה) או החלון
  const sel = await page.evaluate(() => {
    const m = document.querySelector(".main");
    if (m && m.scrollHeight > m.clientHeight + 50) return ".main";
    return "window";
  });
  console.log("scroll element:", sel);

  const total = await page.evaluate((s) => {
    const el = s === "window" ? document.scrollingElement : document.querySelector(s);
    return el.scrollHeight - el.clientHeight;
  }, sel);
  // גוללים עד ~5 מסכים, בקצב שמאפשר לראות את הכרטיסים
  const target = Math.min(total, 5200);
  const start = Date.now();
  const hold = 1200; // עצירה קצרה בהתחלה
  await page.waitForTimeout(hold);
  const dur = secs * 1000 - hold - 800;
  while (true) {
    const p = Math.min(1, (Date.now() - start - hold) / dur);
    const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; // תנועה רכה
    const y = Math.round(target * ease);
    await page.evaluate(([s, yy]) => {
      const el = s === "window" ? document.scrollingElement : document.querySelector(s);
      el.scrollTop = yy;
    }, [sel, y]);
    if (p >= 1) break;
    await page.waitForTimeout(30);
  }
  await page.waitForTimeout(800);
  const video = page.video();
  await ctx.close();
  const file = await video.path();
  fs.renameSync(file, path.join(out, "rec.webm"));
  await browser.close();
  console.log("saved", path.join(out, "rec.webm"));
})();
