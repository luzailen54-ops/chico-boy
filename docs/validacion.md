# Validación del proyecto

## Búsqueda, descuentos en montos y pagos mixtos

- 89 pruebas unitarias aprobadas y build de producción con TypeScript completado en .next-pagos.
- Migración aditiva verificada sobre una base con ventas anteriores. Los cobros históricos se conservaron en el nuevo desglose sin modificar las facturas contabilizadas. Se agregó validación diferida de suma de pagos e inmutabilidad del desglose.
- Paginación HTTP: 27 productos de prueba dieron 20 en página 1 y siete en página 2, sin repetidos. Búsqueda exacta encontró un código fuera de la primera página; editar por identificador funcionó aun con búsqueda sin resultados.
- Búsqueda/paginación comprobadas en productos, clientes, usuarios, inventario, entradas, pedidos, autorizaciones, bancos, diario, clasificaciones e historiales. Selectores consultan de 20 en 20; reportes y revisión de importación presentan 20 filas por página.
- Descuento por unidad: tres unidades a RD$200 con descuento RD$50 produjeron subtotal 600, descuento 150 y total 450. Topes por monto y combinación restrictiva con porcentaje verificados.
- Cobro HTTP: efectivo recibido 120 y transferencias 200/150 a dos bancos. Total recibido 470, cambio 20, efectivo neto 100. El ticket conserva bancos/referencias y el asiento distribuye débitos 100 a efectivo y 350 a cobros electrónicos. Arqueo con fondo 20 esperaba 120 y cerró sin diferencia.
- Bancos creados, renombrados y desactivados por HTTP. Los comprobantes conservaron nombres históricos. Banco inactivo, exceso electrónico, importe insuficiente, banco ausente y modificación de cobros contabilizados rechazados.
- Reporte CSV de cobros por banco y filtro de ventas mixtas comprobados. Se mantuvieron las regresiones de descuentos aprobados, mayoristas, precio manual, autorizaciones, inventario, caja y contabilidad.
- Solo se modificó la base independiente de pruebas; no se cargaron bancos ni se alteraron existencias del negocio real. No se verificó visualmente con un navegador automatizado.


## Descuentos, precios mayoristas y permisos — 20 de noviembre de 2026

- 75 pruebas unitarias aprobadas; build de producción y TypeScript completados en .next-precios.
- Migración aditiva aplicada sobre la base independiente pos-data-05 que ya contenía productos y ventas anteriores. Se preservaron registros históricos; se adaptó la restricción de importes por línea para descuentos y se mantuvo la inmutabilidad de documentos.
- Creación de usuarios, asignación de ubicaciones y permisos individuales, login, creación de clientes mayoristas/generales y edición de reglas de producto comprobadas por HTTP.
- Reglas opcionales verificadas durante entrada de mercancía, importación y edición posterior; columnas omitidas conservaron la configuración anterior.
- Cobro con descuento por línea: 2 × 100, 10 % aprobado, descuento 20 y total 180 DOP. Exceso de tope y descuento global rechazados sin descontar existencias.
- Tarifa mayorista 80 con 5 % produjo 76 DOP para un cliente habilitado; cliente general sin permiso fue rechazado.
- Solicitud, aprobación por otro usuario, precios e importes visibles para el supervisor, uso único, rechazo, vencimiento, ubicación, cambios de ticket y cambios de reglas verificados. Una autorización pendiente no permitió cobrar.
- Precio manual 65 rechazado al cajero sin autorización; aprobado mediante solicitud y, después, mediante permiso individual concedido por administrador. Deshabilitar la opción del producto volvió a impedirlo.
- Sesiones anteriores cerradas al guardar permisos; tickets con descuento/tarifa por línea y asientos balanceados comprobados.
- Regresión completa de migración, sumar/reemplazar/conservar, costo promedio, ventas, caja, reservas, siete reportes CSV, idempotencia, concurrencia y conciliación de valoración aprobada.
- Solo se usó la base de pruebas; no se modificaron precios, perfiles ni existencias del negocio real. Docker y operación entre equipos siguen sin verificarse en este entorno.


## Confirmación con advertencias y tratamiento de productos existentes

- 64 pruebas unitarias aprobadas y build de producción con TypeScript completado.
- Verificación HTTP con las 466 filas del archivo del usuario, decisión de crear productos y negativos a cero indicada en el formulario: advertencias visibles y botón de confirmación habilitado sin atributo disabled. Carga completada en base independiente.
- Sumar: 5 unidades a costo 10 más 2 a costo 20 produjo 7 unidades, promedio 12,8571 y aumento contable de 40 DOP.
- Reemplazar: el saldo anterior pasó a 3 unidades a costo 10, registrando salida de cantidad y disminución de valoración de 60 DOP.
- Conservar mantuvo cantidad/costo y no creó un asiento de inventario. Reconfirmar el mismo trabajo no duplicó unidades.
- Un movimiento posterior a la vista previa bloqueó una confirmación desactualizada sin aplicar filas.
- Códigos no encontrados comprobados como omitidos por elección o creados; precio omitido se inició en cero con advertencia. Código y descripción necesarios para crear siguen siendo obligatorios.
- No se modificó el inventario real.


## Revisión visual de inconsistencias

- 55 pruebas aprobadas; ocho reglas de diagnóstico verificadas, incluyendo negativos normalizados, promociones bajo costo, costo/precio cero, cambios del 50 % y varias incidencias por fila.
- Vista previa con filas y campos resaltados, sugerencias por incidencia, filtros y búsqueda. Valores originales de cantidad, costo y precio conservados.
- Archivo del usuario analizado: 20 productos con advertencias (17 negativos, dos precios bajo costo y un precio cero).


## Importación flexible — 20 de noviembre de 2026

- 47 pruebas unitarias aprobadas y build de producción con TypeScript completado.
- Archivo del usuario: 466 filas sin códigos repetidos, 17 existencias negativas detectadas. Carga HTTP completa verificada en una base independiente, con creación de productos y conversión de negativos a cero seleccionada explícitamente solo para la prueba; descripción, precio y cantidad comprobados por producto.
- Creación concurrente del mismo código: una sola confirmación aplicada. Reconfirmar no duplica productos ni saldos.
- Detección de separador CSV, directiva Excel y encabezados alternativos.
- Cantidades decimales equivalentes a enteros e importes regionales normalizados sin redondeo.
- Creación opcional de productos con descripción y precio, permisos de catálogo y auditoría.
- Tratamiento explícito de negativos como cero con cantidad original conservada en vista previa.


