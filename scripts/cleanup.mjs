// ניקוי: מציג (ובמצב APPLY=1 מסיר) עדכונים לא רלוונטיים. הסרה = status "rejected".
import { db } from "../api/_lib/db.js";
const apply = process.env.APPLY === "1";
const match = process.env.MATCH || "פיקוד העורף";
const { data, error } = await db().from("articles").select("slug,title,source_name,published_at,image_url,video_url").eq("status", "published").order("published_at", { ascending: false }).limit(500);
if (error) throw error;
console.log("מפורסמים:", data.length);
const bad = process.env.NOMEDIA === "1" ? data.filter((a) => !a.image_url && !a.video_url && !/^summary-/.test(a.slug)) : data.filter((a) => (a.source_name || "").includes(match));
for (const a of bad) console.log("-", a.published_at, a.source_name, "|", a.title);
console.log("לא-רלוונטיים:", bad.length);
if (apply && bad.length) {
  const { error: e } = await db().from("articles").update({ status: "rejected" }).in("slug", bad.map((a) => a.slug));
  if (e) throw e;
  console.log("הוסרו:", bad.length);
}
