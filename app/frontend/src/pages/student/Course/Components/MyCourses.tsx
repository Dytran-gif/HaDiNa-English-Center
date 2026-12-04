import { useState } from "react";
import { useNavigate } from "react-router-dom";
import type { ClassStatus, StudentEnrollmentItem } from "../../../../services/student/useStudentApi";
import type { Course } from "../../../../types/StudentTypes/MainTypes";
import { useLang } from "../../../../i18n/LanguageContext";
import CourseDetailModal from "../../Dashboard/Components/CourseDetailModal";
import "../../StudentExtra.css";

interface MyCoursesProps {
    items: StudentEnrollmentItem[];     // ghi danh còn Active
    onCancel: (item: StudentEnrollmentItem) => void;
    onBrowse: () => void;
}

const ORDER: ClassStatus[] = ["Ongoing", "Upcoming", "Finished"];

// "Khóa của tôi": lọc Đang học / Sắp học / Đã học theo ngày của lớp (không theo trạng thái ghi danh)
export default function MyCourses({ items, onCancel, onBrowse }: MyCoursesProps) {
    const { t, money, date } = useLang();
    const navigate = useNavigate();
    // Bấm vào hàng khóa -> mở popup chi tiết khóa (giống Present Lessons ở Dashboard)
    const [detail, setDetail] = useState<Course | null>(null);
    // Hiện tất cả lớp (Đang học trước, rồi Sắp học, Đã học xong) — không còn bộ lọc trạng thái
    const list = [...items].sort((a, b) => ORDER.indexOf(a.classStatus) - ORDER.indexOf(b.classStatus));
    const owing = items.filter(i => i.remainingAmount > 0);
    const owingTotal = owing.reduce((sum, i) => sum + i.remainingAmount, 0);

    if (items.length === 0) {
        return (
            <div className="sx-empty">
                <p style={{ fontWeight: 700, color: "#111827" }}>{t("my.emptyTitle")}</p>
                <p>{t("my.emptyDesc")}</p>
                <button type="button" className="sx-btn is-primary" onClick={onBrowse}>
                    <i className="fa-solid fa-compass"></i> {t("my.browse")}
                </button>
            </div>
        );
    }

    return (
        <section style={{ display: "grid", gap: 16 }}>
            {owing.length > 0 && (
                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                    <button type="button" className="sx-btn" onClick={() => navigate("/student/tuition")}>
                        <i className="fa-solid fa-wallet"></i> {t("sx.owing", { amount: money(owingTotal) })}
                    </button>
                </div>
            )}

            {list.length === 0 ? (
                <div className="sx-empty">{t("presentLessons.empty")}</div>
            ) : (
                <div className="mc-list">
                    {list.map(item => {
                        const pct = item.classTotalSessions ? Math.min(100, Math.round(100 * item.sessionsDone / item.classTotalSessions)) : 0;
                        const daysLeft = Math.ceil((new Date(`${item.startDate}T00:00:00`).getTime() - Date.now()) / 86400000);
                        return (
                            <article
                                key={item.enrollmentId}
                                className={`mc-row is-${item.classStatus.toLowerCase()}`}
                                role="button"
                                tabIndex={0}
                                onClick={() => setDetail(item.course)}
                                onKeyDown={e => {
                                    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setDetail(item.course); }
                                }}
                            >
                                <div className="mc-main">
                                    <div className="mc-tags">
                                        <span className="sx-code">{item.className}</span>
                                        <span className={`sx-chip is-${item.classStatus.toLowerCase()}`}>{t(`sx.class.${item.classStatus}`)}</span>
                                    </div>
                                    <h4 className="mc-course">{item.course.name}</h4>
                                    <p className="mc-meta">
                                        <span><i className="fa-solid fa-chalkboard-user"></i> {item.teacherName}</span>
                                        {item.scheduleText && (
                                            <span><i className="fa-regular fa-clock"></i> {item.scheduleText}</span>
                                        )}
                                    </p>
                                </div>

                                <div className="mc-mid">
                                    {item.classStatus === "Upcoming" ? (
                                        <p className="mc-meta">
                                            <span><i className="fa-solid fa-hourglass-half"></i> {t("sx.startsOn", { date: date(item.startDate), days: Math.max(daysLeft, 0) })}</span>
                                        </p>
                                    ) : (
                                        <>
                                            <div className="mc-progress-head">
                                                <span>{t("sx.progress", { done: item.sessionsDone, total: item.classTotalSessions })}</span>
                                                <span className="mc-pct">{pct}%</span>
                                            </div>
                                            <div className="sx-progress mc-progress"><i style={{ width: `${pct}%` }} /></div>
                                        </>
                                    )}
                                    <div className="mc-pay">
                                        <span className={`sx-chip is-${item.paymentStatus.toLowerCase()}`}>{t(`sx.pay.${item.paymentStatus}`)}</span>
                                        {item.remainingAmount > 0 && <span className="mc-pay-text">{t("sx.remaining", { amount: money(item.remainingAmount) })}</span>}
                                        {item.pendingAmount > 0 && <span className="mc-pay-text">{t("sx.pendingShort", { amount: money(item.pendingAmount) })}</span>}
                                    </div>
                                </div>

                                <div className="mc-actions">
                                    {item.classStatus !== "Upcoming" && (
                                        <button type="button" className="sx-btn" onClick={e => { e.stopPropagation(); navigate("/student/schedule"); }}>
                                            <i className="fa-regular fa-calendar"></i> {t("sx.schedule")}
                                        </button>
                                    )}
                                    {item.remainingAmount > 0 && (
                                        <button type="button" className="sx-btn is-primary" onClick={e => { e.stopPropagation(); navigate(`/student/tuition?enroll=${item.enrollmentId}`); }}>
                                            <i className="fa-solid fa-wallet"></i> {t("sx.payNow")}
                                        </button>
                                    )}
                                    {item.canCancel && (
                                        <button type="button" className="sx-btn is-danger" onClick={e => { e.stopPropagation(); onCancel(item); }}>
                                            {t("sx.cancelEnrollment")}
                                        </button>
                                    )}
                                </div>
                            </article>
                        );
                    })}
                </div>
            )}
            {detail && <CourseDetailModal course={detail} onClose={() => setDetail(null)} />}
        </section>
    );
}