## Descripción del producto en la migración — 20 de noviembre de 2026

- Plantilla con código, descripción comercial, cantidad, costo y precio de venta; vista previa con descripción actual y del archivo.
- Build de producción y TypeScript completados; 40 pruebas unitarias aprobadas.
- Flujo HTTP y PostgreSQL independiente verificados: descripción y precio aplicados con el inventario, auditoría, descripción vacía conservada y cambio de descripción con cantidad cero sin crear saldo.
- Permiso de catálogo exigido y rollback de descripción, precio e inventario ante conflictos comprobado.
- Los productos deben existir previamente en el catálogo. No se modificaron datos reales del negocio.

## Precio de venta en la migración de inventario

- Columna opcional de precio regular integrada en plantilla, mapeo y vista previa (precio anterior, nuevo y promoción vigente).
- 36 pruebas unitarias aprobadas y build de producción completado con TypeScript.
- Verificación HTTP CSV y XLSX: precio actualizado en la misma transacción del inventario y utilizado en una venta posterior (40,50 DOP, cambio 9,50).
- Precio vacío o columna omitida conserva el precio existente; filas de cantidad cero pueden modificar solo el precio sin crear saldo ni asiento.
- Promociones conservadas y precio inferior a una promoción rechazado.
- Auditoría de precio anterior/nuevo comprobada; permisos de catálogo exigidos.
- Cambio concurrente de producto rechazado; un conflicto de inventario revierte también los precios ya procesados en el lote.
- Reconfirmar una importación completada conserva modificaciones posteriores de precio; mapeos anteriores sin precio siguen siendo válidos.
- Solo se modificaron datos de la base independiente de pruebas.


## Migración de inventario inicial

- Build de producción y TypeScript completados en .next-stock; sin cambios de esquema.
- 31 pruebas unitarias aprobadas, incluyendo siete reglas nuevas de migración (ejecución con un trabajador).
- scripts/verify-stock-import.mjs comprobó CSV mediante formularios HTTP reales, XLSX multihoja, mapeo, ceros en Código del producto, costo a cuatro decimales, cantidad cero, vista previa y confirmación.
- Saldo físico, costo promedio, movimiento inicial y asiento Inventario/Saldo inicial comprobados; sin crear compras.
- Venta posterior de mercancía migrada comprobada.
- Duplicados, Código del producto ausentes, negativos, historial existente y vista previa desactualizada rechazados.
- Una fila que cambió después de la vista previa provocó rollback completo incluso después de procesar otra fila válida.
- Confirmación repetida y dos confirmaciones simultáneas del mismo trabajo sin duplicación. Dos archivos simultáneos para el mismo saldo: exactamente uno aplicado.
- Permisos, almacén autorizado, propiedad del trabajo, plantilla protegida y reporte de valoración comprobados.
- Solo se utilizó la base independiente de pruebas; no se importaron datos en el negocio.


## Interfaz clara y punto de venta renovado

- Panel claro con navegación lateral agrupada, iconos y sección activa; menú para pantallas pequeñas.
- Resumen con indicadores reales de ventas de hoy, productos y pedidos autorizados.
- POS con tarjetas, categorías, búsqueda por código del producto/lector, controles de cantidad, ticket lateral, total y cambio estimado, Monto exacto y selección visual de medios de pago.
- Acceso, formularios, tablas, entradas y comprobante adaptados a la paleta clara; estilos de impresión conservados.
- Build de producción y TypeScript completados. Circuito HTTP/transaccional de scripts/verify-pos.mjs aprobado con la interfaz nueva: efectivo, tarjeta, transferencia, reportes, caja e inventario.
- La inspección visual automatizada en navegador no estuvo disponible: el navegador de la herramienta no alcanzó el servidor local. No se verificó la impresión física.
- No hay migraciones ni modificaciones de datos del negocio en este cambio. El build anterior se conservó; el iniciador usa ahora .next-ui.

## Primer circuito POS — 20 de noviembre de 2026

- Build de producción Next.js 16.4.6 completado, con TypeScript sin errores.
- 24 pruebas unitarias aprobadas: políticas, procesamiento de archivos y reglas monetarias/fechas del POS.
- Auditoría tras actualizar Next.js, Zod y Effect transitivo: cero vulnerabilidades reportadas.
- Migración POS aplicada en una base de pruebas independiente, con empresa, sucursal y caja iniciales. Los datos del negocio no se modificaron.
- Verificación mediante scripts/verify-pos.mjs y formularios HTTP reales: datos de empresa, sucursal y caja adicionales, entrada con proveedor/costo, apertura, venta en efectivo, tarjeta y transferencia sin campo de efectivo, comprobante y cierre.
- Costo promedio ponderado comprobado; entradas idempotentes y referencia de compra duplicada rechazada.
- Copias de precio y costo, descuento, cambio, salida de inventario, reservas y rechazo por falta de stock/efectivo comprobados.
- Reenvío de la misma venta devuelve el documento original sin duplicar cobro, movimiento ni asiento, incluso después del cierre.
- Dos cajas compitiendo simultáneamente por la última unidad: exactamente una venta confirmada y saldo final cero.
- Restricciones por permisos y ubicación, una sesión abierta por cajero y caja, y rechazo de ventas nuevas después del cierre comprobados.
- Arqueo con fondo inicial, exclusión de tarjetas/transferencias del efectivo y diferencia negativa guardada.
- Siete reportes y siete descargas CSV por HTTP, comprobante por ID y número, y exportación anónima rechazada (401).
- Asientos balanceados, rechazo de asientos incompletos y documentos inmutables comprobados en PostgreSQL.
- Suma contable del inventario conciliada con su valoración, incluyendo costos con cuatro decimales y redondeos.
- Páginas existentes de administración, catálogo y carrito respondieron correctamente.

La validación fue funcional por HTTP y contra PostgreSQL real de pruebas. No se verificó una impresora física ni acceso desde otros equipos. No se habilitó facturación fiscal, publicación o contabilidad completa. El recorrido y límites operativos están en docs/pos.md.

## Historial de la entrega inicial

## Ampliación a aplicación local utilizable

