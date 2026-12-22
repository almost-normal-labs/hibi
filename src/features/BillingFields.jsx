import { useId, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import { useI18n } from "../i18n/index.jsx";
import { IconButton, MoneyInput, Segmented, Select } from "../components/ui";
import { PickerPopover } from "../components/PickerPopover";
import { addDays } from "../domain/dates";
import { groupBillingFor, periodOf } from "../domain/monthlyBilling";
import { formatHours, formatMoney, formatShortDate, monthLong } from "../utils/displayFormat";
import {
  applyFromFor,
  applyFromOptions,
  backdatedEffects,
  billingChanges,
  billingTermChanged,
  feeSuggestion,
  monthlyTotal,
  nextDueDates,
  switchCredits,
} from "./communityModel";
import "./billingFields.css";

const MODES = [
  { value: "perClass", label: "Per class", detail: "You charge each class they attend" },
  { value: "monthly", label: "Monthly", detail: "The same fee every month" },
];
const NTH_LABELS = { 1: "1st class", 2: "2nd class", 3: "3rd class", 4: "4th class", last: "Last class" };
const NTH_SHORT = { 1: "1st", 2: "2nd", 3: "3rd", 4: "4th", last: "Last" };
const DAYS = Array.from({ length: 28 }, (_, index) => index + 1);

function capitalize(text) {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

/** «Día 5», «1.ª clase». */
function dueLabel(due, t) {
  return due.type === "nthClass" ? t(NTH_LABELS[due.nth]) : t("Day {day}", { day: due.day });
}

/**
 * When a fee falls due: opens the days of the month as a calendar and, below, one of its classes, all in
 * sight. `inherit` adds «Con el grupo» (null).
 */
function DuePicker({ due, onChange, label, inherit = false }) {
  const { t } = useI18n();
  const triggerRef = useRef(null);
  const id = useId();
  const [open, setOpen] = useState(false);
  const day = due?.type === "dayOfMonth" ? Number(due.day) : 0;
  const nth = due?.type === "nthClass" ? String(due.nth) : "";
  const choose = (next) => {
    onChange(next);
    setOpen(false);
  };
  const moveDay = (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
    if (!step) return;
    event.preventDefault();
    const days = [...event.currentTarget.children];
    days[days.indexOf(event.target) + step]?.focus();
  };
  return (
    <span className="select-menu-wrap">
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={label}
        className={`select-trigger-hibi select-trigger ${open ? "is-open" : ""}`.trim()}
        onClick={() => setOpen(!open)}
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
          event.preventDefault();
          setOpen(true);
        }}
      >
        <span className="select-value">{due ? dueLabel(due, t) : t("Like the group")}</span>
        <ChevronDown className="select-chevron" aria-hidden="true" />
      </button>
      <PickerPopover
        open={open}
        onClose={() => setOpen(false)}
        triggerRef={triggerRef}
        title={label}
        className="bf-due"
      >
        <div id={id} className="bf-due-body">
          {inherit ? (
            <button type="button" className="chip" aria-pressed={!due} onClick={() => choose(null)}>
              {t("Like the group")}
            </button>
          ) : null}
          <h4 className="overline">{t("Day of the month")}</h4>
          <div className="date-grid" role="group" aria-label={t("Day of the month")} onKeyDown={moveDay}>
            {DAYS.map((item) => (
              <button
                key={item}
                type="button"
                className={`date-day ${item === day ? "is-selected" : ""}`.trim()}
                aria-label={t("Day {day}", { day: item })}
                aria-pressed={item === day}
                data-picker-autofocus={item === day ? "true" : undefined}
                onClick={() => choose({ type: "dayOfMonth", day: item })}
              >
                {item}
              </button>
            ))}
          </div>
          <h4 className="overline">{t("Or on a class")}</h4>
          <div className="chip-row" role="group" aria-label={t("Or on a class")}>
            {["1", "2", "3", "4", "last"].map((item) => (
              <button
                key={item}
                type="button"
                className="chip"
                aria-label={t(NTH_LABELS[item])}
                aria-pressed={item === nth}
                data-picker-autofocus={item === nth ? "true" : undefined}
                onClick={() => choose({ type: "nthClass", nth: item === "last" ? "last" : Number(item) })}
              >
                {t(NTH_SHORT[item])}
              </button>
            ))}
          </div>
        </div>
      </PickerPopover>
    </span>
  );
}

