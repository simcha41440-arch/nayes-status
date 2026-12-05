// סיכום שבועי במוצאי שבת: 10 הידיעות החשובות והנקראות של 7 הימים האחרונים, מקובצות לפי ערוץ.
// בלי AI: הבחירה לפי ציון חשיבות וצפיות, והטקסט מורכב מהכותרות והתקצירים שכבר פורסמו.
import { db } from "../api/_lib/db.js";
import { CATEGORIES } from "../api/_lib/config.js";

const dry = process.env.WEEKLY_DRY === "true";
const il = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(d).replaceAll("-", "");
const slug = `summary-week-${il(new Date())}`;

if (!dry) {
  const { data: ex } = await db().from("articles").select("id").eq("slug", slug).maybeSingle();
  if (ex) { console.log("הסיכום השבועי כבר פורסם."); process.exit(0); }
}
const since = new Date(Date.now() - 7 * 864e5).toISOString();
const { data: rows, error } = await db().from("articles")
  .select("slug,title,summary,category,score,views,image_url,image_credit,video_url,video_sound,published_at")
  .eq("status", "published").gte("published_at", since).lte("published_at", new Date().toISOString())
  .not("slug", "like", "summary-%").not("slug", "like", "front-%").limit(400);
if (error) throw error;
const rank = (a) => (Number(a.score) || 0) * 10 + Math.log2(1 + (Number(a.views) || 0)) * 3;
const top = [...(rows || [])].sort((a, b) => rank(b) - rank(a)).slice(0, 10);
console.log(`${rows?.length || 0} ידיעות בשבוע, נבחרו ${top.length}`);
if (top.length < 5) { console.log("אין מספיק ידיעות לסיכום."); process.exit(0); }

const lead = top.find((a) => a.video_url || a.image_url);
const groups = new Map();
for (const a of top) {
  const k = (CATEGORIES[a.category] || {}).name || "כללי";
  (groups.get(k) || groups.set(k, []).get(k)).push(a);
}
const body = [...groups].map(([name, list]) => `${name}\n\n${list.map((a) => `${a.title}. ${a.summary || ""}`.trim()).join("\n\n")}`).join("\n\n");
const row = {
  slug, source_name: "סיכום נייעס סטטוס", source_hash: slug,
  title: "סיכום השבוע: עשרת הסיפורים הגדולים", summary: top.slice(0, 3).map((a) => a.title).join(" · ").slice(0, 600), body,
  category: "general", score: 8, is_breaking: false,
  image_url: lead?.image_url || null, image_credit: lead?.image_credit || null,
  video_url: lead?.video_url || null, video_sound: Boolean(lead?.video_url && lead?.video_sound),
  status: "published", published_at: new Date().toISOString(),
};
if (dry) { console.log(JSON.stringify(row, null, 1)); process.exit(0); }
const { error: ie } = await db().from("articles").insert(row);
if (ie) throw ie;
console.log("✓ פורסם:", row.title);
