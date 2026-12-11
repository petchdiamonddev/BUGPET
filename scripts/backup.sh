#!/usr/bin/env sh
# สำรองฐานข้อมูลเป็นไฟล์ .sql.gz ใน ./backups และลบไฟล์ที่เก่ากว่า KEEP_DAYS วัน (ค่าเริ่มต้น 14)
# ใช้: ./scripts/backup.sh   (ตั้ง cron เช่น 0 3 * * * cd /path/to/PETBUG && ./scripts/backup.sh)
set -eu
cd "$(dirname "$0")/.."
. ./.env 2>/dev/null || true
KEEP_DAYS="${KEEP_DAYS:-14}"
mkdir -p backups
FILE="backups/bugpet-$(date +%Y%m%d-%H%M%S).sql.gz"
docker compose exec -T db pg_dump -U "${POSTGRES_USER:-pet}" -d "${POSTGRES_DB:-bugpet}" --no-owner | gzip > "$FILE"
# ไฟล์ว่างหรือเล็กผิดปกติแปลว่า dump ล้มเหลว
[ "$(wc -c < "$FILE")" -gt 1000 ] || { echo "backup ล้มเหลว: $FILE เล็กเกินไป" >&2; rm -f "$FILE"; exit 1; }
find backups -name 'bugpet-*.sql.gz' -mtime +"$KEEP_DAYS" -delete
echo "สำรองแล้ว: $FILE"
