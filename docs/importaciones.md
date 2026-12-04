# Importar y exportar productos

## Uso

1. Abre Chico Boy con `INICIAR-CHICO-BOY.cmd` y entra al panel.
2. Selecciona **Importar / exportar**.
3. Carga un `.xlsx` o un `.csv` UTF-8. En CSV elige coma, punto y coma o tabulación según tu archivo.
4. Elige la hoja y relaciona cada campo con la columna correspondiente.
5. Genera la vista previa. Corrige errores antes de confirmar.
6. Confirma la importación y revisa el resultado por fila.

La plantilla CSV se descarga desde el mismo panel. Catálogo e inventario se exportan también a CSV, que puede abrirse en Excel.

## Reglas

- Código del producto obligatorio, normalizado en mayúsculas y sin espacios exteriores. Para conservar ceros iniciales, guárdalo como texto en Excel.
- Productos nuevos: nombre, marca, categoría y precio obligatorios. Las marcas y categorías deben existir; se identifican por nombre o URL exacta. Si hay nombres ambiguos, usa su URL.
- Un código del producto repetido dentro del archivo bloquea todas sus filas. No se decide silenciosamente qué fila gana.
- Un código del producto existente actualiza el mismo producto y conserva su ID, fotografías, movimientos, existencias y referencias de pedidos.
- Campos no relacionados conservan su valor actual. No hace falta mapear todos los campos para actualizar precios.
- Una descripción relacionada pero vacía se borra. Una promoción relacionada pero vacía se elimina.
- Estados vacíos conservan el valor actual. Estados admitidos: sí/no, true/false, 1/0, activo/inactivo y yes.
- Nuevos productos: activos, ocultos del catálogo y sin destacar por defecto. Para publicarlos, relaciona Visible con una columna afirmativa o edítalos después.
- Si no se proporciona una URL, los nuevos productos reciben una URL derivada de nombre y Código del producto. Las URL existentes se conservan.
- Precios: `1250.50` o `1250,50`, sin separador de miles ni símbolo monetario. Promoción menor o igual que el precio regular.
- Las cantidades y las imágenes no se importan. Las entradas de inventario se registran en su módulo con un documento y un responsable.
- No se ejecutan fórmulas. Convierte las celdas de fórmulas, fechas o enlaces a valores simples antes de cargar Excel.

## Límites de esta entrega

Hasta 5 MB, 1000 filas y 40 columnas por hoja; máximo 10 hojas. Solo se procesa la hoja seleccionada. El formato antiguo `.xls` debe convertirse a `.xlsx`. Exportación hasta 10000 filas por archivo.

## Historial y conflictos

La vista previa no modifica productos. Se guarda como trabajo de importación con sus filas y errores. Cada fila se aplica en una transacción propia, con auditoría.

Si un producto cambia después de generar la vista previa, esa fila se rechaza y se informa; el cambio reciente no se sobrescribe. Si una fila falla durante la ejecución, las filas correctas permanecen aplicadas. El resultado identifica cuáles se guardaron. Corrige y vuelve a cargar únicamente las filas fallidas.

La misma vista previa no puede confirmarse dos veces. Si el servidor se interrumpe durante una importación, puede quedar en estado Procesando: revisar las filas aplicadas y cargar un archivo nuevo con las pendientes. Esta entrega procesa el máximo indicado en la petición del servidor; una cola de trabajos con recuperación automática se añadirá antes de permitir importaciones más grandes.

Las importaciones solo son visibles para el usuario que las creó. Se comprueban permisos de importación y catálogo en el servidor. Los archivos fuente se conservan de forma privada en `.local/imports`; no se sirven como recursos públicos.

La exportación de inventario respeta las ubicaciones autorizadas. Las celdas exportadas que puedan interpretarse como fórmulas llevan un prefijo de texto. El CSV de catálogo incluye precios porque es una exportación administrativa autorizada, incluso si los precios públicos están ocultos.


## Importar existencias y costos de otro sistema

El importador de catálogo conserva las existencias. Para migrar cantidades y costos usa **Inventario → Importar inventario de otro sistema**, después de crear los productos. Consulta [la guía de migración](migrar-inventario.md). La carga inicial no reemplaza inventario con historial.
