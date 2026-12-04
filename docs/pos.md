# POS local: recorrido de uso

## Abrir

Cierra la ventana de la aplicación con Ctrl+C si está abierta. Haz doble clic en `INICIAR-CHICO-BOY.cmd`. El iniciador aplica la nueva migración sin borrar productos, fotos, pedidos ni existencias. Usa el acceso de `ACCESO-LOCAL.txt`.

Antes de operar con datos importantes, detén la aplicación y respalda toda su carpeta. Las pruebas automáticas de esta entrega utilizan otra base de datos; no cargan ventas de prueba en tu negocio.

## Preparar la operación

1. En **Empresa y cajas**, registra el nombre, dirección y RNC si lo tienes. Ya existe una sucursal y una caja principal. Puedes agregar sucursales con su almacén y cajas asociadas a cada ubicación.
2. En **Productos, marcas y categorías**, crea o importa productos con Código del producto y precios. El POS utiliza productos activos; no exige que estén publicados en el catálogo.
3. Si migras de otro sistema, importa las existencias desde **Inventario → Importar inventario de otro sistema**; consulta [la guía](migrar-inventario.md). Para compras nuevas, en **Entradas de mercancía**, selecciona ubicación, proveedor y referencia; agrega los productos, cantidades y costo unitario. Confirma una sola vez. Cada referencia de proveedor debe ser única por ubicación.
4. Si ya tenías mercancía registrada, aparecerá **Existencias anteriores sin costo**. Define su costo real antes de venderla o recibir más. No cambia la cantidad; registra una valoración inicial. La asignación inicial solo se permite una vez.

## Vender y cerrar

1. En **Caja / POS**, selecciona caja y escribe el fondo inicial en efectivo. Solo puede existir una sesión abierta por caja y por cajero.
2. Busca productos por nombre o código del producto, filtra por categoría y selecciónalos desde las tarjetas. Un lector que escribe el código del producto y pulsa Enter puede agregarlo directamente. El ticket aparece al lado; cambia cantidades con +/− o escribiendo el número.
3. Indica cantidades, cliente opcional y descuento total. Selecciona efectivo, tarjeta o transferencia con los botones del panel de cobro. En efectivo, escribe el dinero recibido o pulsa Monto exacto. Verás el pendiente o cambio antes de confirmar.
4. Confirma: se guardan la venta, cobro, costo, salida de mercancía, comprobante y asiento interno en una transacción. Se rechaza una venta sin stock disponible, con costo desconocido o con efectivo insuficiente.
5. Imprime el comprobante desde su pantalla. Dice **SIN VALOR FISCAL**; no es un NCF ni e-CF. La impresión utiliza el diálogo del navegador; la compatibilidad y tamaño deben verificarse con tu impresora.
6. El historial de ventas y el cierre de caja están en secciones desplegables debajo de la caja. Para una venta nueva, usa **Volver a caja**. La referencia de cada operación evita duplicarla si se reenvía la confirmación. Si falla la conexión, conserva la dirección de la pantalla y reintenta la misma referencia; consulta también las últimas ventas antes de iniciar otra.
7. Al terminar, cuenta el efectivo, incluido el fondo inicial, y cierra caja. El arqueo conserva efectivo esperado, contado y diferencia. Tarjetas y transferencias no aumentan el efectivo físico.

En esta etapa no se registran retiros, depósitos adicionales ni gastos pagados desde la caja. No realices esas operaciones durante una sesión: alterarían el efectivo esperado. Cierra la sesión antes de retirar el dinero.

## Reportes

En **Reportes**, elige un reporte, fechas y filtros aplicables. Las fechas incluyen ambos días según la hora de República Dominicana. Puedes descargar el resultado en CSV para abrirlo en Excel.

- **Ventas por período:** subtotal, descuentos, ventas netas, costos y margen bruto; filtros por sucursal, caja, ubicación y forma de pago. El margen bruto no es utilidad neta.
- **Entradas:** proveedor, referencia, producto, cantidad y costo de las entradas nuevas del POS. Las entradas antiguas sin costo se conservan en el historial de Inventario; no se inventan compras retroactivas.
- **Valor del inventario:** existencias físicas actuales, costo promedio y valor total al costo; precio regular establecido y valor total a la venta. Las reservas se muestran aparte. Las existencias sin costo se identifican y no se suman como si su costo fuera cero.
- **Listado de productos:** Código del producto, nombre, marca, categoría, estado y precios. Es el catálogo maestro completo; no se filtra por existencias ni ubicación.
- **Hoja de conteo:** productos con saldo registrado por ubicación, columnas vacías para cantidades físicas y observaciones. No muestra la cantidad del sistema ni realiza ajustes automáticos. Los productos nunca recibidos están en el listado general.
- **Existencias negativas:** identifica saldos físicos menores que cero. El POS no permite generar negativos al vender.
- **Arqueos:** sesiones abiertas en el período, fondo, cierre y diferencias.

