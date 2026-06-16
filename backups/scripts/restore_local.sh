#!/bin/bash
BACKUP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
LATEST_DUMP=$(ls -t "$BACKUP_DIR"/llc_backup_*.sql "$BACKUP_DIR"/llc_local_backup_*.sql 2>/dev/null | head -n 1)

if [ ! -f "$LATEST_DUMP" ]; then
    echo "❌ No se encontró ningún backup en el directorio"
    exit 1
fi

echo "🔄 Backup a restaurar: $(basename "$LATEST_DUMP")"
read -p "⚠️ Esto eliminará la base de datos local. ¿Continuar? (s/n): " confirm

if [[ "$confirm" != "s" ]]; then
  echo "❌ Operación cancelada."
  exit 1
fi

echo "🗑️ Terminando conexiones activas..."
psql -U postgres -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname='llc_db';" 2>/dev/null

echo "🗑️ Eliminando base de datos actual..."
dropdb -U postgres llc_db 2>/dev/null || echo "Base de datos no existía"

echo "🆕 Creando nueva base de datos..."
createdb -U postgres -O llc_user llc_db

echo "🔐 Asignando permisos al usuario llc_user..."
psql -U postgres -d llc_db -c "GRANT ALL PRIVILEGES ON DATABASE llc_db TO llc_user;"

echo "📥 Restaurando backup..."
psql -U llc_user -d llc_db < "$LATEST_DUMP"

echo "✅ Backup restaurado exitosamente!"
