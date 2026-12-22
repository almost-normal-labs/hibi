import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useI18n } from "../i18n/index.jsx";
import { StudentAvatar } from "../components/StudentAvatar";
import { periodOf } from "../domain/monthlyBilling";
import { sumMoney } from "../domain/money.js";
import { formatMoney, formatShortDate, monthLong } from "../utils/displayFormat";
import { debtSpan, LostIconButton } from "./LostPayments";
import { chargeDebt } from "./lostPaymentsModel";
import { MonthlyFeeUndo } from "./MonthlyFeePay";
import "./collectList.css";

function capitalize(text) {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

/** «2 meses · nov y dic · abonó $300»: what a student owes, in one line. */
function owedText(row, asOf, t, locale) {
  const [first] = row.reasons;
  const parts = [
    row.reasons.length === 1 && first.kind === "monthly"
      ? capitalize(monthLong(`${first.period}-01`, locale))
      : debtSpan(row.reasons, t, locale),
  ];
  if (!row.overdue && row.monthlyDue.some((charge) => charge.dueDate === asOf)) parts.push(t("due today"));
  const paid = row.monthlyDue.length === 1 && row.reasons.length === 1 ? row.monthlyDue[0].paid : 0;
  if (paid > 0) parts.push(t("paid {amount}", { amount: formatMoney(paid, locale) }));
  return parts.join(" · ");
}

/** How a fee of this month stands for a student who owes nothing. */
function chargeText(charge, asOf, t, locale) {
  const day = (date) => formatShortDate(date, locale, { weekday: false });
  if (charge.status === "lost") return t("Lost (fee)");
  if (charge.status === "waived") return t("Free this month");
  if (charge.status === "paid")
    return charge.lastPaidAt === asOf
      ? t("Paid today · until {date}", { date: day(charge.coversTo) })
      : t("Up to date until {date}", { date: day(charge.coversTo) });
  return [
    t("Due {date}", { date: day(charge.dueDate) }),
    charge.paid > 0 ? t("paid {amount}", { amount: formatMoney(charge.paid, locale) }) : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * «Por cobrar»: the one list of who owes, most first, each with «Cobrar» for everything they owe.
 * «Al día» folds the rest: how their fee stands, an early payment, and what was paid today with «Deshacer».
 * `inactive` are the inactive students who owe or paid today: a fold of their own, outside the total.
 * `charges` are the fees of `collectCharges`. On a report of an earlier day (`editable` false) it only reads.
 */
export function CollectList({
  id,
  rows,
  inactive = [],
  charges,
  owed,
  asOf,
  editable,
  limit,
  showAll,
  onShowAll,
  selectedId = "",
  onOpen,
  onCollect,
  onUndo,
  onRecover,
  busy,
  spotlit = (_kind, _id) => "",
  children = null,
}) {
  const { t, locale } = useI18n();
  const [settledOpen, setSettledOpen] = useState(false);
  const [inactiveOpen, setInactiveOpen] = useState(false);
  // An alert that names an inactive student opens their fold.
  if (!inactiveOpen && inactive.some((row) => spotlit("students", row.student.id))) setInactiveOpen(true);
  const debtors = rows.filter((row) => row.owed > 0).sort((left, right) => right.owed - left.owed);
  const settled = rows.filter((row) => !(row.owed > 0));
  const inactiveOwed = sumMoney(inactive, (row) => row.owed);
  const shown = showAll || debtors.length <= limit + 1 ? debtors : debtors.slice(0, limit);

  const renderRow = (row) => {
    const { student } = row;
    const own = charges.get(student.id) || [];
    const current = own.filter((charge) => charge.period === periodOf(asOf));
    const upcoming = current.find((charge) => charge.status === "pending" && charge.dueDate > asOf);
    const lost = current.find((charge) => charge.status === "lost");
    // The latest receipt of today; taking it back brings up the one before it.
    const undone = editable ? own.filter((charge) => charge.lastPaidAt === asOf).at(-1) : null;
    const owes = row.owed > 0;
    const amount = owes ? row.owed : upcoming?.balance || 0;
    const sub = owes
      ? owedText(row, asOf, t, locale)
      : current.map((charge) => chargeText(charge, asOf, t, locale)).join(" · ") ||
        (row.paid > 0 ? t("Paid {amount}", { amount: formatMoney(row.paid, locale) }) : "");
    const monthOf = (charge) => monthLong(`${charge.period}-01`, locale);
    const undo = undone ? <MonthlyFeeUndo charge={undone} date={asOf} onUndo={onUndo} busy={busy} /> : null;
    const lit =
      spotlit("students", student.id) ||
      own.map((charge) => spotlit("fees", `${charge.studentId}:${charge.groupId}`)).find(Boolean) ||
      "";
    return (
      <div className={`owe-row ${selectedId === student.id ? "on" : ""} ${lit}`} key={student.id}>
        <button
          type="button"
          className="owe-who"
          aria-pressed={selectedId === student.id}
          onClick={() => onOpen(student.id)}
        >
          <StudentAvatar avatarId={student.avatarId} name={student.fullName} size="small" decorative />
          <span className="nm">
            <strong>{student.fullName}</strong>
            {sub ? <small>{sub}</small> : null}
          </span>
        </button>
        {amount > 0 ? (
          <b className={`owe-amount ${owes ? (row.overdue ? "text-bad" : "text-pend") : ""}`.trim()}>
            {formatMoney(amount, locale)}
          </b>
        ) : lost ? (
          <s className="owe-amount">{formatMoney(lost.balance, locale)}</s>
        ) : null}
        {amount > 0 && editable ? (
          <button
            type="button"
            className="mbtn"
            aria-label={`${t("Collect")}: ${student.fullName}`}
            disabled={busy}
            onClick={() => onCollect({ student, chargeId: upcoming?.id || "" })}
          >
            {t("Collect")}
          </button>
        ) : lost && !owes && editable ? (
          <LostIconButton
            recover
            name={`${monthOf(lost)}, ${student.fullName}`}
            disabled={busy}
            onClick={() => onRecover(student.id, chargeDebt(lost))}
          />
        ) : null}
        {undo ? (
          <span className="owe-undo">
            {owes || undone.status !== "paid" || undone.period !== periodOf(asOf) ? (
              <span>
                {t("{amount} paid today · {month}", {
                  amount: formatMoney(
                    undone.payments?.find((item) => item.id === undone.paymentId)?.amount ?? 0,
                    locale,
                  ),
                  month: monthOf(undone),
                })}
              </span>
            ) : null}
            {undo}
          </span>
        ) : null}
      </div>
    );
  };

  return (
    <>
      <div className="lh owe-head">
        <h2 id={id} className="overline">
          {t("To collect")}
        </h2>
        <b>{formatMoney(owed, locale)}</b>
      </div>
      {shown.map(renderRow)}
      {!debtors.length ? <p className="muted tlist-empty">{t("Nobody owes. Everything collected!")}</p> : null}
      {shown.length < debtors.length ? (
        <button type="button" className="owe-more" onClick={onShowAll}>
          {t("Show {count} more", { count: debtors.length - shown.length })}
        </button>
      ) : null}
      {settled.length ? (
        <button
          type="button"
          className="owe-more owe-fold"
          aria-expanded={settledOpen}
          onClick={() => setSettledOpen(!settledOpen)}
        >
          {capitalize(t("Up to date · {count}", { count: settled.length }))}
          {settledOpen ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
        </button>
      ) : null}
      {settledOpen ? settled.map(renderRow) : null}
      {inactive.length ? (
        <button
          type="button"
          className="owe-more owe-fold"
          aria-expanded={inactiveOpen}
          onClick={() => setInactiveOpen(!inactiveOpen)}
        >
          <span>{t("Inactive students · {count}", { count: inactive.length })}</span>
          {inactiveOwed > 0 ? <b className="owe-amount">{formatMoney(inactiveOwed, locale)}</b> : null}
          {inactiveOpen ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
        </button>
      ) : null}
      {inactiveOpen ? inactive.map(renderRow) : null}
      {children}
    </>
  );
}
