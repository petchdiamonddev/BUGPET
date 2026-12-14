#!/usr/bin/env sh
# สร้าง Docker image ของด่านจริงทั้งหมด (ใช้ครั้งแรก และทุกครั้งที่แก้โค้ดในโฟลเดอร์ labs/)
# ใช้: ./scripts/build-labs.sh [bank conduit ecommerce todo]
set -eu
cd "$(dirname "$0")/.."
LABS="${*:-bank conduit ecommerce todo}"
for l in $LABS; do
  echo "== build petbug/lab-$l"
  docker build -t "petbug/lab-$l:latest" "labs/$l"
done
