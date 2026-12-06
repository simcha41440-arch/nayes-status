import nodemailer from "nodemailer";

// שליחת מייל לבעל האתר בלבד. הכתובות נמצאות רק בהגדרות השרת (MAIL_TO ו-CONTACT_EMAIL) ולא מופיעות באתר.
// 1) אם הוגדרה סיסמת אפליקציה של Gmail (GMAIL_APP_PASSWORD): שליחה ישירה, כולל טבלאות HTML.
// 2) אחרת: שליחה דרך FormSubmit (בלי סיסמה; בפעם הראשונה מגיע מייל אישור שצריך ללחוץ עליו).

const recipients = () => [...new Set([process.env.MAIL_TO, process.env.CONTACT_EMAIL].map((x) => String(x || "").trim().toLowerCase()).filter(Boolean))];

export function mailConfigured() {
  return recipients().length > 0;
}

// rows: [[כותרת, ערך], ...] להצגה כטבלה במייל של FormSubmit (כשאין Gmail)
export async function mailOwner({ subject, text, html, replyTo, rows }) {
  const to = recipients();
  if (!to.length) return false;
  const pass = process.env.GMAIL_APP_PASSWORD;
  const sender = process.env.CONTACT_EMAIL;
  if (pass && sender) {
    const transport = nodemailer.createTransport({ service: "gmail", auth: { user: sender, pass } });
    await transport.sendMail({ from: `"נייעס סטטוס" <${sender}>`, to: to.join(","), replyTo, subject, text, html });
    return true;
  }
  // FormSubmit: לכתובת הראשונה (MAIL_TO אם קיימת)
  const body = { _subject: subject, _template: rows ? "table" : "box", _captcha: "false" };
  if (replyTo) body._replyto = replyTo;
  if (rows) rows.slice(0, 80).forEach(([k, v], i) => { body[`${String(i + 1).padStart(2, "0")} ${k}`.slice(0, 80)] = String(v ?? "").slice(0, 900); });
  else body["הודעה"] = text;
  const r = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(to[0])}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", Origin: "https://www.nayesstatus.com", Referer: "https://www.nayesstatus.com/" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(9000),
  });
  if (!r.ok) throw new Error("formsubmit " + r.status);
  return true;
}
