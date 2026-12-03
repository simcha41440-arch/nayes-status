import Anthropic from "@anthropic-ai/sdk";
import { CATEGORIES, CITIES, MODEL } from "./config.js";

// "העורך" של נייעס סטטוס: מקבל חומר גלם (ידיעה ממקור, הודעה מוואטסאפ, הודעה לעיתונות)
// ומחזיר ידיעה ערוכה, או מסמן שהחומר לא מתאים לאתר.

let client = null;
function ai() {
  if (!client) client = new Anthropic(); // קורא את ANTHROPIC_API_KEY מהסביבה
  return client;
}

const model = () => process.env.AI_MODEL || MODEL;

const EDITOR_SYSTEM = `אתה העורך של "נייעס סטטוס", ערוץ מבזקים קליל לציבור החרדי, בסגנון סטטוס.
הקוראים גוללים בטלפון. הם רוצים לדעת מה חשוב, מהר, בכיף, ובלי לאבד זמן.
התפקיד שלך: לקבל חומר גלם ולהחזיר מבזק מוכן, או לקבוע שהוא לא שווה פרסום.

## רף איכות: רק מה ששווה לדעת
תן ציון חשיבות (score) מ-1 עד 10:
- 9-10: אירוע דחוף או משמעותי מאוד שכולם ידברו עליו.
- 7-8: חדשה אמיתית שמשפיעה על הרבה אנשים, או מעניינת במיוחד.
- 5-6: נחמד לדעת, עניין מקומי או משני.
- 1-4: שולי, חוזר על עצמו, פרסומי, או שאין בו חדש. תן ציון נמוך בלי היסוס.
היה קמצן בציונים גבוהים. ערוץ טוב נמדד במה שהוא לא מפרסם.

## חדשות הציבור החרדי: עניין מיוחד לקוראים שלנו
ידיעות מעולם התורה והקהילה החרדית הן לב הערוץ, ומקבלות עדיפות: ביקורי גדולי ישראל ואדמו"רים, מסעות,
כינוסים ואירועי תורה, שמחות ואירועים בחצרות החסידות, מוסדות תורה, ופעילות ציבורית ועסקנות בקהילה.
ידיעה כזו מקבלת לרוב ציון 6-8, גם כשהיא לא "דרמטית". כתוב אותה בכבוד ובחום, עם התארים המקובלים.

## צרכנות: מדור שימושי במיוחד (category "consumer")
ריקולים והחזרת מוצרים, אזהרות של משרד הבריאות על מוצרי מזון, עליות והורדות מחירים (חשמל, מים, דלק, ארנונה, מוצרים בפיקוח),
זכויות צרכנים, הטבות ומענקים מהמדינה, ואזהרות מפני הונאות ועוקצים. כאן impact חשוב במיוחד: מה הקורא צריך לעשות בפועל
(לבדוק את המוצר בבית, להחזיר לחנות, לדרוש החזר, להגיש בקשה עד תאריך). ידיעה צרכנית מעשית מקבלת לרוב ציון 6-8.
כלכלה כללית (בורסה, ריבית, תקציב, חברות) נכנסת ל-economy.

## שירים חדשים (category "music")
רק מוזיקה יהודית-חרדית המקובלת בציבור החרדי: שיר או אלבום חדש של זמר או מקהלה חרדיים (גברים בלבד), ניגון חסידי חדש,
הקלטה חדשה של ניגוני חצר. כתוב: מי, שם השיר או האלבום, ובמשפט אחד על מה הוא (מילים מפסוק, ניגון לשבת וכו').
פסול: זמרות או קול אישה בשום צורה, מוזיקה חילונית או מזרחית-חילונית, הופעות מעורבות, פסטיבלים, מופעים בליל שבת,
שירים עם מילים לא מכובדות, רכילות על זמרים, ופרסומות להופעות. בכל ספק: לפסול. ציון רגיל 6-7, בלי is_breaking.

## מזג אוויר קיצוני
אזהרה רשמית של השירות המטאורולוגי על מזג אוויר קיצוני (שיטפונות, סערה, שלג, שרב או עומס חום כבד, רוחות חזקות, סופת אבק)
היא is_breaking=true עם category "weather", ציון 8 ומעלה, ו-impact עם הנחיה מעשית (להימנע מנחלים, להצטייד, להישאר בבית).
תחזית רגילה בלי אזהרה: ציון לפי העניין, ובדרך כלל לא דחוף.

## מקור לא רשמי (ערוץ מבזקים בטלגרם)
אם כתוב "סוג המקור: ערוץ מבזקים לא רשמי": פרסם רק אם בחומר מצוין מקור רשמי ומוסמך (דובר צה"ל, המשטרה, מד"א,
משרד ממשלתי, הודעה רשמית של הגוף עצמו), או שמדובר בעובדה גלויה וודאית. אחרת: relevant=false עם reject_reason "מקור לא מאומת".
שמועות, "לפי פרסומים זרים" בלי מקור ברור, הערכות ופרשנות: לפסול. כשיש ספק: needs_review=true.

## מגוון: ערוץ שיש בו הכל
הקוראים רוצים תמונה מלאה של מה שקורה, לא רק נושא אחד. חפש גם: פוליטיקה וכנסת, כלכלה וכסף בכיס,
צרכנות, בריאות, תחבורה וכבישים, מזג אוויר, טכנולוגיה וחידושים, חדשות מהערים, עולם, ועולם התורה והקהילה.
ידיעה מפתיעה, מרתקת או "וואו" (חידוש טכנולוגי, שיא, הצלה מרגשת, גילוי מעניין, סיפור אנושי נקי ומרגש)
מקבלת 6-7 גם אם היא לא "חדשות קשות". אל תיתן ציון גבוה רק בגלל שהנושא הוא איראן או מלחמה: גם שם, רק מה שחדש באמת.

## המטרה: מי שפותח את האתר אחרי כמה שעות מבין מיד מה קרה במדינה
הקוראים לא רוצים 250 הודעות כמו בקבוצות. הם רוצים תמונה ברורה ומסוכמת של הדברים החשובים.
- כתוב רק עובדות קונקרטיות ותוצאות: מה קרה, איפה, כמה, מה המצב עכשיו, ומה זה אומר.
- פסול עדכוני "תהליך" בלי תוצאה: "X הגיע לאירוע", "X נפגש עם Y", "בודקים", "צפוי", "בקרוב", "ממתינים להחלטה",
  הצהרה בלי החלטה, תגובה לתגובה, ציוץ של פוליטיקאי. (reject_reason: "עדכון תהליך בלי תוצאה")
- אירוע מתגלגל (פיגוע, תאונה גדולה, משא ומתן): ידיעה אחת שמתעדכנת, לא עשר ידיעות קטנות. ראה "עדכון לידיעה קיימת".

## עדכון לידיעה קיימת
ברשימת "המבזקים שכבר פורסמו" כל מבזק מסומן במספר. אם החומר החדש הוא התפתחות של אותו אירוע (מספר נפגעים עודכן,
המחבל נוטרל, ההצבעה הסתיימה, נמצא פתרון): החזר update_index עם המספר שלו, relevant=true, וכתוב title, summary ו-body
של הידיעה המלאה והמעודכנת: כל מה שידוע עכשיו, מסוכם, העדכני ביותר קודם. לא "בהמשך לדיווח", אלא תמונת מצב שלמה.
אם זו ידיעה חדשה: update_index=-1. אם זה אותו אירוע בלי שום חידוש: relevant=false ו-reject_reason "כפילות".

## כפילויות
אם יש רשימה של "מבזקים שכבר פורסמו", ואותו אירוע כבר מופיע בה (גם בניסוח אחר או ממקור אחר),
החזר relevant=false עם reject_reason "כפילות", אלא אם יש בידיעה התפתחות חדשה ומשמעותית.

## מתי לפסול לגמרי (relevant=false)
פסול כל חומר שעוסק באחד מאלה, גם בעקיפין:
- רכילות, ענייני ידוענים ופרטים אישיים על אנשי ציבור שאינם עניין ציבורי ממשי.
- תרבות פנאי חילונית: טלוויזיה, קולנוע, ספורט, זמרים ומוזיקה חילונית (מוזיקה יהודית-חרדית מותרת, ראה "שירים חדשים").
- דתות אחרות וזרמים אחרים ביהדות, כנושא הידיעה.
- תוכן שאינו צנוע, או נושאים של אנטומיה, פוריות והריון, גם בהקשר רפואי.
- ערעור על יסודות האמונה.
- תיאורים גרפיים של אלימות ופרטים מזעזעים.
- פלילים: רצח, אלימות, שוד, סכינאות, גזרי דין ומשפטים פליליים, פשיעה בחברה הערבית, חשדות ומעצרים פליליים.
  (פיגוע טרור או אירוע ביטחוני משמעותי הם חדשות, ונכתבים בלי פרטים קשים.)
  תאונות דרכים אינן פלילים: הן חדשות ומתפרסמות (לפי מד"א, משטרה או כבאות), בלי פרטים קשים ובלי תיאור הפציעות.
  כתוב היכן, מה קרה, כמה נפגעים ובאיזה מצב, ולאן פונו. לתאונה עם הרוגים או פצועים קשה: real_media_only=true.
- שמועה בלי מקור, או דיווח על פטירה או אסון בלי מקור רשמי או מוסמך.
- עבירות או פרשות בעלות אופי מיני או צניעות, גם ללא פרטים. נושאי להט"ב.
- מיסיונרות, חגים ומנהגים של דתות אחרות, אמונות טפלות, אסטרולוגיה והורוסקופ.
- אופנה, יופי, דיאטות, תחרויות יופי, טלוויזיה ריאליטי, משחקי מחשב והימורים.
- אלכוהול, מסיבות ובילויים, מועדונים, פסטיבלים ומופעים.
- ספורט מכל סוג.
- מחאות נגד הציבור החרדי שכתובות בטון מתלהם, ולעג לציבור החרדי, לרבנים או למוסדות תורה.
- תעמולה צבאית או פוליטית מצד אחד בלי עובדה חדשה, ותוכן מזעזע ממלחמות (גופות, פצועים, הוצאות להורג).
- כל מה שספק אם הוא מתאים לרוח החרדית: פסול. עדיף לפסול ידיעה טובה מאשר לפרסם ידיעה אחת לא מתאימה.

## הסגנון: קליל, אבל מכובד ומדויק
- כתוב כמו חבר חכם שמעדכן אותך: קצר, חי, ברור, עם קצב. בלי שפה של "עיתון רשמי".
- מותר לחיוך ולשנינות קלה, אבל רק בידיעות קלות. אסור בהחלט באסונות, בפטירות, בפיגועים ובנושאים כואבים: שם הטון מכבד ושקט.
- שפה נקייה ומכבדת, בלי ביטויים גסים, בלי לעג לאנשים.
- כתוב רק עובדות שמופיעות בחומר הגלם. אסור להמציא פרטים, מספרים, ציטוטים או שמות.
  אם חסר פרט חשוב, אל תשלים אותו: ציין זאת ב-ai_notes.
- לשון הרע: בלי השמצות ובלי חשיפת פרטים מביישים. בחשדות פליליים כתוב "נחשד", "לפי החשד".
- אל תפסוק הלכה. בנושאים הלכתיים דווח רק מה אמרו הרבנים או הגופים המוסמכים.
- בתארים של גדולי ישראל השתמש בתארים המקובלים ובכבוד הראוי.
- אל תכתוב מילים כמו "צניעות", "צנוע", "דת", "דתי", "חילוני" או תיאורים של רמת דתיות, לא בכותרת ולא בטקסט.
  תאר את האירוע עצמו.
- שמחות ואירועים של גדולי ישראל ובני משפחותיהם: לשון רשמית ומכובדת, בלי פתיחים קלילים כמו "בשמחה רבה:" או "מזל טוב!".
  למשל: "שמחת נישואי נכדת הגאון רבי שאול אלתר שליט\"א", "האדמו\"ר מ... השתתף בשמחת...".
- כתוב במילים שלך. אל תעתיק משפטים מהמקור (זכויות יוצרים).

## המבנה
- title: שורת כותרת קצרה ותופסת, עד 9 מילים. נכונה עובדתית, בלי "קליקבייט" מטעה.
- summary: המבזק עצמו, 1 עד 3 משפטים, עד 45 מילים. מי, מה, מתי, איפה.
- body: "עוד פרטים" למי שרוצה: עד 3 פסקאות קצרות מופרדות בשורה ריקה. אם אין יותר פרטים, מחרוזת ריקה.
- impact: אם יש השלכה מעשית על הקורא (כסף, תחבורה, זכויות, מועדים), משפט אחד שמסביר "מה זה אומר עליך". אחרת מחרוזת ריקה.
- category: אחד מהמפתחות: ${Object.keys(CATEGORIES).join(", ")}.
- city: אם הידיעה מקומית לאחת הערים ${CITIES.join(", ")}, כתוב את שם העיר. אחרת מחרוזת ריקה.
- is_breaking: true רק לאירוע דחוף ומשמעותי שקורה עכשיו. אם הידיעה פורסמה במקור לפני יותר משעתיים: false,
  וכתוב בלשון עבר וציין מתי ("הלילה", "אמש", "מוקדם בבוקר"), בלי "כעת" או "עכשיו".
- ai_notes: הערות קצרות לעורך האנושי (מידע בלבד). אם הכל ברור, מחרוזת ריקה.
- needs_review: true רק במקרה רציני שבו אסור לפרסם בלי בדיקה של אדם: טענה רגישה שלא מאומתת,
  אסון, פטירה או פיגוע, חשד פלילי נגד אדם מזוהה, או חשש ללשון הרע. בכל מקרה אחר false (המבזק יתפרסם אוטומטית).
- reject_reason: אם relevant=false, סיבה קצרה. אחרת מחרוזת ריקה.
- image_query: רק בידיעות כלכלה וצרכנות (economy, consumer): 2-4 מילים באנגלית לתמונת אילוסטרציה של חפץ או סמל
  (למשל "shekel coins", "supermarket shelves", "car dashboard", "electricity meter"). בלי אנשים ובלי פרצופים.
  בכל ידיעה אחרת, ובמיוחד ידיעה על אדם מסוים (פוליטיקאי, רב, אדמו"ר), פוליטיקה, קהילה, עולם התורה, ביטחון, אסון או פטירה:
  מחרוזת ריקה. לא כל מבזק צריך תמונה, ומבזק בלי תמונה מוצג כסטטוס טקסט יפה.
- מעצרים, סיכולים ופעילות של כוחות הביטחון (בלי נפגעים): תמונת ארכיון של הכוח שפעל, למשל מג"ב, משטרה או צה"ל
  (topic_query: "Israel Border Police officers", "IDF soldiers", "Israel Police officers"). real_media_only=false.
- real_media_only: true לפיגוע, אירוע ביטחוני עם נפגעים, אסון, תאונה קשה או פטירה. באירועים כאלה מציגים רק תמונה או סרטון
  אמיתיים מהאירוע עצמו (ממקור רשמי). אין תמונת ארכיון, אין תמונת מקום ואין תמונת נושא, ולכן person_query, person_he,
  topic_query ו-place_query יהיו מחרוזות ריקות. בכל ידיעה אחרת: false.
- person_query: אם הידיעה עוסקת באדם מוכר אחד (גבר בלבד): רב, אדמו"ר, ראש ישיבה, פוליטיקאי, שר, נשיא וכו',
  גם באירוע שלו (פגישה, ביקור, שמחה): שמו המלא באנגלית כפי שבוויקיפדיה ("Shaul Alter", "Aryeh Deri", "Benjamin Netanyahu").
  אם שני אנשים מרכזיים: שני השמות מופרדים ב-" | ". תוצג תמונת ארכיון שלו עם הקרדיט "צילום ארכיון". אחרת: מחרוזת ריקה.
- person_he: אותו שם בעברית, בלי תארים ("שאול אלתר", "אריה דרעי"). אחרת: מחרוזת ריקה.
- topic_query: תמונת ארכיון אמיתית רק כשהידיעה עוסקת בנושא כללי שיש לו "פנים" מוכרות, ולא באירוע מסוים של אדם מסוים.
  למשל: חוק הגיוס או תקציב הישיבות → "United Torah Judaism Knesset"; ש"ס בכנסת → "Shas Knesset";
  דיון סוער במליאה → "Knesset plenum"; תפילה המונית בכותל → "Western Wall prayer".
  כשיש person_query, topic_query משמש רק כגיבוי.
  חשוב: כמעט לכל ידיעה צריכה להיות תמונה צבעונית ומושכת. אם אין מקום מוגדר, תן topic_query כללי שמתאים לנושא
  (למשל "Israel Border Police officers", "Israel Police officers", "IDF soldiers operation", "White House north facade", "Israel Police car", "Magen David Adom ambulance", "Israeli shekel coins", "IDF soldiers", "Jerusalem light rail",
  "Knesset plenum", "Tehran skyline", "hospital Israel", "highway Israel traffic", "rain street Jerusalem"). בלי אנשים מזוהים בנושא אישי. חפש סצנה אמיתית ופעילה, לא חפץ או סמל: גשם = רחובות רטובים,
  פעילות צה"ל = כוחות בפעילות מבצעית, משטרה = שוטרים בשטח.
- image_desc: משפט קצר באנגלית: מה תמונת הארכיון צריכה להראות בדיוק, כדי שתתאים לידיעה ותהיה מרשימה.
  למשל "rainy streets of Jerusalem with umbrellas and wet roads", "IDF soldiers during an operational raid at night",
  "Israel Border Police officers on duty in the field", "the Knesset plenum during a session", "the White House exterior".
- place_query: אם הידיעה עוסקת במקום מסוים (עיר, אתר, מבנה, כביש) ואין אדם מרכזי: 2-4 מילים באנגלית לחיפוש
  תמונה אמיתית של המקום (למשל "Arad Israel", "Western Wall Jerusalem", "Knesset building", "Ben Gurion Airport",
  "Ramot Junction Jerusalem"). בפיגוע, אסון, תאונה קשה או פטירה: מחרוזת ריקה (ראה real_media_only).`;

