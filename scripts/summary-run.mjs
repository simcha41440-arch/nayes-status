// יוצר ומפרסם עכשיו את הסיכום היומי (ידני): SUMMARY_HOURS = כמה שעות אחורה, SUMMARY_SLUG_SUFFIX = סיומת לכתובת.
import "../public/zmanim.js";
import { db } from "../api/_lib/db.js";
import { dailySummary } from "../pipeline/summary.mjs";
const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date()).split(":").map(Number);
const dry = process.env.SUMMARY_DRY === "true";
await dailySummary({
  hm: h * 60 + m, dry,
  insert: async (row) => {
    if (dry) { console.log("=== SUMMARY ROW ==="); console.log(JSON.stringify(row, null, 1)); return { error: null }; }
    return db().from("articles").insert(row);
  },
});
