#!/usr/bin/env bash
# Turn a screenshot or photo into the two sizes the site uses:
#   static/shots/<name>.webp        1200x750, shown in the project panel
#   static/shots/<name>-thumb.webp   480x300, the console screens in the 3D room and the project lists
# Usage: scripts/shot.sh <source image> <name> [gravity]
#   gravity picks which part survives the crop to 16:10: north (default, keeps the top of a page), center, ...
# Needs ImageMagick (magick) and cwebp. Check every image for names, faces, emails and addresses first:
# this site is public.
set -euo pipefail

if [[ $# -lt 2 ]]; then
  echo "usage: $0 <source image> <name> [gravity]" >&2
  exit 2
fi
source_image=$1
name=$2
gravity=${3:-north}
out_dir="$(cd "$(dirname "$0")/.." && pwd)/static/shots"
mkdir -p "$out_dir"
work_dir=$(mktemp -d)
trap 'rm -rf "$work_dir"' EXIT

for size in 1200x750:"" 480x300:-thumb; do
  dimensions=${size%%:*}
  suffix=${size#*:}
  magick "$source_image" -auto-orient -strip -resize "${dimensions}^" -gravity "$gravity" -extent "$dimensions" "$work_dir/frame.png"
  cwebp -quiet -q 80 -metadata none "$work_dir/frame.png" -o "$out_dir/$name$suffix.webp"
done
ls -l "$out_dir/$name.webp" "$out_dir/$name-thumb.webp"
