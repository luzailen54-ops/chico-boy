# Contraseñas y recuperación local

## Cambiar tu propia contraseña

Entra en **Mi cuenta** desde el menú o pulsa tu nombre en la barra superior. Funciona para todos los perfiles, incluido el Superadministrador. Escribe la contraseña actual, la nueva y su confirmación. Se aceptan de **6 a 128 caracteres**, sin exigir combinaciones de mayúsculas, números o símbolos. No se permite una contraseña compuesta solo de espacios.

Guardar cierra todas las sesiones de esa cuenta, incluida la actual. Vuelve a entrar con la contraseña nueva. Se conservan roles, ubicaciones, ventas y cajas abiertas. El archivo ACCESO-LOCAL.txt conserva el acceso inicial: después de cambiar la contraseña, la que aparece allí ya no será válida. El sistema no escribe la nueva contraseña en archivos de texto.

## Restablecer la contraseña de otro usuario

En **Usuarios y perfiles**, busca al usuario y pulsa **Contraseña**. Confirma tu propia contraseña para autorizar el cambio, escribe la nueva y repítela. Se requiere el permiso de administrar usuarios. Se cierran las sesiones del destinatario y se registra quién realizó el cambio, sin registrar las contraseñas.

Un Administrador no puede restablecer la contraseña de un Superadministrador. El Superadministrador cambia la propia en Mi cuenta; si hay otro Superadministrador, este puede restablecerla desde Usuarios y perfiles. La protección de roles de la cuenta principal se mantiene. La edición habitual de otros usuarios sigue permitiendo una contraseña nueva opcional; también admite seis caracteres y cierra sus sesiones.

## Preparar la recuperación antes de necesitarla

Dentro de **Mi cuenta**, el Superadministrador verá **Recuperación local del superadministrador**:

1. Confirma tu contraseña actual y pulsa **Generar nuevo código de recuperación**.
2. Descarga o copia el código. Guárdalo en un lugar privado fuera de la carpeta del programa, por ejemplo un gestor de contraseñas o un USB custodiado.
3. No lo compartas: permite cambiar tu contraseña desde el equipo servidor. Solo se muestra al generarlo. Si sales sin guardarlo, genera otro.

El código tiene 256 bits aleatorios y se conserva en la base únicamente su huella SHA-256, no el código legible. Cada cuenta tiene un código vigente: generar otro invalida el anterior. Vence en diez años y es de un solo uso. Cambiar tu propia contraseña normalmente conserva el código; un restablecimiento administrativo lo invalida. Los respaldos contienen la huella, no el código original. Restaurar un respaldo antiguo también restaura el estado anterior de recuperación: genera otro código después de restaurar.

## Recuperar si olvidaste la contraseña

Se ejecuta **en el equipo que guarda .local/database**, sin internet ni correo:

1. Cierra Chico Boy desde su ventana de inicio. No basta con cerrar la pestaña del navegador.
2. En la carpeta chico-boy, abre **RECUPERAR-SUPERADMIN.cmd**.
3. Escribe el correo de tu Superadministrador, el código privado y una contraseña nueva de al menos seis caracteres, dos veces. El código y la contraseña no se muestran mientras los escribes.
4. Si termina correctamente, abre **INICIAR-CHICO-BOY.cmd** e inicia sesión con la nueva contraseña.
5. En Mi cuenta genera y guarda un nuevo código: el utilizado ya no sirve.

La herramienta comprueba que existe una instalación, rechaza ejecutarse con PostgreSQL abierto y no inicializa una base nueva. Solo actúa sobre una cuenta activa con rol Superadministrador y código vigente. No depende de la contraseña inicial de config.json ni de ACCESO-LOCAL.txt. Actualiza el hash de acceso, revoca sesiones, consume el código y deja auditoría en una única transacción. Al terminar cierra PostgreSQL mediante pg_ctl.

Si también perdiste el código, no existe un botón público ni una contraseña maestra para saltarse esta comprobación. Necesitarás asistencia sobre la instalación y verificar quién administra el equipo. Por eso conviene preparar y guardar el código ahora. Protege también el acceso de Windows al equipo y a sus respaldos.

Los intentos de verificar la contraseña actual en estas herramientas tienen un límite persistente de cinco por minuto por usuario. El acceso por correo/contraseña conserva su límite existente. Las cuentas desactivadas no pueden utilizar estos cambios.
