# שלב 1 (בלי עלות, לא מפרסם): stage.sh posts.json  → מוריד את התמונות המועמדות. לצפות ב-sheet.jpg וב-v*.jpg עם Read, ואז publish.sh
# שלב 2: publish.sh posts.json RUN  כש-pick="0-2.jpg|קרדיט" (מתוך manifest.jsonl) או pickvideo="0" בכל פריט שאושר בעין
P=repos/simcha41440-arch/nayes-status/actions
OLD=$(gh api "$P/workflows/stage.yml/runs?per_page=1" --jq '.workflow_runs[0].id // 0')
gh api -X POST $P/workflows/stage.yml/dispatches -f ref=main -f "inputs[posts]=$(cat "$1")" || exit 1
for i in $(seq 22); do sleep 5; S=$(gh api "$P/workflows/stage.yml/runs?per_page=1" --jq '.workflow_runs[0]|"\(.id) \(.status) \(.conclusion)"'); case "$S" in $OLD*) ;; *completed*) break;; esac; done
R=${S%% *}; D=/tmp/staged-$R; mkdir -p $D; echo "RUN $S → $D"
A=$(gh api $P/runs/$R/artifacts --jq '.artifacts[0].id'); gh api $P/artifacts/$A/zip > $D.zip && unzip -oq $D.zip -d $D && ls $D && cat $D/manifest.jsonl
gh api $P/runs/$R/logs > $D.log.zip && unzip -p $D.log.zip '0_*.txt' | sed 's/^[^ ]* //' | grep -E "^סרטון|Error|^✗" | cut -c1-300
