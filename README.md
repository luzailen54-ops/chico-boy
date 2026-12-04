# Chico Boy Barber Supply

POS local con productos, inventario, ventas de contado, caja, descuentos aprobados por producto, precios mayoristas, perfiles, autorizaciones, reportes y diario contable interno inicial. Construido con Next.js, TypeScript, Tailwind, PostgreSQL, Prisma y Better Auth.

## Para abrirla ahora

**Haz doble clic en `INICIAR-CHICO-BOY.cmd`**. El iniciador prepara PostgreSQL local, aplica el esquema, crea el primer acceso, construye la aplicación cuando es necesario y abre el navegador.

La primera vez puede tardar unos minutos. Mantén la ventana abierta mientras uses la aplicación. Para cerrarla, presiona Ctrl+C. Para abrirla después, usa el mismo archivo.

- Administración: `http://localhost:3000/login`
- Catálogo: `http://localhost:3000/catalogo`
- Correo y contraseña iniciales: **`ACCESO-LOCAL.txt`**, en esta carpeta.
- Instrucciones breves: **`LEEME-PRIMERO.txt`**.

El iniciador requiere Node.js 24. Si faltan dependencias, las instala automáticamente; ese primer paso necesita internet. En esta entrega ya están instaladas en el equipo de trabajo. No necesitas iniciar Docker ni configurar una base de datos para usar el modo local.

## Recorrido recomendado del POS

1. En **Empresa y cajas**, registra tu empresa. Ya existe una sucursal y una caja; puedes agregar otras.
2. Crea marcas, categorías y productos o impórtalos en **Importar / exportar**.
3. En **Entradas de mercancía**, registra proveedor, referencia, cantidades y costos. Si había existencias sin costo, define primero su costo inicial real.
4. En **Caja / POS**, abre caja con su fondo inicial, registra ventas y cobros e imprime comprobantes internos.
5. Cuenta el efectivo y cierra caja para conservar el arqueo.
6. Consulta **Reportes** y **Contabilidad interna**.

Guía con instrucciones y límites: [docs/pos.md](docs/pos.md). Las pruebas no cargaron ventas ni mercancía ficticia en los datos del negocio.

## Funciones disponibles

- **Mi cuenta** permite cambiar la contraseña propia, incluido el Superadministrador; se admiten claves desde seis caracteres. Restablecimiento de otros usuarios desde Usuarios y perfiles y recuperación local con código privado de un uso. [Guía](docs/contrasenas-y-recuperacion-local.md).
- **Cotizaciones y apartados**: cotizaciones imprimibles convertibles a venta o apartado; anticipos, cuotas, recibos y reservas hasta saldar, con entrega y factura sin repetir el cobro. [Guía de uso](docs/cotizaciones-y-apartados.md).
- Apertura y cierre de caja por cajero; fondo, efectivo esperado, contado y diferencia.
- Ventas de contado en DOP con efectivo, tarjeta, transferencias de varios bancos o pago mixto; descuentos por producto y cambio.
- Búsqueda por nombre o código del producto; lector que introduce el código del producto y pulsa Enter.
- Salida transaccional de inventario, rechazo por falta de existencias y protección ante reenvíos de una venta.
- Comprobante interno imprimible, identificado sin valor fiscal.
- Entradas de mercancía por proveedor/referencia con cantidades, costo y promedio ponderado por ubicación.
- Asientos balanceados automáticos para ventas, costos, entradas pendientes de pago y valoración inicial.
- Configuración de sucursales, almacenes y cajas dentro de una empresa por base de datos.
- Reportes con CSV y encabezados ordenables: ventas, entradas, valoración, productos, conteo, existencias negativas, arqueos, pagos y anulaciones.
- Sesiones protegidas, roles y permisos por ubicación.
- Marcas, categorías, productos, fotografías y precios promocionales.
- Importación Excel/CSV de catálogo con mapeo, vista previa y actualizaciones por código del producto; [guía](docs/importaciones.md).
- Migración de inventario inicial con detección automática de separador y columnas, creación opcional de productos faltantes, opciones de sumar/reemplazar/conservar existencias, descripción, precio, costo y almacén, con aplicación atómica y asiento inicial; [guía de migración](docs/migrar-inventario.md).
- Catálogo público, carrito, pedidos y WhatsApp conservados. Los pedidos del catálogo no son ventas y no descuentan existencias.

