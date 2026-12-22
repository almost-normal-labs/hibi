import { expect, test } from "@playwright/test";

const TODAY = "2026-11-05";

for (const width of [1440, 390]) {
  test.describe(`cancelled class at ${width}px`, () => {
    test.use({ viewport: { width, height: 900 }, locale: "es-MX", timezoneId: "America/Mexico_City" });

    test("has nothing left unsaved, so the next class opens without a question", async ({ page }) => {
      await page.clock.setFixedTime(new Date(`${TODAY}T12:00:00-06:00`));
      await page.goto("/");
      await page.evaluate(async (today) => {
        const modulePath = "/src/domain/index.js";
        const { createStarterState, createStudent, createGroup } = await import(modulePath);
        const state = createStarterState({ settings: { onboardingVersion: 2, asOfDate: today } });
        const slot = (id, startTime) => ({ id, dayOfWeek: 4, startTime, durationHours: 1 });
        state.groups = [
          createGroup({
            id: "g1",
            name: "Sec",
            weeklySchedule: [slot("s1", "16:00")],
            billing: {
              mode: "monthly",
              monthlyFee: 800,
              due: { type: "dayOfMonth", day: 20 },
              effectiveFrom: "2026-10",
            },
          }),
          createGroup({ id: "g2", name: "Prepa", weeklySchedule: [slot("s2", "18:00")] }),
        ];
        state.students = [
          createStudent({ id: "luna", code: "L-1", fullName: "Luna Ortiz", groupIds: ["g1"] }),
          createStudent({ id: "diego", code: "D-1", fullName: "Diego Mora", groupIds: ["g2"] }),
        ];
        localStorage.clear();
        localStorage.setItem("hibi:language:v1", "es");
        localStorage.setItem("minimal-class-manager:v1", JSON.stringify(state));
      }, TODAY);

      await page.goto("/classes");
      const roster = page.locator(".register");
      await expect(roster.getByText("Luna Ortiz")).toBeVisible();
      await page.getByRole("button", { name: "No hubo clase" }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Cancelar clase" }).click();
      const notice = page.locator(".toast", { hasText: "Clase cancelada" });
      await notice.getByRole("button", { name: "Próxima clase" }).click();
      await expect(roster.getByText("Diego Mora")).toBeVisible();
      await expect(page.getByRole("alertdialog")).toHaveCount(0);
    });
  });
}
