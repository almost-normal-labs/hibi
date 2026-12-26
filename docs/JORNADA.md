# Hibi Jornada

El punto de partida es [main · daa25c1](https://github.com/erickxsan/hibi/commit/daa25c132f54a29db7a77b0b5c57cb5e0c06ecb5), del 23 de noviembre de 2026. El paquete indica 1.0.0. Para identificar con precisión la base usé el commit. La revisión inicial se hizo sobre otra copia, que carecía de 175 commits presentes en main. Las imágenes de esta entrega comparan main y la rama local `hibi/jornada`.

## Para probarla en Windows

En la carpeta Aplicacion, abre **Probar con ejemplos.cmd**. Requiere Node.js 22 o 24. Conserva abierta la consola mientras usas la aplicación. El ejemplo tiene 18 alumnos ficticios, tres grupos y una clase individual. Se genera la primera vez y ajusta el horario al día de apertura. Los saldos y las fechas pueden variar respecto de las imágenes del 12 de diciembre.

1. En **Clases**, pulsa **Todos presentes** y **Solo lista**. Cambia una asistencia a ausente y comprueba el importe pendiente. Guarda el borrador y cambia de sesión.
2. Vuelve a la sesión y activa **Tarea**. Escribe una actividad y una calificación. **Guardar solo notas** registra la evaluación. Para guardar asistencias y cargos usa **Guardar clase**.
3. En **Pagos**, busca a Renata Ávila y registra un abono de $30 por transferencia. Al volver a abrir el saldo podrás liquidar los $105 restantes. En **Movimientos** aparecen los dos cobros.
4. En **Comunidad**, abre a Alma Pérez para consultar sus calificaciones, revisar pagos o programar una clase individual.

**Abrir Hibi.cmd** usa otro espacio local, vacío la primera vez. Los registros se guardan en el navegador y perfil que elijas. La demo usa el puerto 4198 y la copia para empezar desde cero usa el 4197, ambos en 127.0.0.1. Usa el mismo acceso y navegador para volver a tus datos. Borrar los datos del sitio elimina ese espacio. Descarga una copia antes de reemplazarlo o cambiar de equipo.

## Qué pasó con las 21 recomendaciones

| N.º | Flujo             | Decisión en esta versión                                                                                                                                                                                                                             |
| --- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01  | Clase individual  | Se conserva el selector para una persona de main y se añade el acceso desde su ficha, incluso si pertenece a un grupo.                                                                                                                               |
| 02  | Calificaciones    | Se puede escribir la nota sin marcar asistencia. Guardar solo notas envía únicamente calificaciones modificadas y deja el pase de lista pendiente.                                                                                                   |
| 03  | Asistencia        | Se parte de la lista sin marcar de main. Se añaden Todos presentes, marcar al resto y filtrar por revisar. Una ausencia sigue sin generar cargo.                                                                                                     |
| 04  | Cambio de sesión  | Guardar borrador conserva cada sesión en memoria. El aviso de descarte protege cambios pendientes. Si cambia la copia remota, se mantiene el tratamiento de conflictos.                                                                              |
| 05  | Abonos            | Cobrar anticipa el saldo y permite elegir fecha y método. Los pagos parciales de una clase conservan movimientos separados. Una fecha histórica desconocida requiere revisión.                                                                       |
| 06  | Saldos            | Pagos incluye adeudos de inactivos, permite filtrar por estado y distingue lo vencido del total. Al seleccionar vencidos solo se ofrecen los cargos vencidos. Se respeta el alcance de grupos archivados.                                            |
| 07  | Hoy               | Se conserva la agenda por sesión de main con sus estados y se añaden accesos a programar y cobrar.                                                                                                                                                   |
| 08  | Contexto          | Se abre el grupo o alumno seleccionado en la operación correspondiente. Al volver con Atrás, Pagos y Comunidad recuperan los filtros y la posición de la ventana durante la sesión. Los paneles con desplazamiento interno pueden abrirse al inicio. |
| 09  | Pase de lista     | Solo lista oculta cobro y nota. El resumen muestra avance, cobrado y pendiente. Tras registrar se ofrece avanzar si hay otra sesión.                                                                                                                 |
| 10  | Historial         | Se mantiene el historial agrupado de main con edición por sesión. Limpiar filtros muestra cuántos criterios están activos y restablece la búsqueda.                                                                                                  |
| 11  | Periodos          | Pagos separa el saldo al corte de los movimientos por periodo, ordena la deuda por antigüedad y permite anticipar mensualidades disponibles.                                                                                                         |
| 12  | Pronóstico        | Proyección presenta por separado cobros reales, mensualidades pendientes y clases previstas. Muestra el supuesto de asistencia completa. Análisis conserva los informes de main.                                                                     |
| 13  | Menú              | En teléfono quedan Inicio, Clases, Comunidad, Pagos y Seguimiento. Ajustes se abre con el engrane superior. En escritorio tiene su propio enlace.                                                                                                    |
| 14  | Tableta           | Barra lateral compacta, agenda semanal plegable y campos de registro adaptados al espacio.                                                                                                                                                           |
| 15  | Primer uso        | Se mantiene el tutorial de main. Al salir sin registros, Inicio ofrece clases individuales o crear un grupo.                                                                                                                                         |
| 16  | Ficha             | El directorio muestra saldo y la ficha enlaza con pagos, calificaciones y clase individual. Se conservan los detalles de asistencia y el cobro de main. Las acciones de archivo y eliminación siguen en el editor.                                   |
| 17  | Menús y controles | Se reutilizan los diálogos, selectores y navegación de main. Los botones de vista rápida indican su estado y la agenda anuncia si está abierta. Hay filtros que se aplican al seleccionar.                                                           |
| 18  | Respaldo          | La validación y la confirmación de main se complementan con el recuento de horarios y la descarga de la copia actual antes de reemplazar.                                                                                                            |
| 19  | Idioma y fechas   | Se añaden traducciones de las acciones, plurales de asistencia, fecha de cobro y corte visible. Main usa la fecha operativa y periodos de informe.                                                                                                   |
| 20  | Integrantes       | El grupo distingue activos e inactivos. Se conserva el guardado explícito de integrantes y la elección de alcance al editar una clase.                                                                                                               |
| 21  | Recuperación      | Se conecta la recuperación por correo del formulario de contraseña. La sincronización conserva la cola y la resolución de conflictos de main. El paquete local no inicia sesión.                                                                     |

## Límites y compatibilidad

- Los borradores se conservan al cambiar de sesión dentro de la pestaña. Se pierden al recargar o cerrarla. En esta versión se priorizó evitar otra copia persistente de los datos de alumnos.
- El código actual escribe **v4**. Puede leer tanto los abonos de Jornada v3 como los ajustes de Pagos v3. Conserva la copia original y utiliza un espacio separado para las pruebas. Los paquetes ya distribuidos conservan su comportamiento anterior. Consulta [la auditoría](AUDITORIA-FLUJO.md) antes de intercambiar copias.
- La galería usa capturas de Chromium con datos ficticios y reloj controlado. La verificación cubrió anchos de 320, 390, 820 y 1440 px y los casos adicionales del proyecto. Quedan sin validar dispositivos físicos, uso con docentes, entrega real de correos y sincronización en una cuenta de producción.

## Reproducir la compilación privada

Desde el repositorio, con Node.js 22 o 24 y pnpm instalado, ejecuta en PowerShell

```powershell
pnpm.cmd install --frozen-lockfile
$env:VITE_ALLOW_LOCAL_MODE="true"
pnpm.cmd build
node scripts/crear-demo.mjs
node scripts/jornada-local.mjs --demo --open
```

Para el espacio vacío omite `--demo`. El compilado distribuido se generó sin credenciales ni variables de Supabase. La configuración local es exclusiva de la copia privada. Para correr las pruebas de la variante usa `pnpm.cmd exec playwright test tests/e2e/jornada.spec.js` con Chromium instalado.
