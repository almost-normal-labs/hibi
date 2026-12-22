import { expect, test } from "@playwright/test";

test("closing an editor leaves the page and the card where the reader had them", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 620 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.evaluate(async () => {
    const modulePath = "/src/domain/index.js";
    const { createStarterState, createGroup, createStudent } = await import(modulePath);
    const state = createStarterState({ settings: { onboardingVersion: 2 } });
    state.groups = [createGroup({ id: "g1", name: "Grupo largo" })];
    for (let i = 0; i < 40; i++) state.groups.push(createGroup({ id: `x${i}`, name: `Otro ${i}` }));
    state.students = Array.from({ length: 14 }, (_, i) =>
      createStudent({ id: `s${i}`, code: `S${i}`, fullName: `Persona ${i}`, groupIds: ["g1"] }),
    );
    localStorage.clear();
    localStorage.setItem("minimal-class-manager:v1", JSON.stringify(state));
    localStorage.setItem("hibi:language:v1", "es");
  });
  await page.goto("/community");
  await page.getByRole("tab", { name: "Grupos", exact: true }).click();
  await page.getByRole("button", { name: "Abrir Grupo largo", exact: true }).click();
  const card = page.locator(".community-page .detail");
  // The card has no scroll of its own, in either direction.
  expect(await card.evaluate((node) => globalThis.getComputedStyle(node).overflow)).toBe("visible");
  await page.mouse.move(800, 400);
  for (const step of [120, 120, 120]) {
    await page.mouse.wheel(0, step);
    await page.waitForTimeout(80);
  }
  await expect.poll(() => page.evaluate(() => globalThis.scrollY)).toBe(360);
  const top = await card.evaluate((node) => node.getBoundingClientRect().top);
  for (const close of ["Escape", "Cancelar", "Atrás"]) {
    await page.getByRole("button", { name: "Editar grupo", exact: true }).dispatchEvent("click");
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.waitForTimeout(150);
    if (close === "Escape") await page.keyboard.press("Escape");
    else if (close === "Atrás") await page.goBack();
    else await page.getByRole("dialog").getByRole("button", { name: close, exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.waitForTimeout(250);
    expect(await page.evaluate(() => globalThis.scrollY)).toBe(360);
    expect(Math.abs((await card.evaluate((node) => node.getBoundingClientRect().top)) - top)).toBeLessThan(2);
  }
});

test("Back from a section opened inside a sheet returns to the top of the previous one", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.evaluate(async () => {
    const modulePath = "/src/domain/index.js";
    const { createStarterState, createGroup, createStudent } = await import(modulePath);
    const state = createStarterState({ settings: { onboardingVersion: 2 } });
    state.groups = Array.from({ length: 30 }, (_, i) => createGroup({ id: `g${i}`, name: `Grupo ${i}` }));
    state.students = Array.from({ length: 30 }, (_, i) =>
      createStudent({ id: `s${i}`, code: `S${i}`, fullName: `Persona ${i}`, groupIds: ["g0"] }),
    );
    localStorage.clear();
    localStorage.setItem("minimal-class-manager:v1", JSON.stringify(state));
    localStorage.setItem("hibi:language:v1", "es");
  });
  const scroll = () => page.evaluate(() => globalThis.scrollY);
  const nav = page.locator(".hibi-mobile-nav");
  await page.goto("/community");
  await page.getByRole("button", { name: "Grupos", exact: true }).click();
  await page.getByRole("button", { name: "Abrir Grupo 0", exact: true }).click();
  await page.getByRole("button", { name: /Ver asistencia y pagos en Seguimiento/ }).click();
  await expect(page).toHaveURL(/progress/);
  await page.waitForTimeout(300);
  await page.evaluate(() => globalThis.scrollTo(0, 300));
  await page.waitForTimeout(150);
  await page.goBack();
  await expect(page).toHaveURL(/community/);
  await page.waitForTimeout(300);
  expect(await scroll()).toBe(0);
  // From then on, Back restores each section where it was, as always.
  await page.evaluate(() => globalThis.scrollTo(0, 500));
  await page.waitForTimeout(150);
  const place = await scroll();
  expect(place).toBeGreaterThan(200);
  await nav.getByRole("link", { name: "Clases", exact: true }).click();
  await expect(page).toHaveURL(/classes/);
  await page.waitForTimeout(300);
  await page.goBack();
  await expect.poll(scroll).toBe(place);
});
