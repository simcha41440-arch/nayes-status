// עדכון מסכם אחרון של היום: מדיני, ביטחוני, עולם, כלכלה, קהילה ושירים, תמיד עם תמונה או סרטון.
// רץ פעם אחת ביום, בסריקה הראשונה אחרי 00:30 (הסריקה האחרונה לפני הפסקת הלילה).
import { db } from "../api/_lib/db.js";
import { summarizeDay } from "../api/_lib/ai.js";

const STOCK = /(Pixabay|Pexels)/i; // תמונות אילוסטרציה לא מייצגות את היום

export async function dailySummary({ hm, dry = false, insert }) {
  const force = process.env.FORCE_SUMMARY === "true";
  if (!dry && !force && !(hm >= 30 && hm < 60)) return;

  const { y, m, d } = globalThis.Zmanim.israelYMD(new Date());
  // סיכום של 00:30-00:59 שייך ליום שהסתיים
  const day = new Date(Date.UTC(y, m - 1, d) - (hm < 360 ? 86400000 : 0));
  const ymd = `${day.getUTCFullYear()}${String(day.getUTCMonth() + 1).padStart(2, "0")}${String(day.getUTCDate()).padStart(2, "0")}`;
  const slug = `summary-${ymd}${process.env.SUMMARY_SLUG_SUFFIX || ""}`;
  if (!dry) {
    const { data: exists } = await db().from("articles").select("id").eq("slug", slug).maybeSingle();
    if (exists) { console.log("סיכום היום כבר פורסם."); return; }
  }

  const since = new Date(Date.now() - Number(process.env.SUMMARY_HOURS || 19) * 3600 * 1000).toISOString();
  const { data: rows, error } = await db().from("articles")
    .select("slug,title,summary,category,score,image_url,image_credit,video_url,video_sound,published_at")
    .eq("status", "published").gte("published_at", since)
    .not("slug", "like", "summary-%").not("slug", "like", "front-%")
    .order("score", { ascending: false, nullsFirst: false }).limit(60);
  if (error) throw error;
  const hhmm = (iso) => new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
  const items = (rows || []).map((a, i) => ({
    ...a, i, time: hhmm(a.published_at),
    media: Boolean((a.video_url || a.image_url) && !STOCK.test(a.image_credit || "")),
  }));
  if (process.env.SUMMARY_VERBOSE === "true") for (const a of items) console.log(`  ${a.time} [${a.category}] ${a.media ? "🖼 " : ""}${a.title}`);
  console.log(`${items.length} מבזקים בחלון הזמן.`);
  if (items.length < Number(process.env.SUMMARY_MIN || 5)) { console.log("אין מספיק מבזקים לסיכום."); return; }
  if (!items.some((a) => a.media)) { console.log("אין תמונה או סרטון אמיתיים להיום: אין סיכום (הוא תמיד עם מדיה)."); return; }

  const r = await summarizeDay(items.map(({ i, category, title, summary, media, time }) => ({ i, category, title, summary, media, time })));
  if (!r || r.refused || !r.title || !(r.sections || []).length) { console.log("הסיכום לא נוצר."); return; }

  const lead = items.find((a) => a.i === r.lead_index && a.media) || items.find((a) => a.media);
  const body = r.sections
    .filter((s) => s.bullets && s.bullets.length)
    .map((s) => `━━━━━━━━━━\n${s.heading}\n\n${s.bullets.map((b) => b.trim()).join("\n\n")}`)
    .join("\n\n");

  const row = {
    slug, source_name: "סיכום נייעס סטטוס", source_hash: slug,
    title: r.title.slice(0, 120), summary: (r.summary || "").slice(0, 600), body,
    category: "general", score: 8, is_breaking: false,
    image_url: lead.image_url || null, image_credit: lead.image_credit || null,
    video_url: lead.video_url || null, video_sound: Boolean(lead.video_url && lead.video_sound),
    status: "published", published_at: new Date().toISOString(),
  };
  const { error: ie } = await insert(row);
  if (ie) throw ie;
  console.log(`✓ סיכום היום פורסם: ${row.title} (תמונה/סרטון מתוך: ${lead.title})`);
}
