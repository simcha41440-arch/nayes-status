// מדפיס כותרות אחרונות מהמקורות (פידים וערוצים רשמיים) כדי שאוכל לכתוב עדכונים ידנית.
import { readFile } from "node:fs/promises";
import Parser from "rss-parser";
import { readTelegram } from "../api/_lib/telegram.js";

const hours = Number(process.env.HOURS || 14);
const since = Date.now() - hours * 3600 * 1000;
const parser = new Parser({ timeout: 20000, headers: { "User-Agent": "Mozilla/5.0 (compatible; NayesStatusBot/1.0)" },
  customFields: { item: [["media:content", "mc", { keepArray: true }], ["media:thumbnail", "mt"]] } });
const sources = JSON.parse(await readFile(new URL("../pipeline/sources.json", import.meta.url), "utf8")).filter((s) => s.enabled !== false);
const clip = (s = "", n = 230) => s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const hhmm = (t) => new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(t));

const lim = (p, ms = 20000) => Promise.race([p, new Promise((_, rj) => setTimeout(() => rj(new Error("timeout")), ms))]);
// כל המקורות במקביל; הפלט של כל מקור נאסף ומודפס יחד
const scan = async (s) => {
  const out = [];
  try {
    if (s.type === "telegram") {
      const { posts } = await lim(readTelegram(s.channel));
      const fresh = posts.filter((p) => Date.parse(p.date) > since);
      if (!fresh.length) return out;
      out.push(`\n##### ${s.name} (טלגרם)`);
      for (const p of fresh.slice(0, 20)) out.push(`- ${hhmm(p.date)} ${clip(p.text, 900)} ${p.videos.length ? "[וידאו " + p.videos[0] + "]" : ""}${p.photos.length ? "[תמונה " + p.photos[0] + "]" : ""}`);
    } else {
      const feed = await lim(parser.parseURL(s.url));
      const fresh = (feed.items || []).filter((i) => Date.parse(i.isoDate || i.pubDate || "") > since);
      if (!fresh.length) return out;
      out.push(`\n##### ${s.name}`);
      for (const i of fresh.slice(0, 15)) out.push(`- ${hhmm(i.isoDate || i.pubDate)} ${clip(i.title, 140)} | ${clip(i.contentSnippet || i.content || "", 200)} | ${i.link}`);
    }
  } catch (e) { out.push(`\n##### ${s.name}: שגיאה ${String(e.message).slice(0, 60)}`); }
  return out;
};
const all = await Promise.all(sources.map(scan));
console.log(all.flat().join("\n"));
// חיבורים שנשארו פתוחים לא יחזיקו את התהליך
process.stdout.write("", () => process.exit(0));
