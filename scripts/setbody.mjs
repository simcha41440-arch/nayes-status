// מעדכן גוף כתבה לפי קידומת כותרת: BODIES = JSON { "קידומת כותרת": "טקסט" }
import { db } from "../api/_lib/db.js";
const map = JSON.parse(process.env.BODIES || "{}");
const since = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
const { data, error } = await db().from("articles").select("slug,title").eq("status", "published").gte("published_at", since).limit(300);
if (error) throw error;
for (const [k, val] of Object.entries(map)) {
  const upd = typeof val === "string" ? { body: val } : val;
  const hit = data.filter((a) => a.title.startsWith(k));
  if (!hit.length) { console.log("לא נמצא:", k); continue; }
  const { error: e } = await db().from("articles").update(upd).in("slug", hit.map((a) => a.slug));
  console.log(e ? "שגיאה " + e.message : "עודכן: " + k);
}
