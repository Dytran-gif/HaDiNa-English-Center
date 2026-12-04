import { useState } from "react";
import type { Course } from "../../../../types/StudentTypes/MainTypes";
import { useStudentApi, useStudentCourseClasses } from "../../../../services/student/useStudentApi";
import { useLang } from "../../../../i18n/LanguageContext";
import "../../StudentExtra.css";

export default function CourseRegistrationDialog({ course, onClose, onDone }: { course: Course; onClose: () => void; onDone: () => void }) {
  const api = useStudentApi();
  const { t, money } = useLang();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const classes = useStudentCourseClasses(done ? null : String(course.id));
  const openClasses = (classes.data ?? []).filter(item => !item.isFull && item.status !== "Finished");
  const conflicts = openClasses.filter(item => item.conflict);
  const blocked = conflicts.length > 0 && conflicts.length === openClasses.length;

  async function register() {
    if (busy || done || classes.loading || blocked) return;
    setBusy(true);
    setError("");
    try {
      await api.send("POST", "course-registrations", { courseId: Number(course.id) });
      setDone(true);
      onDone();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t("sx.regFailed"));
      classes.reload();
    } finally {
      setBusy(false);
    }
  }

  function recheck() {
    setError("");
    classes.reload();
  }

  return (
    <div className="sx-overlay" role="presentation" onClick={() => { if (!busy) onClose(); }}>
      <div className="sx-modal" role="dialog" aria-modal="true" aria-labelledby="course-registration-title" onClick={event => event.stopPropagation()}>
        <div className="sx-modal-head">
          <h3 id="course-registration-title">{done ? t("sx.regDoneTitle") : t("sx.registerTitle")}</h3>
          <button className="sx-close" type="button" disabled={busy} onClick={onClose} aria-label={t("sx.close")}>×</button>
        </div>
        <h4>{course.name}</h4>
        {done ? (
          <p role="status">{t("sx.regDoneBody")}</p>
        ) : (
          <>
            <dl className="sx-dl">
              <dt>{t("sx.level")}</dt><dd>Band {course.bandFrom} → {course.bandTo}</dd>
              <dt>{t("sx.duration")}</dt><dd>{t("sx.regDuration", { n: course.totalSessions, p: course.sessionsPerWeek })}</dd>
              <dt>{t("sx.refFee")}</dt><dd>{money(course.tuition)}</dd>
            </dl>
            <p>{t("sx.regBody")}</p>
            {classes.loading && <p role="status">{t("sx.regChecking")}</p>}
            {classes.error && <p className="sx-error" role="alert">{t("sx.regClassesError")}</p>}
            {!classes.loading && conflicts.length > 0 && (
              <div className="sx-error" role={blocked ? "alert" : "status"}>
                <p>{blocked ? t("sx.regAllConflict") : t("sx.regSomeConflict")}</p>
                <ul>{conflicts.map(item => <li key={item.id}>{t("sx.regConflictItem", { name: item.name, conflict: item.conflict ?? "" })}</li>)}</ul>
              </div>
            )}
            {error && <p className="sx-error" role="alert">{error}</p>}
          </>
        )}
        <div className="sx-modal-foot">
          <button className="sx-btn" type="button" disabled={busy} onClick={onClose}>{done ? t("sx.close") : t("sx.cancel")}</button>
          {!done && (blocked || classes.error) && !classes.loading && (
            <button className="sx-btn" type="button" disabled={busy} onClick={recheck}>{t("sx.regRecheck")}</button>
          )}
          {!done && <button className="sx-btn is-primary" type="button" disabled={busy || classes.loading || blocked} onClick={() => void register()}>{busy ? t("sx.regSending") : t("sx.regSend")}</button>}
        </div>
      </div>
    </div>
  );
}
