#!/bin/bash
# Render job (GitHub Actions, or the Mac via launchd): pull the cloud team's scripts, render missing videos, publish.
set -uo pipefail
export PATH="${GP_NODE_BIN:+$GP_NODE_BIN:}/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin"
cd "$(dirname "$0")/.."
echo "== $(date '+%F %T')"
git pull -q --rebase origin main || { echo "git pull gagal"; exit 1; }
st=$(python3 -c "import json;print(json.load(open('data/status.json')).get('run',{}).get('status',''))" 2>/dev/null)
if [ "$st" = "berjalan" ]; then echo "tim cloud masih kerja, coba lagi jam berikutnya"; exit 0; fi
# Gemini hold (user, 16 Des 2026): wait for the quota reset instead of falling back to Flash-Lite (per scope)
python3 tools/gemini_tahan.py semua || exit 0
# Remotion (default style) needs its node_modules; Python needs edge-tts + certifi (Ardi fallback, HTTPS for Gemini)
if [ ! -d tools/remotion/node_modules ]; then (cd tools/remotion && npm install --silent) || { echo "npm install gagal"; exit 1; }; fi
.venv/bin/python -c "import edge_tts, certifi, faster_whisper, yt_dlp" 2>/dev/null || .venv/bin/pip install -q -U edge-tts certifi pillow faster-whisper yt-dlp
# Shopee Affiliate catalog: read names/photos behind the links the user pasted in the app
.venv/bin/python tools/affiliate_sync.py || echo "affiliate sync gagal (lanjut render)"
# Titles already on both YouTube channels, for the Editor's duplicate check (its sandbox can't reach YouTube)
.venv/bin/python tools/yt_tayang.py || echo "yt_tayang gagal (lanjut render)"
today=$(TZ=Asia/Jakarta date +%F)
yday=$(TZ=Asia/Jakarta date -d yesterday +%F 2>/dev/null || TZ=Asia/Jakarta date -v-1d +%F)  # GNU (Actions) or BSD (Mac)
# Studio (Instagram) and Asisten Studio (YouTube kids) render at the same time
(
  for d in "$yday" "$today"; do
    [ -f "data/$d.json" ] || continue
    python3 tools/gemini_tahan.py ig || continue
    GP_PUBLISH=1 .venv/bin/python tools/render_video.py --date "$d" --prune 14
  done
) &
(
  for d in "$yday" "$today"; do
    [ -f "data/kids/$d.json" ] || continue
    GP_PUBLISH=1 .venv/bin/python tools/render_video.py --channel kids --date "$d" --prune 14
  done
  # YouTube Glitchplay (kisah Nabi) after the kids videos, same Asisten Studio; data/sirah/ulang-*.json = re-renders
  # of older episodes (e.g. for TikTok), rendered once and kept in a Release of their own
  for d in "$yday" "$today" $(ls data/sirah/ulang-*.json 2>/dev/null | xargs -n1 basename 2>/dev/null | sed 's/\.json$//'); do
    [ -f "data/sirah/$d.json" ] || continue
    GP_PUBLISH=1 .venv/bin/python tools/render_video.py --channel sirah --date "$d" --prune 30
  done
) &
wait
# Glitchplay Kids: 3D cartoon stories (Animator 3D), yesterday/today/tomorrow's files, after the other renders
tomorrow=$(TZ=Asia/Jakarta date -d tomorrow +%F 2>/dev/null || TZ=Asia/Jakarta date -v+1d +%F)
for d in "$yday" "$today" "$tomorrow"; do
  [ -f "data/cerita/$d.json" ] || continue
  .venv/bin/python tools/cerita_3d.py --date "$d" || echo "cerita $d gagal (lanjut)"
done
# Glitchplay Kids weekly long episode (16:9), written on Mondays, airs on Saturday
.venv/bin/python tools/cerita_3d.py --episode || echo "episode panjang gagal (lanjut)"
# Kisah Nabi season compilation (16:9, not a Short): only acts once every episode of the season is ready
.venv/bin/python tools/gabung_sirah.py --season 1 || echo "gabung season gagal (lanjut)"
tools/publish.sh "video: render $today"
