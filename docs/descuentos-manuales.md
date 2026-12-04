# Precio final y descuentos por producto

En el POS, cada producto conserva su tarjeta y su selector de **General 1**, **General 2** y **Mayorista**, cuando estas tarifas están configuradas.

Los usuarios con permiso **Ajustar precio final por producto y aplicar descuentos, respetando el mínimo al costo** pueden escribir el **Precio final RD$ por unidad**. Por ejemplo: tarifa RD$100, precio final RD$80, descuento automático RD$20 por unidad. Con tres unidades, el descuento de la línea es RD$60 y el total RD$240. No hace falta calcular ni escribir cuánto se descuenta.

La tarjeta compacta muestra cantidad, un único precio por unidad y el importe. Edita directamente ese precio si tienes permiso. La flecha junto al precio abre las tarifas disponibles; debajo se muestran una sola vez el mínimo y el descuento total de la línea. **Restablecer** elimina el ajuste y recupera la tarifa elegida. Cambiar de tarifa también elimina el ajuste anterior. El campo de precio final solo reduce la tarifa seleccionada; un precio superior sigue correspondiendo al modo Precio manual y a sus permisos y habilitación del producto.

El ajuste no modifica el precio del catálogo ni los demás productos. Se registra en la factura como descuento en RD$ por unidad, conservando la tarifa original como referencia. No se acumula con otro porcentaje, monto o precio manual.

## Permisos

Administradores y supervisores tienen sales.discount.manual por su perfil. El administrador puede concederlo a otros usuarios desde **Usuarios y perfiles**. Los permisos adicionales se suman al rol; para retirar uno incluido por defecto se debe cambiar el rol y conceder solo las excepciones necesarias.

Los usuarios generales sin ese permiso **solo seleccionan tarifas**. No pueden introducir descuentos adicionales, aunque el producto conserve topes históricos configurados. La pantalla oculta el editor y el servidor rechaza los intentos de enviarlos por otra vía. Una autorización de mayorista no concede este permiso ni el de precio manual. Mayorista sigue requiriendo cliente habilitado, permiso de excepción o aprobación del ticket.

El mínimo de costo más margen sigue siendo obligatorio; actualmente se inicia en 10 %. Aplica después del ajuste, con costo del almacén y mínimo específico del producto si es mayor. Ningún usuario o aprobación puede omitirlo. Falta de costo bloquea la venta.

La corrección de facturas utiliza reglas actuales: un operador sin permiso de ajuste no conserva descuentos adicionales en la nueva factura; debe revisar la tarifa y el total o pedir que intervenga un usuario autorizado. El documento original permanece intacto hasta completar la corrección.

Para ver los cambios, cierra Chico Boy y abre INICIAR-CHICO-BOY.cmd una sola vez.
