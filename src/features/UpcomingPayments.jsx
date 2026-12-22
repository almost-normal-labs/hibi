import { useMemo, useState } from "react";
import { CalendarClock, ChevronRight } from "lucide-react";
import { useI18n } from "../i18n/index.jsx";
import { isMonthlyGroup, nextPeriod, periodOf } from "../domain/monthlyBilling";
import { paymentRows } from "../domain/renewalPreview";
import { formatShortDate } from "../utils/displayFormat";
import { Renewals } from "./Renewals";

/** The day its payments are read from: today, or the start of the month in which it begins to charge by month. */
function billingStart(group, asOf) {
  let period = periodOf(asOf);
  if (isMonthlyGroup(group, period)) return asOf;
  for (let ahead = 0; ahead < 12; ahead += 1) {
    period = nextPeriod(period);
    if (isMonthlyGroup(group, period)) return `${period}-01`;
  }
  return "";
}

/** «Próximos pagos» of a monthly group, beside its «Forma de cobro»: when each student pays next. */
export function UpcomingPayments({ group, members, state, asOf, next = null, actions }) {
  const { t, locale } = useI18n();
  const [page, setPage] = useState("");
  const source = billingStart(group, asOf);
  const targets = useMemo(
    () => (source ? paymentRows(state, group, members, source, asOf) : []),
    [asOf, group, members, source, state],
  );
  if (!targets.length) return null;
  const dates = targets.map((row) => row.old.date).sort();
  const slot = (group.weeklySchedule || [])[0];
  // No class is being cancelled here: the session only suggests a time and a length for a makeup.
  const session = {
    key: "",
    classDate: source,
    startTime: next?.startTime || slot?.startTime || "",
    durationHours: next?.durationHours || slot?.durationHours || state.settings?.defaultClassHours || 1,
  };
  return (
    <>
      <button type="button" className="billing-next" onClick={() => setPage("summary")}>
        <CalendarClock aria-hidden="true" />
        <span>
          <strong>{t("Upcoming payments")}</strong>
          <small>
            {formatShortDate(dates[0], locale, { weekday: false })}
            {dates.at(-1) !== dates[0] ? ` ${t("and other dates")}` : ""}
          </small>
        </span>
        <ChevronRight aria-hidden="true" />
      </button>
      <Renewals
        group={group}
        targets={targets}
        session={session}
        state={state}
        today={asOf}
        page={page}
        open={setPage}
        actions={actions}
      />
    </>
  );
}