/** A control under its name. The control names itself: this label is the visible one, unless it is a `figure`. */
function Labelled({ label, children, figure = false }) {
  return (
    <div className="bf-field">
      <span className="field-label" aria-hidden={figure ? undefined : true}>
        {label}
      </span>
      {children}
    </div>
  );
}

// «Octubre (este mes)», «Noviembre», «Enero 2027»: the year only when it is not this one.
function monthName(month, asOf, locale) {
  const name = monthLong(`${month}-01`, locale);
  return month.slice(0, 4) === asOf.slice(0, 4) ? name : `${name} ${month.slice(0, 4)}`;
}

function monthOption(month, asOf, locale, t) {
  const label = capitalize(monthName(month, asOf, locale));
  return month === periodOf(asOf) ? `${label} (${t("this month")})` : label;
}

/**
 * «Aplica desde»: for an arrangement that is monthly or changes. The hint says what happens to the
 * months around the chosen one; switching to monthly in this month lists what each student owes, and
 * a start in a past month that was not monthly says what it does to the money owed (`effects`).
 */
function startChoice(state, group, members, draft, asOf) {
  const latest = groupBillingFor(group);
  const changed = billingTermChanged(group, draft);
  if (!changed && latest?.mode !== "monthly") return null;
  const period = periodOf(asOf);
  const from = applyFromFor(group, draft, asOf);
  const monthly = draft.mode === "monthly";
  const wasMonthly = groupBillingFor(group, from)?.mode === "monthly";
  const values = { month: from };
  let hint = "";
  let effects = null;
  if (!monthly) {
    hint = "Monthly fees end in {last}; per-class charges start in {month}.";
    values.last = periodOf(addDays(`${from}-01`, -1));
  } else if (!changed && from === (latest?.effectiveFrom || "")) {
    hint = from > period ? "Monthly fees start in {month}; until then classes are charged per class." : "";
  } else if (wasMonthly && changed) {
    hint =
      from > period
        ? "The new fee starts in {month}."
        : "The new fee applies from {month}; months already paid stay as they are.";
  } else if (from === period) {
    hint = "The {month} fee is created and what they already paid per class is discounted:";
  } else if (from < period) {
    // Backdated: fees born overdue and the unpaid classes they now cover, from what saving would store.
    effects = backdatedEffects(state, group, members, draft, asOf);
  } else {
    hint = "Monthly fees start in {month}; until then classes are charged per class.";
  }
  return {
    from,
    options: applyFromOptions(group, draft, asOf, state),
    hint,
    values,
    effects,
    credits: monthly && !wasMonthly && from === period ? switchCredits(state, group, members, draft, asOf, from) : [],
  };
}

// The figures of a start in a past month: fees born overdue and unpaid classes it forgives, then the
// fees already owed that stop being charged, if any (one string: a single text node).
function backdatedHint({ count, total, stopped, dropped = 0, droppedTotal = 0 }, locale, t) {
  const main = createdHint({ count, total, stopped }, locale, t);
  if (!dropped) return main;
  const values = { count: dropped, total: formatMoney(droppedTotal, locale) };
  const gone = t(
    dropped === 1
      ? "1 fee already owed stops being charged ({total})."
      : "{count} fees already owed stop being charged ({total}).",
    values,
  );
  return `${main} ${gone}`;
}

