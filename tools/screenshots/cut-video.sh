#!/usr/bin/env bash
# Cuts out/video/<clip>.mkv (from video-cs2.cjs) to website/images/tacam-hud.mp4 with short crossfades and no
# sound, and to the README loop docs/images/hud-in-action.webp. Needs ffmpeg and Pillow.
set -euo pipefail
cd "$(dirname "$0")"
root=../..
fade=0.4
# clip, seconds to skip at the start (before the camera flight or the spectated player is on screen) and at the end
clips=("nuke-flight 0.8 0" "mirage-m0nesy 0.3 0" "anubis-flight 0.8 0" "anubis-donk 0.3 0" "nuke-jamyoung 0.5 1.8" "mirage-overlays 0.3 0" "mirage-end 1.2 0")

inputs=(); filter=''; last=''; total=0; i=0
for entry in "${clips[@]}"; do
  read -r name skip end <<<"$entry"
  read -r start length <<<"$(python3 -c "import json,sys; c=json.load(open(sys.argv[1])); s=c['from']+float(sys.argv[2]); print(round(s,2), round(c['to']-float(sys.argv[3])-s,2))" "out/video/$name.json" "$skip" "$end")"
  inputs+=(-ss "$start" -t "$length" -i "out/video/$name.mkv")
  filter+="[$i:v]fps=60,format=yuv420p,setpts=PTS-STARTPTS,settb=1/60[c$i];"
  if [ "$i" = 0 ]; then last=c0; total=$length
  else
    offset=$(python3 -c "print(round($total-$fade,2))")
    filter+="[$last][c$i]xfade=transition=fade:duration=$fade:offset=$offset[x$i];"
    last=x$i; total=$(python3 -c "print(round($total+$length-$fade,2))")
  fi
  i=$((i + 1))
done
ffmpeg -y -loglevel error "${inputs[@]}" -filter_complex "${filter%;}" -map "[$last]" -an -r 60 \
  -c:v libx264 -preset slower -crf "${CRF:-30}" -pix_fmt yuv420p -movflags +faststart "$root/website/images/tacam-hud.mp4"

# README loop: the first two clips (GitHub shows an animated WebP, but no video from the repository)
frames=$(mktemp -d); trap 'rm -rf "$frames"' EXIT
ffmpeg -y -loglevel error -ss 2 -t 12 -i "$root/website/images/tacam-hud.mp4" -vf fps=10,scale=960:-2:flags=lanczos "$frames/%04d.png"
python3 - "$frames" "$root/docs/images/hud-in-action.webp" <<'PY'
import glob, sys
from PIL import Image
frames = [Image.open(f).convert('RGB') for f in sorted(glob.glob(sys.argv[1] + '/*.png'))]
frames[0].save(sys.argv[2], save_all=True, append_images=frames[1:], duration=100, loop=0, quality=55, method=4)
PY
ls -lh "$root/website/images/tacam-hud.mp4" "$root/docs/images/hud-in-action.webp"
