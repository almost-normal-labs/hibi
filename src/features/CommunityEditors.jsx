import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useI18n } from "../i18n/index.jsx";
import {
  DurationStepper,
  Field,
  IconButton,
  Input,
  MoneyInput,
  MultiSelect,
  Select,
  Switch,
  TextArea,
} from "../components/ui";
import { AvatarPicker } from "../components/StudentAvatar";
import { createStableId, DAY_OPTIONS } from "../domain";

/**
 * Add or edit a student: who they are, which classes they take, how to reach them and notes. What they
 * pay is set in each group; only individual classes, which have no group, are priced here.
 */
export function StudentEditor({ draft, setDraft, groups, defaultRate }) {
  const { t } = useI18n();
  const [codeOpen, setCodeOpen] = useState(false);
  const activeGroups = groups.filter((group) => group.status !== "Inactive" || draft.groupIds.includes(group.id));
  return (
    <form id="student-editor" className="editor-form" onSubmit={(event) => event.preventDefault()}>
      <Field label={t("Full name")} required>
        <Input value={draft.fullName} onChange={(event) => setDraft({ ...draft, fullName: event.target.value })} />
      </Field>
      <AvatarPicker value={draft.avatarId} onChange={(avatarId) => setDraft({ ...draft, avatarId })} />
      <section className="editor-block" aria-labelledby="student-classes-heading">
        <h3 className="overline" id="student-classes-heading">
          {t("Classes")}
        </h3>
        <div className="bf-field">
          <span className="field-label" aria-hidden="true">
            {t("Groups")}
          </span>
          <MultiSelect
            aria-label={t("Assign groups")}
            value={draft.groupIds}
            options={activeGroups.map((group) => ({ value: group.id, label: group.name, meta: group.subject || "" }))}
            onChange={(groupIds) => setDraft((current) => ({ ...current, groupIds }))}
            placeholder={t("Choose groups")}
            emptyMessage={t("No groups match")}
            variant="group"
          />
        </div>
        <div className="editor-switch">
          <span className="field-label" aria-hidden="true">
            {t("Individual classes")}
          </span>
          <Switch
            label={t("Individual classes")}
            checked={draft.isIndividual}
            onChange={(isIndividual) => setDraft({ ...draft, isIndividual })}
          />
        </div>
        {draft.isIndividual ? (
          <div className="editor-price">
            <span className="field-label" aria-hidden="true">
              {t("Price of their individual classes")}
            </span>
            <MoneyInput
              label={t("Price of their individual classes")}
              value={draft.individualHourlyRate ?? ""}
              placeholder={String(defaultRate ?? "")}
              suffix={t("/ hour")}
              onChange={(value) => setDraft({ ...draft, individualHourlyRate: value === "" ? null : Number(value) })}
            />
          </div>
        ) : null}
      </section>
      <section className="editor-block" aria-labelledby="student-contact-heading">
        <h3 className="overline" id="student-contact-heading">
          {t("Contact")}
        </h3>
        <div className="editor-pair">
          <Field label={t("Tutor's name")}>
            <Input
              value={draft.guardianContact}
              onChange={(event) => setDraft({ ...draft, guardianContact: event.target.value })}
            />
          </Field>
          <Field label={t("Tutor's phone")}>
            <Input
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={draft.guardianPhone}
              onChange={(event) => setDraft({ ...draft, guardianPhone: event.target.value })}
            />
          </Field>
          <Field label={t("Student email")}>
            <Input
              type="email"
              inputMode="email"
              autoComplete="email"
              value={draft.studentEmail}
              onChange={(event) => setDraft({ ...draft, studentEmail: event.target.value })}
            />
          </Field>
          <Field label={t("Student phone")}>
            <Input
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={draft.phone}
              onChange={(event) => setDraft({ ...draft, phone: event.target.value })}
            />
          </Field>
        </div>
      </section>
      <Field label={t("Notes")}>
        <TextArea
          rows="3"
          value={draft.notes}
          onChange={(event) => setDraft({ ...draft, notes: event.target.value })}
        />
      </Field>
      {codeOpen ? (
        <Field label={t("Student ID")} required>
          <Input value={draft.code} onChange={(event) => setDraft({ ...draft, code: event.target.value })} />
        </Field>
      ) : (
        <p className="editor-code">
          <span className="tnum">{t("ID {code}", { code: draft.code })}</span>
          <button
            type="button"
            className="link-button"
            aria-label={t("Change student ID")}
            onClick={() => setCodeOpen(true)}
          >
            {t("Change")}
          </button>
        </p>
      )}
    </form>
  );
}

/** A group's name and weekly times; a new group adds its billing (`children`, see BillingFields). */
export function GroupEditor({ draft, setDraft, defaultHours, children = null }) {
  const { t } = useI18n();
  const addSchedule = () =>
    setDraft((current) => ({
      ...current,
      weeklySchedule: [
        ...current.weeklySchedule,
        { id: createStableId("slot"), dayOfWeek: 1, startTime: "16:00", durationHours: defaultHours },
      ],
    }));
  const updateSchedule = (id, patch) =>
    setDraft((current) => ({
      ...current,
      weeklySchedule: current.weeklySchedule.map((slot) => (slot.id === id ? { ...slot, ...patch } : slot)),
    }));
  const removeSchedule = (id) =>
    setDraft((current) => ({ ...current, weeklySchedule: current.weeklySchedule.filter((slot) => slot.id !== id) }));
  return (
    <form className="editor-form" onSubmit={(event) => event.preventDefault()}>
      <Field label={t("Group name")} required>
        <Input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
      </Field>
      <section className="schedule-editor" aria-labelledby="weekly-schedule-heading">
        <h3 className="overline" id="weekly-schedule-heading">
          {t("Weekly schedule")}
        </h3>
        {/* One line per weekly class: day, time and length read by themselves. */}
        {draft.weeklySchedule.map((slot) => (
          <div className="schedule-slot" key={slot.id}>
            <Select
              aria-label={t("Day")}
              value={String(slot.dayOfWeek)}
              onChange={(event) => updateSchedule(slot.id, { dayOfWeek: Number(event.target.value) })}
            >
              {DAY_OPTIONS.map((day) => (
                <option value={day.value} key={day.value}>
                  {t(day.label)}
                </option>
              ))}
            </Select>
            <Input
              type="time"
              aria-label={t("Time")}
              value={slot.startTime}
              onChange={(event) => updateSchedule(slot.id, { startTime: event.target.value })}
            />
            <DurationStepper
              label={t("Class length")}
              minutes={Math.round((Number(slot.durationHours) || 0) * 60) || 60}
              onChange={(minutes) => updateSchedule(slot.id, { durationHours: minutes / 60 })}
            />
            <IconButton label={t("Remove meeting time")} icon={Trash2} onClick={() => removeSchedule(slot.id)} />
          </div>
        ))}
        <button type="button" className="schedule-add" onClick={addSchedule}>
          <Plus aria-hidden="true" />
          {t("Add time")}
        </button>
        {/* Without weekly times, the month's income is estimated from this number. */}
        {!draft.weeklySchedule.length && draft.id ? (
          <Field label={t("Classes a month, roughly")}>
            <Input
              type="number"
              min="0"
              value={draft.plannedSessionsPerMonth}
              onChange={(event) => setDraft({ ...draft, plannedSessionsPerMonth: Number(event.target.value) })}
            />
          </Field>
        ) : null}
      </section>
      {children}
    </form>
  );
}
