import { useState } from "react";
import { normalizeVideoUrl } from "../videoUrl.js";
import { draftFreeText } from "../blockFormat.js";

// Content-only editor: exercise/block text fields are editable, but
// weekNumber, dayOrder, and block letter stay fixed - those are exactly the
// pieces comment keys are built from, so changing them would silently
// orphan any comments a client already left on this program.
export default function EditProgram({ program, programId, comments, onSaved, onCancel }) {
  const [draft, setDraft] = useState(() => structuredClone(program));
  const [weekIndex, setWeekIndex] = useState(0);
  const [dayIndex, setDayIndex] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  const weeks = draft.weeks;
  const activeWeek = weeks[weekIndex];
  const days = activeWeek?.days || [];
  const activeDay = days[dayIndex];

  function selectWeek(i) {
    setWeekIndex(i);
    setDayIndex(0);
  }

  function updateBlockField(blockIndex, field, value) {
    setDraft((prev) => {
      const next = structuredClone(prev);
      next.weeks[weekIndex].days[dayIndex].blocks[blockIndex][field] = value;
      return next;
    });
  }

  function updateExerciseField(blockIndex, exerciseIndex, field, value) {
    setDraft((prev) => {
      const next = structuredClone(prev);
      next.weeks[weekIndex].days[dayIndex].blocks[blockIndex].exercises[exerciseIndex][field] = value;
      return next;
    });
  }

  // Comment keys look like "w2-d1-bA" (week, day, block), so everything that
  // belongs to a week or a day shares a prefix - used to warn how many client
  // comments disappear along with it.
  function countComments(prefix) {
    return Object.keys(comments || {}).filter((key) => key.startsWith(prefix)).length;
  }

  function commentWarning(count) {
    if (count === 0) return "";
    return ` This also permanently deletes ${count} comment${count === 1 ? "" : "s"} clients left on it.`;
  }

  // Deletions only change the draft - nothing is final until "Save changes",
  // and Cancel throws them away. Remaining weeks/days are NOT renumbered:
  // comments are tied to week/day numbers, so renumbering would silently
  // attach them to the wrong session.
  function deleteActiveDay() {
    if (!activeDay || days.length <= 1) return;
    const count = countComments(`w${activeWeek.weekNumber}-d${activeDay.dayOrder}-`);
    const ok = window.confirm(
      `Delete "${activeDay.dayLabel}" from Week ${activeWeek.weekNumber}?${commentWarning(count)} It isn't final until you press Save changes.`
    );
    if (!ok) return;
    setDraft((prev) => {
      const next = structuredClone(prev);
      next.weeks[weekIndex].days.splice(dayIndex, 1);
      return next;
    });
    setDayIndex(Math.min(dayIndex, days.length - 2));
  }

  function deleteActiveWeek() {
    if (!activeWeek || weeks.length <= 1) return;
    const count = countComments(`w${activeWeek.weekNumber}-`);
    const ok = window.confirm(
      `Delete all of Week ${activeWeek.weekNumber} (${days.length} day${days.length === 1 ? "" : "s"})?${commentWarning(count)} It isn't final until you press Save changes.`
    );
    if (!ok) return;
    setDraft((prev) => {
      const next = structuredClone(prev);
      next.weeks.splice(weekIndex, 1);
      return next;
    });
    setWeekIndex(Math.min(weekIndex, weeks.length - 2));
    setDayIndex(0);
  }

  // Tidies every demo link (adds https:// if missing) and refuses to save if
  // one isn't a usable web link, naming the movement so it's easy to find.
  function prepareForSave() {
    const next = structuredClone(draft);
    for (const week of next.weeks) {
      for (const day of week.days) {
        for (const block of day.blocks) {
          if (block.format === "freeText" && !(block.freeText || "").trim()) {
            throw new Error(
              `Block ${block.letter} (Week ${week.weekNumber}, ${day.dayLabel}) is set to free text but the workout box is empty - add the workout, or switch it back to Structured.`
            );
          }
          for (const ex of block.exercises) {
            const raw = (ex.videoUrl || "").trim();
            if (!raw) {
              ex.videoUrl = null;
              continue;
            }
            const url = normalizeVideoUrl(raw);
            if (!url) {
              throw new Error(
                `The video link for "${ex.name}" (Week ${week.weekNumber}, ${day.dayLabel}) isn't a valid web link. Paste the full address, e.g. https://youtu.be/...`
              );
            }
            ex.videoUrl = url;
          }
        }
      }
    }
    return next;
  }

  async function handleSave() {
    setIsSaving(true);
    setError("");
    try {
      const toSave = prepareForSave();
      const res = await fetch(`/api/programs/${programId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ program: toSave }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save changes.");
      onSaved(toSave);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div>
      <div className="preview-actions-top">
        <button type="button" className="secondary" onClick={onCancel} disabled={isSaving}>
          ← Cancel
        </button>
        <button type="button" onClick={handleSave} disabled={isSaving}>
          {isSaving ? "Saving..." : "Save changes"}
        </button>
      </div>

      {error && <p className="error-text">{error}</p>}

      <p className="rail-label">Select week</p>
      <nav className="tab-row week-tabs">
        {weeks.map((week, i) => (
          <button
            key={i}
            type="button"
            className={`tab ${i === weekIndex ? "tab-active" : ""}`}
            onClick={() => selectWeek(i)}
          >
            Week {week.weekNumber}
          </button>
        ))}
      </nav>

      <nav className="tab-row day-tabs">
        {days.map((day, i) => (
          <button
            key={i}
            type="button"
            className={`tab ${i === dayIndex ? "tab-active" : ""}`}
            onClick={() => setDayIndex(i)}
          >
            {day.dayLabel}
          </button>
        ))}
      </nav>

      <div className="edit-delete-row">
        <button
          type="button"
          className="secondary danger"
          onClick={deleteActiveDay}
          disabled={isSaving || days.length <= 1}
          title={days.length <= 1 ? "This is the week's only day - delete the whole week instead." : undefined}
        >
          🗑 Delete {activeDay?.dayLabel || "day"}
        </button>
        <button
          type="button"
          className="secondary danger"
          onClick={deleteActiveWeek}
          disabled={isSaving || weeks.length <= 1}
          title={weeks.length <= 1 ? "A program needs at least one week." : undefined}
        >
          🗑 Delete Week {activeWeek?.weekNumber}
        </button>
      </div>

      {activeDay && (
        <div className="whiteboard">
          {activeDay.blocks.map((block, bi) => (
            <EditBlockCard
              key={bi}
              block={block}
              onChangeField={(field, value) => updateBlockField(bi, field, value)}
              onChangeExercise={(ei, field, value) => updateExerciseField(bi, ei, field, value)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function EditBlockCard({ block, onChangeField, onChangeExercise }) {
  const freeText = block.format === "freeText";
  return (
    <div className="block-card">
      <div className="block-title">
        <span className="block-letter">{block.letter}</span>
        <div className="edit-block-fields">
          <input
            className="edit-input"
            value={block.blockName || ""}
            onChange={(e) => onChangeField("blockName", e.target.value)}
            placeholder="Block name (optional)"
          />
          <input
            className="edit-input"
            value={block.tag || ""}
            onChange={(e) => onChangeField("tag", e.target.value)}
            placeholder="Tag (e.g. Strength)"
          />
          {!freeText && (
            <input
              className="edit-input"
              value={block.blockScheme || ""}
              onChange={(e) => onChangeField("blockScheme", e.target.value)}
              placeholder="Block-wide scheme (optional)"
            />
          )}
        </div>
      </div>

      <div className="format-toggle" role="group" aria-label="Block display format">
        <button
          type="button"
          className={`format-option ${!freeText ? "format-option-active" : ""}`}
          onClick={() => onChangeField("format", "structured")}
        >
          Structured
        </button>
        <button
          type="button"
          className={`format-option ${freeText ? "format-option-active" : ""}`}
          onClick={() => {
            onChangeField("format", "freeText");
            if (!block.freeText?.trim()) onChangeField("freeText", draftFreeText(block));
          }}
        >
          Free text
        </button>
      </div>

      {freeText && (
        <>
          <label className="comment-label">Workout (shown to clients exactly as written)</label>
          <textarea
            className="comment-textarea edit-free-text"
            value={block.freeText || ""}
            onChange={(e) => onChangeField("freeText", e.target.value)}
            placeholder="e.g. AMRAP 12 mins: 10 wall balls, 8 burpees, 200m run"
          />
          <label className="comment-label">Demo videos</label>
        </>
      )}

      <ul className="exercise-list">
        {block.exercises.map((ex, ei) => (
          <EditExerciseRow
            key={ei}
            exercise={ex}
            compact={freeText}
            onChange={(field, value) => onChangeExercise(ei, field, value)}
          />
        ))}
      </ul>

      <label className="comment-label">Block notes</label>
      <textarea
        className="comment-textarea"
        value={block.blockNotes || ""}
        onChange={(e) => onChangeField("blockNotes", e.target.value)}
        placeholder="Coaching notes for this block (optional)"
      />
    </div>
  );
}

// compact = the block is free text, so the per-movement sets/reps/load/notes
// fields don't apply - only the name and its demo link are shown.
function EditExerciseRow({ exercise, onChange, compact }) {
  if (compact) {
    return (
      <li className="exercise-row edit-exercise-row">
        <input
          className="edit-input edit-exercise-name"
          value={exercise.name || ""}
          onChange={(e) => onChange("name", e.target.value)}
          placeholder="Movement name"
        />
        <input
          className="edit-input"
          type="url"
          value={exercise.videoUrl || ""}
          onChange={(e) => onChange("videoUrl", e.target.value)}
          placeholder="Demo video link (optional, e.g. a YouTube URL)"
        />
      </li>
    );
  }

  return (
    <li className="exercise-row edit-exercise-row">
      <input
        className="edit-input edit-exercise-name"
        value={exercise.name || ""}
        onChange={(e) => onChange("name", e.target.value)}
        placeholder="Movement name"
      />
      <div className="edit-exercise-grid">
        <input
          className="edit-input"
          value={exercise.scheme || ""}
          onChange={(e) => onChange("scheme", e.target.value)}
          placeholder="Scheme"
        />
        <input
          className="edit-input"
          value={exercise.reps || ""}
          onChange={(e) => onChange("reps", e.target.value)}
          placeholder="Reps"
        />
        <input
          className="edit-input"
          value={exercise.load || ""}
          onChange={(e) => onChange("load", e.target.value)}
          placeholder="Load"
        />
        <input
          className="edit-input"
          value={exercise.rest || ""}
          onChange={(e) => onChange("rest", e.target.value)}
          placeholder="Rest"
        />
      </div>
      <input
        className="edit-input"
        type="url"
        value={exercise.videoUrl || ""}
        onChange={(e) => onChange("videoUrl", e.target.value)}
        placeholder="Demo video link (optional, e.g. a YouTube URL)"
      />
      <textarea
        className="comment-textarea edit-exercise-notes"
        value={exercise.notes || ""}
        onChange={(e) => onChange("notes", e.target.value)}
        placeholder="Notes for this movement (optional)"
      />
    </li>
  );
}
