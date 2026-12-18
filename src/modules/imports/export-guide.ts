export const GUIDE_SHEET="Leyenda";
export const GUIDE_MARKER="CHICO BOY · LEYENDA DE CAMPOS";
export const PORTABLE_CATALOG_GUIDE="CATÁLOGO · LEYENDA DE CAMPOS";
export type FieldGuide={meaning:string;requirement:string};
const optional="Opcional; vacío conserva el valor actual.";
export const FIELD_GUIDE:Record<string,FieldGuide>={
 "Código del producto":{meaning:"Identificador único del artículo. Conserva los ceros iniciales; no lo sustituyas por la descripción.",requirement:"Obligatorio para identificar el producto."},
 "Descripción del producto":{meaning:"Nombre comercial del artículo, de 2 a 160 caracteres. Ejemplo: Máquina de corte inalámbrica.",requirement:"Obligatorio solo para crear productos nuevos."},
 "Nombre":{meaning:"Nombre comercial del producto.",requirement:"Necesario para crear un producto en la importación de catálogo."},
 "Nombre de la marca":{meaning:"Nombre visible de la marca en la empresa de origen. Se usa al buscar coincidencias o al crearla en destino.",requirement:optional},
 "Nombre de la categoría":{meaning:"Nombre visible de la categoría en la empresa de origen. Se usa al buscar coincidencias o al crearla en destino.",requirement:optional},
 "Versión de catálogo":{meaning:"Identifica la estructura del catálogo para transferirlo entre instalaciones.",requirement:"Conserva el valor exportado."},
 "Producto":{meaning:"Nombre del artículo al que pertenece el saldo exportado.",requirement:"Consulta; el código identifica el producto."},
 "Cantidad":{meaning:"Unidades físicas que deseas cargar. Sumar añade esta cantidad; Reemplazar la utiliza como existencia final. Vacío conserva el saldo; un cero escrito sí se procesa.",requirement:"Opcional. Indica unidades enteras solo si deseas cargar existencias."},
 "Costo unitario":{meaning:"Lo que cuesta una unidad en RD$, hasta cuatro decimales. No es el precio de venta. Sumar calcula costo promedio; Reemplazar usa el costo del archivo.",requirement:"Necesario al cargar cantidades positivas; no se exige al conservar existencias."},
 "Precio general 2":{meaning:"Segunda tarifa general por unidad en RD$. Aparece en el POS si está configurada. Respeta el costo más el mínimo, también después de descuentos.",requirement:"Opcional; vacío conserva el valor actual."},
 "Mínimo sobre costo %":{meaning:"Mínimo adicional por producto, calculado sobre costo. Solo puede elevar el porcentaje de Empresa y cajas. Costo 100 con 10 % exige precio final 110. No es margen sobre el precio de venta.",requirement:"Opcional; vacío conserva. Entre 0.01 y 1000 %."},
 "Precio de venta":{meaning:"Precio regular de una unidad en RD$, con hasta dos decimales. Se comparte entre sucursales.",requirement:"Opcional. Un producto nuevo sin precio inicia en cero, con advertencia."},
 "Precio regular":{meaning:"Precio de venta habitual por unidad en RD$, con hasta dos decimales.",requirement:"Obligatorio al crear en catálogo. Si relacionas esta columna, no dejes precios vacíos."},
 "Precio al por mayor":{meaning:"Precio por unidad para clientes mayoristas registrados o ventas con permiso/autorización.",requirement:optional},
 "Descuento máximo general %":{meaning:"Porcentaje máximo de descuento para tarifa general. Ejemplo: 10 permite hasta 10 %. Cero desactiva este tope adicional.",requirement:optional},
 "Descuento máximo mayorista %":{meaning:"Porcentaje máximo de descuento sobre la tarifa mayorista. No se suma al descuento general.",requirement:optional},
 "Descuento máximo general RD$ / unidad":{meaning:"Máximo a descontar en RD$ por cada unidad a tarifa general. Si también hay tope porcentual, se respeta el menor importe permitido.",requirement:optional},
 "Descuento máximo mayorista RD$ / unidad":{meaning:"Máximo a descontar en RD$ por unidad a tarifa mayorista. Si hay tope porcentual, se respeta el menor.",requirement:optional},
 "Permitir precio manual":{meaning:"Sí/no. Habilita precio manual para este producto, siempre con permiso directo del usuario y respetando el precio mínimo al costo.",requirement:optional},
 "Activo en POS":{meaning:"Sí/no. Activo permite utilizar el producto; inactivo lo retira del POS y del catálogo público.",requirement:optional},
 "Activo":{meaning:"Sí/no. Inactivo retira el producto del POS y del catálogo público.",requirement:"Opcional en la importación de catálogo."},
 "Disponible en catálogo":{meaning:"Sí/no. Controla la publicación pública, no la cantidad disponible. No oculta del POS. Los productos nuevos son visibles por defecto; los existentes conservan su valor si está vacío.",requirement:optional},
 "Visible":{meaning:"Sí/no. Publica u oculta en el catálogo público. La marca, categoría y producto también deben estar activos.",requirement:"Opcional en la importación de catálogo."},
 "Destacado":{meaning:"Sí/no. Destaca el artículo en el catálogo público. No lo publica ni activa por sí solo.",requirement:optional},
 "Marca":{meaning:"Nombre o identificador de la marca. En la revisión del catálogo puedes crear las faltantes, asignar otra marca o dejar los productos como Sin marca.",requirement:"Inclúyela para los productos nuevos del catálogo. Opcional en inventario."},
 "Categoría":{meaning:"Nombre o identificador de la categoría. En la revisión del catálogo puedes crear las faltantes, asignar otra categoría o dejar los productos como Sin categoría.",requirement:"Inclúyela para los productos nuevos del catálogo. Opcional en inventario."},
 "Precio promocional":{meaning:"Precio especial por unidad en RD$; no puede superar el regular. En inventario: vacío conserva y QUITAR elimina. En importación de catálogo: una columna relacionada con celda vacía elimina la promoción.",requirement:"Opcional; revisa la regla de vacío según el tipo de carga."},
 "Descripción corta":{meaning:"Resumen comercial de hasta 300 caracteres. En inventario, vacío conserva; en importación de catálogo una celda relacionada vacía borra el texto.",requirement:"Opcional."},
 "Descripción detallada":{meaning:"Información adicional, presentación o características, hasta 10.000 caracteres. Vacío conserva en inventario.",requirement:optional},
 "Descripción":{meaning:"Descripción detallada del producto para el catálogo. En esta importación una celda relacionada vacía borra el texto.",requirement:"Opcional."},
 "URL corta":{meaning:"Identificador de la página pública; único, en minúsculas, números y guiones. Ejemplo: maquina-wahl-001.",requirement:optional},
 "URL":{meaning:"Identificador único de la página del producto. Usa minúsculas, números y guiones. Si falta para un producto nuevo, se genera a partir del nombre y código.",requirement:"Opcional."},
 "Ubicación":{meaning:"Almacén o punto al que pertenece este saldo. Un producto puede tener una fila por ubicación.",requirement:"Consulta. El almacén de una carga se selecciona en el sistema."},
 "Existencia":{meaning:"Cantidad registrada en este almacén después de entradas y salidas. Las ventas y bajas descuentan unidades. No significa que ya se haya hecho un conteo manual.",requirement:"Saldo de consulta. Si lo usas para una carga, se relaciona con Cantidad y se respeta el modo elegido."},
 "Físico":{meaning:"Unidades que el sistema registra en esta ubicación, incluidas las reservadas. No significa que ya se haya realizado un conteo físico manual.",requirement:"Saldo de consulta; para cargarlo usa Cantidad o relaciona esta columna con Cantidad física."},
 "Reservado":{meaning:"Unidades del saldo físico apartadas mediante reservas registradas; no están libres para vender. Los apartados con anticipo sí reservan mercancía; las solicitudes del catálogo público y cotizaciones no.",requirement:"Saldo de consulta. No se importa como cantidad física."},
 "Disponible":{meaning:"Unidades libres para vender: Físico − Reservado. Ejemplo: 10 físicas − 3 reservadas = 7 disponibles. No representa otra existencia que deba sumarse.",requirement:"Resultado de consulta; no sustituye la cantidad física al importar."}
};
