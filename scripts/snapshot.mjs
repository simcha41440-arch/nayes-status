// צילום מצב של האתר (לתצוגה בתיק העבודות): הידיעות שפורסמו + שערים + מצב, לקבצי JSON.
import { mkdir, writeFile } from "node:fs/promises";
import { db, PUBLIC_FIELDS } from "../api/_lib/db.js";
const OUT = process.argv[2] || "snapshot";
await mkdir(OUT, { recursive: true });
const MEDIA = `${process.env.SUPABASE_URL}/storage/v1/object/public/media/`;
const abs = (u) => (u && u.startsWith("/media/") ? MEDIA + u.slice(7) : u);
const { data, error } = await db().from("articles").select(PUBLIC_FIELDS).eq("status", "published").lte("published_at", new Date().toISOString()).order("published_at", { ascending: false }).limit(400);
if (error) throw error;
const articles = data.map((a) => ({ ...a, image_url: abs(a.image_url), video_url: abs(a.video_url) }));
await writeFile(`${OUT}/articles.json`, JSON.stringify(articles));
const call = async (mod, query = {}) => {
  const { default: h } = await import(mod);
  let body = null;
  const res = { setHeader() {}, status() { return res; }, json(x) { body = x; return res; }, end() { return res; } };
  await h({ method: "GET", query, headers: {} }, res);
  return body;
};
await writeFile(`${OUT}/rates.json`, JSON.stringify(await call("../api/rates.js")));
await writeFile(`${OUT}/state.json`, JSON.stringify(await call("../api/state.js").catch(() => ({}))));
console.log(`${articles.length} ידיעות נשמרו`);
