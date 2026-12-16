import { useEffect, useRef, useState } from "react";
import {
  CalendarClock,
  ChevronRight,
  History,
  CalendarPlus,
  Receipt,
  Check,
  ArrowRight,
  X,
  SlidersHorizontal,
} from "lucide-react";
import { useI18n } from "../i18n/index.jsx";
import { formatMoney } from "../utils/displayFormat.js";
import { createStableId } from "../domain/ids.js";
import { addDays } from "../domain/dates.js";
import { renewalPreview, validateRenewal, undoRenewal } from "../domain/renewalPreview.js";
import "./renewals.css";

const kinds = { shift: "Move payment", pending: "Makeup pending", discount: "Discount", keep: "Keep unchanged" };
const icons = { shift: CalendarClock, pending: CalendarPlus, discount: Receipt, keep: Check };
const modes = { weekday: "Weekday of the month", fixed: "Fixed day of the month", nth: "Class number in the month" };
const steps = { session: "1 class", week: "1 week", day: "1 day", month: "1 month", custom: "Other date" };
const start = { kind: "shift", step: "session", permanent: true };
const titles = {
  cancel: "Cancel class",
  edit: "Change payment date",
  summary: "Upcoming payments",
  history: "Adjustment history",
  makeup: "Schedule makeup",
};
const labels = {
  cancel: "Confirm cancellation",
  edit: "Save change",
  summary: "Change payment date",
  makeup: "Save makeup",
};
function useFormats() {
  const { locale, t } = useI18n();
  return {
    t,
    cash: (x) => formatMoney(x, locale),
    fmt: (date, long = false) =>
      new Date(date + "T12:00:00").toLocaleDateString(locale, {
        day: "numeric",
        month: long ? "long" : "short",
        ...(long ? { weekday: "long" } : {}),
      }),
  };
}
function Choice({ opts, value, onChange }) {
  const { t } = useI18n();
  return (
    <div className={opts === steps ? "rn-choice rn-steps" : "rn-choice"}>
      {Object.entries(opts).map(([k, label]) => (
        <button type="button" key={k} aria-pressed={value === k} onClick={() => onChange(k)}>
          {t(label)}
        </button>
      ))}
    </div>
  );
}
function Options({ options }) {
  const { t } = useI18n();
  return (
    <>
      {Object.entries(options).map(([key, label]) => (
        <option key={key} value={key}>
          {t(label)}
        </option>
      ))}
    </>
  );
}
function Compensation({ common, update, first, count }) {
  const { t, cash } = useFormats();
  return (
    <>
      <h3>
        {t("How should this class be compensated?")} · {count}
      </h3>
      <div className="rn-grid">
        {Object.entries(kinds).map(([key, label]) => {
          const Icon = icons[key];
          return (
            <button key={key} aria-pressed={common.kind === key} onClick={() => update({ kind: key })}>
              <Icon size={18} />
              {t(label)}
            </button>
          );
        })}
      </div>
      {common.kind === "shift" && (
        <>
          <h3>{t("Move payment by")}</h3>
          <Choice opts={steps} value={common.step} onChange={(step) => update({ step })} />
          {common.step === "custom" && (
            <input
              aria-label={t("New date")}
              type="date"
              value={common.date || ""}
              onChange={(e) => update({ date: e.target.value })}
            />
          )}
        </>
      )}
      {common.kind === "discount" && (
        <label>
          {t("Discount per student")} · {cash(first.rate)} ÷ {first.n}
          <input
            type="number"
            min="0"
            step=".01"
            value={common.value ?? first.suggest}
            onChange={(e) => update({ value: e.target.value })}
          />
        </label>
      )}
      {common.kind === "pending" && <p>{t("The due date stays the same. Schedule the makeup from history.")}</p>}
    </>
  );
}
function ManualPlan({ data, who, choose, item, update }) {
  const { t } = useI18n();
  return (
    <>
      <label>
        {t("Apply to")}
        <select value={who} onChange={(e) => choose(e.target.value)}>
          <option value="">{t("Whole group")}</option>
          {data.map((r) => (
            <option key={r.id} value={r.id}>
              {r.a.fullName}
            </option>
          ))}
        </select>
      </label>
      <div className="rn-pair">
        <label>
          {t("Payment schedule")}
          <select value={item.mode} onChange={(e) => update({ mode: e.target.value })}>
            <Options options={modes} />
          </select>
        </label>
        <label>
          {t("Next payment")}
          <input type="date" value={item.after} onChange={(e) => update({ date: e.target.value })} />
        </label>
      </div>
    </>
  );
}
function StudentAdjustment({ row: r, expanded, change }) {
  const { t, cash, fmt } = useFormats();
  const { item: i, a } = r;
  const discount = i.kind === "discount";
  const detail = discount
    ? cash(r.fee - i.value)
    : i.kind === "pending"
      ? t("Makeup pending")
      : i.kind === "keep"
        ? t(kinds.keep)
        : fmt(i.after);
  return (
    <div className="rn-line">
      <div className="rn-between">
        <span>{a.fullName}</span>
        <span className="rn-dates">
          {discount ? cash(r.fee) : fmt(i.before)}
          <ArrowRight size={14} />
          <b>{detail}</b>
        </span>
      </div>
      {expanded && (
        <div className="rn-pair">
          <select
            aria-label={t("Compensation for {name}", { name: a.fullName })}
            value={i.kind}
            onChange={(e) => change({ kind: e.target.value })}
          >
            <Options options={kinds} />
          </select>
          {discount && (
            <input
              aria-label={t("Discount for {name}", { name: a.fullName })}
              type="number"
              min="0"
              step=".01"
              value={i.value}
              onChange={(e) => change({ value: e.target.value })}
            />
          )}
          {i.kind === "shift" && (
            <>
              <select
                aria-label={t("Extension for {name}", { name: a.fullName })}
                value={i.step}
                onChange={(e) => change({ step: e.target.value })}
              >
                <Options options={steps} />
              </select>
              {i.step === "custom" && (
                <input
                  aria-label={t("New date")}
                  type="date"
                  value={i.after}
                  onChange={(e) => change({ date: e.target.value })}
                />
              )}
              <label>
                <input
                  type="checkbox"
                  checked={i.permanent}
                  onChange={(e) => change({ permanent: e.target.checked })}
                />
                {t("Also future payments")}
              </label>
            </>
          )}
        </div>
      )}
    </div>
  );
}
function AdjustmentHistory({ log, state, makeup, undo, busy }) {
  const { t, fmt, cash } = useFormats();
  if (!log.length) return <p>{t("No adjustments yet.")}</p>;
  return (
    <>
      {log.toReversed().map((e) => {
        const schedule = state.classSchedules.find((x) => x.id === e.scheduleId);
        return (
          <article key={e.id}>
            <h3>
              {e.manual ? t("Payment date change") : t("Class on {date}", { date: fmt(e.source) })}
              {e.reverted ? " · " + t("Reversed") : ""}
            </h3>
            {Object.entries(e.items).map(([id, i]) => (
              <div className="rn-line rn-between" key={id}>
                {state.students.find((a) => a.id === id)?.fullName || t("Former student")}
                <b>
                  {i.kind === "discount"
                    ? "−" + cash(i.value)
                    : ["shift", "manual"].includes(i.kind)
                      ? fmt(i.before) + " → " + fmt(i.after)
                      : i.kind === "pending" && schedule
                        ? t("Scheduled")
                        : t(kinds[i.kind])}
                </b>
              </div>
            ))}
            {schedule ? (
              <p>
                {t("Makeup class")} · {fmt(schedule.startDate, true)} · {schedule.startTime}
              </p>
            ) : (
              !e.manual &&
              !e.restored && (
                <button disabled={busy} className="rn-link" onClick={() => makeup(e)}>
                  <CalendarPlus size={16} />
                  {t("Schedule makeup")}
                </button>
              )
            )}
            {!e.reverted && (
              <button disabled={busy} className="rn-link" onClick={() => undo(e)}>
                {t("Undo adjustment")}
              </button>
            )}
          </article>
        );
      })}
    </>
  );
}
function Makeup({ event, when, setWhen, time, setTime, revert, setRevert, rows, next, list }) {
  const { fmt, t } = useFormats();
  return (
    <>
      <div className="rn-note">{t("Makeup for {date}", { date: fmt(event.source, true) })}</div>
      <div className="rn-pair">
        <label>
          {t("Date")}
          <input type="date" value={when} onChange={(e) => setWhen(e.target.value)} />
        </label>
        <label>
          {t("Time")}
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
      </div>
      {!event.reverted && (
        <label>
          <input type="checkbox" checked={revert} onChange={(e) => setRevert(e.target.checked)} />
          {t("Undo extensions and discounts for this class")}
        </label>
      )}
      {rows.map((r) => (
        <div className="rn-line rn-between" key={r.id}>
          {r.a.fullName}
          <b>{fmt(next(r, 0, list).date)}</b>
        </div>
      ))}
    </>
  );
}
export function Renewals({ group, targets, session, state, today, page, open, actions, save }) {
  const { fmt, cash, t } = useFormats();
  const [common, setCommon] = useState(start),
    [custom, setCustom] = useState({}),
    [expanded, expand] = useState(false),
    [who, setWho] = useState("");
  const [event, pick] = useState(null),
    [revert, setRevert] = useState(true),
    [when, setWhen] = useState(""),
    [time, setTime] = useState("");
  const [busy, lock] = useState(false),
    [error, fail] = useState("");
  const dialog = useRef(null);
  useEffect(() => {
    if (page) {
      if (!dialog.current.open) dialog.current.showModal();
      dialog.current.querySelector("section").scrollTop = 0;
      fail("");
    } else if (dialog.current.open) dialog.current.close();
  }, [page]);
  useEffect(() => {
    if (error) dialog.current.querySelector("[role=alert]")?.scrollIntoView({ block: "nearest" });
  }, [error]);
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
  const update = (val) => {
    setCommon({ ...common, ...val });
    if (val.kind) setCustom({});
    else setCustom((prev) => Object.fromEntries(Object.entries(prev).map(([id, o]) => [id, { ...o, ...val }])));
  };
  const go = (name, id = "") => {
    setCommon(start);
    setCustom({});
    expand(false);
    setWho(id);
    open(name);
  };
  const adjusted = page === "makeup" && event && revert ? undoRenewal(state, group, event.id) : log;
  const change = (events) => ({ groupId: group.id, expected: log, events });
  async function submit(operation) {
    if (busy) return;
    lock(true);
    fail("");
    try {
      if (await operation()) go("summary");
      else fail(t("Could not save. Review the changes and try again."));
    } finally {
      lock(false);
    }
  }
  function confirm() {
    if (page === "summary") return go("edit");
    if (page === "makeup") {
      if (!when || when <= event.source || when < today || !time) return fail(t("Choose a later date and a time."));
      const events = adjusted.map((e) => (e.id === event.id ? { ...e, makeup: when, time } : e));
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
    if (issue) return fail(t(issue));
    const payload = change([...log, { ...draft, id: createStableId("renewal"), durationHours: session.durationHours }]);
    return submit(() => (page === "cancel" ? save(payload) : actions.saveRenewal(payload)));
  }
  const schedule = (r, list) => [0, 1, 2].map((n) => fmt(next(r, n, list).date)).join(" · ");
  const edit = page === "edit";
  return (
    <div className="rn">
      <button type="button" className="rn-bar" onClick={() => go("summary")}>
        <CalendarClock size={18} />
        <span>
          {t("Upcoming payments")} <b>· {fmt(first.old.date)}</b>
          {data.some((r) => r.old.date !== first.old.date) ? " " + t("and other dates") : ""}
        </span>
        <ChevronRight size={17} />
      </button>
      <dialog
        ref={dialog}
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) go("");
        }}
        aria-label={t(titles[page] || "Upcoming payments")}
      >
        <header>
          <div>
            <small>
              {group.name} · {fmt(session.classDate, true)}
            </small>
            <h2>{t(titles[page] || "Upcoming payments")}</h2>
          </div>
          <button aria-label={t("Close")} disabled={busy} onClick={() => go("")}>
            <X />
          </button>
        </header>
        <section>
          {(edit || page === "cancel") && (
            <>
              {edit ? (
                <ManualPlan data={data} who={who} choose={(id) => go("edit", id)} item={first.item} update={update} />
              ) : (
                <Compensation common={common} update={update} first={first} count={data.length} />
              )}
              {(edit || common.kind === "shift") && (
                <>
                  <h3>{t("Which payments change?")}</h3>
                  <Choice
                    opts={{ yes: "Also future payments", no: "Only this payment" }}
                    value={common.permanent ? "yes" : "no"}
                    onChange={(v) => update({ permanent: v === "yes" })}
                  />
                  <div className="rn-note">
                    <CalendarClock size={18} />
                    <div>
                      <b>
                        {first.item.mode === "weekday" &&
                        first.item.permanent &&
                        Number(first.item.after.slice(-2)) > 28
                          ? t("If the fifth weekday is missing, use the first of the next month.")
                          : t("Upcoming payments")}
                      </b>
                      <div>{schedule(first, preview)}</div>
                    </div>
                  </div>
                </>
              )}
              <div className="rn-between">
                <h3>{t("Preview")}</h3>
                {!edit && (
                  <button className="rn-link" onClick={() => expand(!expanded)}>
                    <SlidersHorizontal size={15} />
                    {expanded ? t("View summary") : t("Adjust by student")}
                  </button>
                )}
              </div>
              {rows.map((r) => (
                <StudentAdjustment
                  key={r.id}
                  row={r}
                  expanded={expanded}
                  change={(val) => setCustom({ ...custom, [r.id]: { ...(custom[r.id] || common), ...val } })}
                />
              ))}
            </>
          )}
          {page === "summary" && (
            <>
              <div className="rn-note">
                <CalendarClock size={20} />
                {t("The payment date starts the new period.")}
              </div>
              {data.map((r) => (
                <button key={r.id} className="rn-line rn-person" onClick={() => go("edit", r.id)}>
                  <span>
                    <b>{r.a.fullName}</b>
                    <small>{schedule(r, log)}</small>
                  </span>
                  <span>
                    {log.some((e) => !e.makeup && !e.reverted && e.items[r.id]?.kind === "pending")
                      ? t("Makeup pending") + " · "
                      : ""}
                    {cash(r.fee)}
                    <ChevronRight size={16} />
                  </span>
                </button>
              ))}
              <button className="rn-link" onClick={() => go("history")}>
                <History size={17} />
                {t("History and makeups")} ({log.length})
              </button>
            </>
          )}
          {page === "history" && (
            <AdjustmentHistory
              log={log}
              state={state}
              busy={busy}
              undo={(e) => submit(() => actions.saveRenewal(change(undoRenewal(state, group, e.id))))}
              makeup={(e) => {
                pick(e);
                setWhen(addDays(e.source >= today ? e.source : today, 1));
                setTime(session.startTime);
                setRevert(!e.reverted);
                open("makeup");
              }}
            />
          )}
          {page === "makeup" && event && (
            <Makeup {...{ event, when, setWhen, time, setTime, revert, setRevert, rows, next, list: adjusted }} />
          )}
          {error && <p role="alert">{error}</p>}
        </section>
        <footer>
          <button
            disabled={busy}
            onClick={() => go(page === "makeup" ? "history" : edit || page === "history" ? "summary" : "")}
          >
            {page === "summary" ? t("Close") : t("Back")}
          </button>
          {page && page !== "history" && (
            <button disabled={busy} className="rn-main" onClick={confirm}>
              {t(labels[page])}
            </button>
          )}
        </footer>
      </dialog>
    </div>
  );
}
