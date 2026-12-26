# publish.sh posts.json RUN : מפרסם רק מה שנבחר אחרי צפייה (ראו stage.sh)
gh api -X POST repos/simcha41440-arch/nayes-status/actions/workflows/post-batch.yml/dispatches -f ref=main -f "inputs[stage]=$2" -f "inputs[posts]=$(cat "$1")" && sleep 25 && bash "$(dirname "$0")/wait.sh"
