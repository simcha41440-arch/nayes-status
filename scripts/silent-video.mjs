// יוצר גרסה בלי שמע (<שם>s.mp4) לכל סרטון קיים שעוד אין לו: node scripts/silent-video.mjs
import { db } from "../api/_lib/db.js";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const FFMPEG = (await import("ffmpeg-static").catch(() => ({}))).default || "ffmpeg";
const { data, error } = await db().from("articles").select("slug,video_url").like("video_url", "/media/%.mp4");
if (error) throw error;
const dir = await mkdtemp(path.join(os.tmpdir(), "sil-"));
for (const a of data) {
  const m = /^\/media\/([\w-]+)\.mp4$/.exec(a.video_url);
  if (!m || m[1].endsWith("s")) continue;
  const silentName = `${m[1]}s.mp4`;
  const ex = await db().storage.from("media").download(silentName);
  if (!ex.error) { console.log("קיים:", silentName); continue; }
  const src = await db().storage.from("media").download(`${m[1]}.mp4`);
  if (src.error) { console.log("לא נמצא:", m[1]); continue; }
  const inp = path.join(dir, "in.mp4"), out = path.join(dir, "out.mp4");
  await writeFile(inp, Buffer.from(await src.data.arrayBuffer()));
  const r = spawnSync(FFMPEG, ["-v", "error", "-y", "-i", inp, "-c:v", "copy", "-an", "-movflags", "+faststart", out]);
  if (r.status !== 0) { console.log("נכשל:", m[1], String(r.stderr).slice(0, 150)); continue; }
  const up = await db().storage.from("media").upload(silentName, await readFile(out), { contentType: "video/mp4", upsert: true });
  console.log(up.error ? "שגיאת העלאה " + up.error.message : "נוצר: " + silentName);
}