- Build de producción completado en `.next-app`, con TypeScript sin errores.
- Iniciador probado con PostgreSQL persistente, migraciones automáticas, cuenta inicial y arranque HTTP.
- Acceso comprobado a resumen, catálogo administrativo, inventario, configuración, pedidos, catálogo público y carrito.
- Formularios reales de Next.js comprobados por HTTP: alta de marca, categoría y producto con PNG; entrada de cinco unidades; publicación de ficha e imagen.
- Cotización calculada con precio promocional, rechazo de cantidades superiores a existencias, pedido registrado y repetición idempotente sin duplicados.
- Pedido sin decremento de existencias ni creación de reservas.
- Precios ocultos omitidos de la respuesta pública de cotización.
- Fixtures comerciales temporales retirados al terminar la prueba.
- Auditoría de dependencias completa: cero vulnerabilidades reportadas al comprobarla.

La aplicación sigue siendo local. Administración completa de usuarios, inventario avanzado y publicación siguen pendientes. Las limitaciones históricas de la primera entrega se conservan abajo; el SQL del modo local ya se aplica mediante el iniciador, sin necesitar la CLI del motor de migraciones en Windows.

Verificación realizada el 9 de octubre de 2026 (America/La_Paz).

- Cliente Prisma generado correctamente con el generador `prisma-client` y salida explícita.
- SQL de las dos migraciones aplicado transaccionalmente sobre PostgreSQL 17 de pruebas.
- Seed de roles y configuración ejecutado correctamente.
- 15 pruebas aprobadas: ocho de políticas y siete de autenticación/autorización sobre PostgreSQL real.
- TypeScript sin errores.
- Build de producción de Next.js con webpack completado.
- `npm audit`: cero vulnerabilidades reportadas al realizar la comprobación.
- Arranque del build local y comprobaciones HTTP: inicio y login 200, API administrativa anónima 401, redirección de `/admin` al login y salud 503 ante una base no disponible.

## Límites de la verificación

Docker Desktop está instalado, pero su motor no estaba activo; no se construyó ni ejecutó el contenedor. El empaquetado standalone encontró un error EPERM en Windows; se habilita mediante NEXT_STANDALONE=1 en el Dockerfile Linux. El build local normal sí terminó correctamente.

La CLI `prisma migrate deploy` encontró un error del motor de esquema en este entorno restringido. Por ello se comprobó directamente el SQL de las migraciones contra una base exclusiva de pruebas. Queda pendiente comprobar el comando de despliegue y el contenedor en el entorno definitivo.

No se publicaron servicios, no se crearon cuentas del negocio ni se configuraron datos reales. Las cuentas temporales usadas en las pruebas se eliminaron. Las invitaciones por correo y los módulos comerciales posteriores siguen pendientes. El almacenamiento local de imágenes se completó en la ampliación.


## Importaciones — 10 de octubre de 2026

- Build de producción completado en `.next-imports`.
- Migración aplicada en una base independiente de pruebas, sin modificar datos reales del usuario.
- 17 pruebas unitarias aprobadas.
- Flujo HTTP real CSV y XLSX: columnas, vista previa, altas y actualizaciones por código del producto.
- Conservación comprobada de identificador, fotografías, descripción omitida, stock e historial de pedidos.
- Duplicados rechazados, confirmación repetida sin duplicación, protección de cambios posteriores y reconocimiento de filas sin cambios.
- Exportaciones CSV protegidas de catálogo e inventario comprobadas.
- Regresión del flujo comercial completada: fotografías, inventario, cotización, pedidos, idempotencia y precios ocultos.
- Auditoría de dependencias: cero vulnerabilidades reportadas.

Las exportaciones son CSV. Una importación interrumpida en PROCESSING requiere revisar las filas aplicadas y cargar las pendientes en un archivo nuevo. No modifica inventario ni registra ventas.

## Cuadres por forma de pago — 22/11/2026

Dashboard y reporte de ventas con cantidades y totales por efectivo, tarjeta, transferencia y pago mixto; tarjetas para filtrar conservando fechas y alcance, enlaces a bancos y arqueos, etiquetas en español también en CSV. Cobros netos agregados en base de datos incluyen componentes mixtos y descuentan devuelta. Dashboard restringido por ubicación y ventas propias según permisos.

Validación: 91 pruebas unitarias aprobadas y compilación de producción .next-cuadres correcta. Suite completa de integración en base aislada pos-data-05 aprobada: importaciones, POS, precios/perfiles, pagos, contabilidad y cierre de caja. Aserciones adicionales del resumen: venta mixta RD$450, efectivo neto RD$100, transferencias RD$350 y ámbito sin acceso sin ventas; dashboard y reporte por HTTP, filtro activo y enlaces conservando caja. Sin modificar datos del negocio.

## Plantilla completa y campos condicionales — 22/11/2026

Plantilla de inventario con 20 campos: código, nombre, cantidades/costo, precios regular/mayorista/promocional, descuentos porcentuales y por monto, precio manual, activo, visible, destacado, marca, categoría, URL y descripciones. Detección automática y vista previa de cambios de configuración. Etiqueta Oculto del catálogo para distinguir publicación del uso en POS.

Código y almacén son necesarios; descripción solo al crear producto. Cantidad y columna de costo son opcionales; cantidad vacía conserva saldo/costo incluso en reemplazo. Cantidad positiva exige costo para cargar stock; Conservar ignora cantidad y costo de existentes. Cero explícito respeta el modo. Campos opcionales vacíos conservan; QUITAR elimina promoción. Precio y promoción se actualizan juntos al bajar el precio, respetando la restricción de base de datos.

95 pruebas unitarias aprobadas y compilación .next-inventario-completo correcta. Regresión de importaciones, POS, perfiles y pagos aprobada en base aislada. Prueba focalizada verify-stock-complete.mjs aprobada: los 20 campos de la plantilla descargada se detectan, creación con todas las reglas, actualización parcial sin borrar stock, sumar/reemplazar/conservar, cero explícito, costo condicional, nuevo sin precio, clasificación inexistente, cambio concurrente y auditoría. Una repetición de la regresión encontró el límite de intentos de acceso; se ejecutó la verificación focalizada después de vencer la ventana, sin alterar la protección. No se modificó la base de datos del negocio.

## Catálogo masivo y categorías — 22/11/2026

Acciones de mostrar/ocultar, asignar categoría y organizar sin clasificar desde Productos. Alcances: seleccionados en la página, todos los resultados de búsqueda o todos los productos, con validación de permisos, transacción y auditoría por artículo. Tabla incluye categoría y estado real cuando la marca o categoría está inactiva.

Nuevos productos visibles por defecto en formularios, importaciones y base de datos. Migración 202611220001 habilita una vez visibilidad de registros anteriores con auditoría y updatedAt; no reactiva productos ni clasificaciones. Las ocultaciones posteriores se conservan. Cliente Prisma generado en client-catalog para aislar DLLs existentes; compilación .next-catalogo-masivo.