Los filtros de fecha aplican a ventas, entradas y apertura de caja. Inventario y productos muestran el estado actual, no una reconstrucción histórica. Los reportes muestran hasta 5.000 filas y avisan si hay más; en ese caso la descarga se rechaza y se deben reducir los filtros. Los totales de ventas y entradas incluyen todo el período; la valoración total corresponde a las filas mostradas.

## Costos y contabilidad interna

El costo promedio ponderado se calcula por producto y ubicación, con cuatro decimales. Las salidas conservan una copia del costo y precio aplicado. Los importes finales son centavos; los redondeos de valoración se registran aparte para conciliar el valor del inventario con el diario.

En **Contabilidad interna** puedes revisar asientos automáticos y movimientos por cuenta y período:

| Operación | Débito | Crédito |
|---|---|---|
| Venta | Cobros en efectivo o tarjeta/transferencia | Ventas netas |
| Costo de venta | Costo de ventas | Inventario |
| Entrada | Inventario, con diferencia de redondeo si aplica | Mercancía pendiente de pago |
| Costo inicial | Inventario | Saldo inicial de inventario |

Todas las entradas se registran pendientes de pago. No hay todavía aplicación de pagos a proveedores. Los cobros por tarjeta/transferencia se registran al confirmar manualmente su recepción; el sistema no procesa pagos ni comprueba el banco. El fondo de caja no se contabiliza como ingreso nuevo.

Este es el diario interno inicial: faltan gastos, pagos, conciliación bancaria, cuentas corrientes completas, personalización del plan de cuentas, cierre contable y estados financieros. Las ventas y entradas confirmadas son inmutables en la base de datos. Anulaciones, devoluciones y correcciones mediante reversión se implementarán como otro módulo; no confirmes documentos que necesiten esas operaciones para tu uso diario todavía.

## Alcance de varias tiendas y negocios

Cada negocio utiliza una instalación y base de datos independiente. Una instalación admite varias sucursales, ubicaciones y cajas, con stock separado y control de concurrencia cuando dos cajas venden la última unidad. Los cajeros requieren permiso de ventas y ubicación asignada. La gestión visual de usuarios y asignaciones sigue pendiente; el administrador inicial puede comprobar el circuito.

El iniciador local solo escucha en este equipo. Tener varias cajas configuradas no publica el servidor ni conecta otros equipos. El acceso simultáneo desde otras computadoras requiere un despliegue compartido con HTTPS, usuarios, respaldos y comprobaciones de red. No copies la base de datos entre cajas: deben trabajar contra un mismo servidor por negocio.

Cantidades enteras, moneda DOP y ventas de contado con una sola forma de pago por venta. No hay todavía ventas a crédito, pagos mixtos, impuestos desglosados, NCF, e-CF o integración DGII. El precio cobrado es el precio final interno configurado (promocional si existe), menos descuento. Una futura integración fiscal tendrá documentos, estados de envío y configuración propios; aún no está implementada ni certificada.

## Verificación técnica independiente

`npm test` ejecuta las pruebas unitarias. `scripts/verify-pos.mjs` verifica el circuito HTTP y transaccional mediante el iniciador con `LOCAL_CHECK=1`, `LOCAL_CHECK_SCRIPT` apuntando al script y un `LOCAL_DATA_DIR` distinto de `.local`. También deben seleccionarse puertos libres mediante `LOCAL_APP_PORT` y `LOCAL_DB_PORT`. Nunca se debe ejecutar contra la base del negocio: crea datos permanentes de prueba en esa base independiente para inspección.


## Apariencia y navegación

El panel y el acceso usan una paleta clara con acento verde petróleo. La navegación lateral agrupa Operación, Mercancía y Administración e indica la sección activa. En pantallas pequeñas se abre desde el botón de menú. El punto de venta separa búsqueda/productos y ticket/cobro; el total también aparece en la cabecera del ticket. El cambio es visual y de interacción; no modifica datos ni las reglas contables o fiscales.
