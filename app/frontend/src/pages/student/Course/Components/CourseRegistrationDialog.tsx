import { useState } from "react";
import type { Course } from "../../../../types/StudentTypes/MainTypes";
import { useStudentApi, useStudentCourseClasses } from "../../../../services/student/useStudentApi";
import { useLang } from "../../../../i18n/LanguageContext";
import "../../StudentExtra.css";

export default function CourseRegistrationDialog({ course, onClose, onDone }: { course: Course; onClose: () => void; onDone: () => void }) {
  const api = useStudentApi();
  const { money } = useLang();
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
      setError(reason instanceof Error ? reason.message : "Chưa gửi được đăng ký.");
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
          <h3 id="course-registration-title">{done ? "Đã gửi đăng ký khóa học" : "Đăng ký khóa học"}</h3>
          <button className="sx-close" type="button" disabled={busy} onClick={onClose} aria-label="Đóng">×</button>
        </div>
        <h4>{course.name}</h4>
        {done ? (
          <p role="status">Yêu cầu đang chờ trung tâm xếp lớp. Lớp học, giáo viên và lịch học sẽ xuất hiện trong Khóa của tôi sau khi Admin xác nhận.</p>
        ) : (
          <>
            <dl className="sx-dl">
              <dt>Trình độ</dt><dd>Band {course.bandFrom} → {course.bandTo}</dd>
              <dt>Thời lượng</dt><dd>{course.totalSessions} buổi · {course.sessionsPerWeek} buổi/tuần</dd>
              <dt>Học phí tham khảo trước giảm</dt><dd>{money(course.tuition)}</dd>
            </dl>
            <p>Đăng ký này chưa ghi danh vào lớp và chưa phát sinh phiếu thu. Trung tâm sẽ xác nhận lớp và học phí khi xếp lớp.</p>
            {classes.loading && <p role="status">Đang kiểm tra lịch học…</p>}
            {classes.error && <p className="sx-error" role="alert">Chưa tải được lịch lớp. Máy chủ sẽ kiểm tra lại khi bạn gửi đăng ký.</p>}
            {!classes.loading && conflicts.length > 0 && (
              <div className="sx-error" role={blocked ? "alert" : "status"}>
                <p>{blocked
                  ? "Tất cả lớp còn chỗ của khóa này đều trùng lịch. Vui lòng chọn khóa khác hoặc liên hệ trung tâm."
                  : "Một số lớp trùng lịch. Bạn vẫn có thể gửi yêu cầu để trung tâm xếp vào lớp phù hợp."}</p>
                <ul>{conflicts.map(item => <li key={item.id}>{item.name}: trùng với {item.conflict}</li>)}</ul>
              </div>
            )}
            {error && <p className="sx-error" role="alert">{error}</p>}
          </>
        )}
        <div className="sx-modal-foot">
          <button className="sx-btn" type="button" disabled={busy} onClick={onClose}>{done ? "Đóng" : "Hủy"}</button>
          {!done && (blocked || classes.error) && !classes.loading && (
            <button className="sx-btn" type="button" disabled={busy} onClick={recheck}>Kiểm tra lại lịch</button>
          )}
          {!done && <button className="sx-btn is-primary" type="button" disabled={busy || classes.loading || blocked} onClick={() => void register()}>{busy ? "Đang gửi…" : "Gửi đăng ký khóa học"}</button>}
        </div>
      </div>
    </div>
  );
}
