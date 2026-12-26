// העלאת סרטון שבעל האתר שלח: בדיקת פריימים, שמירה באחסון ופרסום מבזק. node scripts/upload-video.mjs <קובץ>
import { readFile, mkdtemp, readdir } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { tmpdir } from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { db, makeSlug } from "../api/_lib/db.js";
import { checkFrames } from "../api/_lib/ai.js";
const run = promisify(execFile);
// ffmpeg מוכן מראש (בלי התקנה איטית בשרת)
const FFMPEG = (await import("ffmpeg-static").catch(() => ({}))).default || "ffmpeg";
const FFPROBE = (await import("ffprobe-static").catch(() => ({}))).default?.path || "ffprobe";
const file = process.argv[2];
const { POST_TITLE, POST_SUMMARY, POST_BODY, POST_CATEGORY, POST_CREDIT } = process.env;

// תמונה (לא סרטון): נשמרת ומתפרסמת ישר
if (/\.(jpe?g|png|webp)$/i.test(file)) {
  const ext = file.split(".").pop().toLowerCase().replace("jpeg", "jpg");
  const type = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" }[ext];
  const name = `${Date.now().toString(36)}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
  const { error: e1 } = await db().storage.from("media").upload(name, await readFile(file), { contentType: type });
  if (e1) throw e1;
  // החלפת התמונה במבזק קיים (בלי לשנות את הטקסט ואת שעת הפרסום)
  if (process.env.POST_SLUG) {
    const { error } = await db().from("articles").update({ image_url: `/media/${name}`, ...(POST_CREDIT ? { image_credit: POST_CREDIT } : {}) }).eq("slug", process.env.POST_SLUG);
    if (error) throw error;
    console.log(`התמונה הוחלפה: /article/${process.env.POST_SLUG}`);
    process.exit(0);
  }
  const slug = makeSlug();
  const { error: e2 } = await db().from("articles").insert({
    slug, status: "published", published_at: process.env.POST_AT || new Date(Date.now() - 3 * 60000).toISOString(), score: 7,
    title: POST_TITLE, summary: POST_SUMMARY, body: POST_BODY || null, category: POST_CATEGORY || "general",
    source_name: "מערכת נייעס סטטוס", image_url: `/media/${name}`, image_credit: POST_CREDIT || null,
  });
  if (e2) throw e2;
  console.log(`פורסם: /article/${slug}`);
  process.exit(0);
}

// סרטון שנלקח מאתר מקור (באישורו): תמיד נבדק, נחתך מעט, ועולה בלי קול (הבדיקה רואה רק תמונה, לא שומעת)
const SOURCE = process.env.FROM_SOURCE === "1";
const N = SOURCE ? 40 : 16;
const dir = await mkdtemp(path.join(tmpdir(), "v-"));
const { stdout } = await run(FFPROBE, ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]);
const dur = Number(stdout) || 10;
if (SOURCE && dur > 120) throw new Error(`הסרטון ארוך מדי (${Math.round(dur)} שניות)`);
await run(FFMPEG, ["-v", "error", "-i", file, "-vf", `fps=${Math.min(SOURCE ? 2 : 1, N / dur)},scale=512:-2`, "-frames:v", String(N), path.join(dir, "f%02d.jpg")]);
const frames = await Promise.all((await readdir(dir)).sort().map(async (f) => {
  const buffer = await readFile(path.join(dir, f));
  return { base64: buffer.toString("base64"), mediaType: "image/jpeg", buffer };
}));
// סרטון שבעל האתר עצמו מעלה: עולה בלי בדיקה (הבדיקה האוטומטית היא רק לתוכן שעולה לבד או שגולשים שולחים)
if (SOURCE || process.env.SKIP_CHECK !== "true") {
  const check = await checkFrames(frames, SOURCE && process.env.POST_OUTLET
    ? `הסרטון נלקח באישור מהערוץ "${process.env.POST_OUTLET}" ומתפרסם עם קרדיט אליו, לכן סימן מים של הערוץ הזה עצמו מותר. סימן מים של כל גוף אחר, וכל שאר כללי המדיניות, נשארים בתוקף.` : "");
  if (!check.approved) throw new Error("הסרטון לא עבר בדיקה: " + check.reason);
  console.log("✓ הסרטון עבר בדיקה");
}

// המרה לפורמט שמתנגן בכל דפדפן: H.264 + AAC, ‏yuv420p, ובלי תלות בסוף הקובץ (faststart)
const conv = path.join(dir, "conv.mp4");
let outFile = file;
try {
  await run(FFMPEG, ["-v", "error", "-y", "-i", file, "-c:v", "libx264", "-preset", "veryfast", "-crf", "26", "-pix_fmt", "yuv420p", "-profile:v", "main",
    "-vf", (SOURCE ? "crop=iw*0.92:ih*0.92," : "") + "scale='min(854,iw)':-2", ...(SOURCE ? ["-an"] : ["-c:a", "aac", "-b:a", "96k"]), "-movflags", "+faststart", conv], { maxBuffer: 1 << 26 });
  outFile = conv;
  console.log("הומר ל-H.264");
} catch (e) { if (SOURCE) throw e; console.log("ההמרה נכשלה, מעלים כמו שהוא:", String(e.message).slice(0, 200)); }
const id = `${Date.now().toString(36)}-${crypto.randomBytes(6).toString("hex")}`;
const store = async (name, buf, type) => {
  const { error } = await db().storage.from("media").upload(name, buf, { contentType: type });
  if (error) throw error;
  return `/media/${name}`;
};
const video = await store(`${id}.mp4`, await readFile(outFile), "video/mp4");
// גרסה בלי שמע (לסינון שלא מתיר סרטון עם שמע): אותו שם עם s לפני הסיומת
try {
  const sil = path.join(dir, "silent.mp4");
  await run(FFMPEG, ["-v", "error", "-y", "-i", outFile, "-c:v", "copy", "-an", "-movflags", "+faststart", sil], { maxBuffer: 1 << 26 });
  await store(`${id}s.mp4`, await readFile(sil), "video/mp4");
  console.log("נוצרה גרסה בלי שמע");
} catch (e) { console.log("גרסה בלי שמע נכשלה:", String(e.message).slice(0, 150)); }
// תמונה נעה (WebP מונפש) כגיבוי: אם הסינון/הדפדפן חוסמים את הסרטון, התמונה עדיין זזה
let still = frames[Math.min(2, frames.length - 1)].buffer;
if (SOURCE) {
  const ps = path.join(dir, "poster.jpg");
  await run(FFMPEG, ["-v", "error", "-y", "-ss", String(Math.min(2, dur / 3)), "-i", outFile, "-frames:v", "1", ps]);
  still = await readFile(ps);
}
let poster = await store(`${id}p.jpg`, still, "image/jpeg");
try {
  const anim = path.join(dir, "anim.webp");
  await run(FFMPEG, ["-v", "error", "-y", "-t", "8", "-i", outFile, "-vf", "fps=10,scale=360:-2", "-loop", "0", "-q:v", "55", "-compression_level", "4", "-an", anim], { maxBuffer: 1 << 26 });
  const ab = await readFile(anim);
  if (ab.length < 2.5e6) { poster = await store(`${id}a.webp`, ab, "image/webp"); console.log("נוצרה תמונה נעה", ab.length); }
} catch (e) { console.log("תמונה נעה נכשלה:", String(e.message).slice(0, 150)); }
if (process.env.POST_SLUG) {
  const { error: ue } = await db().from("articles").update({ video_url: video, image_url: poster, video_sound: !SOURCE, ...(POST_CREDIT ? { image_credit: POST_CREDIT } : {}) }).eq("slug", process.env.POST_SLUG);
  if (ue) throw ue;
  console.log(`הסרטון הוחלף: /article/${process.env.POST_SLUG}`);
  process.exit(0);
}
const slug = makeSlug();
const { error } = await db().from("articles").insert({
  slug, status: "published", published_at: process.env.POST_AT || new Date(Date.now() - 3 * 60000).toISOString(), score: 7,
  title: POST_TITLE, summary: POST_SUMMARY, body: POST_BODY || null, category: POST_CATEGORY || "world",
  source_name: process.env.POST_SOURCE || "מערכת נייעס סטטוס", video_url: video, image_url: poster, video_sound: !SOURCE, image_credit: POST_CREDIT || null,
});
if (error) throw error;
console.log(`פורסם: /article/${slug}`);
