# Exportaciones con leyenda amarilla

Las descargas de Inventario, plantilla de inventario, plantilla de productos y catálogo se ofrecen en Excel (.xlsx) con dos hojas:

- Datos: encabezados originales en la primera fila y datos a partir de la segunda, sin instrucciones intercaladas ni productos de ejemplo que puedan importarse por accidente. La plantilla vacía contiene solo encabezados.
- Leyenda: explicación de cada campo, si es obligatorio u opcional y cómo se interpreta. Fondo amarillo y ejemplo de las cantidades del inventario. Los encabezados de Datos también incluyen notas de ayuda.

Completa solo Datos. Al cargar estos Excel, el importador omite automáticamente la hoja Leyenda identificada por el nombre y marcador de Chico Boy. No omite hojas ajenas que solo compartan el nombre. Se mantienen las validaciones y límites de tamaño, filas, columnas y fórmulas de los archivos importados.

Existencia es la cantidad registrada en una ubicación después de entradas y salidas. No confirma que alguien haya hecho un conteo manual. Una venta o una baja descuenta unidades; una entrada las suma. Ejemplo: existencia 10 − venta 2 − baja 1 = existencia 7. Se muestra un único saldo.

Las exportaciones de inventario son una fotografía de los saldos al exportar. Para cargar existencias usa la plantilla de inventario, el almacén destino y el modo sumar, reemplazar o conservar.

Los enlaces de la interfaz utilizan format=xlsx. El endpoint conserva el formato CSV anterior por compatibilidad si no se indica formato; ese formato no admite color, hojas ni notas, y permanece sin filas informativas para no romper integraciones. Permisos, ámbito por ubicación y límite de exportación de 10.000 filas se conservan.