Reglas locales conservadoras sugieren categorías desde descripciones en la vista previa de inventario. Opción revisable y desactivable; no cambia categorías ya asignadas ni adivina marcas. Casos sin coincidencia conservan Sin clasificar. Acción masiva permite organizar lo ya cargado y corregir manualmente en grupo.

97 pruebas unitarias aprobadas; revisión TypeScript y compilación de producción correctas. Integración completa aprobada en pos-data-05: importaciones CSV/XLSX, inventario y modos, POS/pagos/caja/contabilidad, perfiles/aprobaciones, plantilla completa, búsqueda/paginación y acciones masivas por HTTP con 25 productos en varias páginas. Verifica selección, búsqueda, asignación manual, autoclasificación, categorías existentes, desconocidos, visibilidad por defecto y ocultación explícita, permisos, alcance y auditoría. Se cerraron sesiones de pruebas interrumpidas exclusivamente en esa base aislada para repetir la regresión; no se modificaron datos del negocio.

Anulaciones/correcciones: evaluación documentada en docs/evaluacion-anulaciones.md. No se implementó la anulación; la inmutabilidad de comprobantes y asientos permanece protegida.

## Exportaciones con leyenda amarilla — 22/11/2026

Las descargas de inventario, catálogo y ambas plantillas utilizan Excel (.xlsx) desde la interfaz. Hoja Datos con encabezados originales y sin instrucciones entre registros; hoja Leyenda amarilla con significado de todas las columnas, obligatoriedad y ejemplos. Encabezados con notas. Se explica físico registrado, reservado y disponible, diferenciando saldo físico de conteo y aclarando que solicitudes públicas no reservan automáticamente. Ayuda amarilla también visible en Inventario.

El parser omite solo la hoja Leyenda con el marcador oficial; conserva hojas ajenas del mismo nombre. La plantilla vacía no contiene filas de ejemplo. El endpoint mantiene CSV sin filas explicativas por compatibilidad. Permisos, alcances y límites conservados.

Validación: 101 pruebas unitarias aprobadas y compilación de producción .next-leyendas correcta. Pruebas de ida y vuelta XLSX preservan códigos con ceros, encabezados, fila 2 y valores; verifican fondo amarillo, notas, 20 campos y leyenda excluida del importador. Verificación HTTP de cuatro descargas XLSX y sus variantes CSV, enlaces de interfaz, formato inválido y acceso sin sesión aprobada en base aislada pos-data-05. No se modificó la base del negocio.

## Existencia única y bajas por permiso — 22/11/2026

Inventario, su exportación Excel/CSV y reportes de valoración/negativos muestran una sola columna Existencia. Se mantienen internamente las protecciones de compromisos previos y la compatibilidad de encabezados antiguos, sin crear ni liberar reservas. Leyenda y ayuda explican entradas y salidas.

Permiso independiente inventory.writeoff: administradores por defecto y concesión explícita por usuario desde Usuarios y perfiles con almacenes autorizados. Entradas de mercancía no otorgan bajas. Nueva pantalla /admin/bajas con buscador paginado, mercancía incluso inactiva con saldo, cantidad positiva, motivo, referencia opcional, saldo resultante y confirmación. Historial con usuario, fecha RD, producto, motivo, cantidad y valor al costo, limitado al alcance autorizado.

Operación atómica con bloqueo de saldo e idempotencia: salida negativa, reducción de existencia, costo promedio conservado, asiento 5103 contra 1201 por diferencia de valoración y auditoría. No registra venta ni movimiento de caja. Rechaza insuficiencia, costo desconocido, ubicaciones ajenas/inactivas y compromisos anteriores. Documento, movimientos y asiento inmutables; guardas impiden añadir/reasignar movimientos a una baja publicada. Migraciones 202611220002 y 202611220003; compilación .next-bajas.

103 pruebas unitarias aprobadas y compilación de producción correcta. Integración verify-writeoffs.mjs aprobada en pos-data-05: alta y revocación del permiso mediante formularios reales, búsquedas incluidas inactivas, baja HTTP, centavos y asiento, historial/paginación, idempotencia y conflicto, rollback de saldo/documento al fallar el asiento, acceso y alcance, cantidades inválidas, costo desconocido/cero, compromisos previos, concurrencia entre bajas y entre baja/venta, inmutabilidad e inserciones/reasignaciones rechazadas. No se modificaron datos del negocio. Ver docs/existencias-y-bajas.md.

## Precio mínimo al costo y General 2 — 23/11/2026

Mínimo confirmado de empresa: costo promedio del almacén +10 %, configurable por settings.manage y auditable. Mínimo por producto opcional solo puede elevar el de empresa. Cálculo entero con costo de cuatro decimales y redondeo superior al centavo. Aplica al precio final tras descuentos de General 1, General 2, Mayorista, promoción o Manual. Sin excepción de rol ni aprobación. Costo desconocido bloquea; no cambia precios automáticamente.

General 2 opcional agregado a producto, catálogo/importación, entradas, plantilla de inventario de 22 campos y catálogo de 14, con leyenda. Precio manual visible solo con permiso directo y producto habilitado; aprobación de supervisor ya no lo concede al cajero. Aprobaciones mayoristas conservadas. Cambios de política incluidos en firma de aprobación y costos revalidados al cobrar. Líneas guardan mínimo y porcentaje efectivos; nuevas inserciones verificadas por trigger y constraint DB, preservando históricos.

Cliente Prisma client-floor y compilación .next-precio-minimo. Migración 202611220004_sale_price_floor. 110 pruebas unitarias aprobadas y compilación de producción correcta. verify-price-floor.mjs aprobado sobre actualización de pos-data-05: General 1/2/mayorista, descuentos netos, promociones, manual por permiso directo, aprobación antigua sin bypass, mínimo por producto, política/costo que cambian tras aprobación, bloqueo HTTP sin alterar saldo, snapshots y guardas DB, importación opcional, ticket y caja. La conexión local inicialmente bloqueada por EACCES se restableció antes de ejecutar la verificación.

Regresión completa verify-floor-regression.mjs aprobada en instalación aislada nueva pos-data-06: importaciones CSV/XLSX, modos/saldos/valoración, POS y contabilidad, permisos/precios/aprobaciones, búsquedas, pagos mixtos y cierre, catálogo masivo, plantillas/leyendas Excel y bajas. No se modificaron datos del negocio. Ver docs/precio-minimo-y-tarifas.md.

## Anulación total y corrección atómica — 23/11/2026

