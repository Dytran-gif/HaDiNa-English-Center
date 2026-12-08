import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLang } from "../../../../i18n/LanguageContext";
import { useStudentCourseDetail, useStudentEnrollments } from "../../../../services/student/useStudentApi";
import "../../StudentExtra.css";

export interface SessionInfo {
    classId?: number | string;   // có thì bấm tiêu đề / "Thông tin lớp" xem được thông tin lớp ngay trong popup
    courseName: string;
    className?: string;
    dateStr?: string;        // yyyy-MM-dd
    startTime?: string;      // HH:mm
    endTime?: string;
    sessionNo?: number;
    totalSessions?: number;
    teacherName?: string;
    roomName?: string;
    attendanceStatus?: string | null;
    newAssignments?: number;
}

const statusClass = (s?: string | null) => (s ? `is-${s.toLowerCase()}` : "is-neutral");

// Popup chi tiết một buổi học: dùng chung cho Lịch học (bấm vào buổi) và thẻ "Buổi học tiếp theo" ở Dashboard
export default function SessionDetail({ session, onClose }: { session: SessionInfo; onClose: () => void }) {
    const { t, date } = useLang();
    const navigate = useNavigate();
    const [showInfo, setShowInfo] = useState(false);
    const classId = session.classId ? Number(session.classId) : undefined;

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, [onClose]);

    const weekday = session.dateStr
        ? new Date(`${session.dateStr}T00:00:00`).toLocaleDateString("vi-VN", { weekday: "long" })
        : "";

    return (
        <div className="sx-overlay" role="presentation" onClick={onClose}>
            <div className="sx-modal" role="dialog" aria-modal="true" aria-labelledby="sx-session-title" onClick={e => e.stopPropagation()}>
                <div className="sx-modal-head">
                    <div>
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                            {session.sessionNo ? (
                                <span className="sx-chip is-ongoing">
                                    {t("sx.sessionOf", { n: session.sessionNo, total: session.totalSessions ?? "?" })}
                                </span>
                            ) : null}
                        </div>
                        {/* Bấm tiêu đề -> xem thông tin lớp (khóa, GV, thời gian, lịch tuần) ngay tại đây */}
                        <h3 id="sx-session-title">
                            {classId ? <button type="button" className="sx-title-link" onClick={() => setShowInfo(v => !v)}>{session.courseName}</button> : session.courseName}
                        </h3>
                        {session.className && <p className="sx-muted" style={{ margin: "2px 0 0" }}>{session.className}</p>}
                    </div>
                    <button type="button" className="sx-close" onClick={onClose} aria-label={t("sx.close")}>×</button>
                </div>

                {showInfo && classId ? <ClassInfo classId={classId} /> : (
                <dl className="sx-dl">
                    {session.dateStr && (<><dt>{t("sx.date")}</dt><dd>{weekday}, {date(session.dateStr)}</dd></>)}
                    {session.startTime && (<><dt>{t("sx.time")}</dt><dd>{session.startTime.slice(0, 5)} – {session.endTime?.slice(0, 5)}</dd></>)}
                    {session.roomName && (<><dt>{t("sx.room")}</dt><dd>{session.roomName}</dd></>)}
                    {session.teacherName && (<><dt>{t("sx.teacher")}</dt><dd>{session.teacherName}</dd></>)}
                    {session.newAssignments !== undefined && (<><dt>{t("sx.assignments")}</dt><dd>{session.newAssignments > 0 ? t("sx.newAssignments", { n: session.newAssignments }) : t("sx.noNewAssignments")}</dd></>)}
                    {session.attendanceStatus !== undefined && (
                        <>
                            <dt>{t("sx.attendance")}</dt>
                            <dd><span className={`sx-chip ${statusClass(session.attendanceStatus)}`}>
                                {session.attendanceStatus ? t(`status.${session.attendanceStatus.toLowerCase()}`) : t("sx.notMarked")}
                            </span></dd>
                        </>
                    )}
                </dl>
                )}

                <div className="sx-modal-foot">
                    {classId && (
                        <button type="button" className="sx-btn is-primary" onClick={() => setShowInfo(v => !v)}>
                            <i className={`fa-solid ${showInfo ? "fa-arrow-left" : "fa-circle-info"}`}></i> {showInfo ? t("sx.backToSession") : t("sx.classInfo")}
                        </button>
                    )}
                    <button type="button" className="sx-btn" onClick={() => { onClose(); navigate("/student/courses?tab=mine"); }}>
                        <i className="fa-solid fa-book-open"></i> {t("sx.viewClass")}
                    </button>
                </div>
            </div>
        </div>
    );
}

const DAY_KEYS: Record<string, string> = {
    Mon: "day.mon", Tue: "day.tue", Wed: "day.wed", Thu: "day.thu", Fri: "day.fri", Sat: "day.sat", Sun: "day.sun"
};

// Thông tin lớp (giống trang chi tiết lớp bên Admin): khóa, giáo viên, thời gian, sĩ số, tiến độ, lịch mỗi tuần
function ClassInfo({ classId }: { classId: number }) {
    const { t, date } = useLang();
    const { data: enrollments, loading: loadingEnr } = useStudentEnrollments(true);
    const enr = enrollments.find(e => e.classId === classId);
    const { data: detail, loading } = useStudentCourseDetail(enr?.course.id, classId);
    const cls = detail?.classes.find(c => c.id === classId) ?? detail?.classes[0];

    if (loadingEnr || (enr && loading)) return <p className="sx-muted">{t("sx.loadingInfo")}</p>;
    if (!enr) return <p className="sx-muted">—</p>;
    return (
        <div>
            <dl className="sx-dl">
                <dt>{t("sx.course")}</dt><dd>{enr.course.name}</dd>
                <dt>{t("sx.teacher")}</dt><dd>{enr.teacherName}</dd>
                <dt>{t("sx.period")}</dt><dd>{date(enr.startDate)} – {date(enr.endDate)}</dd>
                <dt>{t("sx.progressShort")}</dt><dd>{t("sx.progress", { done: enr.sessionsDone, total: enr.classTotalSessions })}</dd>
                {cls && <><dt>{t("sx.capacity")}</dt><dd>{t("sx.capacityN", { n: cls.maxStudents })}</dd></>}
            </dl>
            <h4 className="sx-subtitle">{t("sx.weekly")}</h4>
            {cls?.schedules.length ? (
                <ul className="sx-weekly">
                    {cls.schedules.map((s, i) => (
                        <li key={i}>{t(DAY_KEYS[s.dayOfWeek] ?? "day.mon")} · {s.startTime.slice(0, 5)}–{s.endTime.slice(0, 5)}{s.roomName ? ` · ${s.roomName}` : ""}</li>
                    ))}
                </ul>
            ) : <p className="sx-muted">{enr.scheduleText || "—"}</p>}
        </div>
    );
}
