#!/bin/bash

# Buscar el backup más reciente en producción
LATEST_BACKUP=$(ssh lazy-language-club "ls -t ~/backups/*.sql 2>/dev/null | head -n 1")

if [ -z "$LATEST_BACKUP" ]; then
    echo "❌ No se encontraron backups en producción"
    exit 1
fi

echo "🔄 Backup a restaurar en PRODUCCIÓN: $(basename "$LATEST_BACKUP")"
echo "⚠️  PELIGRO: Esto eliminará la base de datos de PRODUCCIÓN"
read -p "⚠️  ¿Estás COMPLETAMENTE SEGURO? Escribe 'CONFIRMO': " confirm

if [[ "$confirm" != "CONFIRMO" ]]; then
    echo "❌ Operación cancelada."
    exit 1
fi

echo "🚀 Restaurando backup más reciente en servidor de producción..."
ssh lazy-language-club "
    LATEST_BACKUP=\$(ls -t ~/backups/*.sql | head -n 1)
    echo '🔄 Restaurando: \$(basename \"\$LATEST_BACKUP\")'
    echo '🗑️ Eliminando contenido de base de datos actual...'
    psql -h 127.0.0.1 -U llc_dbuser -d lazy_language_db -c \"DROP SCHEMA public CASCADE; CREATE SCHEMA public; GRANT ALL ON SCHEMA public TO llc_dbuser; GRANT ALL ON SCHEMA public TO public;\"
    echo '📥 Restaurando backup...'
    psql -h 127.0.0.1 -U llc_dbuser -d lazy_language_db < \"\$LATEST_BACKUP\"
    echo '✅ Backup restaurado en producción!'
"
