#!/bin/bash
echo "🧹 Limpiando backups antiguos en producción (manteniendo los 5 más recientes)..."
ssh lazy-language-club "ls -t ~/backups/llc_backup_*.sql | tail -n +6 | xargs -r rm -v"

if [ $? -eq 0 ]; then
    echo "✅ Limpieza en producción completada"
else
    echo "❌ Error durante la limpieza"
    exit 1
fi
