// העלאת פרסומת וידאו: node scripts/post-ad.mjs <קובץ mp4>   (הנתונים ממשתני סביבה AD_*)
// הסרטון נשמר באחסון של האתר (/media/...), והמודעה נרשמת בטבלת ads (שדה image_url מחזיק את נתיב הסרטון).
import { readFile } from "node:fs/promises";
import crypto from "node:crypto";
import { db } from "../api/_lib/db.js";

const file = process.argv[2];
const { AD_ADVERTISER, AD_TITLE, AD_TEXT, AD_CTA, AD_LINK, AD_COLOR } = process.env;
if (!file || !AD_ADVERTISER || !AD_TITLE) throw new Error("חסרים קובץ, שם מפרסם או כותרת");
if (AD_LINK && !/^(https:\/\/|tel:|mailto:)/i.test(AD_LINK)) throw new Error("הקישור חייב להתחיל ב-https://");

const name = `ad-${Date.now().toString(36)}-${crypto.randomBytes(5).toString("hex")}.mp4`;
const { error: e1 } = await db().storage.from("media").upload(name, await readFile(file), { contentType: "video/mp4" });
if (e1) throw e1;

const { data, error } = await db().from("ads").insert({
  advertiser: AD_ADVERTISER, title: AD_TITLE, text: AD_TEXT || null, cta: AD_CTA || null, link: AD_LINK || null,
  image_url: `/media/${name}`, placement: "feed", color: AD_COLOR || null, active: true,
}).select("id").single();
if (error) throw error;
console.log(`פורסמה מודעה: ${data.id} → /media/${name}`);
