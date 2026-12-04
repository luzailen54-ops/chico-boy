# Anulaciones y correcciones de facturas

Disponible para comprobantes internos. La factura original, sus pagos, precios, costos y asientos se conservan. Una anulación no elimina registros históricos.

## Permisos y acceso

Administradores, superadministradores y supervisores pueden anular y corregir facturas. Es exclusivo de esos perfiles: no se concede como permiso adicional a cajeros ni a otros perfiles. Para habilitarlo, asigna el perfil Supervisor o Administrador en Usuarios y perfiles. El supervisor solo opera en sus almacenes autorizados; debe tener su propia caja abierta en la misma sucursal de la factura. Guardar el perfil cierra las sesiones anteriores. Los permisos adicionales antiguos de anulación en otros perfiles se retiran al actualizar.

En el menú Facturas puedes buscar por número, cliente, código o producto, elegir fechas y filtrar vigentes o anuladas/corregidas. Los usuarios normales ven sus propias facturas; los que tienen lectura de ventas o anulación pueden consultar las de sus ubicaciones autorizadas. También puedes entrar desde el comprobante o las ventas recientes del POS.

## Anular una factura completa

1. Abre tu propia caja en la misma sucursal de la factura; puede ser otra caja y no necesita ser la sesión original.
2. En Facturas, abre el comprobante y pulsa Anular.
3. Escribe el motivo y elige si toda la mercancía vuelve apta para venta.
4. Revisa la devolución de cada pago original. En tarjeta o transferencia indica referencia del reverso. La devolución en efectivo utiliza el importe neto aplicado; la devuelta que ya recibió el cliente no se devuelve otra vez.
5. Confirma motivo, mercancía y medios; pulsa Anular factura y registrar devolución.

Si reintegras, las unidades vuelven al almacén original y se mezclan al costo original con la existencia actual. No se sustituye el costo de toda la existencia por el antiguo. La diferencia de redondeo se registra por separado para mantener la conciliación.

Si no recibes mercancía vendible, no aumenta la existencia: el costo original se reclasifica como pérdida por mercancía no recuperada. La selección de reintegro se aplica a toda la factura. Esta entrega no incluye devoluciones parciales por línea.

El sistema registra la devolución, sus referencias y su efecto contable; no ejecuta transferencias ni reversos de tarjeta. El operador comprueba esas operaciones. Una anulación requiere efectivo suficiente en la caja utilizada para pagar su parte en efectivo.

## Corregir

1. En Facturas o en el comprobante pulsa Corregir.
2. El POS carga productos y cantidades anteriores. Revisa cliente, tarifas, descuentos y cantidades con las reglas actuales.
3. Explica el motivo y registra referencias del reverso o compensación de los pagos anteriores.
4. Registra los importes completos y medios de pago de la nueva factura. Si reutilizas el pago, conserva medio/banco para compensarlo. Si cambias de medio, verifica la devolución por el medio original y el nuevo cobro.
5. Confirma y cobra la nueva factura.

La operación es atómica: anulación, reintegro, nueva venta, devoluciones, asientos y auditoría se registran juntos. Si faltan existencias, hay un precio bajo el mínimo, falta permiso o falla cualquier validación, la factura original sigue vigente sin una anulación parcial.

Se muestran total anterior, total nuevo y diferencia económica. El cuadre descuenta el reverso anterior y suma los medios de la nueva factura. Por ejemplo, anterior efectivo 150 y nueva efectivo 200 producen movimiento neto de 50; no se registra una devolución adicional por fuera de la corrección. Los medios diferentes deben representar los cobros/reversos efectivamente realizados, no convertirse arbitrariamente en efectivo.

La factura original se marca Corregida y enlaza a la nueva; la nueva enlaza a la original. El precio mínimo, descuentos aprobados, condición mayorista y permisos de precio manual siguen vigentes. La mercancía se revierte en el almacén original; la nueva venta descuenta la ubicación de la caja elegida.

## Caja, informes y trazabilidad

Un cierre anterior conserva su esperado, contado y diferencia. La devolución se registra en la sesión actualmente abierta del operador. El esperado actual es fondo inicial + efectivo neto cobrado − devoluciones de efectivo. La operación se serializa con el cierre de caja para evitar devoluciones en una caja ya cerrada.

Ventas por período muestra facturas positivas y anulaciones negativas según su propia fecha de registro, con estado actual de la factura. No cambia retroactivamente los importes de un período anterior. Cobros y devoluciones por medio/banco incluye las partes mixtas, referencias y netos. El nuevo reporte Anulaciones y correcciones muestra motivo, operador, mercancía, original y reemplazo. Los CSV conservan importes negativos numéricos.

En los filtros de caja, el cobro corresponde a su caja original y la devolución a la caja donde se registra. El dashboard descuenta las devoluciones del día. Los permisos y ubicaciones autorizadas se respetan en búsquedas y reportes.

Una factura solo puede anularse una vez y tener un reemplazo directo. Los reintentos de la misma operación no duplican devoluciones, unidades ni asientos. Las correcciones posteriores pueden formar una cadena de comprobantes vinculados. Los documentos de anulación, sus líneas y devoluciones son inmutables.
