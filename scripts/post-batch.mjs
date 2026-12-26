// מפרסם כמה מבזקים בהפעלה אחת: POSTS = מערך JSON של { title, summary, body, category, source, image, at, youtube, credit }
// video = "כתובת|שם המקור": סרטון מאתר המקור
import { spawnSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import path from "node:path";

async function sourceVideo(p, i) {
  if (p.pickvideo && !STAGE) return publishVideo(p, `staged/v${p.pickvideo}.mp4`, p.video.split("|")[1]);
  let [url, outlet] = p.video.split("|");
  const get = (u) => fetch(u, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(40000) });
  if (!/\.mp4(\?|$)/.test(url)) { // כתבה: מחפשים בה את הסרטון
    const html = (await (await get(url)).text()).replace(/\\u002F|\\\//gi, "/");
    if (/27\s*א/.test(html)) throw new Error("בכתבה יש חומר לפי סעיף 27א");
    const m = /"contentUrl"\s*:\s*"(https:[^"]+\.mp4[^"]*)"/.exec(html);
    if (!m) throw new Error("אין סרטון בכתבה");
    url = m[1].replace(/&amp;/g, "&");
  }
  const r = await get(url);
  if (!r.ok) throw new Error(`הסרטון לא ירד (${r.status})`);
  if (Number(r.headers.get("content-length")) > 80e6) throw new Error("הסרטון גדול מדי");
  const file = path.join(STAGE, `v${i}.mp4`);
  await writeFile(file, Buffer.from(await r.arrayBuffer()));
  return publishVideo(p, file, outlet);
}
function publishVideo(p, file, outlet) {
  const v = spawnSync("node", ["scripts/upload-video.mjs", file], { encoding: "utf8", env: { ...process.env, FROM_SOURCE: "1", POST_OUTLET: outlet || "",
    POST_TITLE: p.title, POST_SUMMARY: p.summary, POST_BODY: p.body || "", POST_CATEGORY: p.category || "general", POST_SOURCE: p.source || "",
    POST_AT: p.at || "", POST_SLUG: p.slug || "", POST_CREDIT: `וידאו: ${outlet || p.source}` } });
  if (v.status !== 0) throw new Error((/Error: (.*)/.exec(v.stderr) || [, "נכשל"])[1].slice(0, 300));
  return (/(?:פורסם|הוחלף): (.*)/.exec(v.stdout) || [])[1];
}

// שלב איסוף (STAGE_DIR): שום דבר לא מתפרסם. בכל פריט אחר כך: pick="קובץ|קרדיט" לתמונה, או pickvideo=true לסרטון, רק אחרי צפייה.
const STAGE = process.env.STAGE_DIR || "";
const posts = JSON.parse(process.env.POSTS || "[]");
let ok = 0, fail = 0;
for (const [i, p] of posts.entries()) {
  if (STAGE && p.video) {
    try { await sourceVideo(p, i); console.log("סרטון נאסף:", i); } catch (e) { console.log("סרטון לא נאסף:", i, e.message); }
  } else if (p.pickvideo !== undefined && p.video) {
    try { console.log("✓", p.title, "→ עם סרטון", await sourceVideo(p)); if (!p.slug) { ok++; continue; } delete p.image; }
    catch (e) { console.log("סרטון לא עלה:", p.title, "→", e.message); }
  }
  const env = { ...process.env, POST_TITLE: p.title || "", POST_SUMMARY: p.summary || "", POST_BODY: p.body || "", POST_CATEGORY: p.category || "general",
    POST_SOURCE: p.source || "", POST_IMAGE: p.image || "", POST_PICK: p.pick ? "staged/" + p.pick : "", STAGE_IDX: String(i), POST_AT: p.at || "", POST_YOUTUBE: p.youtube || "", POST_CREDIT: p.credit || "", POST_SLUG: p.slug || "", ALLOW_TEXT: p.notext ? "1" : "", POST_SKIP_IMG: p.skipimg ? "1" : "" };
  const r = spawnSync("node", ["scripts/post.mjs"], { env, encoding: "utf8" });
  const out = `${r.stdout || ""}${r.stderr || ""}`.split("\n").filter((l) => /פורסם|עודכן|תמונה|בלי תמונה|Error/.test(l)).join(" | ");
  console.log(r.status === 0 ? "✓" : "✗", p.title, "→", (out.length > 700 ? out.slice(0, 350) + " … " + out.slice(-350) : out));
  const pic = [...`${r.stdout || ""}`.matchAll(/^תמונה: (.*)$/gm)].pop(); if (pic) console.log("סיכום תמונה:", pic[1]);
  r.status === 0 ? ok++ : fail++;
}
if (STAGE) process.exit(0);
console.log(`סיכום: ${ok} פורסמו, ${fail} נכשלו`);
if (fail && !ok) process.exit(1);
