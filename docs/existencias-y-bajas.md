# Existencias y bajas de mercancía

La existencia es la cantidad registrada en cada almacén después de sus entradas y salidas. Una venta, una baja o una transferencia de salida reduce ese saldo; una entrada lo aumenta. El conteo físico sirve para comprobarlo, no es otro saldo que deba sumarse.

Inventario, exportación de inventario y reportes de valoración muestran una sola columna Existencia. Reservado y disponible se retiraron de esa presentación porque la operación actual no utiliza un flujo visible de apartados. Se conservan las protecciones de integridad internas para no borrar compromisos históricos que pudieran existir; no se crearon ni liberaron reservas con este cambio. Los archivos anteriores siguen reconociéndose.

## Permiso

Administradores y superadministradores pueden dar bajas por defecto. Para otro usuario, entra en Usuarios y perfiles > Editar, marca Dar de baja mercancía en almacenes autorizados, asigna sus almacenes y guarda. El usuario debe volver a iniciar sesión porque cambiar sus permisos cierra las sesiones anteriores. El permiso de registrar entradas no concede por sí solo el permiso de dar bajas.

## Uso

En Inventario > Dar de baja mercancía, o en el menú Bajas de mercancía:
1. Selecciona un almacén autorizado y busca por código o descripción.
2. Selecciona el producto, incluso si está inactivo, siempre que tenga existencia.
3. Indica una cantidad entera positiva y el motivo: daño, vencimiento, pérdida, consumo interno, diferencia de conteo u otro.
4. Explica la causa; la referencia de soporte es opcional.
5. Revisa la existencia resultante y confirma la salida.

La baja reduce existencia, registra un movimiento negativo, conserva producto y costo promedio, crea asiento al costo contra inventario y guarda auditoría con usuario, fecha, motivo, producto, cantidad y saldos anterior/final. No registra venta, cobro ni salida de caja. El historial permite búsqueda y paginación por los almacenes autorizados. La valoración usa la diferencia entre el valor del saldo anterior y el final para conservar la conciliación en centavos.

No se permite superar la existencia, afectar compromisos previos, usar un almacén ajeno o inactivo ni dar salida a mercancía sin costo conocido. El costo real cero está permitido. Reenviar la misma baja no duplica unidades; la misma referencia interna con datos distintos se rechaza. Todas las escrituras son una transacción: un fallo contable cancela también saldo, documento y auditoría.

Los documentos y movimientos de baja registrados son inmutables, al igual que los asientos. No existe todavía una función de reversión de bajas; revisa el detalle antes de confirmar. Este flujo no anula facturas ni elimina productos.
