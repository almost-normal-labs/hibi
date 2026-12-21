import { useEffect, useRef, useState } from "react";
import { ArrowRight, CalendarPlus, ChevronRight, History, Undo2 } from "lucide-react";
import { useI18n } from "../i18n/index.jsx";
import { BottomSheet, Button, Field, Input, MoneyInput, Segmented, Select } from "../components/ui";
import { formatMoney } from "../utils/displayFormat.js";
import { createStableId } from "../domain/ids.js";
import { addDays } from "../domain/dates.js";
import { renewalPreview, validateRenewal, undoRenewal } from "../domain/renewalPreview.js";
import "./renewals.css";

const KINDS = { shift: "Move payment", pending: "Makeup pending", discount: "Discount", keep: "Keep unchanged" };
const MODES = {
  weekday: "Weekday of the month",
  fixed: "Fixed day of the month",
  nth: "Class number in the month",
};
const STEPS = { session: "1 class", week: "1 week", day: "1 day", month: "1 month", custom: "Other date" };
// Cancelling moves this payment and the ones after it unless the teacher picks something else.
const START = { kind: "shift", step: "session", permanent: true };
const CANCEL_OPTIONS = [
  { kind: "shift", label: "Move the payment", hint: "The class is made up with more days" },
  { kind: "pending", label: "Make it up later", hint: "It stays as a pending makeup" },
  { kind: "discount", label: "Discount the class", hint: "Less to pay this time" },
  { kind: "keep", label: "Only cancel", hint: "Payments stay the same" },
];
const TITLES = {
  cancel: "Class didn't happen?",
  edit: "Change payment date",
  summary: "Upcoming payments",
  history: "Adjustment history",
  makeup: "Schedule makeup",
};
const ACTIONS = { cancel: "Cancel class", edit: "Save change", makeup: "Save makeup" };

function useFormats() {
  const { locale, t } = useI18n();
  return {
    t,
    cash: (amount) => formatMoney(amount, locale),
    fmt: (date, long = false) =>
      new Date(date + "T12:00:00").toLocaleDateString(locale, {
        day: "numeric",
        month: long ? "long" : "short",
        ...(long ? { weekday: "long" } : {}),
      }),
  };
}

/** `<option>` children, as the shared Select reads them. */
const optionList = (options, t) =>
  Object.entries(options).map(([key, label]) => (
    <option key={key} value={key}>
      {t(label)}
    </option>
  ));

/** «Recorrer 1 clase · también los siguientes» and the dates that come out of it. */
function ShiftDetails({ common, update, rows, first, schedule }) {
  const { t, fmt } = useFormats();
  const mixed = rows.some((row) => row.item.after !== first.item.after || row.old.date !== first.old.date);
  return (
    <>
      <div className="rn-pair">
        <Field label={t("Move payment by")}>
          <Select value={common.step} onChange={(event) => update({ step: event.target.value })}>
            {optionList(STEPS, t)}
          </Select>
        </Field>
        {common.step === "custom" ? (
          <Field label={t("New date")}>
            <Input
              type="date"
              value={common.date || first.item.after}
              min={addDays(first.old.date, 1)}
              onChange={(event) => update({ date: event.target.value })}
            />
          </Field>
        ) : null}
      </div>
      <PermanentChoice value={common.permanent} onChange={(permanent) => update({ permanent })} />
      <p className="rn-result">
        <span>
          {fmt(first.old.date)} <ArrowRight aria-hidden="true" /> <b>{fmt(first.item.after)}</b>
          {mixed ? ` ${t("and other dates")}` : ""}
        </span>
        <small>{t("Next ones: {dates}", { dates: schedule(first) })}</small>
      </p>
    </>
  );
}

function PermanentChoice({ value, onChange }) {
  const { t } = useI18n();
  return (
    <Field label={t("Which payments change?")}>
      <Segmented
        tone="soft"
        label={t("Which payments change?")}
        value={value}
        onChange={onChange}
        items={[
          { value: true, label: "Also future payments" },
          { value: false, label: "Only this payment" },
        ]}
      />
    </Field>
  );
}