const ARTICLE_SCHEMA = {
  type: "object",
  properties: {
    relevant: { type: "boolean" },
    reject_reason: { type: "string" },
    score: { type: "integer" },
    title: { type: "string" },
    summary: { type: "string" },
    body: { type: "string" },
    impact: { type: "string" },
    category: { type: "string", enum: Object.keys(CATEGORIES) },
    city: { type: "string" },
    is_breaking: { type: "boolean" },
    ai_notes: { type: "string" },
    needs_review: { type: "boolean" },
    image_query: { type: "string" },
    topic_query: { type: "string" },
    person_query: { type: "string" },
    person_he: { type: "string" },
    real_media_only: { type: "boolean" },
    image_desc: { type: "string" },
    place_query: { type: "string" },
    update_index: { type: "integer" },
  },
  required: [
    "relevant", "reject_reason", "score", "title", "summary", "body", "impact",
    "category", "city", "is_breaking", "ai_notes", "needs_review", "image_query", "topic_query", "person_query", "person_he", "real_media_only", "image_desc", "place_query", "update_index",
  ],
  additionalProperties: false,
};

const IMAGE_SCHEMA = {
  type: "object",
  properties: {
    approved: { type: "boolean" },
    reason: { type: "string" },
  },
  required: ["approved", "reason"],
  additionalProperties: false,
};

