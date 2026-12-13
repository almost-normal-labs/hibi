import { isDateOnly } from "./dates.js";
import { roundMoney, sumMoney } from "./money.js";
import { PAYMENT_METHODS } from "./constants.js";

// Unmodified legacy records keep their shape. Only split a payment when its actual
// date is known. Never assign an undated legacy deposit to the new collection.
export function receiptsOf(row) {
  if (row?.receipts?.length) return row.receipts;
  return row?.amountPaid > 0 && isDateOnly(row.paymentDate)
    ? [{ id: row.id, date: row.paymentDate, amount: row.amountPaid, method: row.paymentMethod || "" }]
    : [];
}

export function paidBetween(row, start, end) {
  return sumMoney(
    receiptsOf(row).filter((p) => p.date >= start && p.date <= end),
    (p) => p.amount,
  );
}

export function paymentRows(rows) {
  return rows.flatMap((row) =>
    row.receipts?.length
      ? row.receipts.map((p) => ({
          ...row,
          id: p.id,
          classId: row.id,
          paymentDate: p.date,
          paymentMethod: p.method,
          amountPaid: p.amount,
        }))
      : [row],
  );
}

export function validReceipts(row) {
  if (row.receipts === undefined) return true;
  const items = row.receipts;
  return (
    Array.isArray(items) &&
    items.length > 0 &&
    items.every(
      (p, i) =>
        typeof p?.id === "string" &&
        p.id.trim() &&
        isDateOnly(p.date) &&
        Number.isFinite(p.amount) &&
        p.amount > 0 &&
        roundMoney(p.amount) === p.amount &&
        (p.method === "" || PAYMENT_METHODS.includes(p.method)) &&
        (!i || items[i - 1].date <= p.date),
    ) &&
    new Set(items.map((p) => p.id)).size === items.length &&
    sumMoney(items, (p) => p.amount) === row.amountPaid &&
    items.at(-1).date === row.paymentDate &&
    items.at(-1).method === row.paymentMethod
  );
}

export function addReceipt(row, { id, date, amount, method }, charge) {
  const before = receiptsOf(row);
  const amountPaid = roundMoney((row.amountPaid || 0) + amount);
  if ((row.amountPaid > 0 && !before.length) || !isDateOnly(date) || !(amount > 0) || amountPaid > charge)
    throw new Error("Check the previous payment and the balance.");
  const receipts = [...before, { id, date, amount, method }].sort((a, b) => a.date.localeCompare(b.date));
  return {
    receipts,
    amountPaid,
    paymentDate: receipts.at(-1).date,
    paymentMethod: receipts.at(-1).method,
    paymentState: amountPaid >= charge ? "Paid" : "Pending",
  };
}
