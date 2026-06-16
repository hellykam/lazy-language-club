#!/bin/bash
TS=$(date +"%Y%m%d_%H%M%S")

echo "💾 Realizando backup de base de datos en producción..."
ssh lazy-language-club "mkdir -p ~/backups && pg_dump -h 127.0.0.1 -U llc_dbuser lazy_language_db > ~/backups/llc_backup_$TS.sql"

if [ $? -eq 0 ]; then
    echo "✅ Backup de producción creado: llc_backup_$TS.sql"
else
    echo "❌ Error creando backup de producción"
    exit 1
fi
