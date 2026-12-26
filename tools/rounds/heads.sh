# usage: heads.sh HOURS FROM(HHMM israel). @N = תמונת המקור, לשימוש ב-post.py; 🎬 = יש סרטון, "v@N"
cd "$(mktemp -d)"
gh api -X POST repos/simcha41440-arch/nayes-status/actions/workflows/headlines.yml/dispatches -f ref=main -f "inputs[hours]=$1"; sleep 12
for i in $(seq 1 9); do S=$(gh api "repos/simcha41440-arch/nayes-status/actions/workflows/headlines.yml/runs?per_page=1" --jq '.workflow_runs[0]|"\(.id) \(.status) \(.created_at)"'); case "$S" in *completed*) break;; esac; sleep 5; done; echo $S
rm -rf h; mkdir h; gh api repos/simcha41440-arch/nayes-status/actions/runs/${S%% *}/logs > h.zip && unzip -oq h.zip -d h && sed 's/^[0-9T:.-]*Z //' h/0_h.txt > h.txt; FROM=$2 python3 -I - <<'P'
import re,os,json
f=int(os.environ["FROM"]);src="";n=0;seen=set();links=[]
ok=lambda x: x>=f or (f>=2000 and x<600)  # סבב שחוצה חצות
bad="הורוסקופ|נטפליקס|כדורגל|כדורסל|שיווקי|מבצע|ynet מבזקים|אבו עלי"
for l in open("h.txt",encoding="utf8"):
    if l.startswith("#####"): src=l.strip()[6:]; continue
    m=re.match(r"- (\d\d):(\d\d) (.*)",l)
    if not m or not ok(int(m[1]+m[2])) or not re.search("[א-ת]",l) or re.search(bad,src+l): continue
    im=re.search(r"\[תמונה (https?://[^\]\s]+)",m[3]); pg=re.search(r"\| (https?://\S+)\s*$",m[3])
    link=("img:"+im[1]) if im else ("page:"+pg[1]) if pg else ""
    vd=re.search(r"\[וידאו (https?://[^\]\s]+)",m[3]); vd=vd[1] if vd else ""
    if re.search(r"27\s*א",m[3]): link=vd=""  # צלם לא ידוע
    t=re.sub(r"https?://\S+|\[תמונה.*|\[וידאו.*","",m[3])[:900]
    if t[:40] in seen: continue
    seen.add(t[:40]); n+=1
    if n<=int(os.environ.get("MAX","120")): links.append([link,src,vd]); print((f"@{len(links)-1}" if link or vd else "-")+("🎬" if vd else ""),src[:12],"|",m[1]+":"+m[2],t)
json.dump(links,open("/tmp/nayes-links.json","w"))
P
