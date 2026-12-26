import { useRememberFilters, useReturnFilters } from "../hooks/useReturnFilters";
import { useMemo, useState } from "react";
import { ArrowUpRight, CalendarDays, Clock3, Wallet, Search, CircleCheck, TrendingUp } from "lucide-react";
import { Button, Select, Segmented } from "../components/ui";
import { ArchivedGroupsScope } from "../components/ArchivedGroupsScope";
import { StudentAvatar } from "../components/StudentAvatar";
import { useI18n } from "../i18n";
import { formatMoney, formatShortDate, formatMonthYear } from "../utils/displayFormat";
import { normalizeSearchText } from "../utils/searchText";
import { sumMoney } from "../domain/money";
import { deriveMonthlyCharges, nextPeriod, periodOf } from "../domain/monthlyBilling";
import { debtsThrough, paymentsBetween, periodRange, monthProjection } from "./homeDashboardModel";
import { studentDebtRows } from "./lostPaymentsModel";
import { CollectSheet } from "./CollectSheet";
import { useLostPaymentActions } from "./LostPayments";
import "./payments.css";

export default function Payments({
  state,
  derived,
  actions,
  openPage,
  intent,
  archiveScope,
  filterCache = undefined,
  navigationReason = undefined,
}) {
  const previous = useReturnFilters(filterCache, navigationReason);
  const { t, locale } = useI18n(),
    asOf = state.settings.asOfDate;
  const money = (n) => formatMoney(n, locale),
    date = (d) => formatShortDate(d, locale, { weekday: false });
  const [view, setView] = useState(previous.view || intent?.view || "due");
  const [period, setPeriod] = useState(previous.period || "monthly");
  const [query, setQuery] = useState(previous.query || "");
  const [scope, setScope] = useState(previous.scope || intent?.group || "all");
  const [student, setStudent] = useState(previous.student || intent?.studentId || "");
  const [status, setStatus] = useState(previous.status || intent?.status || "all");
  const [pay, setPay] = useState(null);
  const [limit, setLimit] = useState(previous.limit || 25);
  useRememberFilters(filterCache, { view, period, query, scope, student, status, limit });
  const lostActions = useLostPaymentActions(actions);
  const names = useMemo(() => new Map(state.students.map((s) => [s.id, s])), [state.students]);
  const groups = useMemo(() => new Map(state.groups.map((g) => [g.id, g.name])), [state.groups]);
  const range = periodRange(asOf, period);
  const debts = useMemo(() => debtsThrough(state, derived.classLog, asOf, scope), [state, derived, asOf, scope]);
  const movements = useMemo(
    () => paymentsBetween(state, derived.classLog, range.start, asOf, scope).reverse(),
    [state, derived, range.start, asOf, scope],
  );
  const upcoming = useMemo(
    () =>
      deriveMonthlyCharges(state, asOf, { through: nextPeriod(periodOf(asOf)) }).filter(
        (c) => c.dueDate > asOf && c.balance > 0 && c.status === "pending" && (scope === "all" || scope === c.groupId),
      ),
    [state, scope, asOf],
  );
  const projection = useMemo(() => monthProjection(state, derived.classLog, asOf), [state, derived, asOf]);
  const match = (d) =>
    (view !== "due" ||
      (status !== "active" && status !== "inactive") ||
      (names.get(d.studentId)?.status === "Inactive") === (status === "inactive")) &&
    (!student || d.studentId === student) &&
    normalizeSearchText(names.get(d.studentId)?.fullName || "").includes(normalizeSearchText(query));
  const owed = debts.filter(match);
  const shownPayments = movements.filter(match);
  const pending = owed
    .filter((d) => status !== "overdue" || d.overdue > 0)
    .map((d) => (status === "overdue" ? { ...d, amount: d.overdue, reasons: d.reasons.filter((r) => r.overdue) } : d))
    .map((d) => ({ ...d, date: d.reasons.map((r) => r.date).sort()[0] }))
    .sort((a, b) => a.date.localeCompare(b.date));
  const list = view === "due" ? pending : view === "advance" ? upcoming.filter(match) : shownPayments;
  const openAnalysis = () =>
    openPage("grades", {
      type: "open-tracking",
      tab: "payments",
      group: view === "forecast" ? "all" : scope,
      ...(view === "history" ? { range: { start: range.start, end: asOf } } : {}),
    });
  const change = (v) => {
    setView(v);
    setLimit(25);
  };
  const tabs = [
    { value: "due", label: "To collect" },
    { value: "history", label: "Transactions" },
    { value: "advance", label: "Advances" },
    { value: "forecast", label: "Forecast" },
  ];
  const stats = [
    {
      title: t("To collect"),
      value: sumMoney(owed, (d) => d.amount),
      icon: Wallet,
      caption: t("All open balances"),
      tone: "debt",
      select: () => {
        setStatus("all");
        change("due");
      },
    },
    {
      title: t("Overdue"),
      value: sumMoney(owed, (d) => d.overdue),
      icon: Clock3,
      caption: t("Included in outstanding"),
      tone: "late",
      select: () => {
        setStatus("overdue");
        change("due");
      },
    },
    {
      title: t("Collected"),
      value: sumMoney(shownPayments, (d) => d.amount),
      icon: CircleCheck,
      caption: date(range.start) + " – " + date(asOf),
      tone: "paid",
      select: () => change("history"),
    },
  ];
  const payName = names.get(pay?.studentId);
  return (
    <div className="page money-page">
      <header className="cash-head">
        <div>
          <span className="overline">
            {t("Balances through")} {date(asOf)}
          </span>
          <h1>{t("Payments")}</h1>
        </div>
        <Button onClick={openAnalysis} icon={ArrowUpRight}>
          {t("Analysis")}
        </Button>
      </header>
      {archiveScope?.count ? <ArchivedGroupsScope scope={archiveScope} /> : null}
      <div className="cash-tabs">
        {tabs.map((tab) => (
          <button type="button" key={tab.value} aria-pressed={view === tab.value} onClick={() => change(tab.value)}>
            {t(tab.label)}
          </button>
        ))}
      </div>
      {view === "forecast" ? (
        <section className="estimate">
          <TrendingUp />
          <h2>{formatMonthYear(asOf, locale)}</h2>
          <p>{t("All groups · estimated month end")}</p>
          <strong>{money(projection.projected)}</strong>
          {[
            [t("Collected"), projection.collected],
            [t("Monthly fees outstanding"), projection.monthlyDue],
            [t("Upcoming scheduled lessons"), projection.perClass],
          ].map(([title, value]) => (
            <div key={title}>
              <span>{title}</span>
              <b>{money(value)}</b>
            </div>
          ))}
          <p>
            {t("Assumes full attendance and payment of the remaining monthly fees. Actual collections stop today.")}
          </p>
        </section>
      ) : (
        <>
          <div className="cash-stats">
            {stats.map(({ title, value, caption, icon: Icon, tone, select }) => (
              <button type="button" key={tone} className={tone} onClick={select}>
                <span>
                  <Icon size={17} />
                  {title}
                </span>
                <b>{money(value)}</b>
                <small>{caption}</small>
              </button>
            ))}
          </div>
          <div className="cash-toolbar">
            <label>
              <Search size={17} />
              <input
                type="search"
                aria-label={t("Search students")}
                placeholder={t("Search students")}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setLimit(25);
                }}
              />
            </label>
            <Select
              aria-label={t("Group")}
              value={scope}
              onChange={(e) => {
                setScope(e.target.value);
                setLimit(25);
              }}
            >
              <option value="all">{t("All groups")}</option>
              <option value="individual">{t("Individual")}</option>
              {state.groups.map((g) => (
                <option value={g.id} key={g.id}>
                  {g.name}
                </option>
              ))}
            </Select>
            {view === "history" ? (
              <Segmented
                tone="soft"
                label={t("Period")}
                value={period}
                onChange={setPeriod}
                items={[
                  { value: "today", label: "Today" },
                  { value: "weekly", label: "Week" },
                  { value: "monthly", label: "Month" },
                  { value: "yearly", label: "Year" },
                ]}
              />
            ) : null}
            {view === "due" ? (
              <Select aria-label={t("Balance filter")} value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="all">{t("All balances")}</option>
                <option value="overdue">{t("With overdue balances")}</option>
                <option value="active">{t("Active only")}</option>
                <option value="inactive">{t("Inactive")}</option>
              </Select>
            ) : null}
          </div>
          {student ? (
            <button className="link-button" type="button" onClick={() => setStudent("")}>
              {names.get(student)?.fullName} · {t("Clear filters")} ×
            </button>
          ) : null}
          <div className="cash-count">
            <h2>
              {view === "due" ? t("Oldest first") : view === "advance" ? t("Upcoming monthly fees") : t("Transactions")}{" "}
              · {list.length}
            </h2>
            <b>{money(sumMoney(list, (d) => (view === "advance" ? d.balance : d.amount)))}</b>
          </div>
          {!list.length ? (
            <div className="cash-blank">
              <CalendarDays />
              <p>
                {t(
                  view === "due"
                    ? "No open balances here."
                    : view === "advance"
                      ? "No upcoming monthly fees."
                      : "No payments in this period.",
                )}
              </p>
              <Button
                onClick={() => {
                  setScope("all");
                  setStatus("all");
                  setStudent("");
                  setQuery("");
                  setPeriod("monthly");
                }}
              >
                {t("Clear filters")}
              </Button>
            </div>
          ) : null}
          {list.slice(0, limit).map((d) => {
            const person = names.get(d.studentId);
            const history = view === "history",
              advance = view === "advance";
            const subtitle = history
              ? [date(d.date), groups.get(d.groupId) || t("Individual"), d.method ? t(d.method) : "", d.period]
                  .filter(Boolean)
                  .join(" · ")
              : advance
                ? groups.get(d.groupId) + " · " + date(d.dueDate)
                : [
                    date(d.date),
                    ...new Set(d.reasons.map((r) => groups.get(r.groupId) || t("Individual"))),
                    d.inactive ? t("Inactive") : "",
                  ]
                    .filter(Boolean)
                    .join(" · ");
            return (
              <div className="cash-entry" key={d.id || d.studentId}>
                <button
                  type="button"
                  className="cash-person"
                  onClick={() => openPage("community", { type: "open-student", id: d.studentId })}
                >
                  <StudentAvatar name={person?.fullName} avatarId={person?.avatarId} size="small" decorative />
                  <span>
                    <strong>{person?.fullName || t("Former student")}</strong>
                    <small>{subtitle}</small>
                  </span>
                </button>
                <div className="cash-amount">
                  <b>{money(advance ? d.balance : d.amount)}</b>
                  {d.overdue > 0 ? (
                    <small>
                      {money(d.overdue)} · {t("Overdue")}
                    </small>
                  ) : null}
                </div>
                {!history ? (
                  <Button aria-label={t("Collect") + " · " + person?.fullName} onClick={() => setPay(d)}>
                    {t("Collect")}
                  </Button>
                ) : null}
              </div>
            );
          })}
          {limit < list.length ? <Button onClick={() => setLimit(limit + 25)}>{t("Show more")}</Button> : null}
        </>
      )}
      {pay && payName ? (
        <CollectSheet
          open
          studentId={payName.id}
          studentName={payName.fullName}
          onClose={() => setPay(null)}
          lostActions={lostActions}
          rows={studentDebtRows(state, derived, {
            studentId: payName.id,
            asOf,
            scope,
            upcomingChargeId: pay.id || "",
          }).filter((d) => (view === "advance" ? d.key === pay.id : status !== "overdue" || d.canLose))}
        />
      ) : null}
    </div>
  );
}
