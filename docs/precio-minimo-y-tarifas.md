# Precio mínimo al costo y tarifas del POS

El mínimo inicial confirmado es 10 % sobre el costo promedio registrado en el almacén de la caja. Ejemplo: costo RD$100 → mínimo RD$110. Se calcula como costo × (1 + porcentaje / 100) y se redondea hacia arriba al centavo para respetar el mínimo cuando el costo tiene cuatro decimales.

El costo base es el registrado en las entradas y su promedio por almacén. Para incorporar transporte u otros gastos de adquisición al costo base deben estar incluidos en ese costo de entrada. El porcentaje se aplica después a ese valor; el sistema no distribuye automáticamente gastos adicionales de compra.

## Configuración

- Empresa y cajas: Mínimo sobre el costo para vender (%). Solo usuarios con settings.manage pueden cambiarlo. Se auditan valor anterior y nuevo. Debe ser positivo, de 0.01 a 1000 %.
- Productos: General 1, General 2 opcional y Mayorista opcional. La promoción sigue aplicándose a General 1 cuando exista.
- Producto: Mínimo sobre costo % opcional. Solo eleva el mínimo de la empresa; no puede reducirlo. Vacío hereda el de la empresa.
- Usuarios y perfiles: Cambiar precios manualmente en productos habilitados. También debe marcarse Permitir precio manual en el producto.

El usuario sin permiso directo solo utiliza tarifas preseleccionadas y sus descuentos aprobados. El usuario autorizado puede seleccionar Precio manual en productos habilitados. La autorización de un supervisor ya no concede precio manual a un usuario sin permiso. Las excepciones de cliente mayorista continúan disponibles con autorización.

## Protección

Se compara el precio final de cada línea, después de descuentos en porcentaje o montos, con el mínimo por unidad multiplicado por la cantidad. La regla incluye promociones, General 1, General 2, Mayorista y Manual. No se permite compensar un artículo bajo mínimo con la ganancia de otro.

El POS muestra el mínimo y una alerta en rojo si no se cumple; bloquea Cobrar. Si no hay costo conocido también bloquea. El servidor recalcula con los costos y reglas actuales, independientemente de lo enviado por el navegador. Ningún rol o autorización omite esta comprobación. El permiso mayorista no cambia el mínimo.

Un cambio del mínimo de empresa invalida una aprobación anterior porque forma parte de su firma; los cambios del producto también invalidan aprobaciones. Un cambio de costo tras aprobar se vuelve a validar al cobrar aunque el ticket siga firmado. Toda venta nueva guarda costo, porcentaje mínimo efectivo y precio mínimo aplicado en la línea; la base de datos exige y comprueba esa protección. Las facturas históricas se conservan con sus valores originales.

Si una tarifa guardada no alcanza el mínimo, no se altera automáticamente: se debe escoger otra tarifa válida o actualizar los precios. Un precio manual no admite un descuento adicional. El costo real cero sigue permitido, con total de venta positivo.

## Importaciones

La plantilla completa de inventario incluye Precio general 2 y Mínimo sobre costo %, ambos opcionales. Vacíos conservan valores existentes. Las mismas reglas pueden configurarse en entradas y edición de productos. La plantilla de inventario tiene 22 campos y la de catálogo 14; las descargas Excel mantienen la leyenda amarilla. El mínimo sobre costo no se interpreta como un descuento.

## Uso rápido

1. Reabre el sistema para aplicar la actualización.
2. Revisa el mínimo de empresa y los precios del producto.
3. Habilita precio manual solo en los productos y usuarios que corresponda.
4. En el POS elige la tarifa; si hay alerta, corrige precio o descuento antes de cobrar.
