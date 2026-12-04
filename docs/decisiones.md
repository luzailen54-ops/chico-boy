# Decisiones de la entrega inicial

## Límites

La aprobación cubre comenzar la fase 1. La entrega se amplió a una aplicación local utilizable: catálogo, administración de marcas/categorías/productos, entradas de inventario, carrito, pedidos y configuración de contacto. No representa la plataforma integral terminada. README.md detalla las funciones disponibles y los módulos pendientes.

## Autenticación y permisos

Better Auth maneja credenciales y sesiones con su adaptador Prisma. Los permisos comerciales viven en tablas propias, para permitir varios roles y alcances por ubicación. El registro público está deshabilitado y el superadministrador inicial se crea por bootstrap local. No se implementa recuperación por correo sin un proveedor configurado.

El servidor consulta roles actuales en cada operación. Desactivar un módulo conserva los datos. Toda nueva operación requiere permiso explícito y módulo habilitado. Los permisos de lectura general de inventario solo existen para administrador y superadministrador; los demás requieren ubicaciones asignadas.

## Datos comerciales

Código del producto normalizado en mayúsculas y sin espacios exteriores en los futuros servicios de catálogo/importación. Restricción de unicidad normalizada también en la migración SQL.

Categorías jerárquicas: validar ciclos en el servicio, además de la restricción que impide ser padre de sí misma.

Precios en Decimal(14,2), moneda DOP y fechas UTC. Cantidades enteras para unidades comerciales de fase 1. Una venta por peso o fracción requeriría ajustar el modelo antes de habilitarla.

Existencias por ubicación, movimientos firmados y reservas independientes. No implementar escrituras de cantidades fuera de un servicio transaccional de inventario. Los documentos contabilizados y movimientos deberán conservarse y corregirse mediante reversión; esas operaciones no están expuestas todavía.

Pedidos con copia de nombre, Código del producto y precio. Carrito y WhatsApp no generan movimientos ni pagos. Las ventas y cobros tendrán entidades propias en una migración futura.

## Versiones

Prisma 6.19.3 se utiliza con el adaptador de Better Auth y un cliente generado en ruta explícita. Las dependencias quedan fijadas por `package-lock.json`. Se actualizó Vitest y se fijó deepmerge-ts 8.0.2 para corregir los avisos detectados al instalar; generación, compilación y pruebas deben validar la compatibilidad.

## Publicación

Pendientes: proveedor de alojamiento, dominio, logo/banners, almacenamiento S3 para despliegues distribuidos, correo transaccional y política de respaldos. Las fotos del modo local se guardan persistentemente en .local/media, fuera del directorio público. En Docker se conserva ese directorio en un volumen. No se publica ni se simulan ventas con esta entrega.


## Cambio de prioridad a POS — 20 de noviembre de 2026

Se implementa el primer circuito POS descrito en docs/pos.md. Cada empresa utiliza una base de datos independiente: se evita compartir tablas históricas sin aislamiento entre empresas. Dentro de la base hay empresa, sucursales, ubicaciones, cajas y sesiones. No se implementó SaaS multiempresa ni publicación en red.

Ventas y entradas son documentos propios, con copias de Código del producto, nombre, precio y costo; no se reutilizan pedidos como ventas. Operaciones transaccionales, claves idempotentes, bloqueos ordenados de saldos y bloqueo de sesión coordinan stock y cierre de caja. Las sesiones abiertas tienen índices únicos parciales por caja y usuario. Los documentos nuevos y asientos son inmutables; triggers diferidos exigen asientos completos y balanceados.

Costo promedio ponderado por ubicación, cuatro decimales; importes contables a centavos. Se concilia la valoración con el diario: el costo de salida es la diferencia de valor del saldo antes/después, y diferencias de redondeo en entradas tienen cuenta propia. Saldos históricos desconocidos no se suponen gratuitos; requieren valoración inicial explícita. Entradas nuevas se contabilizan pendientes de pago; pagos y cuentas corrientes completas quedan pendientes.

Reportes registrados en un módulo ampliable; fechas dominicanas inclusivas, filtros y CSV protegido. Valoración y conteo son actuales, no reconstrucciones históricas. El precio de valoración a la venta es el regular establecido; la caja cobra el promocional si existe.

Los comprobantes son internos. No se implementan impuestos fiscales ni se asignan NCF/e-CF. La integración fiscal tendrá documentos y estados propios en otro módulo. Next.js se actualizó a 16.4.6, Zod a 4.6.7 y Effect transitivo a 3.22.1 para corregir los avisos detectados.
