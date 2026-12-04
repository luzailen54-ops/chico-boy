# Cargar inventario desde otro sistema

Carga un Excel .xlsx o CSV desde Inventario → Importar inventario. La plantilla es opcional. El sistema detecta coma, punto y coma o tabulación, la directiva sep= de Excel y encabezados alternativos como Referencia, Artículo, Unidades, Costo promedio y PVP. Puedes revisar o cambiar las columnas detectadas.

## Decisiones antes de confirmar

Selecciona el almacén y qué hacer cuando un código ya existe:

| Opción | Existencia actual 20, archivo 7 | Costo |
|---|---:|---|
| Sumar | 27 | Promedio ponderado del saldo anterior y la carga |
| Reemplazar | 7 | Costo unitario del archivo |
| Conservar | 20 | Mantiene el costo anterior |

La decisión se aplica a los productos existentes de esa carga. La vista previa muestra existencia actual, cantidad original del archivo y existencia final. Reemplazar con cero vacía la existencia, siempre que no haya unidades reservadas. Conservar solo preserva existencias y costo; la descripción y precio relacionados sí se actualizan.

Los códigos no encontrados se muestran como advertencia: pueden ser productos nuevos o artículos con otro código. Activa **Cargar también los productos no encontrados** para crearlos, o desmarca para omitirlos. Se informa cuántos existen, cuántos no se encontraron, cuántos se crearán y cuántos se omitirán. No se relacionan productos automáticamente por similitud de nombre.

Para crear un producto se necesita código y descripción. Si falta el precio, se inicia en cero con advertencia. Se asignan Sin marca / Sin clasificar (importados), quedan activos en el POS y ocultos del catálogo público. Crear productos o modificar descripción/precio exige permiso de catálogo. Un código existente nunca crea otro producto.

Puedes elegir **Iniciar existencias negativas en cero**. La vista previa conserva el negativo original, muestra cero como cantidad del archivo normalizada y mantiene la advertencia. Comprueba las cantidades con un conteo físico.

## Formatos

| Código del producto | Descripción del producto | Cantidad | Costo unitario | Precio de venta |
|---|---|---:|---:|---:|
| CODIGO-DEL-PRODUCTO | Máquina de corte inalámbrica | 7.0 | 431.030 | 750.0 |

- Cantidades como 7.0 o 7,00 son enteros válidos y no bloquean la carga. No se redondean cantidades fraccionadas.
- Costos con hasta cuatro decimales significativos; precios con dos. Ceros decimales adicionales se aceptan sin cambiar el valor.
- Se reconocen DOP/RD$ e importes inequívocos como 1,250.50, 1.250,50 o 1 250,50. Una cantidad como 1,000 o 1.000 es ambigua: escribe 1000 para mil o 1.0 para una unidad.
- En productos existentes, descripción o precio vacíos conservan el dato actual. La descripción comercial tiene entre 2 y 160 caracteres.
- Máximo 5 MB, 1.000 filas, 40 columnas por hoja y 10 hojas. CSV UTF-8. Convierte fórmulas a valores y archivos .xls a .xlsx. Conserva códigos como texto para no perder ceros iniciales.

## Advertencias y errores

Las advertencias ámbar **no bloquean Confirmar carga de inventario**: producto existente, código no encontrado, costo/precio cero, precio menor al costo, cambios de precio del 50 % o más y negativos convertidos a cero. Azul informa de formatos reconocidos y cambios previstos.

Rojo marca errores que impiden interpretar o aplicar la carga: falta de código o descripción necesaria para crear, códigos duplicados, números inválidos, límites excedidos, moneda incompatible, promociones inconsistentes, unidades reservadas que quedarían sin respaldo o inventario anterior sin valorar. Cada incidencia incluye el campo y una sugerencia. Hay filtros de atención, errores, advertencias e información, además de búsqueda por código, descripción y fila.

## Confirmación e historial

Genera otra vista previa si cambias las decisiones, columnas o almacén. Trabajos antiguos conservan su comportamiento de carga inicial; regenerar su vista previa con las opciones nuevas habilita sumar, reemplazar o conservar.

Todos los productos, saldos, movimientos y ajustes contables del lote se aplican en una sola transacción. Si cambia un saldo a modificar o un producto después de la vista previa, debes regenerarla: no se aplican filas parciales. Se conservan reservas y documentos anteriores. No se generan compras ni ventas ficticias.

Sumar y reemplazar registran la diferencia de cantidad y la variación de valoración, con auditoría de anterior, cantidad del archivo y resultado. La contrapartida del ajuste es 3102, Ajustes de inventario por importación. Los trabajos antiguos de saldo inicial usan 3101. Reconfirmar un trabajo completado no duplica cantidades. Una carga distinta con Sumar sí añade de nuevo las unidades, como indica su vista previa.

Cada usuario solo puede confirmar sus trabajos y utilizar almacenes autorizados. Las importaciones no trasladan facturas históricas, clientes ni deudas.
