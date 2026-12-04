# Respaldos manuales y automáticos

En **Respaldos**, o **Configuración → Administrar respaldos**, un administrador puede crear una copia manual, programar una copia diaria, comprobar integridad y descargar el ZIP. No se duplicó el módulo de configuración comercial: se añadió un área de mantenimiento con acceso propio.

## Uso diario

1. Crea un respaldo manual y espera a que el estado sea **Completo**. La pantalla se actualiza mientras el trabajo está pendiente/en proceso.
2. Pulsa **Verificar integridad** y descarga el ZIP. Guarda una copia fuera del equipo, en un lugar privado.
3. Para automatizar, activa la programación, elige la hora de República Dominicana y cuántas copias completas conservar (2 a 90; inicial 7). Guarda la programación.

El servidor debe permanecer encendido y ejecutando Chico Boy. Si estuvo apagado a la hora prevista, realiza una sola copia pendiente al volver a estar disponible y programa la siguiente. No hay ejecución mientras está apagado. La programación empieza desactivada hasta que el administrador la configure.

Solo puede haber un trabajo pendiente/en proceso por instalación. Los procesos interrumpidos se marcan fallidos tras cinco minutos sin señal de actividad. Una copia fallida no se publica ni sustituye copias completas. Al completar una nueva copia se eliminan las completas más antiguas que excedan el límite, incluidas las manuales. El historial muestra los últimos 30 trabajos y conserva la referencia de los eliminados.

## Contenido y protección

El ZIP contiene **database.dump**, fotos de productos, archivos JSON de importaciones y **manifest.json** con tamaños y SHA256. Los logos empresariales están incluidos dentro de la base. Se utiliza pg_dump en formato custom, con lectura consistente de PostgreSQL y sin detener ventas; los archivos de imagen/importación usan nombres inmutables y se copian a un área temporal antes del empaquetado. Se comprueba que el archivo PostgreSQL pueda listarse con pg_restore. El SHA256 del ZIP se registra y se verifica al descargarlo.

No incluye el programa, las herramientas, .env ni configuración privada del servidor. Conserva esos elementos por separado. El dump sí contiene datos privados del negocio y de usuarios, incluidas hashes de contraseñas y sesiones. El ZIP **no está cifrado**: solo se ofrece a administradores con permiso settings.manage y no debe publicarse ni compartirse sin protección.

Las copias locales no protegen contra pérdida del disco o del equipo. Para esa protección descarga una copia o configura una carpeta de respaldo persistente en otro almacenamiento. Esta entrega no configura ni transmite datos a servicios externos.

## Restauración controlada

No se añadió un botón de restaurar sobre el negocio activo. La recuperación se hace en una base vacía, con la aplicación detenida y bajo supervisión:

1. Conservar intacta la instalación actual y comprobar el SHA256 del ZIP.
2. Extraer el ZIP en una carpeta separada. Revisar manifest.json y comprobar los hashes de sus archivos.
3. Crear una **base PostgreSQL nueva y vacía**. Usar pg_restore compatible (17 o superior para copias producidas con las herramientas actuales), con --no-owner, --no-privileges, --exit-on-error y --single-transaction, indicando explícitamente la base nueva y database.dump. No ejecutar contra la base del negocio en uso.
4. Copiar media e imports al almacenamiento de la instalación recuperada; conservar su configuración privada y asignar la conexión a la nueva base. La copia no incluye roles globales de PostgreSQL: el usuario de conexión debe existir y poder ser dueño de los objetos restaurados.
5. Antes de abrirla, dejar desactivada la programación de respaldos y marcar como fallidos los trabajos QUEUED/RUNNING del sistema restaurado. Una copia puede capturar su propio trabajo mientras aún está en ejecución.
6. Comprobar productos, existencias, ventas, anulaciones, logos, imágenes y caja. Solo después se decide el cambio de instalación. La base anterior se conserva como vuelta atrás.

Verificar integridad detecta cambios del archivo; no demuestra por sí solo una restauración. La integración de esta entrega prueba pg_restore en una base distinta con datos de prueba.

## Instalación técnica

El iniciador local habilita el worker de Node. Las herramientas portables están en .tools/pgsql17/bin, obtenidas de los binarios oficiales publicados por EDB, con checksum comprobado y licencias incluidas. No se cambió el motor PostgreSQL local. Si se copia el programa a otro Windows sin estas herramientas, scripts/prepare-backup-tools.ps1 permite prepararlas desde la fuente oficial.

En otro servidor se necesitan un proceso Node persistente, BACKUP_WORKER_ENABLED=1, almacenamiento persistente y pg_dump/pg_restore compatibles. PG_DUMP_PATH, PG_RESTORE_PATH y BACKUP_DIR permiten configurar rutas. BACKUP_DATA_DIR es para aislar archivos en pruebas; en el negocio debe corresponder al almacenamiento real de media/imports. Un alojamiento que suspende procesos o ejecuta funciones breves no garantiza esta programación; necesita un worker externo o una tarea del proveedor.

El Dockerfile prepara herramientas PostgreSQL 17 y compose.yaml incorpora volúmenes de backups e imports además de fotos. Estos cambios de contenedor aún no se han ejecutado en Docker en esta entrega; no equivalen a un despliegue en nube probado.
