import { useState } from "react";
import type { Course } from "../../../../types/StudentTypes/MainTypes";
import { useStudentCourseClasses, useStudentQuery, type StudentClassOption } from "../../../../services/student/useStudentApi";
import { useLang } from "../../../../i18n/LanguageContext";
import QrPaymentDialog, { type QrCheckout } from "../../Tuition/Components/QrPaymentDialog";
import "../../StudentExtra.css";

// Đăng ký lớp = chọn MỘT lớp của khóa rồi thanh toán QR (mô phỏng). Chưa ghi danh cho tới khi "ngân hàng" xác nhận:
// máy chủ ghi danh + phiếu thu cùng lúc (BE PaymentService.EnrollAndPayByQrAsync). Đóng hộp / mã hết hạn -> không có gì được tạo.
// - Danh sách lớp: GET courses/{id}/classes (lịch, trùng lịch, sĩ số); chỉ hiện lớp chưa kết thúc và còn chỗ.
// - GET enrollment-checkouts/eligibility?courseId=: câu giới hạn đăng ký + học phí máy chủ sẽ thu cho từng lớp
//   (lớp đang học tính theo số buổi còn lại).

interface Eligibility {
  message: string | null;
  quotes: { classId: number; amount: number; prorated: boolean; remainingSessions: number; totalSessions: number }[];
}

const DAY_KEYS = ["", "day.mon", "day.tue", "day.wed", "day.thu", "day.fri", "day.sat", "day.sun"];

export default function ClassCheckoutDialog({ course, onClose, onPaid }: { course: Course; onClose: () => void; onPaid: () => void }) {
  const { t, money, date } = useLang();
  const classes = useStudentCourseClasses(String(course.id));
  const eligibility = useStudentQuery<Eligibility>(`enrollment-checkouts/eligibility?courseId=${encodeURIComponent(String(course.id))}`);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [checkout, setCheckout] = useState<QrCheckout | null>(null);

  const limit = eligibility.data?.message ?? null;
  const quoteOf = (id: number) => eligibility.data?.quotes.find(q => q.classId === id);
  const open = (classes.data ?? []).filter(c => !c.isFull && c.status !== "Finished");
  const selected = open.find(c => c.id === selectedId && c.canEnroll) ?? null;
  const selectedQuote = selected ? quoteOf(selected.id) : undefined;
  const loading = classes.loading || eligibility.loading;

  const scheduleText = (c: StudentClassOption) => c.schedules.length === 0 ? t("sx.ckNoSchedule")
    : c.schedules.map(s => `${t(DAY_KEYS[s.dayOfWeek] ?? "day.mon")} ${s.startTime}–${s.endTime}`).join(", ");

  function pay() {
    if (!selected || !selectedQuote || limit) return;
    setCheckout({
      classId: selected.id, className: selected.name, courseName: course.name,
      amount: selectedQuote.amount, prorated: selectedQuote.prorated,
      remainingSessions: selectedQuote.remainingSessions, totalSessions: selectedQuote.totalSessions,
    });
  }

  // Đang ở bước QR: hộp chọn lớp tạm ẩn. Đóng hộp QR khi chưa trả / bị từ chối -> quay lại chọn lớp (tải lại sĩ số).
  if (checkout) {
    return (
      <QrPaymentDialog
        items={[]}
        checkout={checkout}
        onPaid={onPaid}
        onClose={paid => {
          if (paid) { onClose(); return; }
          setCheckout(null); setSelectedId(null); classes.reload(); eligibility.reload();
        }}
      />
    );
  }

  return (
    <div className="sx-overlay" role="presentation" onClick={onClose}>
      <div className="sx-modal is-wide" role="dialog" aria-modal="true" aria-labelledby="class-checkout-title" onClick={event => event.stopPropagation()}>
        <div className="sx-modal-head">
          <h3 id="class-checkout-title">{t("sx.ckTitle")}</h3>
          <button className="sx-close" type="button" onClick={onClose} aria-label={t("sx.close")}>×</button>
        </div>
        <h4>{course.name}</h4>
        <p className="sx-muted">{t("sx.ckIntro")}</p>

        {loading && <p role="status">{t("sx.ckLoading")}</p>}
        {(classes.error || eligibility.error) && (
          <p className="sx-error" role="alert">{classes.error || eligibility.error}{" "}
            <button className="sx-btn" type="button" onClick={() => { classes.reload(); eligibility.reload(); }}>{t("sx.ckRetry")}</button>
          </p>
        )}
        {limit && <p className="sx-error" role="alert">{limit}</p>}
        {!loading && !classes.error && open.length === 0 && <p role="status">{t("sx.noClasses")}</p>}

        {open.length > 0 && (
          <div role="radiogroup" aria-label={t("sx.ckPick")}>
            {open.map(c => {
              const quote = quoteOf(c.id);
              const disabled = !c.canEnroll || !!limit || !quote;
              return (
                <button key={c.id} type="button" className="sx-class" role="radio" aria-checked={selectedId === c.id}
                  aria-pressed={selectedId === c.id} disabled={disabled} onClick={() => setSelectedId(c.id)}>
                  <span>
                    <span className="sx-muted">{t(`sx.class.${c.status}`)}</span>
                    <strong>{c.name}</strong>
                    <span className="sx-muted">{t("sx.ckTeacher", { name: c.teacherName })}</span>
                  </span>
                  <span>
                    <span>{scheduleText(c)}</span>
                    <span className="sx-muted" style={{ display: "block" }}>{date(c.startDate)} – {date(c.endDate)}</span>
                    <span className="sx-muted" style={{ display: "block" }}>{t("sx.ckSeatsLeft", { left: Math.max(0, c.maxStudents - c.enrolled), max: c.maxStudents })}</span>
                  </span>
                  <span>
                    <strong>{quote ? money(quote.amount) : "—"}</strong>
                    {quote?.prorated && <span className="sx-muted" style={{ display: "block" }}>{t("sx.ckProrated", { n: quote.remainingSessions, total: quote.totalSessions })}</span>}
                  </span>
                  {!c.canEnroll && c.reason && <span className="sx-error sx-class-reason">{c.reason}</span>}
                </button>
              );
            })}
          </div>
        )}

        <p className="sx-muted">{t("sx.ckNote")}</p>
        <div className="sx-modal-foot">
          <button className="sx-btn" type="button" onClick={onClose}>{t("sx.cancel")}</button>
          <button className="sx-btn is-primary" type="button" disabled={!selected || !selectedQuote || !!limit || loading} onClick={pay}>
            {selected && selectedQuote ? t("sx.ckPay", { amount: money(selectedQuote.amount) }) : t("sx.ckPick")}
          </button>
        </div>
      </div>
    </div>
  );
}
