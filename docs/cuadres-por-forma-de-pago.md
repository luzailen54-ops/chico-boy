# Ventas y cobros por forma de pago

El dashboard muestra las ventas del día de República Dominicana por efectivo, tarjeta, transferencia y pago mixto. En Reportes > Ventas por período, las tarjetas permiten filtrar el detalle y su CSV, conservando fechas, sucursal, caja y ubicación. Ver todas las ventas elimina solamente el filtro de pago.

Las tarjetas muestran todas las categorías del período seleccionado para facilitar la comparación. Los indicadores de venta neta, costo y margen, la tabla y los cobros netos corresponden al filtro activo. Los resúmenes se agregan en la base de datos, independientemente del límite de 5.000 filas de la tabla.

Los cobros netos distribuyen los pagos mixtos entre sus medios reales. Una venta de RD$450 con efectivo recibido RD$120 y transferencias RD$350 devuelve RD$20: cuenta como una venta mixta de RD$450 y aporta RD$100 al efectivo y RD$350 a transferencias. No se suma nuevamente su total como cobro mixto. Una venta con varias transferencias también es mixta y no aporta efectivo.

El efectivo neto es dinero de ventas, sin fondo inicial. Usa Ver arqueos de caja para consultar fondo, esperado, contado y diferencia. Ver cobros y bancos permite revisar importes aplicados y referencias por banco, incluidos los de ventas mixtas.

Los permisos y ubicaciones autorizadas se aplican a los resúmenes. Un cajero sin reportes ve únicamente sus ventas autorizadas del día. Los comprobantes siguen siendo internos, sin valor fiscal.
