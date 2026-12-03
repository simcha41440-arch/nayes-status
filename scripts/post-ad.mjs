// העלאת פרסומת וידאו: node scripts/post-ad.mjs <קובץ mp4>   (הנתונים ממשתני סביבה AD_*)
// הסרטון נשמר באחסון של האתר (/media/...), והמודעה נרשמת בטבלת ads (שדה image_url מחזיק את נתיב הסרטון).
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import crypto from "node:crypto";
import { db } from "../api/_lib/db.js";

const file = process.argv[2];
const { AD_ADVERTISER, AD_TITLE, AD_TEXT, AD_CTA, AD_LINK, AD_COLOR } = process.env;
if (!file || !AD_ADVERTISER || !AD_TITLE) throw new Error("חסרים קובץ, שם מפרסם או כותרת");
if (AD_LINK && !/^(https:\/\/|tel:|mailto:)/i.test(AD_LINK)) throw new Error("הקישור חייב להתחיל ב-https://");

const dir = file.replace(/[^/]+$/, "");
const animFile = `${dir}negina-ad-anim.webp`;
const audioFile = `${dir}negina-ad-anim.m4a`;
const useAnim = existsSync(animFile);
const base = `ad-${Date.now().toString(36)}-${crypto.randomBytes(5).toString("hex")}`;
let name = `${base}.mp4`;
if (useAnim) {
  // מודעה "זזה": תמונה מונפשת (נטענת בכל דפדפן וברשת מסוננת) + קובץ שמע נפרד
  name = `${base}-anim.webp`;
  const { error: ea } = await db().storage.from("media").upload(name, await readFile(animFile), { contentType: "image/webp" });
  if (ea) throw ea;
  if (existsSync(audioFile)) {
    const { error: eb } = await db().storage.from("media").upload(`${base}-anim.mp4`, await readFile(audioFile), { contentType: "video/mp4" }) /* האחסון מקבל רק וידאו/תמונה: השמע נשמר כ-mp4 בלי תמונה */;
    if (eb) throw eb;
  }
} else {
  const { error: e1 } = await db().storage.from("media").upload(name, await readFile(file), { contentType: "video/mp4" });
  if (e1) throw e1;
}

// תמונת המודעה (poster): אותו שם עם סיומת jpg, מוצגת אם הסרטון לא נטען
const posterFile = file.replace(/\.mp4$/i, "").replace(/negina-ad$/, "poster") + ".jpg";
const posterPath = existsSync(`${file.replace(/[^/]+$/, "")}poster.jpg`) ? `${file.replace(/[^/]+$/, "")}poster.jpg` : null;
if (posterPath && !useAnim) {
  const { error: ep } = await db().storage.from("media").upload(name.replace(/\.mp4$/, ".jpg"), await readFile(posterPath), { contentType: "image/jpeg" });
  if (ep) throw ep;
}

const { data, error } = await db().from("ads").insert({
  advertiser: AD_ADVERTISER, title: AD_TITLE, text: AD_TEXT || null, cta: AD_CTA || null, link: AD_LINK || null,
  image_url: `/media/${name}`, placement: "feed", color: AD_COLOR || null, active: true,
}).select("id").single();
if (error) throw error;
// מודעה חדשה של אותו מפרסם מחליפה את הקודמת
if (process.env.AD_REPLACE === "true") {
  const { error: de } = await db().from("ads").delete().eq("advertiser", AD_ADVERTISER).neq("id", data.id);
  if (de) throw de;
}
console.log(`פורסמה מודעה: ${data.id} → /media/${name}`);
