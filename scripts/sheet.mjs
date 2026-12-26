// גיליון אחד של כל התמונות המועמדות (שורה לכל ידיעה), לצפייה לפני פרסום
import { readdir, readFile } from "node:fs/promises";
import sharp from "sharp";
const files = (await readdir("staged")).filter((f) => /^\d+-\d+\.(jpg|png)$/.test(f)).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
const W = 480, H = 340, rows = [...new Set(files.map((f) => f.split("-")[0]))];
if (files.length) {
  const layers = await Promise.all(files.map(async (f) => {
    const [r, c] = f.split(/[-.]/);
    const label = Buffer.from(`<svg width="${W}" height="${H}"><rect width="80" height="30" fill="#000"/><text x="8" y="22" font-size="20" fill="#fff">${r}-${c}</text></svg>`);
    const input = await sharp(`staged/${f}`).resize(W, H, { fit: "contain", background: "#333" }).composite([{ input: label }]).jpeg().toBuffer();
    return { input, left: (Number(c) - 1) * W, top: rows.indexOf(r) * H };
  }));
  await sharp({ create: { width: W * 4, height: H * rows.length, channels: 3, background: "#333" } }).composite(layers).jpeg({ quality: 82 }).toFile("staged/sheet.jpg");
}
console.log("גיליון:", files.length);
// הגיליונות והרשימה מודפסים ליומן ההרצה, ומשם stage.sh שולף אותם לצפייה
for (const f of (await readdir("staged")).filter((x) => x === "sheet.jpg" || /^v\d+\.jpg$/.test(x) || x === "manifest.jsonl"))
  for (const part of (await readFile(`staged/${f}`)).toString("base64").match(/.{1,3000}/g) || []) console.log(`@@${f} ${part}`);
