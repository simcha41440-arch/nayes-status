import fs from "node:fs";
import path from "node:path";
import { verifyAdminCookie } from "./_lib/auth.js";

// מגיש את דפי הניהול (HTML ו-JS) רק למי שיש לו עוגיית כניסה חתומה של בעל האתר.
// כל השאר מקבלים דף "404" רגיל, בלי שום קוד של הניהול. הקבצים עצמם נמצאים בתיקייה private (לא מוגשת סטטית).

const read = (f) => fs.readFileSync(path.join(process.cwd(), "private", f), "utf8");

function cookie(req, name) {
  const m = String(req.headers.cookie || "").split(";").map((c) => c.trim()).find((c) => c.startsWith(name + "="));
  return m ? m.slice(name.length + 1) : "";
}

const BOOT_HTML = `<!doctype html>
<html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>הדף לא נמצא</title></head>
<body style="margin:0;font-family:system-ui,sans-serif;color:#444;background:#fff">
<main id="m" style="max-width:520px;margin:18vh auto;padding:0 20px;text-align:center">
<h1 style="font-size:28px">404</h1><p>הדף שחיפשתם לא נמצא.</p><a href="/" style="color:#0a7d5a;font-weight:600">לדף הראשי</a>
<div id="own" hidden style="margin-top:28px"><button id="send" style="font:inherit;padding:10px 18px;border-radius:10px;border:1px solid #ccc;background:#f5f5f5;cursor:pointer">כניסה מהפרופיל שלי</button><p id="msg" style="color:#777"></p></div>
</main><script src="/admin.js"></script></body></html>`;

// כניסה שקטה: אם המכשיר כבר מאושר כבעל האתר (או חזר מקישור המייל), מקבלים עוגייה וטוענים מחדש את הדף.
const BOOT_JS = `(function () {
  var call = function (a, p) {
    return fetch("/api/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.assign({ action: a }, p)) });
  };
  (async function () {
    var profile = ""; try { profile = localStorage.getItem("nayes_profile") || ""; } catch (e) {}
    var at = new URLSearchParams(location.hash.slice(1)).get("access_token");
    if (at) {
      try {
        var r = await call("verifyProfile", { accessToken: at });
        if (r.ok) { profile = (await r.json()).profile; try { localStorage.setItem("nayes_profile", profile); } catch (e) {} }
      } catch (e) {}
      history.replaceState(null, "", "/admin");
    }
    var tried = false; try { tried = sessionStorage.getItem("adm_try") === "1"; } catch (e) {}
    if (profile && !tried) {
      try {
        var r2 = await call("enter", { profile: profile });
        if (r2.ok) { try { sessionStorage.setItem("adm_try", "1"); } catch (e) {} location.replace("/admin"); return; }
      } catch (e) {}
    }
    if (location.hash === "#owner") {
      document.getElementById("own").hidden = false;
      document.getElementById("send").onclick = async function () {
        var r3 = await call("sendProfileLink", {});
        var d = await r3.json().catch(function () { return {}; });
        document.getElementById("msg").textContent = r3.ok ? "נשלח קישור כניסה למייל של בעל האתר." : (d.error || "שגיאה");
      };
    }
  })();
})();`;

export default function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  const ok = verifyAdminCookie(cookie(req, "nayes_adm"));
  const js = req.query.f === "js";
  if (ok) {
    if (js) { res.setHeader("Content-Type", "application/javascript; charset=utf-8"); return res.status(200).send(read("admin.js")); }
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.status(200).send(read("admin.html"));
  }
  if (js) { res.setHeader("Content-Type", "application/javascript; charset=utf-8"); return res.status(200).send(BOOT_JS); }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  return res.status(404).send(BOOT_HTML);
}
