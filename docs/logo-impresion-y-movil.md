# Logo, impresión y vista móvil

En **Empresa y cajas → Logo e impresión**, carga el logo principal. Aparecerá en la navegación y en la cabecera del sistema, y también en el comprobante. Puedes cargar una segunda versión para impresión; si no existe, se utiliza la principal. Quitar la segunda vuelve a utilizar la principal. Dejar un campo de archivo vacío conserva el logo actual.

Formato recomendado: **PNG transparente de 1200 × 400 px** para un logo horizontal, o **600 × 600 px** para uno cuadrado. También se admiten JPG y WebP estáticos. Máximo **2 MB por archivo**; lados de 128 a 6000 px, hasta 16 megapíxeles. No se admiten SVG, PDF, animaciones ni proporciones extremas. Se valida y decodifica el contenido, se convierte a PNG y se reduce sin deformarlo. Los logos se guardan en la base de datos y forman parte de su respaldo; las fotografías de productos siguen en el almacenamiento de archivos.

Para papel térmico se recomienda una versión negra sobre blanco, sin detalles finos. La imagen impresa se adapta al espacio, sobre fondo blanco y en escala de grises. No se recorta para llenar un cuadrado.

## Perfiles seleccionables

| Perfil | Diseño |
|---|---|
| 2Connect POS80-01 V7 · USB / LAN / BT | Rollo de 80 mm, contenido de hasta 72 mm |
| Térmica genérica 80 mm | Mismo ancho, independiente de la marca |
| Térmica genérica 58 mm | Contenido de hasta 48 mm |
| Impresora de oficina | Carta 8½ × 11 pulgadas, vertical |

Elige el habitual en Empresa y cajas. Al abrir una factura puedes cambiarlo para esa impresión sin modificar el valor guardado. Se espera a que cargue el logo antes de abrir el diálogo del navegador. Los comprobantes conservan su condición de documentos internos sin valor fiscal.

Estos son perfiles de diseño, no controladores. Aún falta probar la impresión física con el modelo de la tienda. USB, LAN y Bluetooth requieren la configuración del sistema operativo y del equipo. El perfil por sí solo no conecta una impresora, no envía ESC/POS, no acciona la gaveta ni realiza el corte. La compatibilidad de impresión móvil depende del sistema operativo, la impresora y su servicio/controlador.

Para rollos: selecciona el mismo ancho en el controlador y en el diálogo, escala 100 %, márgenes mínimos y desactiva encabezados/pies del navegador. El controlador determina la longitud del rollo. Para carta, selecciona papel carta vertical.

## Móvil

El sistema conserva su menú plegable y el POS apilado. Se añadieron ajustes para formularios táctiles, carga del logo en una columna, logo reducido en cabecera y factura con productos en bloques legibles en pantallas pequeñas. Las tablas extensas usan desplazamiento horizontal dentro de su contenedor.

La verificación visual automatizada quedó bloqueada por fallos de las herramientas de navegador. Está pendiente la prueba de aceptación en teléfono real, con teclado abierto, carrito con varios productos, descuento, pago mixto y apertura/cierre. No se ha certificado impresión Bluetooth desde un móvil.