Nuevo permiso sales.cancel: administradores por defecto, concesión por usuario y ubicaciones desde Usuarios y perfiles. Nuevo menú Facturas con búsqueda, fechas, estado y paginación; consulta propia o ampliada por permiso de lectura/anulación y ámbito. Comprobantes muestran estado, motivo, operador, devoluciones y vínculos original/reemplazo. No se elimina ni actualiza el documento original.

Anulación total con motivo, tratamiento global de mercancía (reintegrar todo o pérdida sin reintegro), caja propia abierta de la misma sucursal y referencias de cada pago no efectivo. Devuelve solo el importe neto aplicado del efectivo, conserva banco/método originales y registra operaciones externas sin ejecutarlas. Reintegro al almacén original con costo promedio ponderado y diferencia de redondeo; sin reintegro se reclasifica costo original como mercancía no recuperada.

Corrección en POS precargado, con revisión de cliente, cantidades, tarifas y descuentos actuales. Anulación, devoluciones, reversión de inventario y asientos, reemplazo y auditoría en una transacción. Si falla el nuevo cobro (incluido precio mínimo), original vigente sin cambios parciales. Compensación neta por medio de pago; caja contabiliza nuevo cobro menos devolución. Bloqueo ordenado de sesión, original y unión de productos/saldos, idempotencia y unicidad de cancelación/reemplazo.

Cierres anteriores intactos; esperado actual = apertura + efectivo cobrado − devoluciones. Comprobación de fondos y exclusión con cierre concurrente. Reportes muestran ventas/anulaciones según fechas propias, cobros/devoluciones por medios y bancos y nuevo Anulaciones y correcciones. Dashboard neto y CSV negativos numéricos, manteniendo protección contra fórmulas. Corrección conserva mínimo sobre costo y permisos de tarifas/manual.

Migración 202611230001_sale_cancellations; modelos de anulación, líneas y devoluciones inmutables y verificaciones diferidas de totales, pagos/mercancía originales, caja abierta, sucursal, fondos y reemplazo obligatorio para correcciones. Cliente client-voids, compilación .next-anulaciones.

Validación: 115 pruebas unitarias aprobadas y compilación de producción correcta. verify-cancellations.mjs aprobado en pos-data-07: formularios reales de anulación mixta y corrección, permiso delegado/revocado, referencias y rechazo sin permiso, importes netos/costos/inventario, pérdida sin retorno, cajas cerradas, rollback de corrección bajo mínimo, nuevo documento enlazado, idempotencia y concurrencia, compensación en caja con fondo cero y diferencia positiva, efectivo insuficiente, fechas separadas con factura anterior, CSV/reportes/dashboard, inmutabilidad, pagos extras rechazados, ámbito/sucursal y contabilidad balanceada. Regresión completa previa también aprobada en instalación nueva pos-data-08: inventario/importaciones, POS, precios/aprobaciones, pagos/cierres, catálogo masivo, plantillas/leyendas y bajas. No se modificó la base del negocio. Ver docs/anulaciones-y-correcciones.md.

## Descuentos manuales por línea — 23/11/2026

Editor del POS siempre disponible en tarifas General 1/2 y Mayorista: porcentaje o monto RD$ por unidad sin configurar reglas previamente. Permiso independiente sales.discount.manual para administradores/supervisores y concesión individual. Otros usuarios conservan los topes ordinarios y pueden solicitar aprobación de una excepción para el ticket exacto. Sin acumulación sobre precio manual ni concesión implícita de sus permisos o de tarifa mayorista. El mínimo sobre costo sigue siendo obligatorio, incluido en interfaz, solicitud, aprobación y confirmación. Auditoría registra límite anterior y autoridad de la excepción.

Migración 202611230002_manual_discounts y compilación .next-descuentos-manuales. 118 pruebas unitarias y compilación de producción aprobadas. verify-manual-discounts.mjs aprobado en instalación aislada pos-data-10: ventas reales HTTP, descuento porcentaje y monto por unidad sin topes previos, General 1/2, editor visible, concesión/revocación individual por formularios, solicitud/aprobación de otro usuario, rechazo de firma alterada, idempotencia, auditoría de autoridad, topes ordinarios conservados y rechazo bajo costo más margen sin cambiar existencias. Pruebas ejecutadas con TEMP/TMP dentro del workspace por incompatibilidad de la ruta temporal del sandbox. No se modificó la base del negocio. Ver descuentos-manuales.md.

Regresión completa verify-floor-regression.mjs aprobada en instalación nueva aislada pos-data-12: importaciones, inventario, ventas, topes para usuarios sin permiso manual, autorizaciones, pagos mixtos, bancos, cierres, catálogo masivo, leyendas Excel y bajas. Se adaptó la comprobación histórica de tope para ejecutarla sin el nuevo permiso de descuento del administrador; las validaciones de pagos permanecieron intactas.

## Presentación de descuentos por producto — 24/11/2026

Cada artículo del ticket tiene tarjeta independiente, selector de porcentaje o RD$ por unidad, importe editable, máximo permitido y acción Quitar. Al aplicar un descuento muestra ahorro, subtotal anterior y total de esa línea; el resumen se denomina Descuentos por producto. Recuadros claros, acento verde, controles compactos y adaptación a pantallas pequeñas. Se mantienen permisos, aprobaciones y mínimo al costo.

Compilación de producción y TypeScript aprobados. Verificación aislada de dos productos en la misma venta: descuento RD$15 en el primero, RD$0 en el segundo, total RD$285 y dos editores independientes en la corrección precargada. No se modificaron datos del negocio.

## Consulta de mercancía y orden de reportes — 24/11/2026

Menú único Productos e inventario con pestañas Existencias y costos y Fichas y precios, conservando rutas y permisos. Consulta paginada por producto incluye códigos, marcas/categorías, saldo de almacenes autorizados, costo promedio de cuatro decimales por ubicación, precios y descripciones en ficha desplegable. Incluye productos sin saldo y distingue costo desconocido de cero. Filtro de almacén limitado al alcance del actor. Edición solo con catalog.manage; movimientos plegados y accesos de entradas/importación/bajas conservados.

Encabezados pulsables en todos los reportes, alternancia ascendente/descendente, indicador visual y aria-sort, restablecimiento, orden antes de paginar y búsqueda conservada. Comparación numérica de importes/cantidades/documentos y cronológica de fechas RD; empates estables y vacíos al final.

