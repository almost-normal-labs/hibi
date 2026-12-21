import { test, expect } from "@playwright/test";
test.use({ timezoneId: "America/Mexico_City", locale: "es-MX", viewport: { width: 390, height: 844 }, hasTouch: true });
test("a cancellation, discount and makeup share the workspace after reload", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-19T09:45:00-06:00"));
  await page.goto("/");
  await page.evaluate(async () => {
    const path = "/src/domain/index.js";
    const { createGroup, createStudent, createStarterState } = await import(path);
    const state = createStarterState({
      settings: { onboardingVersion: 2, asOfDate: "2026-12-19", selectedMonth: "2026-12-01" },
    });
    state.groups = [
      createGroup({
        id: "sat",
        name: "Sabatino",
        weeklySchedule: [{ id: "sat1", dayOfWeek: 6, startTime: "10:00", durationHours: 1.5 }],
        billing: { mode: "monthly", monthlyFee: 1000, due: { type: "nthClass", nth: 2 }, effectiveFrom: "2026-12" },
      }),
    ];
    state.students = ["Ana", "Diego"].map((name) =>
      createStudent({
        id: name,
        code: name,
        fullName: name,
        groupIds: ["sat"],
        monthlyPayments: [
          { id: "receipt" + name, groupId: "sat", period: "2026-12", amount: 1000, paidAt: "2026-12-12" },
        ],
      }),
    );
    localStorage.setItem("minimal-class-manager:v1", JSON.stringify(state));
    localStorage.setItem("hibi:language:v1", "es");
  });
  await page.goto("/classes");
  const sheet = page.locator(".rn-sheet");
  const tap = (name) => sheet.getByRole("button", { name, exact: true }).tap();
  const choose = async (field, option) => {
    await sheet.getByRole("combobox", { name: field, exact: true }).tap();
    await page.getByRole("option", { name: option, exact: true }).tap();
  };
  await page.getByRole("button", { name: "No hubo clase" }).tap();
  // «Recorrer el pago» comes chosen, for the next payments too.
  await expect(sheet.getByRole("radio", { name: /^Recorrer el pago/ })).toBeChecked();
  await expect(sheet).toContainText("16 ene");
  await tap("Ajustar por alumno");
  await choose("Compensación de Diego", "Descontar");
  await tap("Cancelar clase");
  await expect(sheet).toHaveCount(0);
  await expect(page.locator(".toast", { hasText: "Clase cancelada" })).toBeVisible();

  // The payments live with the group's «Forma de cobro».
  const openPayments = async () => {
    await page.goto("/community");
    await page.getByRole("button", { name: "Grupos", exact: true }).tap();
    await page.getByRole("button", { name: "Abrir Sabatino" }).tap();
    await page.getByRole("button", { name: /^Próximos pagos/ }).tap();
  };
  await openPayments();
  await expect(sheet).toContainText("$750");
  await tap("Historial y reposiciones (1)");
  await tap("Programar reposición");
  await tap("Guardar reposición");
  await expect(sheet).toContainText("9 ene");
  await expect(sheet).not.toContainText("$750");
  await sheet.locator(".rn-person").filter({ hasText: "Ana" }).tap();
  await choose("Forma de cobro", "Día fijo del mes");
  await sheet.getByRole("combobox", { name: "Próximo pago", exact: true }).tap();
  const calendar = page.getByRole("dialog", { name: "Elegir fecha" });
  await calendar.getByRole("button", { name: /15 de enero de 2027/ }).tap();
  await tap("Guardar cambio");
  await expect(sheet.locator(".rn-person").filter({ hasText: "Ana" })).toContainText("15 feb");
  await expect(sheet.locator(".rn-person").filter({ hasText: "Diego" })).toContainText("13 feb");
  await page.reload();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("minimal-class-manager:v1")));
  expect(stored.groups[0].renewals[0]).toMatchObject({ reverted: true, scheduleId: stored.classSchedules[0].id });
  expect(Object.keys(stored.groups[0].renewals[1].items)).toEqual(["Ana"]);
  expect(stored.classLog.filter((row) => row.classStatus === "Cancelled")).toHaveLength(2);
});
