import { addDays, addMonths, endOfMonth, isDateOnly } from "./dates.js";
import { roundMoney } from "./money.js";

export const month = (date, n) => addMonths(date.slice(0, 7) + "-01", n).slice(0, 7);
const number = (x) => Number(x.slice(-2));
const weekday = (x) => new Date(x + "T12:00:00Z").getUTCDay();
const distance = (p, q) =>
  12 * (Number(p.slice(0, 4)) - Number(q.slice(0, 4))) + Number(p.slice(5)) - Number(q.slice(5));
export const ordinal = (x) => Math.ceil(number(x) / 7);

export function recurringDate(anchor, period, mode, dates, nth) {
  const start = period + "-01",
    last = endOfMonth(start);
  if (mode === "fixed") return addDays(start, Math.min(number(anchor), number(last)) - 1);
  if (mode === "nth") {
    const list = dates(period);
    return list[Math.min(list.length, nth) - 1] || last;
  }
  return addDays(start, ((weekday(anchor) - weekday(start) + 7) % 7) + 7 * (ordinal(anchor) - 1));
}

// A fifth weekday can spill into the next month. From then on the first weekday is the new anchor.
function projected(item, p, dates) {
  const n = distance(p, item.period);
  if (!n) return item.after;
  const target = month(item.after, n);
  if (item.mode === "weekday" && ordinal(item.after) === 5) {
    const first = month(item.after, 1);
    const spill = recurringDate(item.after, first, item.mode, dates, item.nth);
    return recurringDate(spill, month(spill, n - 1), item.mode, dates, item.nth);
  }
  return recurringDate(item.after, target, item.mode, dates, item.nth);
}

export function adjustedDue(group, id, p, base, dates) {
  // A cancellation removes a date from nth-class billing. Undo must restore the date
  // shown before that cancellation, even when the makeup is held in another month.
  const first = group.renewals?.find((event) => event.items[id]?.period === p);
  let result = first?.reverted && !first.manual && !first.restored ? first.items[id].before : base;
  for (const event of group.renewals || []) {
    const item = event.items[id];
    if (event.reverted || !item || item.period > p) continue;
    if (item.period === p || (item.permanent && ["manual", "shift"].includes(item.kind)))
      result = projected(item, p, dates);
  }
  return result;
}
export function discount(group, id, p) {
  let amount = 0;
  for (const event of group.renewals || []) {
    const item = event.items[id];
    if (!event.reverted && item?.period === p && item.kind === "discount") amount += item.value;
  }
  return roundMoney(amount);
}

function validItem(item) {
  if (
    !item ||
    typeof item.period !== "string" ||
    !isDateOnly(item.period + "-01") ||
    !isDateOnly(item.before) ||
    !isDateOnly(item.after)
  )
    return false;
  if (!["weekday", "fixed", "nth"].includes(item.mode) || typeof item.permanent !== "boolean") return false;
  if (item.mode === "nth" && (!Number.isInteger(item.nth) || item.nth < 1 || item.nth > 31)) return false;
  if (item.kind === "discount")
    return item.after === item.before && !item.permanent && Number.isFinite(item.value) && item.value > 0;
  if (item.value !== 0) return false;
  if (item.kind === "shift")
    return item.after > item.before && ["session", "day", "week", "month", "custom"].includes(item.step);
  if (item.kind === "manual") return true;
  return ["pending", "keep"].includes(item.kind) && !item.permanent && item.after === item.before;
}

function validEvent(event) {
  if (!event || typeof event.id !== "string" || !event.id || !isDateOnly(event.source)) return false;
  if (typeof event.session !== "string" || typeof event.manual !== "boolean" || (!event.manual && !event.session))
    return false;
  if (event.durationHours !== undefined && (!Number.isFinite(event.durationHours) || event.durationHours <= 0))
    return false;
  if ([event.restored, event.reverted].some((flag) => flag !== undefined && typeof flag !== "boolean")) return false;
  if (
    event.makeup &&
    (!isDateOnly(event.makeup) ||
      event.makeup <= event.source ||
      typeof event.scheduleId !== "string" ||
      !event.scheduleId ||
      typeof event.time !== "string")
  )
    return false;
  const { items } = event;
  return (
    items &&
    typeof items === "object" &&
    !Array.isArray(items) &&
    Object.keys(items).length > 0 &&
    Object.values(items).every(validItem)
  );
}

export function validRenewals(events) {
  if (events === undefined) return true;
  if (!Array.isArray(events) || !events.every(validEvent)) return false;
  if (new Set(events.map((e) => e.id)).size !== events.length) return false;
  const cancellations = events.filter((e) => !e.manual && !e.restored);
  return new Set(cancellations.map((e) => e.session)).size === cancellations.length;
}

export function withRenewal(state, change, scheduleId = "") {
  if (!change) return state;
  const { groupId, expected, events } = change;
  const group = state.groups.find((g) => g.id === groupId);
  if (!group || JSON.stringify(group.renewals || []) !== JSON.stringify(expected))
    throw new Error("The payment schedule changed. Please try again.");
  const renewals = events.map((e) => (e.id === change.makeupId && scheduleId ? { ...e, scheduleId } : e));
  if (!validRenewals(renewals)) throw new Error("Invalid payment adjustment.");
  return { ...state, groups: state.groups.map((g) => (g.id === groupId ? { ...g, renewals } : g)) };
}
