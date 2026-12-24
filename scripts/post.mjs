// פרסום ידני של מבזק (לבקשת בעל האתר): node scripts/post.mjs  (הנתונים מגיעים ממשתני סביבה)
import { db, makeSlug } from "../api/_lib/db.js";
import { checkAndStore } from "../api/_lib/media.js";

// סרטון מיוטיוב: מוטמע באתר (לא מועתק). תמונת התצוגה שלו נבדקת לפני הפרסום.
async function youtube(input) {
  // כמה סרטונים ברצף (אלבום): "ids:ID1,ID2,ID3"
  if (input.startsWith("ids:")) {
    const ids = input.slice(4).split(",").map((x) => x.trim()).filter((x) => /^[A-Za-z0-9_-]{11}$/.test(x));
    if (!ids.length) throw new Error("אין מזהי סרטונים תקינים");
    const first = await youtube(ids[0]);
    return { ...first, video_url: `https://www.youtube-nocookie.com/embed/${ids[0]}?playlist=${ids.join(",")}` };
  }
  // רשימת השמעה (אלבום שלם)
  const list = (/[?&]list=([A-Za-z0-9_-]+)/.exec(input) || [])[1];
  if (list && !/[?&]v=/.test(input)) return { video_url: `https://www.youtube-nocookie.com/embed/videoseries?list=${list}`, image_url: null };
  const id = (/(?:v=|youtu\.be\/|embed\/|shorts\/)([A-Za-z0-9_-]{11})/.exec(input) || [])[1] || (/^[A-Za-z0-9_-]{11}$/.test(input) ? input : null);
  if (!id) throw new Error("קישור יוטיוב לא תקין");
  const r = await fetch(`https://img.youtube.com/vi/${id}/hqdefault.jpg`);
  if (!r.ok) throw new Error("לא נמצאה תמונת תצוגה לסרטון");
  const stored = await checkAndStore({ buffer: Buffer.from(await r.arrayBuffer()), type: "image/jpeg" });
  // בעל האתר ביקש: הסרטון עולה תמיד. אם תמונת התצוגה לא עברה בדיקה — בלי תמונת תצוגה
  if (!stored.approved) { console.log("תמונת התצוגה לא עברה בדיקה, הסרטון עולה בלי תמונה: " + stored.reason); return { video_url: `https://www.youtube-nocookie.com/embed/${id}`, image_url: null }; }
  return { video_url: `https://www.youtube-nocookie.com/embed/${id}`, image_url: stored.url };
}

