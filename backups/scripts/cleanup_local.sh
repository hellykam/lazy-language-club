#!/bin/bash
BACKUP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
echo "🧹 Limpiando backups antiguos (manteniendo los 5 más recientes)..."
ls -t "$BACKUP_DIR"/llc_backup_*.sql | tail -n +6 | xargs -r rm -v
ls -t "$BACKUP_DIR"/llc_local_backup_*.sql | tail -n +6 | xargs -r rm -v
echo "✅ Limpieza completada"
