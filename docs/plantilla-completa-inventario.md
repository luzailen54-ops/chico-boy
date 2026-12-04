# Plantilla completa de productos e inventario

Descarga una plantilla nueva desde Importar inventario > Descargar plantilla de inventario CSV. Admite Excel o CSV, campos reordenados y encabezados alternativos.

| Campo | Requerido |
| --- | --- |
| Código del producto | Siempre: identifica el producto. |
| Descripción del producto | Solo para crear un producto nuevo; para existentes puede omitirse. |
| Cantidad | Opcional. Vacía conserva existencia y costo, incluso al reemplazar. Un cero escrito sí se procesa. |
| Costo unitario | Solo cuando se indica una cantidad positiva para cargar stock. Conservar existencia no exige cantidad ni costo. |
| Precio de venta | Opcional. Vacío conserva el precio; un nuevo producto sin precio inicia en cero y muestra advertencia. |
| Precio general 2 | Opcional; vacío conserva el valor actual. |
| Mínimo sobre costo % | Opcional; solo eleva el mínimo de Empresa y cajas. Vacío conserva. |
| Precio al por mayor, topes generales/mayoristas en % y RD$/unidad | Opcionales; vacíos conservan. Cero desactiva el descuento correspondiente. |
| Activo en POS, Disponible en catálogo, Destacado, Permitir precio manual | Opcionales. Usa sí/no, true/false o 1/0. Un no explícito desactiva la opción; vacío conserva. |
| Marca y categoría | Opcionales. Deben existir previamente; acepta nombre o URL corta exactos. Sin marca se usa Sin marca. Sin categoría explícita, la organización automática propone una por descripción; los casos que no identifica quedan Sin clasificar. |
| Precio promocional | Opcional. Vacío conserva; QUITAR elimina la promoción. No puede superar el precio regular resultante. |
| URL corta, descripción corta y detallada | Opcionales. Vacíos conservan; la URL debe ser única. |

Las imágenes se cargan desde la edición del producto. La moneda es DOP. Las ubicaciones, sucursales y cajas se seleccionan en el sistema, no en cada fila de la plantilla.

## Tratamiento de existencias

Para un producto con 10 unidades y un archivo con 5:
- Sumar deja 15 y calcula costo promedio.
- Reemplazar deja 5 y utiliza el costo del archivo.
- Conservar deja 10 y conserva el costo; aplica los campos de producto indicados.

La vista previa muestra existencia actual, cantidad del archivo, existencia final y los cambios de configuración. Junto al botón de confirmar aparece el tratamiento elegido. Cambiar el selector requiere generar una vista previa nueva. Las reservas y cambios concurrentes siguen protegidos; una inconsistencia crítica cancela la carga completa.

Los productos nuevos se muestran en catálogo por defecto; puedes ocultarlos individualmente o en masa desde Productos. Oculto del catálogo significa que no aparece públicamente. Un producto activo puede venderse en POS aunque esté oculto. Destacado solo afecta su presentación pública y no lo activa ni publica automáticamente.