Validación: compilación de producción y TypeScript aprobados, 123 pruebas automatizadas aprobadas (incluidas fechas entre años, horas, negativos, decimales, vacíos, empates y orden antes de paginar). verify-product-workspace.mjs aprobado en pos-data-10 aislada: menú único/pestañas, descripciones, costo por almacén, filtro, producto sin saldo, encabezados ordenables y usuario limitado sin costos/nombres de almacenes ajenos ni enlaces de edición. No se modificó la base del negocio. Ver productos-inventario-y-orden.md.

## Logo empresarial, perfiles de impresión y adaptación móvil — 24/11/2026

CompanyBranding separado de Company evita cargar imágenes en transacciones de precios y ventas. Logos principal/opcional de impresión guardados en DB, versiones, perfil y papel; migración 202611240001_company_branding. Validación de archivo, decodificación sharp, límites 2 MB/16 MP/dimensiones, PNG normalizado y reducción proporcional. Acceso autenticado al endpoint, impresión con fondo blanco/grises. Guardado atómico, permisos settings.manage, auditoría y conservación de imágenes al enviar campos vacíos.

Logo en navegación/cabecera y comprobante. Perfiles POS80-01 V7, genérico 80, genérico 58 y carta. Selección por empresa y por impresión, espera de carga antes del diálogo, tamaños de contenido 72/48 mm y carta, tabla térmica en bloques y prevención de desbordes. Ajustes móviles de formularios, cabecera, configuración y comprobante.

Cliente client-branding; compilación .next-identidad. Compilación y TypeScript aprobados; 127 pruebas automatizadas aprobadas. verify-branding.mjs aprobado sobre base aislada pos-data-10: carga por formulario HTTP, logo PNG servido, normalización, acceso anónimo rechazado, sistema/factura, alternativa y fallback, eliminación/preservación, rechazo atómico de SVG sin cambiar perfil/logo, permiso, perfiles en comprobantes reales, auditoría y cierre. No se modificó la base del negocio.

Limitaciones: verificación visual en navegador integrada bloqueada por timeouts CDP; alternativa nativa devolvió estado incompleto y no permitió completar la prueba. No se certificó móvil real, impresora física, controlador, USB/LAN/BT, corte ni gaveta. No se desplegó en nube. Ver logo-impresion-y-movil.md y preparacion-piloto-pos.md.

## Precio final por producto y tarifas por permiso — 25/11/2026

Sustituido el ingreso de porcentaje/monto del editor por Precio final RD$ por unidad. finalUnitPrice se valida en el servidor, se calcula la diferencia con la tarifa vigente (General 1/promoción, General 2 o Mayorista) y se guarda como descuento AMOUNT por unidad, conservando subtotal/tarifa y total neto. No modifica catálogo, no permite aumento mediante este campo ni acumulación con otros descuentos/manual. Firma de aprobación incluye el precio final. Se conserva el mínimo al costo en confirmación.

Editor visible solo con sales.discount.manual; perfiles ADMIN/SUPERADMIN/SUPERVISOR y concesión individual conservados, etiqueta explicativa actualizada. Sin ese permiso, backend rechaza descuentos incluso dentro de topes históricos y las aprobaciones de mayorista no lo omiten. Corrección sin permiso de descuento prepara tarifas sin descuentos adicionales. Permisos de precio manual y habilitación del producto siguen independientes.

132 pruebas automatizadas y compilación de producción/TypeScript aprobadas. verify-final-price.mjs aprobado en pos-data-10 aislada: cobro HTTP 100→80 con RD$20 por unidad, cantidades, centavos, mínimo al costo y rollback de stock, General 2, idempotencia, editor en corrección, usuario solo tarifas, rechazo de descuentos históricos/solicitud, excepción mayorista independiente, permiso delegado y revocado mediante formularios, cierres. No se modificaron datos del negocio.

La cadena de regresión actual sustituye el escenario de descuentos libres por aprobación al cajero por verify-current-pricing.mjs (importaciones, POS y política nueva). verify-pricing.mjs y verify-manual-discounts.mjs quedan como escenarios históricos de políticas anteriores, no como validación de la política actual. Ver descuentos-manuales.md.

Regresión adicional: en pos-data-13 pasaron importaciones/modos, POS, política nueva de precio final, pagos/bancos/cierres, plantilla completa y catálogo masivo. La prueba de enlaces de leyenda se adaptó al nombre actual Exportar existencias. Exportaciones y bajas pasaron en instalación aislada nueva pos-data-14; se separaron para evitar el límite de intentos de inicio de sesión de las cuentas de prueba (429). No se desactivó el límite ni se tocaron datos del negocio.

## Anulación y corrección exclusivas por perfil — 25/11/2026

sales.cancel incluido en Supervisor además de Administrador/Superadministrador. Eliminado de concesiones individuales en formulario y whitelist de guardado. Migración 202611250001_supervisor_invoices retira concesiones antiguas de otros roles y agrega el permiso a los tres perfiles permitidos. getPrincipal filtra concesiones incompatibles aunque persistan por otra vía; el servicio revalida rol y usuario activo en base antes de ejecutar una anulación/corrección. Se conservan caja propia, sucursal, ubicación y registros de auditoría.

133 pruebas automatizadas aprobadas. El escenario verify-cancellations.mjs usa promoción de Cajero a Supervisor y regreso a Cajero para comprobar habilitación y revocación; incluye intento de concesión por campo manipulado y Principal manipulado. Ver anulaciones-y-correcciones.md.

Compilación de producción y TypeScript aprobados. verify-cancellations.mjs aprobado sobre actualización aislada pos-data-14: permiso de Supervisor por migración, ausencia en otros roles, rechazo de concesión manipulada y Principal sin rol permitido, habilitación/revocación por cambio de perfil, anulación mixta y corrección mediante formularios reales, alcance, caja, stock/costos, rollback, concurrencia, reportes y contabilidad. No se modificó la base del negocio.

## Tarjeta compacta de producto en POS — 27/11/2026

Sustituido el panel grande de tarifa y ajuste por una sola fila con cantidad, precio unitario y flecha de selección de tarifa, e importe. Mismo campo para lectura/edición según permiso, sin duplicar precio base ni repetir totales. Selector nativo accesible con opciones de tarifas y sus precios; campo de precio final de solo lectura para usuarios generales. Una línea inferior para mínimo, descuento total y restablecimiento. Se mantienen cantidades con botones y edición directa, reglas de descuento/costo, modo manual con permiso y formularios de entradas.