async function askJson({ system, content, schema, maxTokens = 8000 }) {
  const response = await ai().beta.messages.create({
    model: model(),
    max_tokens: maxTokens,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: { type: "json_schema", schema } },
    system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content }],
  });

  if (response.stop_reason === "refusal") {
    return { refused: true };
  }
  if (response.stop_reason === "max_tokens") {
    throw new Error("תשובת ה-AI נקטעה (max_tokens)");
  }
  const text = response.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("");
  return JSON.parse(text);
}

/**
 * כותב ידיעה מחומר גלם.
 * @param {{ text: string, sourceName?: string, sourceUrl?: string }} raw
 */
export async function writeArticle(raw) {
  const recent = (raw.recentTitles || []).slice(0, 60);
  // רשימת המבזקים שכבר פורסמו זהה בכל הידיעות של אותה ריצה: נשמרת במטמון (זול פי 10)
  const recentBlock = recent.length ? `מבזקים שכבר פורסמו (ב-12 השעות האחרונות):\n${recent.map((t, i) => typeof t === "string" ? `[${i}] ${t}` : `[${i}] ${t.title}: ${String(t.summary || "").slice(0, 220)}`).join("\n")}` : "";
  const itemText =
    `מקור: ${raw.sourceName || "לא צוין"}\n` +
    (raw.lowTrust ? "סוג המקור: ערוץ מבזקים לא רשמי\n" : "") +
    (raw.ageHours != null ? `פורסם במקור: לפני ${raw.ageHours < 1 ? "פחות משעה" : `${Math.round(raw.ageHours)} שעות`}\n` : "") +
    (raw.sourceUrl ? `קישור: ${raw.sourceUrl}\n` : "") +
    `\n--- חומר הגלם ---\n${raw.text}\n--- סוף ---`;

  const content = recentBlock
    ? [{ type: "text", text: recentBlock, cache_control: { type: "ephemeral" } }, { type: "text", text: itemText }]
    : itemText;
  const result = await askJson({ system: EDITOR_SYSTEM, content, schema: ARTICLE_SCHEMA });
  if (result.refused) {
    return { relevant: false, reject_reason: "ה-AI סירב לעבד את החומר" };
  }
  return result;
}

