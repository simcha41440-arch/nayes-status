import { getState } from "./_lib/state.js";
import { readTelegram } from "./_lib/telegram.js";
import { getReactionLog } from "./_lib/state.js";
import { db } from "./_lib/db.js";
import { mailOwner } from "./_lib/mailer.js";

// GET /api/state → מצב חירום (אם הופעל בלוח הבקרה) והודעות פיקוד העורף האחרונות מהערוץ הרשמי.
const esc = (x) => String(x ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const hm = (iso) => (iso ? new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso)) : "—");

// דוח יומי למייל של בעל האתר: GET /api/state?digest=1 (נקרא אוטומטית פעם ביום מ-Vercel Cron, עם CRON_SECRET)
async function dailyDigest(req, res) {
  const secret = process.env.CRON_SECRET;
  const given = String(req.headers.authorization || "").replace(/^Bearer /, "") || String(req.query.key || "");
  if (!secret || given !== secret) return res.status(401).json({ error: "unauthorized" });
  const hours = Math.min(Number(req.query.hours) || 24, 168);
  const since = new Date(Date.now() - hours * 3600 * 1000).toISOString();
  const [users, visits, msgs, arts, newUsers, rx] = await Promise.all([
    db().from("users").select("id,name,email,created_at,last_seen,visits,blocked").order("last_seen", { ascending: false, nullsFirst: false }).limit(500),
    db().from("visits").select("user_id,path,device,created_at").gte("created_at", since).order("created_at", { ascending: true }).limit(20000),
    db().from("messages").select("topic,name,email,phone,body,created_at").gte("created_at", since).order("created_at", { ascending: false }).limit(100),
    db().from("articles").select("slug,title,views,category,published_at").eq("status", "published").gte("published_at", since).order("views", { ascending: false }).limit(200),
    db().from("users").select("id,name,email,created_at").gte("created_at", since).order("created_at", { ascending: false }).limit(200),
    getReactionLog(),
  ]);
  const U = new Map((users.data || []).map((u) => [u.id, u]));
  const per = new Map();
  let anon = 0;
  const devs = {};
  for (const v of visits.data || []) {
    devs[v.device || "אחר"] = (devs[v.device || "אחר"] || 0) + 1;
    if (!v.user_id) { anon++; continue; }
    const o = per.get(v.user_id) || { n: 0, first: v.created_at, last: v.created_at, devices: new Set(), paths: {} };
    o.n++; o.last = v.created_at; o.devices.add(v.device || "אחר"); o.paths[v.path] = (o.paths[v.path] || 0) + 1;
    per.set(v.user_id, o);
  }
  // משך שהייה משוער: מהכניסה הראשונה לאחרונה באותו חלון (עד מרווח של 30 דקות בין צפיות)
  const rows = [...per.entries()].map(([id, o]) => ({ u: U.get(id) || { name: "?", email: "" }, ...o }))
    .sort((a, b) => b.n - a.n);
  const mins = (o) => Math.max(1, Math.round((Date.parse(o.last) - Date.parse(o.first)) / 60000));
  const rxs = (rx || []).filter((r) => Date.parse(r.at) >= Date.parse(since));
  const topPaths = {};
  for (const v of visits.data || []) topPaths[v.path] = (topPaths[v.path] || 0) + 1;
  const tp = Object.entries(topPaths).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const mm = msgs.data || [];

  const th = (t) => `<th style="background:#0b141a;color:#fff;padding:7px 10px;text-align:right;font-size:13px">${t}</th>`;
  const td = (t) => `<td style="padding:6px 10px;border-bottom:1px solid #ddd;font-size:13px">${t}</td>`;
  const table = (head, body) => `<table style="border-collapse:collapse;width:100%;margin:6px 0 18px"><tr>${head.map(th).join("")}</tr>${body.map((r) => `<tr>${r.map(td).join("")}</tr>`).join("")}</table>`;
  const html = `<div dir="rtl" style="font-family:Arial,sans-serif;max-width:900px">
    <h2 style="margin:0 0 4px">נייעס סטטוס: דוח יומי</h2><div style="color:#666;margin-bottom:14px">${hours} השעות האחרונות · עד ${hm(new Date().toISOString())}</div>
    <p><b>${rows.length}</b> מחוברים פעילים · <b>${(newUsers.data || []).length}</b> נרשמים חדשים · <b>${(visits.data || []).length}</b> צפיות (${anon} בלי התחברות) · <b>${mm.length}</b> פניות והודעות · <b>${rxs.length}</b> תגובות · <b>${(arts.data || []).length}</b> עדכונים פורסמו</p>
    <h3>מי היה מחובר</h3>${rows.length ? table(["שם", "מייל", "כניסות", "מ־", "עד", "משך (דק׳)", "מכשיר", "עמודים עיקריים"],
      rows.map((r) => [esc(r.u.name), esc(r.u.email), r.n, hm(r.first), hm(r.last), mins(r), esc([...r.devices].join(", ")), esc(Object.entries(r.paths).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([p, c]) => `${p} (${c})`).join(", "))])) : "<p>אין.</p>"}
    <h3>נרשמים חדשים</h3>${(newUsers.data || []).length ? table(["שם", "מייל", "נרשם"], newUsers.data.map((u) => [esc(u.name), esc(u.email), hm(u.created_at)])) : "<p>אין.</p>"}
    <h3>פניות, הודעות ושליחות</h3>${mm.length ? table(["זמן", "סוג", "שם", "קשר", "תוכן"], mm.map((m) => [hm(m.created_at), esc(m.topic), esc(m.name), esc([m.email, m.phone].filter(Boolean).join(" · ")), esc(String(m.body || "").replace(/@@media.*/s, "[מדיה מצורפת]").slice(0, 300))])) : "<p>אין.</p>"}
    <h3>העדכונים הנקראים ביותר מהתקופה</h3>${(arts.data || []).length ? table(["עדכון", "צפיות", "פורסם"], arts.data.slice(0, 10).map((a) => [esc(a.title), a.views || 0, hm(a.published_at)])) : "<p>אין.</p>"}
    <h3>מכשירים ועמודים</h3><p>${Object.entries(devs).map(([k, v]) => `${esc(k)}: ${v}`).join(" · ") || "אין"}</p>${tp.length ? table(["עמוד", "צפיות"], tp.map(([p, c]) => [esc(p), c])) : ""}
    <p style="color:#888;font-size:12px">סה״כ משתמשים רשומים: ${(users.data || []).length}</p></div>`;
  const text = `נייעס סטטוס: דוח יומי (${hours} שעות)
מחוברים פעילים: ${rows.length}
נרשמים חדשים: ${(newUsers.data || []).length}
צפיות: ${(visits.data || []).length}
פניות: ${mm.length}
תגובות: ${rxs.length}
עדכונים שפורסמו: ${(arts.data || []).length}

` +
    rows.map((r) => `${r.u.name} <${r.u.email}> | ${r.n} כניסות | ${hm(r.first)}–${hm(r.last)} (~${mins(r)} דק׳) | ${[...r.devices].join(", ")}`).join("\n");
  const frows = [["תקופה", `${hours} שעות עד ${hm(new Date().toISOString())}`], ["מחוברים פעילים", rows.length], ["נרשמים חדשים", (newUsers.data || []).length], ["צפיות", `${(visits.data || []).length} (${anon} בלי התחברות)`], ["פניות והודעות", mm.length], ["תגובות", rxs.length], ["עדכונים שפורסמו", (arts.data || []).length],
    ...rows.slice(0, 40).map((r) => [`${r.u.name} (${r.u.email})`, `${r.n} כניסות · ${hm(r.first)}–${hm(r.last)} · ~${mins(r)} דק׳ · ${[...r.devices].join(", ")}`]),
    ...(newUsers.data || []).slice(0, 10).map((u) => [`נרשם: ${u.name}`, `${u.email} · ${hm(u.created_at)}`]),
    ...mm.slice(0, 12).map((m) => [`${m.topic}: ${m.name}`, `${[m.email, m.phone].filter(Boolean).join(" · ")} | ${String(m.body || "").replace(/@@media.*/s, "[מדיה]").slice(0, 200)}`])];
  try {
    await mailOwner({ subject: `נייעס סטטוס: דוח יומי, ${rows.length} מחוברים, ${(newUsers.data || []).length} נרשמים חדשים`, text, html, rows: frows });
  } catch (e) { console.error("digest mail", e.message); return res.status(500).json({ error: "mail failed: " + e.message }); }
  return res.status(200).json({ ok: true, active: rows.length, newUsers: (newUsers.data || []).length, visits: (visits.data || []).length, messages: mm.length });
}

export default async function handler(req, res) {
  if (req.query && req.query.digest) return dailyDigest(req, res);
  const [state, oref] = await Promise.all([
    getState(),
    readTelegram("PikudHaOref_all", { timeoutMs: 8000 }).then((r) => r.posts || []).catch(() => []),
  ]);
  // רק הודעות מ-24 השעות האחרונות, כמו בסטטוס: הודעות ישנות או קצרות מדי לא מוצגות
  const posts = (oref || [])
    .filter((p) => p.text && p.date && p.text.trim().length >= 25 && Date.now() - Date.parse(p.date) < 24 * 3600 * 1000)
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
    .slice(0, 10)
    .map((p) => ({ text: p.text.slice(0, 1200), date: p.date }));
  const em = state.emergency && state.emergency.on ? state.emergency : null;
  res.setHeader("Cache-Control", "public, s-maxage=20, stale-while-revalidate=40");
  res.status(200).json({ emergency: em, oref: posts });
}
