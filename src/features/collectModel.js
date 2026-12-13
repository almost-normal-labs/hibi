import { moneyDifference, roundMoney, sumMoney } from "../domain/money.js";

/** Allocate oldest first. Each debt retains its own dated partial payment. */
export function allocatePayment(debts, amount) {
  const total = sumMoney(debts, (debt) => debt.amount);
  const offered = Math.min(Math.max(roundMoney(Number(amount) || 0), 0), total);
  let left = offered;
  const items = [];
  const blocked = null;
  for (const debt of debts) {
    if (!(left > 0)) break;
    if (left >= debt.amount) {
      items.push({ debt, amount: debt.amount, full: true });
      left = moneyDifference(left, debt.amount);
      continue;
    }
    items.push({ debt, amount: left, full: false });
    left = 0;
    break;
  }
  const applied = sumMoney(items, (item) => item.amount);
  return {
    items,
    total,
    applied,
    unapplied: moneyDifference(offered, applied),
    partial: items.find((item) => !item.full) || null,
    blocked,
  };
}
