import { useEffect, useMemo, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { useI18n } from "../i18n/index.jsx";
import { Button, DatePicker, Drawer, DurationStepper, Field, SearchInput, TimePicker } from "../components/ui";
import { StudentAvatar } from "../components/StudentAvatar";
import { discardChangesRequest, draftChanged } from "../hooks/useUnsavedChanges";
import { useConfirmPrompt } from "../components/ConfirmPrompt";
import { normalizeSearchText } from "../utils/searchText";
import { formatShortDate, formatTime } from "../utils/displayFormat";
import { studentGroupIdsOf } from "./groupLabels";

function initialEditDraft(session) {
  return {
    classDate: session?.classDate || "",
    startTime: session?.startTime || "",
    minutes: Math.round(Number(session?.durationHours || 2) * 60),
    format: session?.format === "individual" ? "individual" : "group",
    groupId: session?.groupId || "",
    studentId: session?.studentId || "",
    participantMode: session?.participantMode === "custom" ? "custom" : "default",
    participantIds: [...(session?.participantIds || [])],
  };
}

/**
 * «Editar clase»: what moves (date, time, duration) and who takes part. Which classes change is asked
 * by the two save buttons, only when the class repeats. A one-off created by mistake is deleted here; in
 * a series, a single class that did not happen is cancelled instead, and here the whole series ends.
 */
export function EditClassDrawer({ open, session, state, actions, asOfDate, futureSupported, onClose }) {
  const { t, locale } = useI18n();
  const [draft, setDraft] = useState(() => initialEditDraft(session));
  const [participantsOpen, setParticipantsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const baselineRef = useRef(null);
  const { confirm, prompt: confirmPrompt } = useConfirmPrompt();

  useEffect(() => {
    if (!open || !session) return;
    const next = initialEditDraft(session);
    setDraft(next);
    setParticipantsOpen(false);
    setSearch("");
    baselineRef.current = next;
  }, [open, session]);

  const activeStudents = useMemo(
    () =>
      (state.students || [])
        .filter((student) => student.status !== "Inactive")
        .sort((left, right) => String(left.fullName).localeCompare(String(right.fullName))),
    [state.students],
  );
  const defaultParticipantIds = useMemo(() => {
    if (draft.format === "individual") return draft.studentId ? [draft.studentId] : [];
    return activeStudents
      .filter((student) => studentGroupIdsOf(student).includes(draft.groupId))
      .map((student) => student.id);
  }, [activeStudents, draft.format, draft.groupId, draft.studentId]);
  const participantIds = draft.participantMode === "custom" ? draft.participantIds : defaultParticipantIds;
  const visibleStudents = activeStudents.filter(
    (student) => !search || normalizeSearchText(student.fullName).includes(normalizeSearchText(search)),
  );
  const dirty = Boolean(baselineRef.current) && draftChanged(draft, baselineRef.current);
  const update = (patch) => setDraft((current) => ({ ...current, ...patch }));
  // Drawer asks synchronously whether it may close; with unsaved edits it stays open, asks in-app, and
  // closes itself (dropping its history entry) only after «Descartar cambios».
  const requestClose = () => {
    if (!dirty) {
      onClose();
      return true;
    }
    confirm(discardChangesRequest(t("Discard the class schedule changes?"))).then((accepted) => {
      if (accepted) onClose();
    });
    return false;
  };
  const payload = () => ({ ...draft, durationHours: draft.minutes / 60 });
  const save = async (scope) => {
    if (!session || !actions.editScheduledClass) return;
    setSaving(true);
    try {
      if (await actions.editScheduledClass({ session, draft: payload(), scope, asOfDate })) onClose();
    } finally {
      setSaving(false);
    }
  };
  const remove = async () => {
    if (!session || !actions.removeScheduledClass) return;
    const accepted = await confirm({
      kicker: session.title,
      title: t(futureSupported ? "Delete this class and every future class in the series?" : "Delete this class?"),
      description: t("Past classes and saved records will remain unchanged."),
      confirmLabel: t(futureSupported ? "End series" : "Delete class"),
      cancelLabel: t("Keep class"),
      tone: "danger",
    });
    if (!accepted) return;
    setSaving(true);
    try {
      if (await actions.removeScheduledClass({ session, scope: futureSupported ? "future" : "occurrence", asOfDate }))
        onClose();
    } finally {
      setSaving(false);
    }
  };
  const toggleParticipant = (studentId) => {
    const selected = new Set(participantIds);
    if (selected.has(studentId)) selected.delete(studentId);
    else selected.add(studentId);
    update({ participantMode: "custom", participantIds: [...selected] });
  };
  // «Esta y las siguientes» starts at this class: it can only move forward from its own date.
  const seriesDate = session?.occurrenceDate || session?.classDate || "";
  const incomplete = saving || !draft.classDate || !draft.startTime;

  return (
    <>
      <Drawer
        open={open}
        onClose={requestClose}
        title={t("Edit class")}
        description={
          session
            ? `${session.title} · ${formatShortDate(session.classDate, locale)} · ${formatTime(session.startTime, locale)}`
            : undefined
        }
        size="wide"
        footer={
          <>
            {futureSupported && dirty ? (
              <>
                <Button onClick={() => save("occurrence")} disabled={incomplete}>
                  {t("Only this class")}
                </Button>
                <Button
                  variant="primary"
                  onClick={() => save("future")}
                  disabled={incomplete || draft.classDate < seriesDate}
                >
                  {t("This and future classes")}
                </Button>
              </>
            ) : (
              <Button variant="primary" onClick={() => save("occurrence")} disabled={incomplete || !dirty}>
                {saving ? t("Saving…") : t("Save changes")}
              </Button>
            )}
          </>
        }
      >
        {session ? (
          <div className="class-form">
            <div className="form-grid cols-3">
              <Field label={t("Date")} required>
                <DatePicker
                  today={asOfDate}
                  min={asOfDate}
                  value={draft.classDate}
                  onChange={(event) => update({ classDate: event.target.value })}
                />
              </Field>
              <Field label={t("Time")} required>
                <TimePicker
                  minMinutes={0}
                  maxMinutes={1440}
                  durationMinutes={draft.minutes}
                  value={draft.startTime}
                  onChange={(event) => update({ startTime: event.target.value })}
                />
              </Field>
              <Field label={t("Duration")} required>
                <DurationStepper
                  label={t("Duration")}
                  minutes={draft.minutes}
                  onChange={(minutes) => update({ minutes })}
                />
              </Field>
            </div>
            {draft.format === "group" ? (
              <div className="participants-box">
                <div className="block-head">
                  <span>
                    <strong>{t("Participants")}</strong>{" "}
                    <span className="muted">
                      {t(participantIds.length === 1 ? "{count} student" : "{count} students", {
                        count: participantIds.length,
                      })}
                      {draft.participantMode === "custom" ? ` · ${t("custom list")}` : ""}
                    </span>
                  </span>
                  <button type="button" className="link-button" onClick={() => setParticipantsOpen((value) => !value)}>
                    {t(participantsOpen ? "Hide" : "Manage")}
                  </button>
                </div>
                {participantsOpen ? (
                  <>
                    <SearchInput
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder={t("Search students")}
                    />
                    {visibleStudents.map((student) => (
                      <label key={student.id}>
                        <input
                          type="checkbox"
                          checked={participantIds.includes(student.id)}
                          onChange={() => toggleParticipant(student.id)}
                        />
                        <StudentAvatar avatarId={student.avatarId} name={student.fullName} size="tiny" decorative />
                        <span>
                          {student.fullName}
                          <small>
                            {t(
                              studentGroupIdsOf(student).includes(draft.groupId) ? "Group member" : "Not in this group",
                            )}
                          </small>
                        </span>
                      </label>
                    ))}
                    {draft.participantMode === "custom" ? (
                      <button
                        type="button"
                        className="link-button"
                        onClick={() => update({ participantMode: "default", participantIds: [] })}
                      >
                        {t("Use the group roster")}
                      </button>
                    ) : null}
                  </>
                ) : null}
              </div>
            ) : null}
            <Button
              variant="ghost"
              className="is-danger-text edit-class-end"
              icon={Trash2}
              onClick={remove}
              disabled={saving}
            >
              {t(futureSupported ? "End series from this class" : "Delete class")}
            </Button>
          </div>
        ) : null}
      </Drawer>
      {confirmPrompt}
    </>
  );
}
