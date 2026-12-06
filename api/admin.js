import { db, makeSlug } from "./_lib/db.js";
import {
  checkPassword, issueToken, verifyToken, tokenFromRequest, deviceFromRequest, deviceHash,
  signApproval, checkApproval, newCode, issueProfile, checkProfile, checkUserSession, issueAdminCookie,
} from "./_lib/auth.js";
import { writeArticle } from "./_lib/ai.js";
import { fetchImage, decodeDataUrl, checkAndStore, checkVideoFrames, createVideoUpload, isStoredName } from "./_lib/media.js";
import { mailOwner } from "./_lib/mailer.js";
import { CATEGORIES } from "./_lib/config.js";
import { getState, setState, getReactionLog } from "./_lib/state.js";

// API של לוח הבקרה. כל הבקשות: POST עם { action, ... }.
//
// sendProfileLink { redirect }               → קישור כניסה נשלח למייל של בעל האתר בלבד (Supabase Auth)
// verifyProfile { accessToken }              → אם הקישור הגיע מהמייל של בעל האתר: { profile } (אסימון לשנה)
// login     { password, profile }            → { token } רק מהפרופיל של בעל האתר:
//            אסימון מקישור המייל, או התחברות עם Google למייל של בעל האתר
// usersList {}                               → משתמשים, מי מחובר עכשיו, סטטיסטיקות, כניסות אחרונות
// reactionsList {}                          → יומן תגובות: מי הגיב, באיזה אימוג'י, על איזו ידיעה
// notify    { userId?, title, body }         → הודעה לפעמון (לכולם או למשתמש אחד)
// notificationsList {} / notificationDelete { id }
// userBlock { id, blocked }
// checkVideo { frames }                      → בדיקת AI לפריימים מהסרטון; אם עבר: כתובת העלאה + אישור חתום
// attachVideo { id, name, approval, poster, sound } → שיוך הסרטון שהועלה לידיעה
// setVideoSound { id, sound }                → קול בסרטון (רק אחרי שהמנהל שמע ואישר)
// list      { status }                       → { articles }
// update    { id, fields }                   → עדכון שדות של ידיעה
// publish   { id }                           → פרסום
// reject    { id }                           → דחייה
// compose   { text, sourceName, sourceUrl }  → AI כותב ידיעה מהודעה שהדבקת (נשמרת כממתינה)
// setImage  { id, url | file }               → בדיקת AI לתמונה (קישור או קובץ), ושמירה אצלנו רק אם עברה
// uploadImage { url | file }                 → בדיקה ושמירה בלבד (למודעות), מחזיר { url }
// adsList   {}                               → כל המודעות + סטטיסטיקות
// adSave    { ad }                           → יצירה/עדכון מודעה (התמונה נבדקת ב-AI)
// adToggle  { id, active }                   → הפעלה/השהיה
// adDelete  { id }                           → מחיקה
// messagesList {}                            → פניות מטופס יצירת הקשר
// messageDone  { id, done }                  → סימון פנייה כמטופלת

const EDITABLE = new Set([
  "title", "summary", "impact", "body", "category", "city", "is_breaking",
]);

