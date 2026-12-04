// מדפיס מבזקים שהכותרת שלהם מכילה טקסט: FIND=טקסט node scripts/find.mjs
import { db } from "../api/_lib/db.js";
const { data } = await db().from("articles").select("slug,title,status,image_url,published_at").ilike("title", `%${process.env.FIND}%`).order("published_at", { ascending: false }).limit(10);
for (const a of data || []) console.log("FOUND", a.slug, a.status, a.published_at, a.title, a.image_url);
