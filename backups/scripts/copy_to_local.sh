#!/bin/bash
# Buscar el backup más reciente en producción
LATEST_BACKUP=$(ssh lazy-language-club "ls -t ~/backups/llc_backup_*.sql 2>/dev/null | head -n 1")

if [ -z "$LATEST_BACKUP" ]; then
    echo "❌ No se encontraron backups en producción"
    exit 1
fi

echo "📥 Copiando backup más reciente: $(basename "$LATEST_BACKUP")"
scp lazy-language-club:"$LATEST_BACKUP" "$(cd "$(dirname "$0")/.." && pwd)/"

if [ $? -eq 0 ]; then
    echo "✅ Backup copiado exitosamente"
else
    echo "❌ Error copiando backup"
    exit 1
fi
