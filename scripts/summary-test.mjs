// בדיקה: יוצר את הסיכום היומי מהמבזקים האמיתיים, מדפיס אותו, ולא שומר כלום.
import "../public/zmanim.js";
import { dailySummary } from "../pipeline/summary.mjs";
await dailySummary({
  hm: 40, dry: true,
  insert: async (row) => { console.log("=== SUMMARY ROW ==="); console.log(JSON.stringify(row, null, 1)); return { error: null }; },
});