Validación: compilación de producción y TypeScript aprobados. verify-final-price.mjs aprobado en base aislada pos-data-10: un único input de precio y cantidad por producto en la ficha precargada, ausencia del panel de ajuste anterior y conservación de tarifa/importe/descuento, mínimo al costo, permisos, centavos y cierres. No se modificó la base del negocio. La revisión confirma HTML renderizado y operaciones HTTP; no se realizó inspección visual en navegador en esta iteración.

## Respaldos y análisis de productos — 29/11/2026

Auditoría inicial: solo existía copia manual de la instalación descrita en README y reportes de ventas por factura, entradas, valoración, productos, conteo, caja, pagos y anulaciones. No existía respaldo programado ni agrupación comercial de ventas por producto. Se amplió el módulo existente de Reportes y se añadió mantenimiento de respaldos, sin duplicar ventas ni inventario.

Respaldos: BackupConfig/BackupJob con migración 202611290001_backups y cliente client-backups. Solo settings.manage. Cola persistente, exclusión mediante bloqueo advisory y unique index para un trabajo activo, worker Node por instrumentation con heartbeat, interrupción detectada, horario diario RD y recuperación de fecha vencida, retención 2–90 de completas, estado/historial, descarga e integridad SHA256. pg_dump custom y comprobación pg_restore --list, ZIP con DB/media/imports/manifiesto, copia en staging y rechazo de referencias faltantes/simbólicas. Sin credenciales de conexión ni configuración privada en el ZIP; contiene datos privados de la DB y no está cifrado. Worker habilitado por iniciador local; automatización desactivada hasta guardar configuración por administrador. Binarios EDB 17.12 portables con SHA256 verificado, licencias y script de preparación, sin modificar motor PostgreSQL. Docker/Compose preparados para cliente17 y almacenamiento de imports/backups persistente, pero contenedores no ejecutados aquí.

Reportes soldProducts y movement agregan todas las líneas del filtro antes de limitar productos. Incluyen ventas, anulaciones en fecha propia, reintegro separado de pérdida, correcciones, netos, existencia actual, reposición equivalente a salidas por venta sin restar stock actual. Clasificación configurable de alto/bajo/sin ventas/sin venta neta, inclusión de productos sin actividad, filtros de fecha/sucursal/caja/ubicación/pago, orden, búsqueda y CSV. No sustituyen conteo físico, no generan compras ni movimientos de inventario. Nombres y stock actuales; se excluyen productos creados después del período.

Validación: 137 pruebas automatizadas, compilación de producción y TypeScript aprobados. verify-backups-movement.mjs aprobado en base nueva aislada pos-data-17: netos y reposición, cancelación con/sin reintegro, corrección, devolución de venta anterior sin alterar el período anterior, alto/bajo/cero, alcance, CSV y permisos. Respaldo manual por formulario y descarga real; manifiesto/hash/archivos, anonimato rechazado, servicio automático real con fecha vencida, exclusión, retención, fallo de archivo faltante conserva copias válidas, corrupción detectada/descarga rechazada, trabajo interrumpido recuperado. pg_restore ejecutado en otra base vacía y verificadas ventas, anulaciones, logo y metadata; fotos/importaciones iguales al contenido del ZIP. No se tocó la base del negocio.

Regresión completa verify-floor-regression.mjs aprobada en instalación nueva pos-data-18: importación, saldos/valoración, POS, precio final/permisos, autorizaciones mayoristas, pagos/bancos/cierres, plantillas, catálogo masivo, leyendas y bajas. Las primeras verificaciones descubrieron un retorno SQL void del advisory lock y una limitación de realpath en Windows; se corrigieron usando retorno text y lstat en archivo/carpeta con bloqueo de symlinks. La restauración e integraciones finales pasaron después de las correcciones.

Ver docs/respaldos.md y docs/productos-vendidos-y-movimiento.md. No se desplegó en nube, no se configuró almacenamiento externo ni se realizó una prueba visual de navegador en esta iteración.

## Cotizaciones y apartados — 03/12/2026

Auditoría: el catálogo tenía solicitudes de cotización, pero no documentos comerciales del POS convertibles a venta. Existían Reservation y StockBalance.reserved; se reutilizan para apartados, sin afectar pedidos del catálogo. Migración 202612020001_commercial_documents y cliente client-commercial: documentos, abonos, devoluciones, vínculo con factura y guardas diferidas de integridad. No se modificaron migraciones anteriores.

Regla aceptada: reservar y entregar al saldar. Cotizaciones sin caja, cobro ni reserva; apartado con cliente registrado, anticipo positivo, fecha o cuotas sin interés, recibos históricos y entrega explícita al pagar todo. Sin pérdida de anticipo ni liberación automática al vencer. Cancelación completa por Administrador/Supervisor con devolución por medios originales. Documentos internos sin valor fiscal. Se mantiene mínimo al costo al crear y al entregar; si el costo sube, una entrega rechazada revierte íntegramente y conserva saldo/reserva.

verify-commercial.mjs aprobado en pos-data-21 y nuevamente como parte de verify-commercial-backups.mjs en pos-data-24: formularios HTTP de cotización, factura, apartado, abono y cancelación; precio acordado conservado; cajero sin permiso de edición; reservas, cuotas exactas, anticipo de jornada anterior y cierre intacto; abonos en efectivo/tarjeta y varios bancos, cambio, concurrentes, sobrepago y reintentos; entrega sin recobrar; cancelación, referencias, permisos, efectivo insuficiente, anulación de factura entregada sin doble devolución; quote→apartado, reserva inmutable, apartado vencido cobrado y cancelado; costo aumentado impide entrega sin perder reserva; vencimiento de cotización y rechazo de pagos preaplicados falsos. Asientos balanceados, pasivo 2301 conciliado, inventario y caja comprobados.

verify-floor-regression.mjs aprobado en pos-data-25: importaciones, POS, precios finales y permisos, pagos mixtos, bancos, reportes, cierres, plantilla completa, catálogo masivo, leyendas y bajas. Se actualizó una expectativa del texto del resumen de «Efectivo neto de ventas» a «Efectivo neto recibido», porque los anticipos también son cobros.

verify-commercial-backups.mjs aprobado en pos-data-24: se añadió un apartado abierto y se restauró el respaldo en otra base vacía mediante pg_restore. Documentos, abonos, cancelaciones, devoluciones y reservas comparados íntegramente; reserva activa conservada. También pasaron los controles existentes de medios, importaciones, logo, ventas, retención, integridad, programación, permisos y recuperación de trabajos. No se modificó la base del negocio. Pendiente aceptación visual, móvil e impresora física con el operador.

