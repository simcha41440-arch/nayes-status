# שלב 1 (בלי עלות, לא מפרסם): stage.sh posts.json  → מוריד את התמונות המועמדות. לצפות ב-sheet.jpg וב-v*.jpg עם Read, ואז publish.sh
# שלב 2: publish.sh posts.json RUN  כש-pick="0-2.jpg|קרדיט" (מתוך manifest.jsonl) או pickvideo="0" בכל פריט שאושר בעין
P=repos/simcha41440-arch/nayes-status/actions
OLD=$(gh api "$P/workflows/stage.yml/runs?per_page=1" --jq '.workflow_runs[0].id // 0')
gh api -X POST $P/workflows/stage.yml/dispatches -f ref=main -f "inputs[posts]=$(cat "$1")" || exit 1
for i in $(seq 22); do sleep 5; S=$(gh api "$P/workflows/stage.yml/runs?per_page=1" --jq '.workflow_runs[0]|"\(.id) \(.status) \(.conclusion)"'); case "$S" in $OLD*) ;; *completed*) break;; esac; done
R=${S%% *}; D=/tmp/staged-$R; mkdir -p $D; echo "RUN $S → $D"
gh api $P/runs/$R/logs > $D.zip && unzip -p $D.zip '0_*.txt' | sed 's/^[^ ]* //' > $D/log.txt
python3 -I - $D <<'PY'
import sys,re,base64,os
d=sys.argv[1]; b={}
for l in open(d+"/log.txt",encoding="utf8",errors="replace"):
    m=re.match(r"@@([\w.-]+) (\S+)",l)
    if m: b[m[1]]=b.get(m[1],"")+m[2]
for f,x in b.items(): open(os.path.join(d,os.path.basename(f)),"wb").write(base64.b64decode(x))
PY
ls $D; cat $D/manifest.jsonl; grep -E "^סרטון|Error|^✗" $D/log.txt | cut -c1-300
