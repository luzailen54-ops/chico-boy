# Precios, descuentos aprobados y perfiles

## Preparación

Cierra la ventana donde se ejecuta Chico Boy y vuelve a abrir INICIAR-CHICO-BOY.cmd. El iniciador aplica la ampliación de la base sin borrar productos, existencias ni ventas anteriores.

En **Productos → Editar**, cada artículo puede tener:

- Precio al por mayor en DOP (opcional).
- Descuento máximo general y descuento máximo mayorista, en porcentaje o monto RD$ por unidad, con hasta dos decimales.
- Permitir precio manual, desactivado de forma predeterminada.

Los descuentos son topes aprobados, no descuentos automáticos. También pueden expresarse en montos por unidad; si se configuran porcentaje y monto, se respeta el menor. Consulta la guía de búsqueda, descuentos en RD$ y pago mixto para ejemplos. Los topes históricos no habilitan descuentos para usuarios generales: todo ajuste requiere permiso directo de descuento manual. El porcentaje general se calcula sobre el precio vigente, incluida una promoción si existe. El porcentaje mayorista se calcula sobre el precio al por mayor. No se añade descuento a un precio manual.

Las mismas reglas pueden configurarse opcionalmente durante **Entradas de mercancía**. Abre el apartado de precios de la línea y marca Actualizar reglas. Los campos vacíos conservan su configuración anterior. Requiere permiso de catálogo o de configuración de precios en entradas.

En la **importación de inventario**, la plantilla incluye columnas opcionales de precio al por mayor, descuento máximo general %, descuento máximo mayorista % y permitir precio manual (sí/no). Relaciona solo las que quieras actualizar. Celdas vacías conservan los valores; cero elimina el descuento aprobado y no deshabilita por sí mismo la tarifa. Para deshabilitar precio manual usa no. La vista previa describe los cambios; se guardan con el resto del lote en la misma transacción y quedan auditados.

## Clientes

En **Clientes**, crea o edita el registro y marca Cliente al por mayor si corresponde. En el POS selecciona el cliente registrado. Un nombre escrito manualmente no acredita condición mayorista. Si el cliente está inactivo no se puede utilizar su registro para vender.

## Usuarios y perfiles

En **Usuarios y perfiles**, crea usuarios con su correo, contraseña de al menos 6 caracteres, perfil y ubicaciones de trabajo. El cajero utiliza únicamente las tarifas configuradas; no introduce descuentos adicionales. El supervisor tiene permiso para aprobar excepciones, aplicar precio manual en productos habilitados y utilizar tarifa mayorista como excepción.

El administrador puede conceder permisos adicionales individuales:

| Permiso | Efecto |
|---|---|
| Aplicar descuentos manuales | Permite escribir descuentos sin tope previo, respetando el mínimo al costo |
| Cambiar precios manualmente | Permite precio manual solo en productos habilitados |
| Aplicar tarifa mayorista sin cliente mayorista | Permite la excepción directamente, sin cambiar la clasificación del cliente |
| Aprobar solicitudes | Autoriza tickets de otros usuarios en ubicaciones asignadas |
| Configurar precios en entradas | Permite cambiar reglas opcionales al recibir mercancía |
| Administrar clientes | Permite crear clientes y mantener su condición mayorista |

Los permisos adicionales se suman a los del perfil; desmarcarlos no elimina un permiso que el perfil ya concede. Para quitar permisos de supervisor, cambia al perfil Cajero y concede únicamente las excepciones necesarias. Guardar cambios cierra las sesiones anteriores del usuario, que deberá iniciar sesión de nuevo. La cuenta propia y el superadministrador principal se conservan protegidos en esta pantalla.

## Precio mínimo y tarifas

General 1, General 2 opcional y Mayorista respetan costo más el mínimo configurado. El valor inicial es 10 % sobre costo. El producto puede elevarlo. Aplica después de todos los descuentos; ningún usuario ni aprobación lo omite. Consulta precio-minimo-y-tarifas.md.

## Venta y autorización

1. Selecciona cliente y productos en el POS.
2. Elige la tarifa por línea. Solo aparecen tarifas mayoristas configuradas para ese artículo.
3. Si tienes permiso de ajuste, escribe el Precio final RD$ por unidad. El descuento se calcula automáticamente respecto a la tarifa elegida. Sin ese permiso solo puedes seleccionar General 1, General 2 o Mayorista. Siempre se respeta el mínimo al costo.
4. Solo si el producto permite precio manual y tu usuario tiene permiso directo podrás seleccionarlo. Los demás usuarios utilizan tarifas preseleccionadas; una autorización no habilita precio manual.
5. Si elegiste mayorista para un cliente no habilitado y no tienes permiso de excepción, escribe el motivo y pulsa Solicitar autorización. Esa aprobación no concede permiso para editar precios.
6. El supervisor entra con su propia cuenta a **Autorizaciones**, revisa cliente, productos, cantidades, tarifa, precios, descuentos, importes y motivo, y aprueba o rechaza. En una sola computadora puede usar otro navegador o una ventana privada para conservar la sesión del cajero.
7. El cajero pulsa Comprobar aprobación y cobra cuando la solicitud esté aprobada.

Cada autorización dura 15 minutos desde su solicitud, corresponde al ticket exacto y se consume una sola vez. Cambiar cliente, productos, cantidades, tarifa, precio, descuento o reglas del catálogo obliga a solicitar otra. Se vuelve a comprobar que el supervisor conserve sus permisos y su acceso a la ubicación. Nadie puede aprobar su propia solicitud.

El ajuste de precio final requiere permiso directo. Una aprobación no habilita edición de precios ni descuentos adicionales al cajero. El descuento global libre se sustituyó por descuentos controlados por línea. La venta guarda tarifa, descuento por producto, cliente y autorización; el ticket muestra descuentos e importes. Las decisiones y cambios quedan auditados.

Los descuentos no se aplican automáticamente. Los administradores y supervisores pueden introducirlos al vender, sin configurar topes previos. Consulta descuentos-manuales.md.