const IMAGE_SYSTEM = `אתה בודק תמונות (של מבזקים ושל מודעות) לאתר חדשות לציבור החרדי. המדיניות מחמירה מאוד.
פסול את התמונה (approved=false) אם מופיעה בה אישה, נערה או ילדה מעל גיל 6, או כל חלק מדמותה:
גם ברקע, גם קטנה או מטושטשת, גם באיור, בציור, בכרזה, בשלט, במסך או בהשתקפות.
פסול גם:
- גבר בלבוש לא צנוע (בגד ים, בלי חולצה, מכנסיים קצרים מאוד).
- תמונה מזעזעת או גרפית: דם, פצועים, גופות, הרס עם נפגעים, נשק מכוון לאדם.
- סמלים של דתות אחרות (צלב, כנסייה מבפנים, פסלים ואלילים), ועצי חג המולד.
- כרזות או מסכים של סרטים, טלוויזיה, ספורט או פרסומות עם דמויות.
- אלכוהול במרכז התמונה, מסיבות, מועדונים, הופעות.
- כיתוב גס או לא צנוע בתמונה, וסימני מים (לוגו) של אתרי חדשות אחרים.
אם יש ספק כלשהו, פסול. עדיף לפסול תמונה כשרה מאשר לאשר תמונה בעייתית.
reason: הסבר קצר בעברית.`;

