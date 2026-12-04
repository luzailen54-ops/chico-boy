# Evaluación de anulaciones y correcciones

Actualización: el flujo completo de anulación total y corrección atómica está implementado. Consulta docs/anulaciones-y-correcciones.md. Lo que sigue conserva la evaluación de diseño previa.

Estado al realizar la evaluación: PosSale, PosSaleItem, PosPayment y los asientos contabilizados son inmutables por disparadores de base de datos. La interfaz ofrece consulta e impresión de la venta pero no anulación ni devolución. Es viable añadir documentos de reversión vinculados al original; no se debe quitar la inmutabilidad ni borrar comprobantes.

Alcance propuesto, pendiente de implementación:

- Anulación total por usuario con permiso específico, motivo obligatorio y confirmación del detalle. El cajero puede solicitar aprobación; el supervisor verifica sucursal y caja autorizadas.
- Reposición de mercancía en la ubicación original mediante movimientos inversos y ajuste de valoración consistente con el costo original; mercancía no recibida o dañada exige tratamiento explícito, no reposición automática sin confirmación.
- Reversión contable vinculada al asiento original; no editar asientos históricos.
- Registro de devolución de dinero por medio y banco, en especial pagos mixtos. Nunca devolver más de lo pendiente ni duplicar una reversión en reenvíos/concurrencia. Una reversión bancaria no ejecuta por sí misma una transferencia real; se registra su operación y referencia.
- Una caja cerrada conserva su esperado/contado y diferencia. Si hay devolución posterior, registrar el movimiento de devolución en una caja actualmente abierta y autorizada, enlazando la factura original.
- Corrección comercial de una venta cobrada: anular y emitir la venta correcta con referencia entre documentos. Una futura devolución parcial requiere detalle por unidades, control del máximo ya devuelto y descuentos originales.
- Informes: ventas brutas, anulaciones/devoluciones y ventas netas; cantidades e importes por fecha de venta y por fecha de reversión claramente separados. Dashboard, cobros, CSV y cierres deben consumir los nuevos movimientos, incluyendo salidas de efectivo.
- Pruebas necesarias: repetición, concurrencia, distintos alcances, cajas cerradas, reservas, pagos mixtos y arqueo, inventario/costo, contabilidad balanceada y trazabilidad completa.

El sistema utiliza comprobantes internos; este diseño no implementa documentos fiscales ni conexión con DGII. La futura integración fiscal requerirá su propio flujo de documentos.
