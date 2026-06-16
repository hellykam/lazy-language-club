# Backup and Restore Scripts - Lazy Language Club

Sistema de scripts para hacer backup y restore de la base de datos PostgreSQL entre local y producción.

## 📁 Estructura

```
backups/
├── scripts/
│   ├── backup_local.sh       # Crear backup de DB local
│   ├── backup_prod.sh        # Crear backup de DB en producción
│   ├── restore_local.sh      # Restaurar backup más reciente en local
│   ├── restore_prod.sh       # Restaurar backup más reciente en producción
│   ├── copy_to_local.sh      # Copiar backup de producción a local
│   ├── copy_to_prod.sh       # Copiar backup local a producción
│   ├── cleanup_local.sh      # Limpiar backups antiguos (mantener 5)
│   └── cleanup_prod.sh       # Limpiar backups antiguos en producción
└── *.sql                     # Archivos de backup
```

## 🔧 Configuración Inicial

### 1. Configurar acceso SSH a producción

Los scripts que acceden a producción necesitan SSH configurado. Edita estos archivos y reemplaza `TU_USUARIO@TU_SERVIDOR_LINODE` con tus datos reales:

```bash
# Archivos a editar:
- backup_prod.sh
- restore_prod.sh
- copy_to_local.sh
- copy_to_prod.sh
- cleanup_prod.sh
```

Ejemplo:
```bash
# Cambiar esto:
ssh TU_USUARIO@TU_SERVIDOR_LINODE

# Por esto:
ssh miusuario@123.45.67.89
# O usando un alias SSH:
ssh llc-prod
```

### 2. Configurar alias SSH (opcional pero recomendado)

Edita `~/.ssh/config`:

```
Host llc-prod
    HostName 123.45.67.89
    User miusuario
    IdentityFile ~/.ssh/id_rsa
```

Luego usa `llc-prod` en los scripts en lugar de `TU_USUARIO@TU_SERVIDOR_LINODE`.

### 3. Configurar .pgpass para conexión local (opcional)

Para evitar escribir password en local:

```bash
# Crear archivo ~/.pgpass
echo "127.0.0.1:5432:llc_db:llc_user:o4E9a7UZuspPdwe" >> ~/.pgpass
chmod 600 ~/.pgpass
```

## 📖 Uso de Scripts

### Backup Local

```bash
cd backups/scripts
./backup_local.sh

# Crea: ../llc_local_backup_YYYYMMDD_HHMMSS.sql
```

### Backup Producción

```bash
cd backups/scripts
./backup_prod.sh

# Crea en servidor: ~/backups/llc_backup_YYYYMMDD_HHMMSS.sql
```

### Restaurar en Local

```bash
cd backups/scripts
./restore_local.sh

# Restaura el backup MÁS RECIENTE encontrado en backups/
# Te pedirá confirmación antes de proceder
```

### Restaurar en Producción

```bash
cd backups/scripts
./restore_prod.sh

# ⚠️ PELIGROSO: Restaura en PRODUCCIÓN
# Requiere escribir "CONFIRMO" para proceder
```

### Copiar Backup de Producción a Local

```bash
cd backups/scripts
./copy_to_local.sh

# Copia el backup más reciente de producción a tu carpeta local
```

### Copiar Backup Local a Producción

```bash
cd backups/scripts
./copy_to_prod.sh

# Sube el backup local más reciente al servidor de producción
```

### Limpiar Backups Antiguos

```bash
cd backups/scripts

# Limpiar localmente (mantiene 5 más recientes)
./cleanup_local.sh

# Limpiar en producción (mantiene 5 más recientes)
./cleanup_prod.sh
```

## 🔄 Flujos de Trabajo Comunes

### 1. Traer datos de producción a local

```bash
cd backups/scripts

# Paso 1: Crear backup en producción
./backup_prod.sh

# Paso 2: Copiar a local
./copy_to_local.sh

# Paso 3: Restaurar en local
./restore_local.sh
```

### 2. Subir datos de local a producción

```bash
cd backups/scripts

# Paso 1: Crear backup local
./backup_local.sh

# Paso 2: Copiar a producción
./copy_to_prod.sh

# Paso 3: Restaurar en producción (¡CUIDADO!)
./restore_prod.sh
```

### 3. Backup de seguridad antes de cambios importantes

```bash
cd backups/scripts

# En local antes de cambios:
./backup_local.sh

# En producción antes de deploy:
./backup_prod.sh
```

## ⚠️ Advertencias Importantes

1. **`restore_prod.sh` es DESTRUCTIVO**: Eliminará todos los datos de producción. Úsalo con extremo cuidado.

2. **Los backups NO están encriptados**: No los subas a repositorios públicos.

3. **Los backups contienen TODOS los datos**: Incluyendo datos de usuarios y credenciales.

4. **Limpieza automática**: Los scripts de cleanup mantienen solo los 5 backups más recientes.

## 🔐 Seguridad

- ❌ NO incluir backups en Git
- ❌ NO compartir backups en repositorios públicos
- ✅ Los backups están en `.gitignore`
- ✅ Configurar permisos restrictivos: `chmod 600 *.sql`

## 🛠️ Troubleshooting

### Error: "permission denied" al ejecutar scripts

```bash
chmod +x scripts/*.sh
```

### Error: "password authentication failed"

Verifica:
1. Password en `backup_local.sh` es correcto
2. Usuario `llc_user` existe en PostgreSQL
3. Base de datos `llc_db` existe

### Error: "connection refused" en producción

Verifica:
1. SSH funciona: `ssh TU_USUARIO@TU_SERVIDOR`
2. PostgreSQL está corriendo en producción
3. Credenciales de DB son correctas

### Script se queda "colgado" en SSH

Es probable que SSH esté pidiendo password. Configura autenticación por clave pública:

```bash
# En tu máquina local:
ssh-copy-id TU_USUARIO@TU_SERVIDOR_LINODE
```

## 📊 Información de Base de Datos

**Local:**
- DB: `llc_db`
- User: `llc_user`
- Host: `127.0.0.1`
- Port: `5432`

**Producción:**
- DB: `llc_db`
- User: `llc_user`
- Host: `127.0.0.1`
- Port: `5432`

## 📅 Mantenimiento

Se recomienda:
- Backup diario de producción (puede automatizarse con cron)
- Limpiar backups antiguos semanalmente
- Guardar backups importantes fuera del servidor (S3, etc.)

---

**Última actualización**: 2025-11-26
