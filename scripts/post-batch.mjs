// מפרסם כמה מבזקים בהפעלה אחת: POSTS = מערך JSON של { title, summary, body, category, source, image, at, youtube, credit }
import { spawnSync } from "node:child_process";
const posts = JSON.parse(process.env.POSTS || "[]");
let ok = 0, fail = 0;
for (const p of posts) {
  const env = { ...process.env, POST_TITLE: p.title || "", POST_SUMMARY: p.summary || "", POST_BODY: p.body || "", POST_CATEGORY: p.category || "general",
    POST_SOURCE: p.source || "", POST_IMAGE: p.image || "", POST_AT: p.at || "", POST_YOUTUBE: p.youtube || "", POST_CREDIT: p.credit || "", POST_SLUG: p.slug || "", ALLOW_TEXT: p.notext ? "1" : "", POST_SKIP_IMG: p.skipimg ? "1" : "" };
  const r = spawnSync("node", ["scripts/post.mjs"], { env, encoding: "utf8" });
  const out = `${r.stdout || ""}${r.stderr || ""}`.split("\n").filter((l) => /פורסם|עודכן|תמונה|בלי תמונה|Error/.test(l)).join(" | ");
  console.log(r.status === 0 ? "✓" : "✗", p.title, "→", (out.length > 700 ? out.slice(0, 350) + " … " + out.slice(-350) : out));
  const pic = [...`${r.stdout || ""}`.matchAll(/^תמונה: (.*)$/gm)].pop(); if (pic) console.log("סיכום תמונה:", pic[1]);
  r.status === 0 ? ok++ : fail++;
}
console.log(`סיכום: ${ok} פורסמו, ${fail} נכשלו`);
if (fail && !ok) process.exit(1);
