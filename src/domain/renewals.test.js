import { expect, it, describe } from "vitest";
import {
  createGroup,
  createClassLogRow,
  DATA_VERSION,
  exportState,
  withCurrentDataVersion,
  createStudent,
  createStarterState,
  normalizeState,
  serializeState,
  importState,
} from "./index.js";
import { monthlyBalance, studentMonthlyDueDate, deriveMonthlyCharges } from "./monthlyBilling.js";
import { paymentRows, renewalPreview, validateRenewal, undoRenewal } from "./renewalPreview.js";
import { validRenewals, withRenewal, recurringDate } from "./renewals.js";
import { twoDevices } from "../test/encryptedSyncServer.js";
import { WorkspaceConflictError } from "../cloud/workspaceRepository.js";
const source = "2026-12-19";
function fixture() {
  const state = createStarterState({ settings: { asOfDate: source, selectedMonth: "2026-12-01" } });
  state.groups = [
    createGroup({
      id: "sat",
      name: "Sabatino",
      weeklySchedule: [{ id: "slot", dayOfWeek: 6, startTime: "10:00", durationHours: 1.5 }],
      billing: { mode: "monthly", monthlyFee: 1000, due: { type: "nthClass", nth: 2 }, effectiveFrom: "2026-12" },
    }),
  ];
  state.students = ["ana", "leo", "mia"].map((id, index) =>
    createStudent({
      id,
      fullName: id,
      code: id,
      groupIds: ["sat"],
      billingByGroup: { sat: [{ mode: "group" }, { mode: "customFee", fee: 800 }, { mode: "perClass" }][index] },
    }),
  );
  return normalizeState(state);
}
function preview(state, options = {}, custom = {}, page = "cancel") {
  const group = state.groups[0],
    log = group.renewals || [];
  const targets = paymentRows(state, group, state.students, source, source);
  return renewalPreview({
    state,
    group,
    session: { key: source + "|g:sat|10:00", classDate: source },
    log,
    page,
    who: "",
    targets,
    common: { kind: "shift", step: "session", permanent: true, ...options },
    custom,
  });
}
function apply(state, model, id = "first") {
  const expected = state.groups[0].renewals || [];
  return withRenewal(state, { groupId: "sat", expected, events: [...expected, { ...model.draft, session: id, id }] });
}
function due(state, p = "2027-01") {
  return studentMonthlyDueDate(state, state.students[0], state.groups[0], p);
}
describe("class cancellation adjustments", () => {
  it("uses real class dates and fees, ignores per-class students and keeps the payment day in the new period", () => {
    const s = fixture();
    const m = preview(s, {}, { leo: { kind: "discount", step: "session", permanent: false } });
    expect(m.rows.map((r) => r.suggest)).toEqual([250, 200]);
    expect(validateRenewal(m.rows, m.next)).toBe("");
    const saved = apply(s, m);
    expect(due(saved)).toBe("2027-01-16");
    expect(due(saved, "2027-02")).toBe("2027-02-20");
    expect(monthlyBalance(saved, { studentId: "leo", groupId: "sat", period: "2027-01" }).balance).toBe(600);
    expect(deriveMonthlyCharges(saved, source).find((c) => c.studentId === "ana").coversTo).toBe("2027-01-15");
    expect(due(importState(serializeState(saved)))).toBe("2027-01-16");
  });
  it("skips a cancelled occurrence, preserves a temporary extension and can undo an earlier one", () => {
    const s = fixture();
    s.classLog = [{ groupId: "sat", classStatus: "Cancelled", classDate: "2027-01-16" }];
    const one = apply(s, preview(s, { permanent: false }));
    expect(due(one)).toBe("2027-01-23");
    expect(due(one, "2027-02")).toBe("2027-02-13");
    const two = apply(one, preview(one), "second");
    expect(due(two)).toBe("2027-01-30");
    two.groups[0].renewals = undoRenewal(two, two.groups[0], "first");
    expect(due(two)).toBe("2027-01-23");
  });
  it("restores the actual promised date when the cancelled day determined an ordinal due date", () => {
    const s = fixture();
    const shifted = apply(s, preview(s));
    shifted.classLog = [{ groupId: "sat", classStatus: "Cancelled", classDate: "2027-01-02" }];
    shifted.groups[0].renewals = undoRenewal(shifted, shifted.groups[0], "first");
    expect(due(shifted)).toBe("2027-01-09");
  });
  it("upgrades both v3 histories without rewriting receipts, discounts or due dates", () => {
    const state = fixture();
    state.settings.dataVersion = 3;
    state.students[0].monthlyPayments = [
      { id: "fee", groupId: "sat", period: "2026-12", amount: 1000, paidAt: source, method: "Transfer" },
    ];
    state.classLog = [
      createClassLogRow({
        id: "lesson",
        classDate: source,
        studentId: "mia",
        groupId: "sat",
        classStatus: "Completed",
        attendance: "P",
        appliedCharge: 100,
        amountPaid: 100,
        paymentDate: source,
        paymentMethod: "Card",
        receipts: [
          { id: "a", date: "2026-12-16", amount: 40, method: "Cash" },
          { id: "b", date: source, amount: 60, method: "Card" },
        ],
      }),
    ];
    const combined = apply(state, preview(state, {}, { leo: { kind: "discount", step: "session", permanent: false } }));
    const read = importState(JSON.stringify(combined));
    expect(importState(exportState(read)).settings.dataVersion).toBe(DATA_VERSION);
    expect(read.settings.dataVersion).toBe(3);
    const saved = importState(serializeState(withCurrentDataVersion(read)));
    expect(saved.settings.dataVersion).toBe(DATA_VERSION);
    expect(DATA_VERSION).toBeGreaterThan(3);
    expect(saved.groups[0].renewals).toEqual(combined.groups[0].renewals);
    expect(saved.classLog[0].receipts).toEqual(state.classLog[0].receipts);
    expect(saved.students[0].monthlyPayments[0].method).toBe("Transfer");
    expect(due(saved)).toBe("2027-01-16");
    expect(monthlyBalance(saved, { studentId: "leo", groupId: "sat", period: "2027-01" }).balance).toBe(600);
  });
  it("does not record two adjustments for one cancellation", () => {
    const state = fixture();
    const one = apply(state, preview(state));
    const duplicate = { ...one.groups[0].renewals[0], id: "another" };
    expect(validRenewals([...one.groups[0].renewals, duplicate])).toBe(false);
  });
  it("moves a day, week or month without changing a paid receipt", () => {
    const s = fixture();
    for (const [step, expected] of [
      ["day", "2027-01-10"],
      ["week", "2027-01-16"],
      ["month", "2027-02-09"],
    ]) {
      const model = preview(s, { step });
      expect(due(apply(s, model))).toBe(expected);
    }
  });
  it("supports fifth weekdays, month ends and class ordinal schedules", () => {
    const s = fixture();
    const five = apply(s, preview(s, { date: "2027-01-30", mode: "weekday" }, {}, "edit"));
    expect(due(five, "2027-02")).toBe("2027-03-06");
    expect(due(five, "2027-03")).toBe("2027-04-03");
    expect(recurringDate("2027-01-31", "2027-02", "fixed", () => [], 1)).toBe("2027-02-28");
    const nth = apply(s, preview(s, { date: "2027-01-23", mode: "nth" }, {}, "edit"));
    expect(due(nth, "2027-02")).toBe("2027-02-27");
  });
  it("skips advance payments and does not modify previous payments", () => {
    const s = fixture();
    s.students[0].monthlyPayments = [{ id: "cash", groupId: "sat", period: "2027-01", amount: 1000, paidAt: source }];
    const m = preview(s, { kind: "pending" });
    expect(m.first.p).toBe("2027-02");
    expect(due(apply(s, m))).toBe("2027-01-09");
  });
  it("rejects invalid amounts, schedules, malformed events, and stale writes", () => {
    const s = fixture();
    for (const o of [
      { kind: "discount", value: 1100 },
      { step: "custom", date: source },
      { step: "custom", date: "2027-02-13", permanent: false },
    ]) {
      const m = preview(s, o);
      expect(validateRenewal(m.rows, m.next)).not.toBe("");
    }
    const bad = preview(s, { mode: "nth", date: "2027-01-12" }, {}, "edit");
    expect(validateRenewal(bad.rows, bad.next)).not.toBe("");
    expect(validRenewals([null])).toBe(false);
    const saved = apply(s, preview(s));
    expect(() => withRenewal(saved, { groupId: "sat", expected: [], events: [] })).toThrow();
    expect(() => withRenewal(s, { groupId: "sat", expected: [], events: [{}] })).toThrow();
  });
  it("synchronizes encrypted changes and surfaces competing edits on two devices", async () => {
    const s = fixture(),
      d = await twoDevices(s);
    const prepare = (repo, workspace, state) => repo.prepareMutation({ session: d.session, workspace, state });
    const phone = await prepare(d.first, d.firstBase, apply(s, preview(s)));
    const tablet = await prepare(d.second, d.secondBase, apply(s, preview(s, { kind: "discount" }), "other"));
    await d.first.applyMutation(phone, d.session, "owner");
    expect(due((await d.second.loadWorkspace(d.session, "owner")).state)).toBe("2027-01-16");
    await expect(d.second.applyMutation(tablet, d.session, "owner")).rejects.toBeInstanceOf(WorkspaceConflictError);
    expect(d.violations).toEqual([]);
  });
});
