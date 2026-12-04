# Productos vendidos, reposición y movimiento

Antes de añadir estos reportes se comprobó que el módulo existente solo cubría ventas por factura, entradas, valoración, productos, conteo, arqueos, pagos y anulaciones. Se ampliaron **Reportes** y la misma descarga CSV; no se creó otro módulo de ventas.

## Productos vendidos y reposición

Selecciona fechas Desde/Hasta y el reporte **Productos vendidos y reposición**. Puedes filtrar sucursal, almacén, caja y forma de pago. Incluye código, descripción, marca/categoría, unidades vendidas, anuladas, reintegradas, unidades netas, existencia actual y venta neta.

**Unidades para reponer lo vendido = máximo de cero y (unidades vendidas − unidades reintegradas por anulaciones del período).** Ejemplo: se vendieron 10 unidades y regresaron 2 al inventario: reponer lo vendido equivale a 8. Si una anulación devuelve el dinero pero la mercancía no regresa, esa unidad sigue fuera del almacén y no se resta de la reposición física.

Esta cantidad permite preparar una lista de reposición equivalente a lo que salió por ventas, sin volver a contar todo para saber cuánto se vendió. No descuenta automáticamente la existencia actual ni establece un stock objetivo. No incluye bajas, compras o futuras transferencias. No sustituye los conteos físicos periódicos ni identifica pérdidas no registradas.

## Movimiento de productos

Selecciona **Movimiento de productos**. El orden inicial va de mayor a menor número de unidades netas vendidas; puedes cambiarlo pulsando los encabezados, buscar en el resultado y descargar CSV.

Elige el límite de bajo movimiento para ese período (inicial: 5 unidades):

- **Mayor movimiento:** más unidades netas que el límite.
- **Bajo movimiento:** de 1 hasta el límite.
- **Sin ventas:** sin ventas ni anulaciones en esas fechas. Incluye productos sin actividad para que no queden ocultos del análisis.
- **Sin venta neta:** ventas totalmente anuladas o devoluciones de operaciones anteriores que dejan saldo neto cero/negativo.

Las columnas incluyen facturas con venta, última venta del período, existencia actual y venta neta. Una existencia cero puede explicar ausencia de ventas: el reporte no distingue por sí solo falta de demanda de falta de mercancía. El límite es una clasificación comercial ajustable, no una rotación contable ni una predicción.

## Fechas, anulaciones y alcance

Se usan días completos de República Dominicana. Las ventas suman en su emisión y las anulaciones restan en su propia fecha. Una venta de ayer anulada hoy permanece en el reporte de ayer y aparece como devolución hoy. Las correcciones restan el original y suman el reemplazo. Para este análisis las devoluciones se atribuyen a la ubicación/caja de la venta original, aunque se tramiten en otra caja autorizada.

Los nombres y existencias son actuales, no históricos; no se incluyen productos creados después del período. La existencia suma los almacenes autorizados/seleccionados; filtrar una caja limita esa referencia a su almacén, no al stock de una caja individual. Los filtros de forma de pago afectan las ventas, sin reconstruir stock histórico.

Los movimientos se agregan sobre todas las ventas que cumplen el filtro **antes** de limitar productos. Si hay más de 5000 productos de resultado, se avisa y se rechaza una descarga parcial. La búsqueda visual y paginación operan sobre el resultado cargado. No se modifican inventario, precios ni facturas al consultar o descargar.