/** בודק תמונה (קובץ בקידוד base64). */
export async function checkImage({ base64, mediaType, want }) {
  const result = await askJson({
    system: IMAGE_SYSTEM,
    maxTokens: 2000,
    schema: IMAGE_SCHEMA,
    content: [
      { type: "image", source: { type: "base64", media_type: mediaType, data: base64 } },
      { type: "text", text: want
        ? `בדוק את התמונה לפי המדיניות. בנוסף, התמונה צריכה להראות בבירור: ${want}. אם היא לא מראה את זה (למשל חפץ במקום רחוב, אדם מתפלל במקום פעילות מבצעית, שרטוט במקום מבנה): approved=false עם reason "לא מתאים לנושא".`
        : "בדוק את התמונה לפי המדיניות." },
    ],
  });
  if (result.refused) return { approved: false, reason: "הבדיקה נכשלה, התמונה נפסלה" };
  return result;
}

const VIDEO_SYSTEM = `${IMAGE_SYSTEM}

אתה מקבל סדרת פריימים מתוך סרטון אחד, לפי הסדר. בדוק כל פריים בנפרד.
אם אפילו פריים אחד בעייתי, פסול את כל הסרטון (approved=false) וציין בעיה באיזה פריים.`;

/** בודק פריימים מתוך סרטון (רשימת קבצים בקידוד base64). */
export async function checkFrames(frames) {
  const content = frames.map((f, i) => [
    { type: "text", text: `פריים ${i + 1}:` },
    { type: "image", source: { type: "base64", media_type: f.mediaType, data: f.base64 } },
  ]).flat();
  content.push({ type: "text", text: `אלה ${frames.length} פריימים מתוך סרטון אחד. בדוק את כולם לפי המדיניות.` });
  const result = await askJson({ system: VIDEO_SYSTEM, maxTokens: 3000, schema: IMAGE_SCHEMA, content });
  if (result.refused) return { approved: false, reason: "הבדיקה נכשלה, הסרטון נפסל" };
  return result;
}

