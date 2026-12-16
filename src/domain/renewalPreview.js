import { addDays } from "./dates.js";
import {
  adjustmentFor,
  groupClassDates,
  groupBillingFor,
  studentMonthlyPlan,
  studentMonthlyDueDate,
  monthlyBalance,
  periodOf,
} from "./monthlyBilling.js";
import { month, recurringDate } from "./renewals.js";
import { roundMoney } from "./money.js";

function calendar(state, group) {
  const cache = new Map();
  return (p) => {
    if (!cache.has(p)) cache.set(p, groupClassDates(state, group, p));
    return cache.get(p);
  };
}

function move(date, opt, dates, source) {
  if (opt.step === "custom") return opt.date || date;
  if (opt.step === "day" || opt.step === "week") return addDays(date, opt.step === "day" ? 1 : 7);
  if (opt.step === "month") return recurringDate(date, month(date, 1), "fixed", dates, 0);
  for (let n = 0; n < 12; n++) {
    const found = dates(month(date, n)).find((d) => d > date && d !== source);
    if (found) return found;
  }
  return date;
}

// Skip settled periods, never rewrite a receipt or forgive an earlier debt.
export function paymentRows(state, group, students, source, today) {
  const dates = calendar(state, group);
  const cutoff = source > today ? source : today;
  return students.flatMap((a) => {
    const id = a.id;
    if (!studentMonthlyPlan(state, a, group, periodOf(source))) return [];
    const override = a.billingByGroup?.[group.id];
    for (let offset = -1; offset < 24; offset++) {
      const p = month(cutoff, offset);
      const plan = studentMonthlyPlan(state, a, group, p);
      if (!plan) continue;
      const date = studentMonthlyDueDate(state, a, group, p);
      if (date < cutoff || (override?.leftOn && date > override.leftOn)) continue;
      const balance = monthlyBalance(state, { studentId: id, groupId: group.id, period: p });
      if (!balance?.balance) continue;
      const prev = month(p, -1);
      const from = studentMonthlyDueDate(state, a, group, prev);
      const earlier = (group.renewals || []).filter((e) => !e.manual && !e.reverted && e.items[id]?.period === p);
      const end = earlier[0]?.items[id].before || date;
      const days = new Set(earlier.map((e) => e.source));
      for (let m = periodOf(from); m <= periodOf(end); m = month(m, 1)) for (const d of dates(m)) days.add(d);
      if (source >= from && source < end) days.add(source);
      const n = Math.max(1, [...days].filter((d) => d >= from && d < end).length);
      const last = group.renewals?.findLast((e) => !e.reverted && e.items[id]?.permanent && e.items[id].period <= p);
      const due = adjustmentFor(override, p)?.due || groupBillingFor(group, p)?.due;
      const mode = last?.items[id].mode || (due?.type === "nthClass" ? "weekday" : "fixed");
      return [
        {
          a,
          id,
          p,
          from,
          old: { date, mode },
          rate: plan.fee,
          fee: balance.balance,
          n,
          suggest: Math.min(balance.balance, roundMoney(plan.fee / n)),
        },
      ];
    }
    return [];
  });
}

export function renewalPreview({ state, group, session, targets, log, page, who, common, custom }) {
  const dates = calendar(state, group);
  const data = targets.map((row) => {
    const { id, p, old, suggest } = row;
    const opt = custom[id] || common;
    const kind = page === "edit" ? "manual" : page === "cancel" ? opt.kind : "keep";
    const before = old.date;
    const after =
      kind === "manual" ? opt.date || before : kind === "shift" ? move(before, opt, dates, session.classDate) : before;
    const mode = opt.mode || old.mode;
    const item = {
      period: p,
      kind,
      before,
      after,
      mode,
      step: opt.step,
      permanent: ["shift", "manual"].includes(kind) && opt.permanent,
      value: kind === "discount" ? roundMoney(Number(opt.value ?? suggest)) : 0,
      nth: mode === "nth" && ["shift", "manual"].includes(kind) ? dates(periodOf(after)).indexOf(after) + 1 : 1,
    };
    return { ...row, item };
  });
  const rows = data.filter((r) => !who || r.id === who);
  const draft = {
    session: page === "edit" ? "" : session.key,
    source: session.classDate,
    manual: page === "edit",
    items: Object.fromEntries(rows.map((r) => [r.id, r.item])),
  };
  const preview = [...log, draft];
  const first = rows.find((r) => r.item.kind === "shift") || rows[0] || data[0];
  const next = (r, n = 0, list = preview) => ({
    date: studentMonthlyDueDate(state, r.a, { ...group, renewals: list }, month(r.p, n)),
    mode: r.item.mode,
  });
  return { rows, first, next, draft, data, preview };
}

export function validateRenewal(rows, next) {
  for (const r of rows) {
    const i = r.item;
    if (i.kind === "discount" && (!(i.value > 0) || i.value > r.fee))
      return "Enter a discount within the outstanding balance.";
    if (i.mode === "nth" && !i.nth) return "Choose a scheduled class date.";
    if (i.kind === "shift" && i.after <= i.before) return "Choose a later date or schedule the next class.";
    if (i.after <= r.from || i.after >= next(r, 1).date) return "Keep the payment between the adjacent due dates.";
  }
  return "";
}

// Reapply later extensions when an earlier cancellation is undone.
export function undoRenewal(state, group, id) {
  const dates = calendar(state, group);
  const changed = new Map();
  return group.renewals.map((e) => {
    if (e.id === id && !e.reverted) {
      for (const [sid, item] of Object.entries(e.items)) changed.set(sid, item);
      return { ...e, reverted: true };
    }
    if (!changed.size || e.reverted) return e;
    const items = { ...e.items };
    for (const [sid, original] of changed) {
      const i = items[sid];
      if (!i || i.period !== original.period) continue;
      if (i.kind === "manual" || i.step === "custom") {
        changed.delete(sid);
        continue;
      }
      const before = original.before;
      const after = i.kind === "shift" ? move(before, i, dates, e.source) : before;
      items[sid] = {
        ...i,
        before,
        after,
        nth: i.mode === "nth" && i.kind === "shift" ? dates(periodOf(after)).indexOf(after) + 1 : i.nth,
      };
      changed.set(sid, { ...i, before: after });
    }
    return { ...e, items };
  });
}
