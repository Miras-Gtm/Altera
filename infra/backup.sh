#!/usr/bin/env bash
# Ежедневный бэкап SaaS на дроплете. Хранит 14 дней в /opt/saas-backups.
# Покрывает: Evolution Postgres (метаданные инстансов), том сессий WhatsApp
# (чтобы при восстановлении не пересканировать QR), конфиг+секреты сервера,
# и Supabase (бизнес-данные) — если задан /opt/saas/.supabase_db_url.
set -uo pipefail

DIR=/opt/saas-backups
DATE=$(date +%Y%m%d_%H%M%S)
LOG="$DIR/backup.log"
VOL=/var/lib/docker/volumes/saas_evolution_instances/_data
mkdir -p "$DIR"; chmod 700 "$DIR"

err=0

# 1) Evolution Postgres
docker exec saas_postgres pg_dump -U evolution evolution | gzip > "$DIR/evolution_db_$DATE.sql.gz" || err=1

# 2) Сессии WhatsApp (том Baileys)
tar czf "$DIR/evolution_sessions_$DATE.tar.gz" -C "$VOL" . || err=1

# 3) Конфиг и секреты (.env, Caddyfile, compose)
tar czf "$DIR/config_$DATE.tar.gz" -C /opt/saas .env backend/.env admin/.env Caddyfile docker-compose.yml || err=1

# 4) Supabase (бизнес-данные) — только если задан коннект-стринг
if [ -f /opt/saas/.supabase_db_url ]; then
  PGURL=$(cat /opt/saas/.supabase_db_url)
  docker run --rm postgres:17-alpine pg_dump "$PGURL" 2>>"$LOG" \
    | gzip > "$DIR/supabase_$DATE.sql.gz" || err=1
fi

# 5) Ротация: старше 14 дней
find "$DIR" -type f -name '*.gz' -mtime +14 -delete 2>/dev/null

if [ "$err" = 0 ]; then
  echo "$(date -Is) OK $(du -sh "$DIR" | cut -f1)" >> "$LOG"
else
  echo "$(date -Is) ERROR (см. выше)" >> "$LOG"
fi
exit $err