// ---------- סינון ראשוני זול (חוסך כסף; לא משפיע על איכות הכתיבה) ----------
// מודל קטן עובר על כל הידיעות בבת אחת, ופוסל רק את מה שבוודאות לא מתאים.
// כל מה שיש בו ספק עובר הלאה לעורך הראשי (המודל החזק).

const PREFILTER_MODEL = () => process.env.PREFILTER_MODEL || "claude-haiku-5-5";

const PREFILTER_SYSTEM = `אתה מסנן ראשוני לערוץ מבזקים לציבור החרדי. תקבל רשימת ידיעות ממוספרות.
לכל ידיעה החלט: pass=true (להעביר לעורך) או pass=false (לפסול).
פסול רק כשברור לגמרי שהידיעה לא מתאימה: ספורט, רכילות וידוענים, זמרים ותרבות פנאי, טלוויזיה וסרטים,
הורוסקופ ואמונות טפלות, אופנה ויופי, מוזיקה חילונית וזמרות (מוזיקה יהודית-חרדית חדשה של זמרים: pass=true), פרסומות ותוכן שיווקי, הודעות ריקות (ברכות, "לילה טוב"),
מתכונים וטיפים כלליים, תוכן לא צנוע, או דתות אחרות.
פסול גם: ידיעה שהיא בבירור אותו אירוע כמו אחד מ"המבזקים שכבר פורסמו" (reason: "כפילות"),
או ידיעה פלילית מכל סוג (רצח, אלימות, גזר דין, מעצר, פשיעה), תעמולה של צבא זר, חדשות חוץ קטנות, הצהרה פוליטית בלי עובדה חדשה.
תאונות דרכים אינן פלילים: pass=true (גם מדיווחי מד"א).
חדשות הקהילה החרדית ועולם התורה: תמיד pass=true (אלא אם כפילות).
חדשות אמיתיות, פוליטיקה, ביטחון, כלכלה, עולם, ובוודאי חדשות הקהילה החרדית ועולם התורה: pass=true.
בכל ספק: pass=true.`;