## Preparación inicial en DigitalOcean / Docker

El contenedor incluye las migraciones y las herramientas de administración, sin depender del iniciador Windows. Con PostgreSQL conectado y `BETTER_AUTH_URL` apuntando al dominio HTTPS real, abre Console del servicio web y ejecuta:

```sh
npm run cloud:status
npm run cloud:setup
```

`cloud:status` solo consulta conexión, tablas de usuarios, historial, migraciones pendientes y cantidad de administradores. No muestra credenciales. `cloud:setup` aplica migraciones Prisma, prepara roles y, si todavía no existe un Superadministrador, pide nombre, correo, contraseña y confirmación. La contraseña está oculta y admite 6 a 128 caracteres. Se prepara sucursal, almacén y caja principal, habilitando los módulos del POS; no se crean productos ni ventas ficticias. Si ya existe un Superadministrador, conserva su contraseña y configuración y no pide otra.

En siguientes actualizaciones: respaldo verificado, despliegue de la versión probada, `npm run cloud:migrate` durante la ventana de mantenimiento y verificación de acceso/POS. El arranque web no aplica migraciones ni crea cuentas automáticamente. Las herramientas rechazan historial local, tablas de usuarios sin historial Prisma, migraciones incompletas o archivos de migración modificados: una base importada de Windows requiere conciliación controlada; estos comandos no sustituyen esa migración. No se ofrece borrado ni reset de base.

PostgreSQL y archivos de medios/importaciones/respaldos deben usar almacenamiento persistente. La imagen Docker no proporciona por sí sola persistencia de archivos en App Platform. La recuperación Windows no funciona dentro del contenedor; el procedimiento de recuperación del servidor debe prepararse aparte. Las variables de secretos se administran en DigitalOcean, nunca en Git.

## Datos y respaldos locales

La carpeta **`.local`** contiene PostgreSQL, fotografías y configuración privada. **No la borres ni publiques su contenido.** El archivo `ACCESO-LOCAL.txt` también es privado.

Ahora puedes crear, programar, verificar y descargar copias desde **Respaldos**. La programación se activa por el administrador y necesita el servidor encendido. Ver [guía de respaldos](docs/respaldos.md). Como copia adicional de instalación local, detén la aplicación y copia toda la carpeta `chico-boy` a una ubicación segura. Para trasladar datos a producción se debe realizar una migración controlada; el registro `_local_migrations` del iniciador no reemplaza la tabla de migraciones de Prisma.

El modo local escucha únicamente en el equipo. No está publicado en internet. `LOCAL_DEVELOPMENT=1` permite cookies sobre HTTP solo para este modo; no debe habilitarse en producción.

## Pendiente

NCF/e-CF e impuestos fiscales; devoluciones parciales; movimientos de efectivo fuera de ventas; crédito, pagos a proveedores, gastos y conciliaciones; transferencias entre almacenes; publicación segura y protección de respaldos fuera del equipo. Las anulaciones/correcciones completas, pagos mixtos y administración de usuarios ya están disponibles. Ver [preparación del piloto](docs/preparacion-piloto-pos.md).


Logo y perfiles de impresión: [guía](docs/logo-impresion-y-movil.md). Configura el logo principal, versión opcional para papel, POS80-01 V7, genéricas 80/58 mm y carta en Empresa y cajas. Pendiente prueba física de impresora y aceptación en teléfono real.

Reportes nuevos dentro de Reportes: **Productos vendidos y reposición** y **Movimiento de productos**, con filtros, búsqueda, orden y CSV. Ver [guía](docs/productos-vendidos-y-movimiento.md). Respaldos manuales/automáticos con retención, integridad e historial; restauración de prueba realizada en base aislada.