function createdHint({ count, total, stopped }, locale, t) {
  const values = { count, total: formatMoney(total, locale), debt: formatMoney(stopped, locale) };
  if (!count)
    return t(
      stopped
        ? "No fee is created overdue; unpaid classes in those months ({debt}) stop being charged."
        : "No fee is created overdue.",
      values,
    );
  if (!stopped)
    return t(
      count === 1
        ? "1 fee is created already overdue ({total})."
        : "{count} fees are created already overdue ({total}).",
      values,
    );
  return t(
    count === 1
      ? "1 fee is created already overdue ({total}) and unpaid classes in those months ({debt}) stop being charged."
      : "{count} fees are created already overdue ({total}) and unpaid classes in those months ({debt}) stop being charged.",
    values,
  );
}

/** «+ Precio distinto para un alumno»: picks one of the students who still pay like the group. */
function AddStudent({ students, onPick }) {
  const { t } = useI18n();
  if (!students.length) return null;
  return (
    <Select
      className="bf-add"
      aria-label={t("Different price for a student")}
      placeholder={t("+ Different price for a student")}
      value=""
      onChange={(event) => event.target.value && onPick(event.target.value)}
    >
      <option value="">{t("+ Different price for a student")}</option>
      {students.map((student) => (
        <option key={student.id} value={student.id}>
          {student.fullName}
        </option>
      ))}
    </Select>
  );
}

/**
 * A student of a monthly group who pays differently: one line saying what they pay, which opens its
 * choices. `from` is the month an unsaved change applies from.
 */
