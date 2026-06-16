#!/bin/bash
BACKUP_DIR="$(cd "$(dirname "$0")/.." && pwd)"

# Buscar el backup MÁS RECIENTE automáticamente
LATEST_BACKUP=$(ls -t "$BACKUP_DIR"/llc_local_backup_*.sql 2>/dev/null | head -n 1)

if [ -z "$LATEST_BACKUP" ]; then
    echo "❌ No se encontraron backups locales"
    exit 1
fi

backup_name=$(basename "$LATEST_BACKUP")
BACKUP_FILE="$LATEST_BACKUP"

echo "📁 Backup más reciente encontrado: $backup_name"
echo "🔍 Copiando desde: $BACKUP_FILE"

echo "📂 Asegurando que el directorio de backups existe en producción..."
ssh lazy-language-club "mkdir -p ~/backups"

echo "🚀 Subiendo backup a servidor de producción..."
scp "$BACKUP_FILE" lazy-language-club:~/backups/

if [ $? -eq 0 ]; then
    echo "✅ Backup subido exitosamente a producción: $backup_name"
else
    echo "❌ Error subiendo backup a producción"
    exit 1
fi