Validación final: 143 pruebas de 20 archivos aprobadas con dos trabajadores (una ejecución anterior con concurrencia alta agotó el tiempo de una prueba Excel). Compilación de producción y TypeScript aprobados. Se corrigió el alcance createdById de anticipos/devoluciones para el resumen personal del cajero; verify-commercial-scope.mjs aprobado sobre pos-data-24 con la compilación final: el cajero conserva solo sus RD$160 de anticipos y un usuario ajeno obtiene cero. Los filtros de ubicación permanecen aplicados.

## Contraseñas y recuperación local — 03/12/2026

Auditoría inicial: Usuarios y perfiles ya permitía una contraseña nueva al editar otros usuarios, con cierre de sesiones; la cuenta propia y SUPERADMIN estaban excluidos. No había pantalla de cuenta ni recuperación local. Se amplió la funcionalidad existente y se bajó el mínimo a seis caracteres en autenticación, altas, edición y bootstrap. Nuevas páginas Mi cuenta y Usuarios/Contraseña; cambio propio con contraseña actual y confirmación, restablecimiento administrativo sin cambiar perfil/ubicaciones y revocación de sesiones. Un ADMIN no restablece SUPERADMIN; el superadministrador cambia la propia contraseña y puede restablecer otra cuenta SUPERADMIN.

Recuperación preparada desde Mi cuenta mediante reautenticación: código aleatorio de 256 bits, huella SHA-256 en Verification con prefijo exclusivo, diez años, rotación y consumo único. No se necesitó migración ni otra tabla de usuarios. Archivo RECUPERAR-SUPERADMIN.cmd y script local sin endpoint público; exige instalación existente y servidor cerrado, inicia el PostgreSQL de esa instalación en puerto libre temporal, cambia hash, revoca sesiones, consume el código y audita atómicamente; cierre limpio con pg_ctl. No utiliza la clave inicial como puerta de recuperación, no guarda contraseñas nuevas en archivos ni códigos en auditoría. Protecciones de intentos persistentes de cinco por minuto al verificar contraseña actual.

Compilación de producción y TypeScript aprobados; 143 pruebas automatizadas aprobadas. verify-passwords.mjs aprobado en instalación aislada pos-data-27: creación y acceso con seis caracteres, rechazo de cinco, cambio propio HTTP con contraseña errada/correcta y sesiones revocadas, restablecimiento HTTP con confirmación del administrador, rechazo de cajero, ADMIN sin acceso a SUPERADMIN, cambio propio HTTP del SUPERADMIN, generación HTTP del código, hash sin secreto legible, rotación, consumo único, recuperación y acceso posterior, bloqueo de herramienta con servidor en ejecución, auditoría sin claves y límite persistente. Herramienta CLI real ejecutada con servidor detenido sobre pos-data-26 y pos-data-27: recuperación correcta, repetición rechazada, código no mostrado en consola, pg_ctl confirma PostgreSQL detenido. Verificados también puerto temporal automático y salida de error distinta de éxito; se corrigió la interacción con el hook de salida de embedded-postgres. El primer puerto fijo de pruebas devolvía EACCES; el puerto libre automático evita depender de él. Se eliminaron los archivos de entrada con códigos de prueba. La base del negocio y sus contraseñas no se modificaron. La entrada interactiva oculta requiere aceptación manual del operador; la ejecución CLI automatizada se probó mediante stdin privado.

Guía: docs/contrasenas-y-recuperacion-local.md. Es necesario generar y guardar el código antes de olvidar el acceso; sin código ni otra cuenta SUPERADMIN no se habilita un salto de autenticación público. No se configuró recuperación por correo ni se publicó el sistema.

## Herramientas de preparación en nube — 04/12/2026

Evidencia del despliegue: health volvió a ok tras asociar PostgreSQL, pero la consola /app no contenía prisma/schema.prisma, prisma/seed.ts ni scripts/create-admin.ts. Esos false solo describían archivos del contenedor; no probaban ausencia de tablas ni de usuarios. El Dockerfile standalone anterior omitía herramientas de preparación.

Se incluyen Prisma 6.19.3 y TSX como dependencias de ejecución, con sus dependencias de producción, migraciones, cliente generado nativo del builder y módulos necesarios para CLI. Sin actualizaciones de versiones en package-lock. Se excluyen clientes generados del contexto Docker y se generan para Linux en el builder. Nuevos comandos cloud:status (consulta), cloud:migrate (migraciones explícitas) y cloud:setup (migraciones, seed y creación inicial interactiva). El contenedor no inicializa automáticamente al arrancar. Contraseña oculta, confirmación y mínimo seis caracteres; no se usa una clave predeterminada ni se imprime o guarda en texto. Bootstrap transaccional y con bloqueo: no modifica cuentas existentes, crea sucursal/almacén/caja y habilita POS únicamente al crear el primer Superadministrador. Reejecutar conserva su contraseña y configuración.

Guardas: rechazo de historial local, tablas User sin historial Prisma, migración incompleta, historial con archivos faltantes o checksums cambiados; no hay reset, borrado ni recreación de base. No sustituye la conciliación de una importación desde Windows. Errores de conexión se comunican sin imprimir contraseñas. Se conserva auditoría de bootstrap.

Verificación: TypeScript aprobado y 143 pruebas unitarias aprobadas. verify-cloud-tools.mjs aprobado en base PostgreSQL nueva aislada cloud-data-02: status vacío, aplicación real de todas las migraciones mediante Prisma, seed, creación de un único administrador, contraseña de seis caracteres, conexión y acceso HTTP real a login/admin/POS, cero productos/ventas ficticios, repetición sin duplicar ni alterar clave/configuración, migrate sin cambios, rechazo de historial local y credenciales de conexión erradas sin secretos. Primera ejecución detectó un mensaje demasiado detallado de PrismaInitializationError; se corrigió la clasificación y pasó la ejecución siguiente.

Docker Desktop no está iniciado en este entorno, por lo que no se ejecutó la construcción Linux local. Se añadió a GitHub Actions la prueba aislada de preparación y un trabajo que construye la imagen y verifica la importación y presencia de las herramientas en el contenedor. Ese trabajo todavía requiere ejecución en GitHub. No se accedió a la base de DigitalOcean, no se creó allí un usuario, no se hizo push ni despliegue remoto. Falta que el usuario suba los cambios y ejecute cloud:status y cloud:setup desde Console. La persistencia de medios/importaciones/respaldos en App Platform y el procedimiento de recuperación en servidor siguen pendientes; el volumen de PostgreSQL no los resuelve.
