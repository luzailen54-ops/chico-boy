# Búsqueda, descuentos en RD$ y pago mixto

## Productos y listas

La administración de productos muestra páginas de 20 registros, con búsqueda por código, descripción, marca o categoría. Crear y editar está en un panel desplegable. Las marcas y categorías tienen búsqueda propia y páginas; los selectores permiten buscar opciones fuera de la página actual.

Se agregó búsqueda y paginación a clientes, usuarios, inventario, pedidos, entradas, autorizaciones, bancos, diario contable e historiales de importación. Las tablas de reportes y la revisión de inventario muestran 20 filas por página con sus filtros. Los totales de reportes siguen correspondiendo al período completo dentro de los filtros originales, y la búsqueda visual del resultado no cambia el CSV.

En el POS y entradas, buscar consulta todo el catálogo en el servidor y devuelve 20 productos por página. Cambiar de página no vacía el ticket. Escanear un código consulta la coincidencia exacta aunque el producto no esté en la página visible. Los clientes del POS y los bancos de transferencia también se buscan por páginas.

## Descuentos en porcentaje o monto

Cada producto puede tener un máximo general y mayorista en porcentaje, en RD$ por unidad o en ambos. Puedes configurarlos en Productos, durante una entrada o en columnas opcionales de la importación de inventario.

En el POS elige Porcentaje o Monto RD$ por unidad para la línea. Ejemplo: RD$50 de descuento en tres unidades descuenta RD$150 del subtotal. No se acumulan las dos modalidades en una misma línea. Si hay topes positivos de ambos tipos, prevalece el menor; cambiar la modalidad no elude el límite. Si solo se configuró un tope, puedes expresar el descuento en la otra modalidad siempre que su valor no lo supere. Sin topes positivos, el descuento requiere permiso de descuento manual o aprobación. Con ese permiso también se pueden superar los topes del producto, siempre respetando el mínimo al costo. Consulta descuentos-manuales.md.

El ticket conserva el tipo de descuento, el monto por unidad o porcentaje y el descuento total. Las reglas de cliente mayorista, permisos de precio manual y autorización de supervisor se mantienen. Cambiar el descuento invalida una autorización anterior.

## Bancos

En Bancos, un administrador agrega nombres de bancos y puede renombrarlos o desactivarlos. No se borran bancos con historial. Los comprobantes guardan el nombre que tenía el banco al cobrar; cambiarlo después no altera las ventas anteriores.

## Pago mixto

1. En el ticket selecciona Pago mixto.
2. Ingresa las partes de efectivo, transferencia o tarjeta.
3. Selecciona el banco de cada transferencia y, si quieres, su referencia.
4. Usa Agregar otro pago / banco para repartir entre varios bancos. Puedes utilizar hasta diez partes y una sola línea de efectivo.
5. Revisa recibido, pendiente y cambio antes de cobrar. Confirma que recibiste cada transferencia.

El efectivo es el dinero recibido: el sistema aplica lo necesario al saldo y calcula el cambio. Las transferencias y tarjetas se aplican por su importe exacto y no generan cambio en efectivo. Sin efectivo, los pagos deben sumar exactamente el total. Si los medios electrónicos superan el total o falta dinero, no se puede cobrar.

Ejemplo verificado: subtotal RD$600, descuento RD$150, total RD$450. Efectivo recibido RD$120 + transferencia RD$200 al banco A + RD$150 al banco B = RD$470 recibidos. Se devuelven RD$20 y quedan RD$100 netos en la caja.

El ticket muestra cada parte, banco y referencia. El arqueo incluye solo el efectivo neto. En Reportes → Cobros por forma de pago y banco puedes consultar y exportar el desglose por período, caja y ubicación. Las ventas mixtas se identifican también en Ventas por período.

## Actualización

Cierra la ventana donde se ejecuta Chico Boy y vuelve a abrir INICIAR-CHICO-BOY.cmd. Se amplía la base sin borrar productos, ventas ni cobros históricos. Después agrega tus bancos reales y configura los montos de descuento que correspondan.

Actualización 25/11/2026: el POS ahora utiliza Precio final RD$ por unidad para usuarios con permiso. Los usuarios generales solo seleccionan tarifas. La descripción anterior de ingreso directo de porcentajes/montos y autorización de descuentos corresponde al comportamiento histórico. Consulta descuentos-manuales.md para las reglas vigentes.