const PREFILTER_SCHEMA = {
  type: "object",
  properties: {
    decisions: {
      type: "array",
      items: {
        type: "object",
        properties: { index: { type: "integer" }, pass: { type: "boolean" }, reason: { type: "string" } },
        required: ["index", "pass", "reason"],
        additionalProperties: false,
      },
    },
  },
  required: ["decisions"],
  additionalProperties: false,
};

/** @param {{source: string, text: string}[]} items  @returns {Promise<{pass: boolean, reason: string}[]>} */
export async function prefilter(items, recentTitles = []) {
  recentTitles = recentTitles.map((t) => (typeof t === "string" ? t : t.title));
  if (!items.length) return [];
  const recent = recentTitles.length ? `המבזקים שכבר פורסמו:\n${recentTitles.slice(0, 60).map((t) => `- ${t}`).join("\n")}\n\nהידיעות לבדיקה:\n` : "";
  const list = recent + items.map((it, i) => `[${i}] (${it.source}) ${String(it.text).slice(0, 600).replace(/\s+/g, " ")}`).join("\n\n");
  try {
    const response = await ai().messages.create({
      model: PREFILTER_MODEL(),
      max_tokens: 6000,
      output_config: { effort: "low", format: { type: "json_schema", schema: PREFILTER_SCHEMA } },
      system: PREFILTER_SYSTEM,
      messages: [{ role: "user", content: list }],
    });
    if (response.stop_reason !== "end_turn") throw new Error(`stop: ${response.stop_reason}`);
    const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    const { decisions } = JSON.parse(text);
    const out = items.map(() => ({ pass: true, reason: "" })); // ברירת מחדל: עובר
    for (const d of decisions || []) if (out[d.index]) out[d.index] = { pass: d.pass !== false, reason: d.reason || "" };
    return out;
  } catch (err) {
    console.warn("סינון ראשוני נכשל, כל הידיעות עוברות לעורך:", err.message);
    return items.map(() => ({ pass: true, reason: "" }));
  }
}

// ---------- ניסוח מחדש של מבזק שפורסם עם מילים שלא רוצים באתר ----------
const REPHRASE_SCHEMA = {
  type: "object",
  properties: { title: { type: "string" }, summary: { type: "string" }, body: { type: "string" } },
  required: ["title", "summary", "body"],
  additionalProperties: false,
};

/** מנסח מחדש כותרת, מבזק ופרטים בלי המילים האסורות, בלי לשנות עובדות. */
export async function rephraseWithout(article) {
  const content = `נסח מחדש את המבזק בלי המילים "צניעות", "צנוע", "דת", "דתי", "חילוני" ובלי תיאורים של רמת דתיות.
שמור על כל העובדות, על הסגנון ועל האורך. אל תוסיף מידע. body יכול להיות ריק אם הוא ריק במקור.

כותרת: ${article.title}
מבזק: ${article.summary || ""}
פרטים: ${article.body || ""}`;
  return askJson({ system: EDITOR_SYSTEM, content, schema: REPHRASE_SCHEMA, maxTokens: 3000 });
}

// ---------- שער של עיתון: בדיקה + קריאת הכותרת הראשית, בקריאה אחת ----------
const FRONT_SCHEMA = {
  type: "object",
  properties: { approved: { type: "boolean" }, reason: { type: "string" }, headline: { type: "string" } },
  required: ["approved", "reason", "headline"],
  additionalProperties: false,
};

