# Cotizaciones y apartados

En **Cotizaciones y apartados**, o desde el enlace del POS, puedes crear cotizaciones y documentos de apartado. Se reutilizan productos, clientes, precios, reservas, caja, comprobantes e historial contable existentes.

## Cotización

1. Pulsa **+ Cotización**, elige almacén y cliente registrado, o escribe nombre/teléfono si todavía no tiene registro.
2. Busca productos con paginación, indica cantidades y elige General 1, General 2 o Mayorista. El ajuste de precio final requiere el permiso habitual; mayorista conserva su control de cliente/usuario. Se valida el mínimo al costo.
3. Define la vigencia y observaciones, guarda e imprime. El documento contiene productos, precios netos, total, cliente y fecha. Utiliza el logo y los formatos de impresión de la empresa.

La cotización no cobra, no genera una venta y no reserva mercancía. Puede cotizar productos sin existencia si tienen costo registrado; al facturar se comprueba disponibilidad. Sus valores quedan registrados y no se alteran al cambiar el catálogo. Para modificar una propuesta se crea otra y se cancela la anterior por un usuario autorizado.

Desde la cotización vigente puedes **Cobrar y emitir factura** o **Convertir en apartado**. Cada cotización se convierte una sola vez. Se conservan sus precios y se revalida el mínimo al costo, el cliente y las existencias. Si venció, crea una nueva propuesta revisada. Un cajero puede aceptar el precio de una cotización previamente autorizada sin recibir por ello permiso para editar precios.

## Apartado con anticipo

Requiere un **cliente registrado con teléfono**, almacén autorizado y **caja propia abierta en ese almacén**. El anticipo debe ser positivo y no superar el total. Puedes registrar efectivo (con cambio), tarjeta o transferencia con banco. Cada abono usa un medio; varios abonos permiten diferentes bancos o medios.

Elige el compromiso:

- **Pagar el saldo en una fecha**: se registra una fecha límite y el saldo restante.
- **Cuotas de importe fijo**: indica cuota, fecha inicial y frecuencia en días. La última cuota se ajusta al saldo, sin intereses. Máximo 60 cuotas. Por ejemplo, saldo RD$780, cuotas RD$300: RD$300, RD$300 y RD$180.

Al guardar se reserva la mercancía y se registra el anticipo en una sola transacción. Todavía no es una venta ni una salida física. Las unidades siguen en Existencia pero no quedan libres para otro cliente. El inventario muestra el detalle de unidades apartadas cuando las hay; el POS y las bajas respetan la reserva. Las cotizaciones y solicitudes del catálogo no crean reservas.

No hay intereses, pérdida automática del anticipo ni liberación automática de mercancía al vencer. Un apartado vencido permanece abierto para revisión, cobro o cancelación por un usuario autorizado.

## Abonos y recibos

Abre el apartado, pulsa **Registrar abono** e indica importe y medio de pago desde una caja propia abierta de la misma sucursal. El sistema impide superar el saldo. Los pagos se aplican al plan desde la cuota más antigua, incluyendo pagos parciales de una cuota.

Cada abono tiene recibo propio imprimible con número, fecha, importe, medio/banco, referencia, efectivo recibido/cambio y saldo después de ese pago. El recibo conserva su saldo histórico; el documento principal muestra el saldo actual. El historial no permite editar o borrar cobros publicados.

El documento completo identifica productos apartados, total acordado, anticipo, pagado, saldo, fechas y plan; tiene espacio para firma del cliente. Es un documento interno sin valor fiscal, no una emisión NCF/e-CF.

## Entrega al saldar

Cuando el saldo llega a cero aparece **Entregar apartado saldado**. Se necesita una caja abierta del almacén del apartado. Confirmar registra la salida, consume la reserva y emite la factura en una única transacción. **No vuelve a cobrar** los anticipos.

Se comprueba de nuevo el mínimo al costo. Si un cambio de costo impide facturar al precio acordado, la operación se rechaza sin perder anticipos ni liberar reservas. Un Administrador o Supervisor debe revisar y, si corresponde, cancelar con devolución completa y registrar un nuevo acuerdo. El sistema no aumenta el precio unilateralmente ni omite el mínimo.

## Caja, reportes y contabilidad

Los anticipos entran en caja cuando se reciben. El cambio reduce el efectivo aplicado; tarjetas/transferencias no suman efectivo. Los cierres anteriores permanecen intactos.

Los cobros por período incluyen anticipos y devoluciones de apartados, identificados como **A-número**. Al entregar, aplicar esos anticipos a la factura no genera un nuevo cobro. El valor de la venta y las unidades vendidas se reconocen al emitir la factura de entrega, no al recibir el primer abono. Por eso cobros del período y ventas del período pueden ser diferentes.

En la contabilidad interna se utiliza la cuenta **2301 · Anticipos de clientes por apartados**. Cada cobro aumenta ese saldo; la entrega lo aplica contra la venta y registra costo/inventario. No se duplican los ingresos de caja.

## Cancelación y devolución

Solo Administradores y Supervisores pueden cancelar. Antes de la entrega se devuelve íntegramente lo abonado por sus medios originales y se libera la reserva. Se exige motivo, confirmación, caja propia de la misma sucursal y referencias para los reversos de tarjeta/transferencia. Debe existir efectivo suficiente. Los movimientos bancarios se hacen por fuera: el programa registra su confirmación, no opera el banco.

Si el apartado ya se entregó, se utiliza la anulación/corrección de su factura. El apartado cerrado no permite otra devolución de los mismos anticipos. La factura y el apartado quedan vinculados para consulta. No se elimina el historial.
