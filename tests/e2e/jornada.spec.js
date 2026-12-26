import { expect, test } from "@playwright/test";
import { jornadaExample } from "../../scripts/jornada-example.mjs";

test.use({ viewport: { width: 390, height: 844 }, locale: "es-MX", timezoneId: "America/Mexico_City" });
const read = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("minimal-class-manager:v1")));

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-12T09:35:00-06:00"));
  await page.addInitScript((seed) => {
    const key = "minimal-class-manager:v1";
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(seed));
    localStorage.setItem("hibi:language:v1", "es");
  }, jornadaExample());
});

test("guarda una nota sin marcar asistencia ni generar cargos", async ({ page }) => {
  await page.goto("/classes");
  const before = await read(page);
  await page.locator(".task-switch-row button").click();
  await page.locator(".task-fields-mobile .task-name input").fill("Actividad 5");
  await page.locator(".roster-row .grade-input input").first().fill("8");
  await page.getByText("Guardar solo notas", { exact: true }).click();
  await expect.poll(async () => (await read(page)).grades.length).toBe(before.grades.length + 1);
  await expect(page.locator(".class-remote-update")).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".roster-row").first()).toBeVisible();
  const after = await read(page);
  expect(after.classLog).toEqual(before.classLog);
  expect(after.grades.find((g) => g.assessment === "Actividad 5")?.score).toBe(8);
});

test("conserva fecha e importe de ambos abonos después de recargar", async ({ page }) => {
  await page.goto("/payments");
  const row = page.locator(".cash-entry").filter({ hasText: "Renata" });
  await row.locator("button.button").click();
  await page.locator(".collect-input input").fill("30");
  await page.locator(".receipt-options select").selectOption("Transfer");
  await page.locator(".collect-go").click();
  await expect(row.locator(".cash-amount b")).toHaveText("$105");
  await page.reload();
  await row.locator("button.button").click();
  await page.locator(".collect-go").click();
  await expect(row).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".cash-entry").first()).toBeVisible();
  const paid = (await read(page)).classLog.find((r) => r.receipts?.length === 2);
  expect(paid.amountPaid).toBe(135);
  expect(paid.receipts).toMatchObject([
    { amount: 30, method: "Transfer", date: "2026-12-12" },
    { amount: 105, method: "Cash", date: "2026-12-12" },
  ]);
});

test("abre las calificaciones del alumno seleccionado desde Comunidad", async ({ page }) => {
  await page.goto("/community");
  await page.getByText("Alma Pérez", { exact: true }).first().click();
  await page.getByRole("button", { name: "Calificaciones", exact: true }).click();
  await expect(page).toHaveURL(/progress/);
  await expect(page.getByRole("dialog").filter({ hasText: "Alma Pérez" })).toBeVisible();
});

test("Atrás conserva la búsqueda al abrir una ficha desde Pagos", async ({ page }) => {
  await page.goto("/payments");
  await page.locator(".cash-toolbar input").fill("Renata");
  await expect(page.locator(".cash-entry")).toHaveCount(1);
  await page.locator(".cash-person").click();
  await expect(page.getByRole("dialog").filter({ hasText: "Renata Ávila" })).toBeVisible();
  await page.goBack();
  if (page.url().endsWith("/community")) await page.goBack();
  await expect(page).toHaveURL(/payments/);
  await expect(page.locator(".cash-toolbar input")).toHaveValue("Renata");
  await expect(page.locator(".cash-entry")).toHaveCount(1);
});

test("prepara el recordatorio con el saldo vencido sin cobrar ni enviar", async ({ page }) => {
  await page.goto("/payments");
  const before = await read(page);
  await page.locator(".cash-entry").filter({ hasText: "Renata" }).locator("button.button").click();
  await page.locator(".collect-input input").fill("30");
  await page.locator(".collect-reminder summary").click();
  const draft = page.getByLabel("Recordatorio de pago", { exact: true });
  await expect(draft).toHaveValue(/Estos pagos vencidos suman \$135 MXN/);
  await expect(draft).toHaveValue(/2026-11-21/);
  await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
  await page.getByRole("button", { name: "Copiar recordatorio" }).click();
  await expect(page.getByText("Selecciona el texto y cópialo manualmente.")).toBeVisible();
  await page.locator(".collect-check").first().uncheck();
  await expect(draft).toHaveCount(0);
  expect(await read(page)).toEqual(before);
});

test("Análisis mantiene el periodo de los movimientos en la exportación", async ({ page }) => {
  await page.goto("/payments");
  await page.getByRole("button", { name: "Movimientos", exact: true }).click();
  await page.locator(".cash-toolbar").getByText("Semana", { exact: true }).click();
  await page.getByRole("button", { name: "Análisis", exact: true }).click();
  await expect(page).toHaveURL(/progress/);
  await expect(page.getByRole("button", { name: "Pagos", exact: true })).toHaveAttribute("aria-pressed", "true");
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Exportar a Excel" }).click(),
  ]);
  expect(file.suggestedFilename()).toBe("hibi-payments-2026-12-07-2026-12-12.xls");
});
