# reads module file: N=[(HH:MM israel, source, title, summary, body, [specs])], DAY
# שימוש: python3 -I post.py קובץ.py  (N = רשימת ידיעות, DAY = תאריך; שעות לפי ישראל)
# עם --slots: הידיעות עולות בהדרגה כל רבע שעה (עכשיו, +15, +30, +45), לפי הסדר ברשימה
import json,sys
from datetime import datetime,timedelta,timezone
SLOTS='--slots' in sys.argv
G="כל תמונה כללית מתאימה: נוף, מבנה, רחוב או חפץ. בלי נשים, ובלי מסגד, כנסייה או סמל של דת אחרת"
O="התמונה המקורית של הידיעה, מאתר החדשות שפרסם אותה. מותרים גברים, אנשי ציבור, זירות אירוע ורכבים. לפסול אם מופיעה אישה או ילדה, גם ברקע או בתמונה בתוך תמונה, וגם מסגד, כנסייה או סמל של דת אחרת, לוגו בלבד, גופה או פציעה קשה. הידיעה: "
def spec(q,ti):
    if q.startswith("@"):  # @N = התמונה של כותרת מספר N מ-heads.sh
        q,src=json.load(open("/tmp/nayes-links.json"))[int(q[1:])][:2]
        return q+"|"+O+ti+("|"+src.replace("(טלגרם)","").strip() if q.startswith("img:") else "")
    if q.startswith("page:"): return q+"|"+O+ti
    return "commons:"+(q if q.count("|")==2 else q+"|"+G+". התמונה נבחרה לידיעה: "+ti+". לפסול תמונה זרה לגמרי או מטעה, למשל כלי נשק בידיעה כלכלית")
ns={}; exec(open(sys.argv[1],encoding="utf8").read(),ns)
out=[]
now=datetime.now(timezone.utc); L=len(ns["N"])
for i,(t,s,ti,su,b,im) in enumerate(ns["N"]):
    at=(datetime.strptime(ns["DAY"]+" "+t,"%Y-%m-%d %H:%M")-timedelta(hours=2)).strftime("%Y-%m-%dT%H:%M:00Z")
    if SLOTS: at=(now+timedelta(minutes=15*(i*4//max(L,4)))).strftime("%Y-%m-%dT%H:%M:00Z")
    vids=[q for q in im if q.startswith("v@")]; im=[q for q in im if not q.startswith("v@")]  # v@N = הסרטון של כותרת N, קודם לתמונות
    out.append({"at":at,"category":"news","source":s,"title":ti,"summary":su or b.split(",")[0]+".","body":b,"image":";;".join(spec(q,ti) for q in im)})
    if vids:
        l=json.load(open("/tmp/nayes-links.json"))[int(vids[0][2:])]
        out[-1]["video"]=(l[2] or l[0].split(":",1)[1])+"|"+l[1].replace("(טלגרם)","").strip()
print(json.dumps(out,ensure_ascii=False))
