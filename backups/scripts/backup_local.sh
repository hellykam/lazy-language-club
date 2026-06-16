#!/bin/bash
BACKUP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
TS=$(date +"%Y%m%d_%H%M%S")

echo "💾 Realizando backup de base de datos local (llc_db)..."
PGPASSWORD=o4E9a7UZuspPdwe pg_dump -h 127.0.0.1 -U llc_user llc_db > "$BACKUP_DIR/llc_local_backup_$TS.sql"

if [ $? -eq 0 ]; then
    echo "✅ Backup local creado: llc_local_backup_$TS.sql"
else
    echo "❌ Error creando backup local"
    exit 1
fi