function StudentTerm({
  student,
  adjustment,
  groupFee,
  groupRate,
  ownRate,
  classPrice,
  from,
  open,
  onToggle,
  ...actions
}) {
  const { t, locale } = useI18n();
  const { onChange, onRate, onRemove } = actions;
  const name = student.fullName;
  const { mode } = adjustment;
  const price =
    mode === "perClass"
      ? t("{amount} per class", { amount: formatMoney(classPrice, locale) })
      : mode === "customFee" && adjustment.fee === null
        ? "—"
        : t("{amount} a month", {
            amount: formatMoney(Number(mode === "customFee" ? adjustment.fee : groupFee) || 0, locale),
          });
  const summary = [price, adjustment.due ? dueLabel(adjustment.due, t) : ""];
  // Closed, an unsaved change still says since when; open, its foot does.
  if (from && !open) summary.push(t("from {month}", { month: from }));
  const bodyId = `billing-term-${student.id}`;
  return (
    <div className={`bf-student ${open ? "is-open" : ""}`.trim()}>
      <button type="button" className="bf-student-head" aria-expanded={open} aria-controls={bodyId} onClick={onToggle}>
        <strong>{name}</strong>
        <span>{summary.filter(Boolean).join(" · ")}</span>
        {open ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
      </button>
      {open ? (
        <div className="bf-student-body" id={bodyId}>
          <Segmented
            tone="soft"
            value={mode}
            label={t("How {name} pays", { name })}
            onChange={(next) =>
              onChange({
                mode: next,
                fee: next === "customFee" ? (adjustment.fee ?? groupFee ?? 0) : null,
                due: next === "perClass" ? null : adjustment.due || null,
              })
            }
            items={[
              { value: "group", label: "Same fee" },
              { value: "customFee", label: "Other fee" },
              { value: "perClass", label: "Per class" },
            ]}
          />
          <div className="bf-grid">
            {mode === "customFee" ? (
              <Labelled label={t("Fee")}>
                <MoneyInput
                  label={t("Fee for {name}", { name })}
                  value={adjustment.fee ?? ""}
                  suffix={t("/ month")}
                  onChange={(value) => onChange({ ...adjustment, fee: value === "" ? null : Number(value) })}
                />
              </Labelled>
            ) : null}
            {mode === "perClass" ? (
              <Labelled label={t("Hourly rate")}>
                {/* Blank: the group's price per hour. */}
                <MoneyInput
                  label={t("Price per hour for {name}", { name })}
                  value={ownRate ?? ""}
                  placeholder={String(groupRate ?? "")}
                  suffix={t("/ hour")}
                  onChange={(value) => onRate(value === "" ? undefined : Number(value))}
                />
              </Labelled>
            ) : (
              /* Monthly payers may fall due on their own day or class instead of the group's. */
              <Labelled label={t("Due")}>
                <DuePicker
                  inherit
                  due={adjustment.due || null}
                  onChange={(due) => onChange({ ...adjustment, due })}
                  label={t("When {name} pays", { name })}
                />
              </Labelled>
            )}
          </div>
          <div className="bf-student-foot">
            <span>{from ? t("Applies from {month}.", { month: from }) : ""}</span>
            <button
              type="button"
              className="link-button"
              aria-label={t("Remove adjustment for {name}", { name })}
              onClick={onRemove}
            >
              {t("Pay like the group")}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * «Forma de cobro»: per class with its rate, or monthly with its fee and due date; then the students who
 * pay differently and, for an existing group (`chooseStart`), the month a change applies from.
 */
export function BillingFields({ draft, setDraft, group, members = [], state, asOf, defaultRate, chooseStart = false }) {
  const { t, locale } = useI18n();
  const [openId, setOpenId] = useState("");
  const [startOpen, setStartOpen] = useState(false);
  const monthly = draft.mode === "monthly";
  // Until the fee is written there is nothing to say about who pays it or since when.
  const priced = !monthly || draft.monthlyFee !== null;
  const rate = Number.isFinite(draft.hourlyRate) ? draft.hourlyRate : defaultRate;
  const slots = group?.weeklySchedule || [];
  const hours = slots.length
    ? slots.reduce((sum, slot) => sum + (Number(slot.durationHours) || 0), 0) / slots.length
    : Number(state.settings?.defaultClassHours) || 0;
  const perClass = Math.round(hours * (Number(rate) || 0) * 100) / 100;
  const suggestion =
    monthly && !priced && group?.id ? feeSuggestion(state, { ...group, hourlyRate: draft.hourlyRate }, asOf) : null;
  const due = draft.due || { type: "dayOfMonth", day: 5 };
  // A day of the month says it all; which date «1.ª clase» is does not.
  const nextDues = monthly && group && due.type === "nthClass" ? nextDueDates(state, group, draft, asOf) : [];
  const adjustedIds = Object.keys(draft.adjustments || {}).filter((id) => members.some((student) => student.id === id));
  const totals = monthlyTotal(state, group, members, draft);
  const setAdjustment = (id, value) =>
    setDraft((current) => {
      const adjustments = { ...current.adjustments };
      if (value) adjustments[id] = value;
      else delete adjustments[id];
      return { ...current, adjustments };
    });
  // Own prices per hour in this group, by student id (an entry without a number is still being typed).
  const rates = draft.rates || {};
  const ownRateIds = Object.keys(rates).filter((id) => members.some((student) => student.id === id));
  const setRate = (id, value) =>
    setDraft((current) => {
      const { [id]: _previous, ...rest } = current.rates || {};
      return { ...current, rates: value === undefined ? rest : { ...rest, [id]: value } };
    });
  const classPrice = (id) =>
    Math.round(hours * (Number.isFinite(rates[id]) ? rates[id] : Number(rate) || 0) * 100) / 100;
  // A backdated start derives the group's fees twice (before and after): only when the inputs change.
  const start = useMemo(
    () => (chooseStart && priced && group?.id ? startChoice(state, group, members, draft, asOf) : null),
    [chooseStart, priced, group, members, draft, asOf, state],
  );
  const termChanged = Boolean(start) && billingTermChanged(group, draft);
  const choosingStart = start && (startOpen || draft.applyFrom !== null || termChanged);
  // With the group's terms as they were, the month only corrects since when it is monthly; a student's
  // change keeps its own month (see adjustmentStart), so «Aplica desde» would promise too much.
  const startLabel = t(termChanged ? "Applies from" : "Monthly since");
  // Changing how a student pays never rewrites the months before it applies, and a switch to per class may
  // start later than the other changes: each student says since when. With the workspace, as saving does
  // (the records decide whether this month was already lived monthly, see perClassStart).
  const pending = useMemo(
    () =>
      chooseStart && monthly && priced && group?.id
        ? billingChanges(group, members, draft, asOf, draft.applyFrom ?? null, state).starts
        : {},
    [chooseStart, monthly, priced, group, members, draft, asOf, state],
  );
  const monthOf = (id) => (pending[id] ? monthName(pending[id], asOf, locale) : "");
  // Taken off the list in this edit: from then on they pay like the group.
  const returning = members.filter((student) => pending[student.id] && !adjustedIds.includes(student.id));
  const payDifferent = monthly ? adjustedIds : ownRateIds;
  const others = members.filter((student) => !payDifferent.includes(student.id));
  return (
    <div className="billing-fields">
      <div className="bf-modes" role="group" aria-label={t("Billing")}>
        {MODES.map((item) => (
          <button
            key={item.value}
            type="button"
            className="bf-mode"
            aria-label={t(item.label)}
            aria-pressed={draft.mode === item.value}
            onClick={() => setDraft({ ...draft, mode: item.value })}
          >
            <strong>{t(item.label)}</strong>
            <span>{t(item.detail)}</span>
          </button>
        ))}
      </div>

      {monthly ? (
        <div className="bf-block">
          <div className="bf-grid">
            <Labelled label={t("Fee")}>
              <MoneyInput
                label={t("Monthly fee per student")}
                value={draft.monthlyFee ?? ""}
                suffix={t("/ month")}
                onChange={(value) => setDraft({ ...draft, monthlyFee: value === "" ? null : Number(value) })}
              />
            </Labelled>
            <Labelled label={t("Due")}>
              <DuePicker
                due={due}
                onChange={(next) => setDraft((current) => ({ ...current, due: next }))}
                label={t("How it falls due")}
              />
            </Labelled>
          </div>
          {suggestion?.fee ? (
            <p className="bf-note">
              {t("Suggested {fee} ({classes} classes × {perClass})", {
                fee: formatMoney(suggestion.fee, locale),
                classes: suggestion.classes,
                perClass: formatMoney(suggestion.perClass, locale),
              })}{" "}
              <button
                type="button"
                className="link-button"
                onClick={() => setDraft({ ...draft, monthlyFee: suggestion.fee })}
              >
                {t("Use")}
              </button>
            </p>
          ) : null}
          {nextDues.length ? (
            <p className="bf-note">
              {capitalize(
                t("next: {dates}", { dates: nextDues.map((date) => formatShortDate(date, locale)).join(", ") }),
              )}
            </p>
          ) : null}
        </div>
      ) : (
        <div className="bf-block">
          <div className="bf-grid">
            <Labelled label={t("Hourly rate")}>
              <MoneyInput
                label={t("Hourly rate")}
                value={draft.hourlyRate ?? ""}
                placeholder={String(defaultRate ?? "")}
                suffix={t("/ hour")}
                onChange={(value) => setDraft({ ...draft, hourlyRate: value === "" ? null : Number(value) })}
              />
            </Labelled>
            {hours ? (
              <Labelled figure label={t("Class of {hours}", { hours: formatHours(hours, locale) })}>
                <b className="bf-figure">{formatMoney(perClass, locale)}</b>
              </Labelled>
            ) : null}
          </div>
        </div>
      )}

      {members.length && priced ? (
        <div className="bf-block">
          {payDifferent.length ? <h3 className="overline">{t("Pay differently")}</h3> : null}
          {monthly && adjustedIds.length ? (
            <div className="bf-students">
              {adjustedIds.map((id) => (
                <StudentTerm
                  key={id}
                  student={members.find((item) => item.id === id)}
                  adjustment={draft.adjustments[id]}
                  groupFee={draft.monthlyFee}
                  groupRate={rate}
                  ownRate={rates[id]}
                  classPrice={classPrice(id)}
                  from={monthOf(id)}
                  open={openId === id}
                  onToggle={() => setOpenId(openId === id ? "" : id)}
                  onChange={(value) => setAdjustment(id, value)}
                  onRate={(value) => setRate(id, value)}
                  onRemove={() => setAdjustment(id, null)}
                />
              ))}
            </div>
          ) : null}
          {!monthly && ownRateIds.length ? (
            <div className="bf-students">
              {ownRateIds.map((id) => {
                const { fullName } = members.find((item) => item.id === id);
                return (
                  <div className="bf-rate" key={id}>
                    <span>
                      <strong>{fullName}</strong>
                      <small>{t("{amount} per class", { amount: formatMoney(classPrice(id), locale) })}</small>
                    </span>
                    <MoneyInput
                      label={t("Price per hour for {name}", { name: fullName })}
                      value={rates[id] ?? ""}
                      suffix={t("/ hour")}
                      onChange={(value) => setRate(id, value === "" ? null : Number(value))}
                    />
                    <IconButton
                      label={t("Remove the different price for {name}", { name: fullName })}
                      icon={X}
                      onClick={() => setRate(id)}
                    />
                  </div>
                );
              })}
            </div>
          ) : null}
          {returning.map((student) => (
            <p className="bf-note" key={student.id}>
              {t("{name} pays like the group from {month}.", {
                name: student.fullName,
                month: monthOf(student.id),
              })}
            </p>
          ))}
          <AddStudent
            students={others}
            onPick={(id) => {
              if (!monthly) return setRate(id, Number(rate) || 0);
              setAdjustment(id, { mode: "customFee", fee: draft.monthlyFee ?? 0 });
              setOpenId(id);
            }}
          />
        </div>
      ) : null}

      {choosingStart ? (
        <div className="bf-block">
          <Labelled label={startLabel}>
            <Select
              aria-label={startLabel}
              value={start.from}
              onChange={(event) => setDraft((current) => ({ ...current, applyFrom: event.target.value }))}
            >
              {start.from === "" ? <option value="">{t("Since it started")}</option> : null}
              {start.options.map((month) => (
                <option key={month} value={month}>
                  {monthOption(month, asOf, locale, t)}
                </option>
              ))}
            </Select>
          </Labelled>
          {start.effects ? (
            <p className="bf-note">{backdatedHint(start.effects, locale, t)}</p>
          ) : start.hint ? (
            <p className="bf-note">
              {t(
                start.hint,
                Object.fromEntries(
                  Object.entries(start.values).map(([key, month]) => [key, monthLong(`${month}-01`, locale)]),
                ),
              )}
            </p>
          ) : null}
          {start.credits.length ? (
            <div className="billing-credits">
              {start.credits.map((item) => (
                <span key={item.student.id}>
                  {item.student.fullName.split(" ")[0]} {formatMoney(item.fee, locale)} −{" "}
                  {formatMoney(item.paid, locale)} = <b>{formatMoney(item.amount, locale)}</b>
                </span>
              ))}
            </div>
          ) : null}
        </div>
      ) : start ? (
        <div className="bf-since">
          <span>
            {start.from
              ? t("Monthly since {month}", { month: monthName(start.from, asOf, locale) })
              : t("Monthly since it started")}
          </span>
          <button
            type="button"
            className="link-button"
            aria-label={t("Change the starting month")}
            onClick={() => setStartOpen(true)}
          >
            {t("Change")}
          </button>
        </div>
      ) : null}

      {members.length && priced ? (
        <div className="bf-total">
          <span>
            {t(monthly ? "Per month" : "Per class")}
            <small>
              {monthly && totals.perClass
                ? `${t(totals.monthly === 1 ? "{count} monthly fee" : "{count} monthly fees", { count: totals.monthly })} + ${t("{count} per class", { count: totals.perClass })}`
                : t(members.length === 1 ? "{count} student" : "{count} students", { count: members.length })}
            </small>
          </span>
          <b>
            {formatMoney(
              monthly ? totals.total : members.reduce((sum, student) => sum + classPrice(student.id), 0),
              locale,
            )}
          </b>
        </div>
      ) : null}
    </div>
  );
}