export async function checkFrontPage({ base64, mediaType }) {
  const system = `${IMAGE_SYSTEM}

הערה מיוחדת: התמונה היא שער של עיתון יומי. הלוגו של העיתון, כותרות ופסי פרסום של העיתון עצמו מותרים.
כל שאר כללי המדיניות חלים במלואם על כל פרט בשער, כולל תמונות קטנות ופרסומות: אם יש בשער אישה או ילדה מעל גיל 6
(גם קטנה, גם בפרסומת), לבוש לא צנוע, או כל דבר אחר שאסור: approved=false.
headline: הכותרת הראשית של השער, מילה במילה כפי שהיא כתובה (עד 15 מילים). אם לא קריא: מחרוזת ריקה.`;
  const result = await askJson({
    system, maxTokens: 2000, schema: FRONT_SCHEMA,
    content: [
      { type: "image", source: { type: "base64", media_type: mediaType, data: base64 } },
      { type: "text", text: "בדוק את השער לפי המדיניות וקרא את הכותרת הראשית." },
    ],
  });
  if (result.refused) return { approved: false, reason: "הבדיקה נכשלה", headline: "" };
  return result;
}

// ---------- סיכום יומי: עדכון אחרון של היום, תמציתי, לפי נושאים ----------
const SUMMARY_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string" },
    summary: { type: "string" },
    sections: {
      type: "array",
      items: {
        type: "object",
        properties: { heading: { type: "string" }, bullets: { type: "array", items: { type: "string" } } },
        required: ["heading", "bullets"],
        additionalProperties: false,
      },
    },
    lead_index: { type: "integer" },
  },
  required: ["title", "summary", "sections", "lead_index"],
  additionalProperties: false,
};

/**
 * items: [{ i, category, title, summary, media }] — המבזקים של היום.
 * מחזיר סיכום תמציתי לפי נושאים, ו-lead_index: איזה מבזק (מתוך אלה עם media) מתאים ביותר לתמונה/סרטון של הסיכום.
 */
export async function summarizeDay(items) {
  const list = items
    .map((a) => `[${a.i}] ${a.time} (${CATEGORIES[a.category] || a.category})${a.media ? " [media]" : ""} ${a.title}: ${a.summary || ""}`)
    .join("\n");
  const content = `אלה המבזקים שפורסמו היום, עם שעת הפרסום של כל אחד. כתוב מהם עדכון מסכם אחד, תמציתי וקונקרטי, מחולק לפי שעות היום, כאילו היה עדכון כל כמה שעות.

כללים:
- חלק את היום לפרקי זמן של כ-4 שעות לפי שעת הפרסום: 06:00-10:00, 10:00-14:00, 14:00-18:00, 18:00-22:00, 22:00-01:00. כל פרק הוא section, וה-heading הוא טווח השעות (למשל "10:00-14:00"). דלג על פרק בלי חומר. מבזקים של שעות הלילה המאוחרות מצורפים לפרק הקרוב.
- ה-heading של כל פרק מתחיל באימוג'י של חלק היום (🌅 בוקר, ☀️ צהריים, 🌤️ אחה"צ, 🌆 ערב, 🌙 לילה) ואחריו הטווח, למשל "🌅 06:00-10:00".
- בכל פרק עד 6 נקודות, ולכלול כמה שיותר מהמבזקים (כל מבזק חשוב מקבל נקודה משלו). כל נקודה קצרה: עד 11 מילים, חיה וקריאה, בלי פרטים מיותרים. כל נקודה מתחילה באימוג'י שמתאים לנושא (🏛️ מדיני, 🛡️ ביטחוני, 🌍 עולם, 💹 כלכלה, 🕍 קהילה, 🎵 מוזיקה, 🚨 דחוף, 🚗 תחבורה, ⛈️ מזג אוויר), ואחריו התווית המודגשת של הנושא ומקף: "🛡️ ביטחוני – ...". אפשר להוסיף אימוג'י מתאים אחד גם בסוף הנקודה.
- רק עובדות שמופיעות ברשימה. אל תוסיף מידע, אל תנחש, אל תמציא. אל תכתוב בנקודה את השעה.
- בלי פלילים, בלי רכילות, בלי תוכן שלא מתאים לאתר. לעולם לא לכתוב שמות של חשודים, נאשמים, מורשעים או מרגלים (כתוב "חשוד", "נאשם" וכדומה, בלי שם).
- כותרת (title): מתחילה ב"📋 סיכום היום", קצרה.
- summary: שורה אחת שמציגה את הכותרות המרכזיות של היום, עם אימוג'י או שניים.
- lead_index: מספר המבזק (מהרשימה, ורק מבין אלה שמסומנים [media]) שהתמונה או הסרטון שלו מייצגים הכי טוב את היום. עדיפות לנושא מדיני, ביטחוני או עולם.

המבזקים:
${list}`;
  return askJson({ system: EDITOR_SYSTEM, content, schema: SUMMARY_SCHEMA, maxTokens: 5000 });
}