/** One student's payment before and after; `change` opens its own controls. */
function StudentAdjustment({ row, change = null }) {
  const { t, cash, fmt } = useFormats();
  const { item, a: student } = row;
  const discounted = item.kind === "discount";
  const after = discounted
    ? cash(row.fee - item.value)
    : ["shift", "manual"].includes(item.kind)
      ? fmt(item.after)
      : t(KINDS[item.kind]);
  return (
    <div className="rn-student">
      <div className="rn-line">
        <strong>{student.fullName}</strong>
        <span className="rn-dates">
          {discounted ? cash(row.fee) : fmt(item.before)}
          <ArrowRight aria-hidden="true" />
          <b>{after}</b>
        </span>
      </div>
      {change ? (
        <div className="rn-pair">
          <Select
            aria-label={t("Compensation for {name}", { name: student.fullName })}
            value={item.kind}
            onChange={(event) => change({ kind: event.target.value })}
          >
            {optionList(KINDS, t)}
          </Select>
          {discounted ? (
            <MoneyInput
              label={t("Discount for {name}", { name: student.fullName })}
              value={row.typed ?? String(item.value)}
              onChange={(value) => change({ value })}
            />
          ) : null}
          {item.kind === "shift" ? (
            <Select
              aria-label={t("Extension for {name}", { name: student.fullName })}
              value={item.step}
              onChange={(event) => change({ step: event.target.value })}
            >
              {optionList(STEPS, t)}
            </Select>
          ) : null}
          {item.kind === "shift" && item.step === "custom" ? (
            <Input
              type="date"
              aria-label={t("New date for {name}", { name: student.fullName })}
              value={item.after}
              onChange={(event) => change({ date: event.target.value })}
            />
          ) : null}
          {item.kind === "shift" ? (
            <label className="rn-check">
              <input
                type="checkbox"
                checked={item.permanent}
                onChange={(event) => change({ permanent: event.target.checked })}
              />
              {t("Also future payments")}
            </label>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function AdjustmentHistory({ log, state, makeup, undo, busy }) {
  const { t, fmt, cash } = useFormats();
  if (!log.length) return <p className="muted">{t("No adjustments yet.")}</p>;
  const outcome = (item, schedule) => {
    if (item.kind === "discount") return `−${cash(item.value)}`;
    if (["shift", "manual"].includes(item.kind)) return `${fmt(item.before)} → ${fmt(item.after)}`;
    return item.kind === "pending" && schedule ? t("Scheduled") : t(KINDS[item.kind]);
  };
  return log.toReversed().map((event) => {
    const schedule = state.classSchedules.find((item) => item.id === event.scheduleId);
    const title = event.manual ? t("Payment date change") : t("Class on {date}", { date: fmt(event.source) });
    return (
      <article className="rn-event" key={event.id} aria-label={title}>
        <h3>
          {title}
          {event.reverted ? ` · ${t("Reversed")}` : ""}
        </h3>
        {Object.entries(event.items).map(([id, item]) => (
          <div className="rn-line" key={id}>
            <span>{state.students.find((student) => student.id === id)?.fullName || t("Former student")}</span>
            <b>{outcome(item, schedule)}</b>
          </div>
        ))}
        {schedule ? (
          <p className="muted">
            {t("Makeup class")} · {fmt(schedule.startDate, true)} · {schedule.startTime}
          </p>
        ) : null}
        <div className="rn-event-actions">
          {!schedule && !event.manual && !event.restored ? (
            <Button icon={CalendarPlus} disabled={busy} onClick={() => makeup(event)}>
              {t("Schedule makeup")}
            </Button>
          ) : null}
          {!event.reverted ? (
            <Button variant="ghost" icon={Undo2} disabled={busy} onClick={() => undo(event)}>
              {t("Undo adjustment")}
            </Button>
          ) : null}
        </div>
      </article>
    );
  });
}

/**
 * Payment dates of a monthly group. In Clases it asks what a cancelled class does to the payment
 * (`page` "cancel") and schedules its makeup («makeup» of `event`); in the group's «Forma de cobro» it
 * lists the upcoming payments («summary»), changes one («edit») and keeps the history.
 * `home` is the page to return to once something is saved: "" closes the sheet.
 */
export function Renewals({
  group,
  targets,
  session,
  state,
  today,
  page,
  open,
  actions,
  save = undefined,
  event: openEvent = null,
  home = "summary",
}) {
  const { fmt, cash, t } = useFormats();
  const [common, setCommon] = useState(START);
  const [custom, setCustom] = useState({});
  const [expanded, setExpanded] = useState(false);
  const [who, setWho] = useState("");
  const [picked, setPicked] = useState(null);
  const [makeup, setMakeup] = useState(/** @type {{ revert?: boolean, when?: string, time?: string }} */ ({}));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const alertRef = useRef(null);
  useEffect(() => {
    if (error) alertRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [error]);

  const event = picked || openEvent;
  const log = group.renewals || [];
  const { rows, first, next, draft, data, preview } = renewalPreview({
    state,
    group,
    session,
    targets,
    log,
    page,
    who,
    common,
    custom,
  });
  const update = (patch) => {
    setError("");
    setCommon({ ...common, ...patch });
    if (patch.kind) setCustom({});
    else
      setCustom((current) =>
        Object.fromEntries(Object.entries(current).map(([id, item]) => [id, { ...item, ...patch }])),
      );
  };
  const go = (name, id = "") => {
    setError("");
    setCommon(START);
    setCustom({});
    setExpanded(false);
    setMakeup({});
    setPicked(null);
    setWho(id);
    open(name);
  };
  const close = () => {
    if (busy) return false;
    go("");
    return true;
  };

  const revert = makeup.revert ?? !event?.reverted;
  const when = makeup.when || (event ? addDays(event.source >= today ? event.source : today, 1) : "");
  const time = makeup.time || session.startTime || "";
  const adjusted = page === "makeup" && event && revert ? undoRenewal(state, group, event.id) : log;
  const change = (events) => ({ groupId: group.id, expected: log, events });
  const submit = async (operation) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (await operation()) go(home);
      else setError(t("Could not save. Review the changes and try again."));
    } finally {
      setBusy(false);
    }
  };
  const confirm = () => {
    if (page === "makeup") {
      if (!when || when <= event.source || when < today || !time) return setError(t("Choose a later date and a time."));
      const events = adjusted.map((item) => (item.id === event.id ? { ...item, makeup: when, time } : item));
      return submit(() =>
        actions.upsertClassSchedule(
          {
            format: "group",
            groupId: group.id,
            startDate: when,
            startTime: time,
            durationHours: event.durationHours || session.durationHours,
            recurrence: "once",
          },
          { ...change(events), makeupId: event.id },
        ),
      );
    }
    const issue = validateRenewal(rows, next);
    if (issue) return setError(t(issue));
    const payload = change([...log, { ...draft, id: createStableId("renewal"), durationHours: session.durationHours }]);
    return submit(() => (page === "cancel" ? save(payload) : actions.saveRenewal(payload)));
  };

  const schedule = (row, list, from = 0) => [0, 1, 2].map((n) => fmt(next(row, n + from, list).date)).join(" · ");
  const adjust = (row) => (patch) => {
    setError("");
    setCustom({ ...custom, [row.id]: { ...(custom[row.id] || common), ...patch } });
  };
  const students = (editable) =>
    rows.map((row) => (
      <StudentAdjustment
        key={row.id}
        row={{ ...row, typed: (custom[row.id] || common).value }}
        change={editable ? adjust(row) : null}
      />
    ));
  const fifthWeekday =
    first?.item.mode === "weekday" && first.item.permanent && Number(first.item.after.slice(-2)) > 28;

  const cancelPage = () => (
    <>
      <div className="rn-options" role="radiogroup" aria-label={t("What happens to the payment?")}>
        {CANCEL_OPTIONS.map((option) => {
          const on = common.kind === option.kind;
          return (
            <div className={`rn-option ${on ? "is-on" : ""}`.trim()} key={option.kind}>
              <label>
                <input
                  type="radio"
                  name="rn-kind"
                  checked={on}
                  disabled={busy}
                  onChange={() => update({ kind: option.kind })}
                />
                <span>
                  <strong>{t(option.label)}</strong>
                  <small>{t(option.hint)}</small>
                </span>
              </label>
              {on && first && !expanded && option.kind === "shift" ? (
                <div className="rn-details">
                  <ShiftDetails
                    common={common}
                    update={update}
                    rows={rows}
                    first={first}
                    schedule={(row) => schedule(row, preview, 1)}
                  />
                </div>
              ) : null}
              {on && first && !expanded && option.kind === "discount" ? (
                <div className="rn-details">
                  <Field label={t("Discount per student")} hint={`${cash(first.rate)} ÷ ${first.n}`}>
                    <MoneyInput
                      label={t("Discount per student")}
                      value={String(common.value ?? first.suggest)}
                      onChange={(value) => update({ value })}
                    />
                  </Field>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
      {expanded ? <div className="rn-students">{students(true)}</div> : null}
      {data.length > 1 && (expanded || common.kind !== "keep") ? (
        <button type="button" className="link-button rn-adjust" onClick={() => setExpanded(!expanded)}>
          {t(expanded ? "Same for everyone" : "Adjust by student")}
        </button>
      ) : null}
    </>
  );

  const editPage = () => (
    <>
      <div className="rn-pair">
        <Field label={t("Apply to")}>
          <Select value={who} onChange={(input) => go("edit", input.target.value)}>
            <option value="">{t("Whole group")}</option>
            {data.map((row) => (
              <option key={row.id} value={row.id}>
                {row.a.fullName}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("Payment schedule")}>
          <Select value={first.item.mode} onChange={(input) => update({ mode: input.target.value })}>
            {optionList(MODES, t)}
          </Select>
        </Field>
        <Field label={t("Next payment")}>
          <Input type="date" value={first.item.after} onChange={(input) => update({ date: input.target.value })} />
        </Field>
      </div>
      <PermanentChoice value={common.permanent} onChange={(permanent) => update({ permanent })} />
      <p className="rn-result">
        <span>{schedule(first, preview)}</span>
        {fifthWeekday ? <small>{t("If the fifth weekday is missing, use the first of the next month.")}</small> : null}
      </p>
      <div className="rn-students">{students(false)}</div>
    </>
  );

  const summaryPage = () => (
    <>
      <div className="rn-students">
        {data.map((row) => (
          <button type="button" key={row.id} className="rn-person" onClick={() => go("edit", row.id)}>
            <span>
              <strong>{row.a.fullName}</strong>
              <small>{schedule(row, log)}</small>
            </span>
            <span className="rn-dates">
              {log.some((item) => !item.makeup && !item.reverted && item.items[row.id]?.kind === "pending")
                ? `${t("Makeup pending")} · `
                : ""}
              <b>{cash(row.fee)}</b>
              <ChevronRight aria-hidden="true" />
            </span>
          </button>
        ))}
      </div>
      {log.length ? (
        <Button variant="ghost" icon={History} onClick={() => go("history")}>
          {t("History and makeups ({count})", { count: log.length })}
        </Button>
      ) : null}
    </>
  );

  const makeupPage = () => (
    <>
      <p className="muted">{t("Makeup for {date}", { date: fmt(event.source, true) })}</p>
      <div className="rn-pair">
        <Field label={t("Date")}>
          <Input
            type="date"
            value={when}
            min={today}
            onChange={(input) => setMakeup({ ...makeup, when: input.target.value })}
          />
        </Field>
        <Field label={t("Time")}>
          <Input type="time" value={time} onChange={(input) => setMakeup({ ...makeup, time: input.target.value })} />
        </Field>
      </div>
      {!event.reverted ? (
        <label className="rn-check">
          <input
            type="checkbox"
            checked={revert}
            onChange={(input) => setMakeup({ ...makeup, revert: input.target.checked })}
          />
          {t("Undo extensions and discounts for this class")}
        </label>
      ) : null}
      {data.length ? (
        <div className="rn-students">
          <h3 className="overline">{t("Upcoming payments")}</h3>
          {data.map((row) => (
            <div className="rn-line" key={row.id}>
              <span>{row.a.fullName}</span>
              <b>{fmt(next(row, 0, adjusted).date)}</b>
            </div>
          ))}
        </div>
      ) : null}
    </>
  );

  const back = page === "edit" || page === "history" ? "summary" : page === "makeup" && !openEvent ? "history" : "";
  const kicker =
    page === "cancel" || (page === "makeup" && openEvent)
      ? `${group.name} · ${fmt(session.classDate, true)}`
      : group.name;
  return (
    <BottomSheet
      open={Boolean(page)}
      onClose={close}
      kicker={kicker}
      title={t(TITLES[page] || TITLES.summary)}
      className="rn-sheet"
      backLabel={back ? t(TITLES[back]) : undefined}
      onBack={back ? () => !busy && go(back) : undefined}
      footer={
        ACTIONS[page] ? (
          <>
            <Button disabled={busy} onClick={() => (back ? go(back) : close())}>
              {t("Back")}
            </Button>
            <Button variant="primary" disabled={busy} onClick={confirm}>
              {busy ? t("Saving…") : t(ACTIONS[page])}
            </Button>
          </>
        ) : page === "summary" && data.length > 1 ? (
          <Button onClick={() => go("edit")}>{t("Change for the whole group")}</Button>
        ) : null
      }
    >
      <div className="rn">
        {page === "cancel" ? cancelPage() : null}
        {page === "edit" && first ? editPage() : null}
        {page === "summary" ? summaryPage() : null}
        {page === "history" ? (
          <AdjustmentHistory
            log={log}
            state={state}
            busy={busy}
            undo={(item) => submit(() => actions.saveRenewal(change(undoRenewal(state, group, item.id))))}
            makeup={(item) => {
              go("makeup");
              setPicked(item);
            }}
          />
        ) : null}
        {page === "makeup" && event ? makeupPage() : null}
        {error ? (
          <p role="alert" className="rn-error" ref={alertRef}>
            {error}
          </p>
        ) : null}
      </div>
    </BottomSheet>
  );
}
