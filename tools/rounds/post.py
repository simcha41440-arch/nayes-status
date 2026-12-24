# reads module file: N=[(HH:MM israel, source, title, summary, body, [specs])], DAY
# שימוש: python3 -I post.py קובץ.py  (N = רשימת ידיעות, DAY = תאריך; שעות לפי ישראל)
# עם --slots: הידיעות עולות בהדרגה כל רבע שעה (עכשיו, +15, +30, +45), לפי הסדר ברשימה
import json,sys
from datetime import datetime,timedelta,timezone
SLOTS='--slots' in sys.argv
G="כל תמונה כללית מתאימה: נוף, מבנה, רחוב או חפץ. בלי נשים, ובלי מסגד, כנסייה או סמל של דת אחרת"
ns={}; exec(open(sys.argv[1],encoding="utf8").read(),ns)
out=[]
now=datetime.now(timezone.utc); L=len(ns["N"])
for i,(t,s,ti,su,b,im) in enumerate(ns["N"]):
    at=(datetime.strptime(ns["DAY"]+" "+t,"%Y-%m-%d %H:%M")-timedelta(hours=2)).strftime("%Y-%m-%dT%H:%M:00Z")
    if SLOTS: at=(now+timedelta(minutes=15*(i*4//max(L,4)))).strftime("%Y-%m-%dT%H:%M:00Z")
    out.append({"at":at,"category":"news","source":s,"title":ti,"summary":su or b.split(",")[0]+".","body":b,"image":";;".join("commons:"+(q if q.count("|")==2 else q+"|"+G+". התמונה נבחרה לידיעה: "+ti+". לפסול תמונה זרה לגמרי או מטעה, למשל כלי נשק בידיעה כלכלית") for q in im)})
print(json.dumps(out,ensure_ascii=False))
