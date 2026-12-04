# Preparación de un piloto del POS

El circuito actual incluye productos, importación y recepción al costo, inventario, apertura de caja, venta y descuentos por línea, cobros mixtos, comprobante, anulación/corrección completa, reportes y cierre. Es una base para un piloto controlado de una caja, con acompañamiento. El objetivo ahora es validar ese circuito con operaciones representativas, no añadir módulos sin comprobar el uso diario.

## Antes de cobrar operaciones reales

1. **Respaldo y restauración comprobados.** Ya existe la herramienta de respaldos manuales/automáticos dentro del sistema, con integridad y restauración de prueba en base aislada. Falta que el negocio active su horario y retención, guarde una copia fuera del equipo y valide su propio procedimiento de recuperación. Incluir base de datos, imágenes, configuración y secretos con acceso protegido. Los logos nuevos están en la base; las fotos de productos siguen en archivos.
2. **Jornada completa de aceptación.** Inventario inicial validado, recepción, apertura con fondo, efectivo con cambio, tarjeta, transferencia, pago mixto, descuento con y sin autorización, corrección, anulación, devolución y cierre. Incluir cotización, apartado con anticipo, abonos en otra jornada, entrega al saldar y cancelación con devolución. Comparar caja, bancos, inventario y reporte. Guardar el resultado y las incidencias.
3. **Impresora y móvil reales.** Probar el logo y textos largos, varias líneas, descuento y pago mixto en POS80-01 V7. Probar otro ancho si se usará, carta y el teléfono del operador. Perfiles de diseño disponibles; conexión, controlador, corte y gaveta aún requieren verificación.
4. **Usuarios y operación.** Una cuenta por operador, permisos mínimos, responsables de aprobaciones, regla de diferencias de caja y procedimiento cuando falle la conexión o el equipo. No existe venta sin conexión confirmada: no prometer funcionamiento offline.
5. **Despliegue seguro.** Aún pendiente: HTTPS, dominio, secretos de producción, migración controlada, almacenamiento persistente de respaldos, copia fuera del servidor, monitoreo y recuperación. El iniciador local no publica el sistema ni debe exponerse a internet directamente.
6. **Alcance del comprobante.** Hoy se emiten comprobantes internos sin NCF/e-CF. La configuración del logo y RNC no activa facturación fiscal. El módulo correspondiente se mantiene pendiente.

## Siguiente ciclo funcional

- Movimientos de efectivo ajenos a ventas: ingresos, retiros, depósitos y gastos de caja, con motivo y permiso, reflejados en el cierre. Hoy el esperado contempla apertura, cobros y devoluciones de ventas y anticipos de apartados; aplicar un anticipo al entregar no vuelve a sumar efectivo.
- Devoluciones parciales: hoy hay anulación completa y corrección; no un flujo específico para devolver solo algunas unidades con reembolso parcial.
- Pagos a proveedores, cuentas por pagar/cobrar, compras con vencimiento y gastos. Hay asientos automáticos iniciales, pero no contabilidad completa ni conciliación bancaria operativa.
- Transferencias entre almacenes y control formal de diferencias del conteo físico.
- Registro organizado de incidencias del piloto: fecha, usuario, operación, referencia de factura, resultado esperado/real, prioridad y resolución. Evitar publicar contraseñas o datos de clientes en los reportes de fallos.

El paso inmediato recomendado es respaldo/restauración, configurar la impresora y ejecutar la jornada de aceptación. El despliegue en nube viene después de elegir el entorno y verificar estos procedimientos. No se ha desplegado ni contratado ningún servicio en esta etapa.
