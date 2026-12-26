cd "$(mktemp -d)"
for i in $(seq 1 7); do S=$(gh api "repos/simcha41440-arch/nayes-status/actions/workflows/post-batch.yml/runs?per_page=1" --jq '.workflow_runs[0]|"\(.id) \(.status)"'); case "$S" in *completed*) break;; esac; sleep 6; done
R=${S%% *}; echo $S; mkdir -p r$R; gh api repos/simcha41440-arch/nayes-status/actions/runs/$R/logs > r$R.zip && unzip -oq r$R.zip -d r$R && sed 's/^[0-9T:.-]*Z //' r$R/0_*.txt | grep -E "^✓|^✗|^סיכום|^סרטון לא" | sed 's/ | if (.*//' | cut -c1-900
