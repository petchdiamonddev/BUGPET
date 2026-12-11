#!/usr/bin/env sh
# กู้ฐานข้อมูลจากไฟล์สำรอง: ./scripts/restore.sh backups/bugpet-XXXX.sql.gz
# คำเตือน: ลบข้อมูลปัจจุบันทั้งหมดแล้วแทนด้วยไฟล์สำรอง
set -eu
[ $# -eq 1 ] || { echo "ใช้: $0 <ไฟล์.sql.gz>" >&2; exit 1; }
cd "$(dirname "$0")/.."
. ./.env 2>/dev/null || true
printf 'จะลบฐานข้อมูล %s แล้วกู้จาก %s พิมพ์ yes เพื่อยืนยัน: ' "${POSTGRES_DB:-bugpet}" "$1"
read -r ans; [ "$ans" = yes ] || { echo ยกเลิก; exit 1; }
docker compose stop server
docker compose exec -T db psql -U "${POSTGRES_USER:-pet}" -d postgres -c "DROP DATABASE IF EXISTS \"${POSTGRES_DB:-bugpet}\" WITH (FORCE)" -c "CREATE DATABASE \"${POSTGRES_DB:-bugpet}\""
gunzip -c "$1" | docker compose exec -T db psql -U "${POSTGRES_USER:-pet}" -d "${POSTGRES_DB:-bugpet}" -v ON_ERROR_STOP=1 -q
docker compose start server
echo "กู้เสร็จแล้ว"
