#!/usr/bin/env bash
# Commit everything under data/ and video/ and push to main, retrying on a race.
# Usage: tools/publish.sh "pesan commit"
set -euo pipefail
cd "$(dirname "$0")/.."
# Studio and Asisten Studio may publish at the same moment: one git writer at a time
lock=.git/gp-publish.lock
for i in $(seq 1 120); do mkdir "$lock" 2>/dev/null && break; sleep 1; done
trap 'rmdir "$lock" 2>/dev/null' EXIT
# data/status.json (every job writes it) merges itself on the rebase below, see tools/merge_status.py + .gitattributes
git config merge.gpstatus.driver "python3 \"$PWD/tools/merge_status.py\" %O %A %B"
# Never commit a half-finished merge: on 1 Jan 2027 conflict markers reached data/inside/*.json this way
if [ -d .git/rebase-merge ] || [ -d .git/rebase-apply ] || [ -f .git/MERGE_HEAD ] || [ -n "$(git ls-files -u)" ]; then
  echo "ada merge/rebase yang belum selesai, tidak ada yang di-commit" >&2
  exit 1
fi
git add data video 2>/dev/null || git add data
git diff --cached --quiet && { echo "tidak ada perubahan"; exit 0; }
if git diff --cached -U0 | grep -E '^\+(<<<<<<<|>>>>>>>) ' >/dev/null; then
  echo "penanda konflik git di file yang akan di-commit, dibatalkan" >&2
  exit 1
fi
# every JSON being committed must parse, subfolders included
git diff --cached --name-only -z --diff-filter=ACMR -- '*.json' |
  while IFS= read -r -d '' f; do
    python3 -m json.tool "$f" >/dev/null || { echo "JSON rusak: $f" >&2; exit 1; }
  done
git commit -q -m "$1"
for i in 1 2 3; do
  git push -q origin HEAD:main && { echo "pushed: $1"; exit 0; }
  git pull -q --rebase origin main || {
    git rebase --abort 2>/dev/null || true
    echo "bentrok dengan main, rebase dibatalkan: commit tetap lokal, tidak di-push" >&2
    exit 1
  }
done
echo "push gagal" >&2
exit 1
