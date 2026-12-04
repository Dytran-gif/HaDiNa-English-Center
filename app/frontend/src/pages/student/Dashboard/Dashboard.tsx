import { useEffect, useState } from "react";
import "../General.css";
import "./Dashboard.css";
import { useStudentDashboard, useStudentTuition } from "../../../services/student/useStudentApi";
import PresentLessonFE from "./Components/PresentLesson";
import CourseFE from "./Components/Course";
import { Link } from "react-router-dom";
import { PortalIcon, PortalQuickActions, type PortalIconName } from "../../../components/layout/PortalLayout";
import SessionDetail from "../Components/Session/SessionDetail";
import { useLang } from "../../../i18n/LanguageContext";

export default function StudentDashboard() {
    const { data, reload } = useStudentDashboard();
    const { data: tuition } = useStudentTuition();
    const { t, money, date } = useLang();
    const [openLesson, setOpenLesson] = useState(false);

    // "Buổi học tiếp theo" do BE tính theo đúng khoảng ngày của lớp (không còn tự tính ở FE nên không hiện buổi của lớp đã xong).
    // Khi buổi đó kết thúc thì tải lại để lấy buổi kế tiếp.
    const nextLesson = data?.nextLesson;
    useEffect(() => {
        if (!nextLesson?.nextDate || !nextLesson.endTime) return;
        const end = new Date(`${nextLesson.nextDate}T${nextLesson.endTime}`).getTime();
        const wait = end - Date.now();
        if (wait <= 0) return;
        const timer = window.setTimeout(reload, Math.min(wait + 1000, 2147483647));
        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [nextLesson?.nextDate, nextLesson?.endTime]);

    const totalSessions = (data?.courses ?? []).reduce((sum, c) => sum + (c.classTotalSessions ?? c.totalSessions), 0);
    const unpaidTotal = (tuition ?? []).filter(i => i.enrollmentStatus !== "Dropped").reduce((sum, i) => sum + (i.remainingAmount ?? 0), 0);

    // Thẻ KPI cùng kiểu Admin; giá trị dạng chữ (ngày, tiền) dùng cỡ chữ nhỏ hơn để không tràn.
    // KPI "buổi kế tiếp" bấm mở popup buổi học (giống bấm thẻ Present Lesson) khi có dữ liệu.
    const kpis: { icon: PortalIconName; to: string; label: string; value: string; text?: boolean; hint?: string; onClick?: () => void }[] = [
        { icon: "book", to: "/student/courses", label: t("dash.kpiCourses"), value: String(data?.courses.length ?? 0) },
        { icon: "classes", to: "/student/courses", label: t("dash.kpiSessions"), value: String(totalSessions) },
        {
            icon: "clock", to: "/student/schedule", label: t("dash.kpiNext"), text: true,
            value: nextLesson?.nextDate ? date(nextLesson.nextDate) : t("dash.noUpcoming"),
            hint: nextLesson?.startTime ? `${nextLesson.startTime.slice(0, 5)} - ${nextLesson.endTime?.slice(0, 5) ?? ""}` : undefined,
            onClick: nextLesson ? () => setOpenLesson(true) : undefined
        },
        { icon: "payments", to: "/student/tuition", label: t("dash.kpiUnpaid"), value: money(unpaidTotal), text: true }
    ];

    return (
        <div className="container dash portal-overview">
            <PortalQuickActions title={t("quick.title")} actions={[
                { label: t("quick.viewSchedule"), to: "/student/schedule", icon: "clock", primary: true },
                { label: t("quick.checkCourses"), to: "/student/courses", icon: "book" },
                { label: t("nav.tuition"), to: "/student/tuition", icon: "payments" },
            ]} />

            <div className="admin-kpi-grid" aria-label={t("page.dashboard")}>
                {kpis.map((k) => {
                    const body = (
                        <>
                            <span className="admin-kpi-icon"><PortalIcon name={k.icon} /></span>
                            <strong className={`admin-kpi-value${k.text ? " portal-kpi-value--text" : ""}`}>{k.value}</strong>
                            <span className="admin-kpi-label">{k.label}</span>
                            {k.hint && <span className="portal-kpi-hint">{k.hint}</span>}
                        </>
                    );
                    return k.onClick ? (
                        <button key={k.label} type="button" className="admin-kpi-card" onClick={k.onClick}>
                            {body}
                        </button>
                    ) : (
                        <Link key={k.label} className="admin-kpi-card" to={k.to}>
                            {body}
                        </Link>
                    );
                })}
            </div>

            <section className="dash-top">
                <PresentLessonFE
                    lesson={nextLesson ? {
                        courseName: nextLesson.courseName,
                        className: nextLesson.className,
                        bandFrom: nextLesson.bandFrom,
                        bandTo: nextLesson.bandTo,
                        description: nextLesson.description,
                        totalSessions: nextLesson.totalSessions,
                        imageUrl: nextLesson.imageUrl,
                        nextDate: nextLesson.nextDate,
                        startTime: nextLesson.startTime,
                        endTime: nextLesson.endTime
                    } : undefined}
                    onOpen={nextLesson ? () => setOpenLesson(true) : undefined}
                />
            </section>

            <section>
                <CourseFE courses={data?.courses} />
            </section>

            {openLesson && nextLesson && (
                <SessionDetail
                    session={{
                        courseName: nextLesson.courseName,
                        className: nextLesson.className,
                        dateStr: nextLesson.nextDate,
                        startTime: nextLesson.startTime,
                        endTime: nextLesson.endTime,
                        sessionNo: nextLesson.sessionNo,
                        totalSessions: nextLesson.classTotalSessions,
                        teacherName: nextLesson.teacherName,
                        roomName: nextLesson.roomName,
                    }}
                    onClose={() => setOpenLesson(false)}
                />
            )}
        </div>
    );
}
