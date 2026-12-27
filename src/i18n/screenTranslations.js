import { COMMUNITY_TRANSLATIONS } from "./communityTranslations.js";
import { HOME_TRANSLATIONS } from "./homeTranslations.js";
import { SETTINGS_TRANSLATIONS } from "./settingsTranslations.js";
import { TRACKING_TRANSLATIONS } from "./trackingTranslations.js";
import { TUTORIAL_TRANSLATIONS } from "./tutorialTranslations.js";
import { registerSpanishTranslations } from "./translations.js";

// The screens are lazy; importing this module from each of them keeps their Spanish copy out of
// the first download. Registering twice is harmless. The order matches the former merge order.
for (const table of [
  HOME_TRANSLATIONS,
  COMMUNITY_TRANSLATIONS,
  TRACKING_TRANSLATIONS,
  SETTINGS_TRANSLATIONS,
  TUTORIAL_TRANSLATIONS,
]) {
  registerSpanishTranslations(table);
}

registerSpanishTranslations({
  "Grades saved": "Calificaciones guardadas",
  "Reminder for selected overdue payments": "Recordatorio de los vencidos seleccionados",
  "Payment reminder": "Recordatorio de pago",
  "Copy reminder": "Copiar recordatorio",
  "Reminder copied": "Recordatorio copiado",
  "Select the text and copy it manually.": "Selecciona el texto y cópialo manualmente.",
  "Hello! These overdue payments total {amount} MXN.": "¡Hola! Estos pagos vencidos suman {amount} MXN.",
  "If you have already paid, please let me know so I can check. Thank you!":
    "Si ya realizaste el pago, avísame para revisarlo. ¡Gracias!",
  "Collected through cutoff": "Cobrado al corte",
  "Outstanding at cutoff": "Saldo al corte",
  "To collect": "Por cobrar",
  Transactions: "Movimientos",
  Advances: "Anticipos",
  Forecast: "Proyección",
  Analysis: "Análisis",
  "Balances through": "Saldos al",
  "All open balances": "Todos los saldos abiertos",
  "Included in outstanding": "Incluido en el saldo",
  "Search students": "Buscar alumnos",
  "Balance filter": "Filtrar por saldo",
  "All balances": "Todos los saldos",
  "With overdue balances": "Con vencidos",
  "Active only": "Solo activos",
  "Oldest first": "Más antiguos primero",
  "Upcoming monthly fees": "Próximas mensualidades",
  "Includes all open charges for these students.": "El total incluye todos los cargos abiertos de estos alumnos.",
  "No open balances here.": "No hay saldos pendientes con estos filtros.",
  "No upcoming monthly fees.": "No hay mensualidades próximas.",
  "No payments in this period.": "No hay movimientos en este periodo.",
  "All groups · estimated month end": "Todos los grupos · estimado al cierre del mes",
  "Monthly fees outstanding": "Mensualidades por cobrar",
  "Upcoming scheduled lessons": "Próximas clases por sesión",
  "Assumes full attendance and payment of the remaining monthly fees. Actual collections stop today.":
    "El estimado supone asistencia completa y el pago de las mensualidades pendientes. El cobro real llega hasta hoy.",
  "Schedule lesson": "Programar clase",
  "Individual lesson": "Clase individual",
  "Individual lessons": "Clases individuales",
  "Create a group": "Crear grupo",
  "Remaining after payment": "Saldo después del pago",
  "Check the date and amount.": "Revisa la fecha y el importe.",
  "Check the previous payment and the balance.": "Revisa el pago anterior y el saldo antes de continuar.",
  "Draft kept until this tab reloads.": "Borrador guardado hasta que recargues esta pestaña.",
  "No grades to save.": "No hay calificaciones nuevas para guardar.",
  "All present": "Todos presentes",
  "Rest present": "Resto presente",
  "Attendance only": "Solo lista",
  "active student": "activo",
  "active students": "activos",
  "inactive student": "inactivo",
  "inactive students": "inactivos",
  "Save grades only": "Guardar solo notas",
  "Keep draft": "Guardar borrador",
  "Show everyone": "Mostrar todos",
  "Open collections": "Ir a cobros",
  "Download current copy": "Descargar copia actual",
  Schedules: "Horarios",
  "Partial payment": "Abono",
  "Show more": "Ver más",
  Year: "Año",
  "Payment method": "Método de pago",
  "Payment date": "Fecha de pago",
  Cash: "Efectivo",
  Transfer: "Transferencia",
  Card: "Tarjeta",
  Other: "Otro",
  "View payments": "Ver pagos",
  "Class saved": "Clase guardada",
  Overdue: "Vencido",
  Period: "Periodo",
  Collected: "Cobrado",
});