// הגבלה פשוטה על ניסיונות כניסה (לכל מופע של הפונקציה).
const attempts = new Map();
function tooManyAttempts(ip) {
  const now = Date.now();
  const rec = attempts.get(ip) || { n: 0, t: now };
  if (now - rec.t > 15 * 60 * 1000) { rec.n = 0; rec.t = now; }
  rec.n += 1;
  attempts.set(ip, rec);
  return rec.n > 10;
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.status(405).json({ error: "method not allowed" });
    return;
  }

  const body = typeof req.body === "string" ? safeParse(req.body) : req.body || {};
  const { action } = body;

  try {
    const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0] || "unknown";

    const ownerEmail = String(process.env.CONTACT_EMAIL || "").trim().toLowerCase();

    if (action === "sendProfileLink") {
      if (!ownerEmail) return res.status(400).json({ error: "המייל של בעל האתר לא הוגדר" });
      if (tooManyAttempts(ip)) return res.status(429).json({ error: "יותר מדי ניסיונות. נסה שוב בעוד רבע שעה." });
      const origin = `https://${req.headers["x-forwarded-host"] || req.headers.host}`;
      const { error } = await db().auth.signInWithOtp({
        email: ownerEmail,
        options: { emailRedirectTo: `${origin}/admin`, shouldCreateUser: true },
      });
      if (error) {
        console.error(error);
        const msg = /rate|seconds|limit/i.test(error.message) ? "נשלחו כבר קישורים לאחרונה. נסה שוב בעוד כמה דקות." : "שליחת הקישור נכשלה";
        return res.status(429).json({ error: msg });
      }
      return res.status(200).json({ sent: true });
    }

    // אישור מכשיר בקוד חד-פעמי במייל (לדומיינים נוספים של אותו אתר, בלי תלות בכתובת החזרה של Supabase)
    if (action === "sendProfileCode") {
      if (!ownerEmail) return res.status(400).json({ error: "המייל של בעל האתר לא הוגדר" });
      if (tooManyAttempts(ip)) return res.status(429).json({ error: "יותר מדי ניסיונות. נסה שוב בעוד רבע שעה." });
      const code = newCode();
      const ok = await mailOwner({ subject: "קוד כניסה לניהול", text: `קוד הכניסה לעמוד הניהול: ${code}\nבתוקף ל-10 דקות. אם לא ביקשת, התעלם.` }).catch(() => false);
      if (!ok) return res.status(500).json({ error: "שליחת הקוד נכשלה" });
      return res.status(200).json({ ticket: signApproval(`pcode:${code}`, 10) });
    }
    if (action === "verifyProfileCode") {
      if (tooManyAttempts(ip)) return res.status(429).json({ error: "יותר מדי ניסיונות. נסה שוב בעוד רבע שעה." });
      const code = String(body.code || "").replace(/\D/g, "");
      if (code.length !== 6 || !checkApproval(`pcode:${code}`, body.ticket)) return res.status(403).json({ error: "הקוד שגוי או פג תוקף" });
      return res.status(200).json({ profile: issueProfile() });
    }

    if (action === "verifyProfile") {
      const { data, error } = await db().auth.getUser(String(body.accessToken || ""));
      const email = String(data?.user?.email || "").toLowerCase();
      if (error || !ownerEmail || email !== ownerEmail) {
        return res.status(403).json({ error: "הקישור לא תקף, או שלא נשלח למייל של בעל האתר" });
      }
      return res.status(200).json({ profile: issueProfile() });
    }

    // כניסה לדפי הניהול: רק מי שהמכשיר שלו מאושר כבעל האתר מקבל עוגייה, ורק איתה מוגשים דפי הניהול.
    if (action === "enter") {
      if (tooManyAttempts(ip)) return res.status(429).json({ error: "יותר מדי ניסיונות." });
      if (!(await ownerProfile(body.profile, ownerEmail))) return res.status(403).json({ error: "אין גישה" });
      const c = issueAdminCookie();
      res.setHeader("Set-Cookie", `nayes_adm=${c.value}; Path=/; Max-Age=${c.maxAge}; HttpOnly; Secure; SameSite=Strict`);
      return res.status(200).json({ ok: true });
    }

    if (action === "login") {
      if (tooManyAttempts(ip)) return res.status(429).json({ error: "יותר מדי ניסיונות. נסה שוב בעוד רבע שעה." });
      if (!(await ownerProfile(body.profile, ownerEmail))) return res.status(403).json({ needProfile: true, error: "צריך להיכנס מהפרופיל של מנהל האתר" });
      if (!checkPassword(body.password)) return res.status(401).json({ error: "סיסמה שגויה" });
      return res.status(200).json({ token: issueToken(deviceHash(body.profile)) });
    }

    const profile = deviceFromRequest(req);
    if (!verifyToken(tokenFromRequest(req), profile) || !(await ownerProfile(profile, ownerEmail))) {
      res.status(401).json({ error: "נדרשת כניסה מחדש" });
      return;
    }

    switch (action) {
      case "list": {
        const status = ["pending", "published", "rejected"].includes(body.status)
          ? body.status
          : "pending";
        const { data, error } = await db()
          .from("articles")
          .select("*")
          .eq("status", status)
          .order(status === "published" ? "published_at" : "created_at", { ascending: false })
          .limit(100);
        if (error) throw error;
        return res.status(200).json({ articles: data });
      }

      case "update": {
        const fields = {};
        for (const [k, v] of Object.entries(body.fields || {})) {
          if (!EDITABLE.has(k)) continue;
          if (k === "category" && !CATEGORIES[v]) continue;
          fields[k] = k === "is_breaking" ? Boolean(v) : String(v ?? "").trim() || null;
        }
        if (fields.title === null || fields.summary === null) {
          return res.status(400).json({ error: "כותרת וטקסט המבזק הם שדות חובה" });
        }
        const { error } = await db().from("articles").update(fields).eq("id", body.id);
        if (error) throw error;
        return res.status(200).json({ ok: true });
      }

      case "publish": {
        // פרסום מתוזמן: at = זמן עתידי (עד 14 יום). הידיעה "מתפרסמת" אבל מוסתרת עד אז.
        const pubTime = (at) => {
          const t = at ? Date.parse(at) : NaN;
          const now = Date.now();
          return new Date(Number.isFinite(t) && t > now && t < now + 14 * 864e5 ? t : now).toISOString();
        };
        const { error } = await db()
          .from("articles")
          .update({ status: "published", published_at: pubTime(body.at) })
          .eq("id", body.id);
        if (error) throw error;
        return res.status(200).json({ ok: true });
      }

      case "reject": {
        const { error } = await db().from("articles").update({ status: "rejected" }).eq("id", body.id);
        if (error) throw error;
        return res.status(200).json({ ok: true });
      }

      case "quickPost": {
        const title = String(body.title || "").trim().slice(0, 120);
        const summary = String(body.summary || "").trim().slice(0, 600);
        if (!title || !summary) return res.status(400).json({ error: "כותרת וטקסט הם שדות חובה" });
        const category = CATEGORIES[body.category] ? body.category : "general";
        const { data, error } = await db()
          .from("articles")
          .insert({
            slug: makeSlug(), title, summary, body: String(body.body || "").trim() || null,
            category, score: 7, source_name: "מערכת נייעס סטטוס", status: "pending",
          })
          .select("id,slug")
          .single();
        if (error) throw error;
        return res.status(200).json({ id: data.id, slug: data.slug });
      }

      case "compose": {
        const text = String(body.text || "").trim();
        if (text.length < 20) {
          return res.status(400).json({ error: "הטקסט קצר מדי" });
        }
        const art = await writeArticle({
          text: text.slice(0, 20000),
          sourceName: body.sourceName,
          sourceUrl: body.sourceUrl,
        });
        if (!art.relevant) {
          return res.status(200).json({ rejected: true, reason: art.reject_reason });
        }
        const { data, error } = await db()
          .from("articles")
          .insert({
            slug: makeSlug(),
            title: art.title,
            summary: art.summary || null,
            impact: art.impact || null,
            body: art.body || null,
            score: art.score,
            category: art.category,
            city: art.city || null,
            is_breaking: art.is_breaking,
            ai_notes: art.ai_notes || null,
            source_name: body.sourceName || null,
            source_url: body.sourceUrl || null,
            status: "pending",
          })
          .select("*")
          .single();
        if (error) throw error;
        return res.status(200).json({ article: data });
      }

      case "setImage": {
        const url = String(body.url || "").trim();
        if (!url && !body.file) {
          const { error } = await db().from("articles").update({ image_url: null }).eq("id", body.id);
          if (error) throw error;
          return res.status(200).json({ ok: true, removed: true });
        }
        if (url.startsWith("/media/")) return res.status(200).json({ approved: true, url, reason: "התמונה כבר שמורה" });
        const stored = await checkAndStore(body.file ? decodeDataUrl(body.file) : await fetchImage(url));
        if (!stored.approved) {
          return res.status(200).json({ approved: false, reason: stored.reason });
        }
        const { error } = await db().from("articles").update({ image_url: stored.url }).eq("id", body.id);
        if (error) throw error;
        return res.status(200).json({ approved: true, url: stored.url, reason: stored.reason });
      }

      case "uploadImage": {
        const stored = await checkAndStore(body.file ? decodeDataUrl(body.file) : await fetchImage(String(body.url || "").trim()));
        return res.status(200).json(stored);
      }

      case "adsList": {
        const { data, error } = await db().from("ads").select("*").order("created_at", { ascending: false });
        if (error) throw error;
        return res.status(200).json({ ads: data });
      }

      case "adSave": {
        const ad = body.ad || {};
        const row = {
          advertiser: clean(ad.advertiser),
          title: clean(ad.title),
          text: clean(ad.text),
          cta: clean(ad.cta),
          link: clean(ad.link),
          placement: ["top", "feed", "side"].includes(ad.placement) ? ad.placement : "feed",
          color: /^#[0-9a-f]{6}$/i.test(ad.color || "") ? ad.color : null,
          starts_at: ad.starts_at || null,
          ends_at: ad.ends_at || null,
        };
        if (!row.advertiser || !row.title) {
          return res.status(400).json({ error: "שם המפרסם וכותרת הם שדות חובה" });
        }
        if (row.link && !/^(https:\/\/|tel:|mailto:)/i.test(row.link)) {
          return res.status(400).json({ error: "הקישור חייב להתחיל ב-https://, tel: או mailto:" });
        }

        // תמונה של מודעה: רק קובץ שכבר נבדק ונשמר אצלנו (/media/...). קישור חיצוני נבדק ונשמר עכשיו.
        let image = clean(ad.image_url);
        if (image && !image.startsWith("/media/")) {
          const stored = await checkAndStore(await fetchImage(image));
          if (!stored.approved) {
            return res.status(200).json({ imageRejected: true, reason: stored.reason });
          }
          image = stored.url;
        }
        row.image_url = image;

        const q = ad.id
          ? db().from("ads").update(row).eq("id", ad.id).select("*").single()
          : db().from("ads").insert(row).select("*").single();
        const { data, error } = await q;
        if (error) throw error;
        return res.status(200).json({ ad: data });
      }

      case "adToggle": {
        const { error } = await db().from("ads").update({ active: Boolean(body.active) }).eq("id", body.id);
        if (error) throw error;
        return res.status(200).json({ ok: true });
      }

      case "adDelete": {
        const { error } = await db().from("ads").delete().eq("id", body.id);
        if (error) throw error;
        return res.status(200).json({ ok: true });
      }

      case "checkVideo": {
        const check = await checkVideoFrames(body.frames);
        if (!check.approved) return res.status(200).json({ approved: false, reason: check.reason });
        const upload = await createVideoUpload(String(body.type || ""));
        return res.status(200).json({
          approved: true, reason: check.reason, posterUrl: check.posterUrl,
          name: upload.name, uploadUrl: upload.uploadUrl,
          approval: signApproval(`${upload.name}|${check.posterUrl}`),
        });
      }

      case "attachVideo": {
        const name = String(body.name || "");
        const poster = String(body.poster || "");
        if (!isStoredName(name) || !checkApproval(`${name}|${poster}`, body.approval)) {
          return res.status(403).json({ error: "הסרטון לא אושר בבדיקה" });
        }
        const { error } = await db().from("articles")
          .update({ video_url: `/media/${name}`, image_url: poster || null, video_sound: Boolean(body.sound) }).eq("id", body.id);
        if (error) throw error;
        return res.status(200).json({ ok: true, url: `/media/${name}` });
      }

      case "setVideoSound": {
        const { error } = await db().from("articles").update({ video_sound: Boolean(body.sound) }).eq("id", body.id);
        if (error) throw error;
        return res.status(200).json({ ok: true });
      }

      case "removeVideo": {
        const { error } = await db().from("articles").update({ video_url: null, video_sound: false }).eq("id", body.id);
        if (error) throw error;
        return res.status(200).json({ ok: true });
      }

      case "usersList": {
        const since5 = new Date(Date.now() - 5 * 60000).toISOString();
        const today = new Date(); today.setHours(0, 0, 0, 0);
        const [{ data: users, error }, { data: visits }, { count: visitsToday }, { count: anonToday }] = await Promise.all([
          db().from("users").select("id,email,name,created_at,last_seen,visits,blocked").order("last_seen", { ascending: false, nullsFirst: false }).limit(500),
          db().from("visits").select("id,user_id,path,device,created_at").order("created_at", { ascending: false }).limit(200),
          db().from("visits").select("id", { count: "exact", head: true }).gte("created_at", today.toISOString()),
          db().from("visits").select("id", { count: "exact", head: true }).gte("created_at", today.toISOString()).is("user_id", null),
        ]);
        if (error) throw error;
        const names = Object.fromEntries((users || []).map((u) => [u.id, u.name || u.email]));
        return res.status(200).json({
          users: (users || []).map((u) => ({ ...u, online: u.last_seen && u.last_seen > since5 })),
          visits: (visits || []).map((v) => ({ ...v, who: v.user_id ? names[v.user_id] || "משתמש" : null })),
          stats: {
            users: (users || []).length,
            online: (users || []).filter((u) => u.last_seen && u.last_seen > since5).length,
            newToday: (users || []).filter((u) => u.created_at >= today.toISOString()).length,
            visitsToday: visitsToday || 0,
            anonToday: anonToday || 0,
          },
        });
      }

      case "reactionsList": {
        const log = (await getReactionLog()).slice().reverse();
        const byEmoji = {}, byUser = {};
        for (const r of log) {
          byEmoji[r.emoji] = (byEmoji[r.emoji] || 0) + 1;
          const k = r.who || "אורח";
          byUser[k] = byUser[k] || { who: k, total: 0, emojis: {} };
          byUser[k].total++;
          byUser[k].emojis[r.emoji] = (byUser[k].emojis[r.emoji] || 0) + 1;
        }
        return res.status(200).json({
          log: log.slice(0, 500),
          total: log.length,
          byEmoji,
          byUser: Object.values(byUser).sort((a, b) => b.total - a.total).slice(0, 50),
        });
      }

      case "notify": {
        const title = clean(body.title);
        if (!title) return res.status(400).json({ error: "צריך כותרת להודעה" });
        const { error } = await db().from("notifications").insert({ user_id: body.userId || null, title, body: String(body.body || "").trim().slice(0, 2000) || null });
        if (error) throw error;
        return res.status(200).json({ ok: true });
      }

      case "notificationsList": {
        const { data, error } = await db().from("notifications").select("*").order("created_at", { ascending: false }).limit(100);
        if (error) throw error;
        return res.status(200).json({ items: data });
      }

      case "notificationDelete": {
        const { error } = await db().from("notifications").delete().eq("id", body.id);
        if (error) throw error;
        return res.status(200).json({ ok: true });
      }

      case "userBlock": {
        const { error } = await db().from("users").update({ blocked: Boolean(body.blocked) }).eq("id", body.id);
        if (error) throw error;
        return res.status(200).json({ ok: true });
      }

      case "messagesList": {
        const { data, error } = await db().from("messages").select("*").order("created_at", { ascending: false }).limit(200);
        if (error) throw error;
        return res.status(200).json({ messages: data });
      }

      case "messageDone": {
        const { error } = await db().from("messages").update({ done: Boolean(body.done) }).eq("id", body.id);
        if (error) throw error;
        return res.status(200).json({ ok: true });
      }

      case "publishSubmission": {
        const { data: m, error } = await db().from("messages").select("*").eq("id", body.id).maybeSingle();
        if (error) throw error;
        const at = (m && m.body || "").lastIndexOf("@@media ");
        if (!m || at < 0) return res.status(404).json({ error: "לא נמצא קובץ בפנייה" });
        const meta = JSON.parse(m.body.slice(at + 8));
        const text = m.body.slice(0, at).trim();
        const art = await writeArticle({ text, sourceName: meta.credit });
        if (!art.relevant) return res.status(200).json({ ok: false, reason: art.reject_reason || "העורך האוטומטי פסל את הידיעה" });
        const { error: e2 } = await db().from("articles").insert({
          slug: makeSlug(), status: "published", published_at: new Date().toISOString(),
          title: art.title, summary: art.summary, body: art.body || null, impact: art.impact || null,
          category: art.category, city: art.city || null, is_breaking: false, score: art.score,
          source_name: meta.credit, image_url: meta.image || null, video_url: meta.video || null, video_sound: Boolean(meta.video),
          image_credit: `${meta.video ? "תיעוד" : "צילום"}: ${meta.credit}`,
        });
        if (e2) throw e2;
        await db().from("messages").update({ done: true }).eq("id", m.id);
        return res.status(200).json({ ok: true, title: art.title });
      }

      case "stateGet": {
        return res.status(200).json({ state: await getState() });
      }

      case "emergencySet": {
        const emergency = {
          on: Boolean(body.on),
          title: String(body.title || "מצב חירום").slice(0, 120),
          text: String(body.text || "").slice(0, 1000),
          since: body.on ? new Date().toISOString() : null,
        };
        return res.status(200).json({ state: await setState({ emergency }) });
      }

      default:
        return res.status(400).json({ error: "פעולה לא מוכרת" });
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "שגיאת שרת: " + (err.message || "") });
  }
}

// "הפרופיל של בעל האתר": אסימון מקישור המייל, או התחברות Google עם המייל של בעל האתר.
async function ownerProfile(profile, ownerEmail) {
  if (checkProfile(profile)) return true;
  const uid = checkUserSession(profile);
  if (!uid || !ownerEmail) return false;
  const { data } = await db().from("users").select("email").eq("id", uid).maybeSingle();
  return Boolean(data && data.email.toLowerCase() === ownerEmail);
}

function clean(v) {
  const s = String(v ?? "").trim();
  return s ? s.slice(0, 500) : null;
}

function safeParse(s) {
  try { return JSON.parse(s); } catch { return {}; }
}