// תמונה מוויקישיתוף (רק ברישיון חופשי): POST_IMAGE="commons:חיפוש|מילת חובה|מה צריך להיראות"
const strip = (x = "") => x.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
// תמונות חדשניות בלבד: צולמו בשש השנים האחרונות. תמונה היסטורית רק כשהידיעה עצמה היסטורית (POST_HISTORIC=1)
const MIN_YEAR = new Date().getFullYear() - 6;
const photoYear = (meta) => { const m = /(19|20)\d{2}/.exec(strip(meta.DateTimeOriginal?.value || meta.DateTime?.value || "")); return m ? Number(m[0]) : 0; };
// לא מעלים פעמיים את אותה תמונת ארכיון: מדלגים על תמונה שהקרדיט שלה כבר הופיע בשבוע האחרון
let usedCredits = null;
async function loadUsed() {
  if (usedCredits) return usedCredits;
  const since = new Date(Date.now() - 7 * 864e5).toISOString();
  const { data } = await db().from("articles").select("image_credit").gte("published_at", since).not("image_credit", "is", null).limit(1000);
  usedCredits = new Set((data || []).map((r) => r.image_credit));
  return usedCredits;
}
const PEOPLE_RE = /\b(woman|women|girl|girls|female|lady|ladies|child|children|kid|kids|baby|family|couple|audience|crowd|selfie)\b/i; // גברים מותרים; נשים/ילדים/קהל נפסלים כבר בשם הקובץ, ובדיקת ה-AI פוסלת כל אישה
const ANIMAL_RE = /\b(cat|cats|kitten|dog|dogs|pet|animal|animals|bird|birds|horse|cow)\b/i;
// קודם לפי רלוונטיות; אם הכול ישן או נפסל, חיפוש שני מהחדש לישן
async function commons(spec, ...rest) {
  try { return await commonsBy("relevance", spec, ...rest); } catch { return await commonsBy("create_timestamp_desc", spec, ...rest); }
}
async function commonsBy(sort, spec, anyYear = process.env.POST_HISTORIC === "1", allowDup = false) {
  const [q, must = "", want = ""] = spec.slice(8).split("|").map((x) => x.trim());
  const UA = { "User-Agent": "NayesStatus/1.0 (news site; contact via site)" };
  const ask = () => fetch(`https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=50&gsrsort=${sort}&gsrsearch=${encodeURIComponent(q + " filetype:bitmap")}&prop=imageinfo&iiprop=url|extmetadata|mime&iiurlwidth=1080`, { headers: UA });
  let r = await ask();
  // ויקישיתוף מגביל קצב: ממתינים כמה שביקש (עד דקה) ומנסים פעם אחת נוספת
  if (r.status === 429 || !/json/.test(r.headers.get("content-type") || "")) { await new Promise((ok) => setTimeout(ok, Math.min(Number(r.headers.get("retry-after")) || 30, 60) * 1000)); r = await ask(); }
  const pages = Object.values((await r.json()).query?.pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0));
  for (const p of pages) {
    const info = p.imageinfo?.[0]; if (!info || !/image\/(jpeg|png)/.test(info.mime || "")) continue;
    const meta = info.extmetadata || {}; const license = strip(meta.LicenseShortName?.value || "");
    if (!/^(CC BY|CC0|Public domain|PD)/i.test(license) || /NC|ND/.test(license)) continue;
    const text = `${p.title} ${strip(meta.ImageDescription?.value || "")}`.toLowerCase();
    if (must && !text.includes(must.toLowerCase())) continue;
    // גברים בתמונה מותרים (הנחיית בעל האתר 8.12); נפסלות תמונות לפי שם הקובץ עם נשים/ילדים/קהל, ובדיקת ה-AI פוסלת כל אישה
    if (!/^דמות/.test(want) && (PEOPLE_RE.test(String(p.title).toLowerCase()) || ANIMAL_RE.test(text))) { console.log(`דולגה (אדם בתמונה): ${p.title}`); continue; }
    if (!anyYear && photoYear(meta) < MIN_YEAR) { console.log(`דולגה (ישנה או בלי תאריך צילום): ${p.title}`); continue; }
    const credit = `צילום ארכיון: ${strip(meta.Artist?.value || "").slice(0, 60) || "ויקישיתוף"} / ויקישיתוף (${license})`;
    if (!allowDup && (await loadUsed()).has(credit)) { console.log(`דולגה (כבר הופיעה): ${p.title}`); continue; }
    const img = await fetch(info.thumburl || info.url, { headers: UA }); if (!img.ok) continue;
    const stored = await checkAndStore({ buffer: Buffer.from(await img.arrayBuffer()), type: (img.headers.get("content-type") || "image/jpeg").split(";")[0] }, want);
    if (!stored.approved) { console.log(`נפסלה: ${p.title} (${stored.reason})`); continue; }
    console.log(`תמונה: ${p.title}`); usedCredits && usedCredits.add(credit);
    return { image_url: stored.url, image_credit: `צילום ארכיון: ${strip(meta.Artist?.value || "").slice(0, 60) || "ויקישיתוף"} / ויקישיתוף (${license})` };
  }
  throw new Error("לא נמצאה תמונה מתאימה בוויקישיתוף");
}
// הורדת מבזקים מהאתר: POST_UNPUBLISH=slug1,slug2
if (process.env.POST_UNPUBLISH) {
  const slugs = process.env.POST_UNPUBLISH.split(",").map((x) => x.trim()).filter(Boolean);
  const { error } = await db().from("articles").update({ status: "rejected" }).in("slug", slugs);
  if (error) throw error;
  console.log(`הורדו: ${slugs.join(", ")}`);
  process.exit(0);
}
const { POST_TITLE, POST_SUMMARY, POST_BODY, POST_CATEGORY, POST_SOURCE, POST_SLUG, POST_YOUTUBE, POST_CREDIT } = process.env;
const media = POST_YOUTUBE ? await youtube(POST_YOUTUBE.trim()) : {};
if (POST_YOUTUBE) media.image_credit = POST_CREDIT || "וידאו: יוטיוב";
// תמונה שהעלה בעל האתר: POST_IMAGE="repo:uploads/שם.png" (קובץ שנמצא בענף); נבדקת ונשמרת כמו כל תמונה
if (process.env.POST_IMAGE && process.env.POST_IMAGE.startsWith("repo:")) {
  const { readFile } = await import("node:fs/promises");
  const f = process.env.POST_IMAGE.slice(5);
  if (!/^uploads\/[\w.-]+$/.test(f)) throw new Error("נתיב לא תקין");
  const type = /\.png$/i.test(f) ? "image/png" : /\.webp$/i.test(f) ? "image/webp" : "image/jpeg";
  const buf = await readFile(f);
  const stored = process.env.POST_SKIP_IMG === "1" ? await (await import("../api/_lib/media.js")).storeUnchecked({ buffer: buf, type }) : await checkAndStore({ buffer: buf, type });
  if (!stored.approved) throw new Error("התמונה לא עברה בדיקה: " + stored.reason);
  Object.assign(media, { image_url: stored.url, image_credit: POST_CREDIT || null });
}
if (process.env.POST_IMAGE && process.env.POST_IMAGE.startsWith("commons:")) {
  // לא נמצאה תמונה מתאימה: המבזק עולה בלי תמונה ולא נעצר
  // אפשר לתת כמה חיפושים מופרדים ב-";;" (מהמדויק לכללי): הראשון שנמצאת בו תמונה מאושרת קובע
  for (const spec of process.env.POST_IMAGE.split(";;").map((x) => x.trim()).filter((x) => x.startsWith("commons:"))) {
    try { Object.assign(media, await commons(spec)); break; } catch (e) { console.log("בלי תמונה:", e.message); }
  }
  // לא נמצאה תמונה שקשורה ישירות לידיעה: לא מדביקים תמונה כללית (דגל, גלובוס וכו'). בלי תמונה — המבזק לא יתפרסם.
}
if (!POST_TITLE || !POST_SUMMARY) throw new Error("חסרים כותרת או טקסט");
// כלל: כל מבזק עולה עם תמונה או סרטון. בלי מדיה — לא מפרסמים (אפשר לעקוף עם ALLOW_TEXT=1)
if (!media.image_url && !media.video_url && process.env.ALLOW_TEXT !== "1" && !process.env.POST_SLUG) throw new Error("אין תמונה או סרטון: לא מפרסמים");
let targetSlug = POST_SLUG;
// "like:מילה" = המבזק האחרון שהכותרת שלו מכילה את המילה; מוקפץ מחדש למעלה
const bump = Boolean(targetSlug && targetSlug.startsWith("like:"));
if (bump) {
  const { data } = await db().from("articles").select("slug,title").eq("status", "published").ilike("title", `%${targetSlug.slice(5)}%`).order("published_at", { ascending: false }).limit(1);
  if (!data || !data.length) throw new Error("לא נמצא מבזק מתאים");
  targetSlug = data[0].slug; console.log(`נמצא: ${data[0].title} (${targetSlug})`);
}
const forced = targetSlug && targetSlug.startsWith("new:") ? targetSlug.slice(4) : "";
if (forced) targetSlug = "";
if (targetSlug) { // עדכון מבזק קיים
  const { error } = await db().from("articles").update({ title: POST_TITLE.slice(0, 120), summary: POST_SUMMARY.slice(0, 600), body: POST_BODY || null, ...media, ...(POST_CATEGORY && POST_CATEGORY !== "general" ? { category: POST_CATEGORY } : {}), ...(bump ? { published_at: new Date().toISOString() } : process.env.POST_AT ? { published_at: process.env.POST_AT } : {}) })
    .eq("slug", targetSlug);
  if (error) throw error;
  console.log(`עודכן: ${targetSlug}`);
  process.exit(0);
}
const slug = forced || makeSlug();
const { error } = await db().from("articles").insert({
  slug, status: "published", published_at: process.env.POST_AT || new Date(Date.now() - 3 * 60000).toISOString(),
  title: POST_TITLE.slice(0, 120), summary: POST_SUMMARY.slice(0, 600), body: POST_BODY || null,
  category: POST_CATEGORY || "general", source_name: POST_SOURCE || "מערכת נייעס סטטוס", score: 7, ...media,
});
if (error) throw error;
console.log(`פורסם: ${POST_TITLE} → /article/${slug}`);
