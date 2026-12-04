import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import "../General.css";
import "./Course.css";
import {
    useStudentApi,
    useStudentCourses,
    useStudentEnrollments,
    useStudentScheduleHistory,
    type StudentEnrollmentItem
} from "../../../services/student/useStudentApi";
import CourseMainFE from "./Components/CourseMain";
import MyCourses from "./Components/MyCourses";
import CourseRegistrationDialog from "./Components/CourseRegistrationDialog";
import { useStudentQuery } from "../../../services/student/useStudentApi";
import type { CourseRegistration } from "../../../types/courseRegistration";
import CourseHistoryFE from "./Components/CourseHistory";
import { useLang } from "../../../i18n/LanguageContext";
import Dialog from "../../admin/Components/Ui/Dialog";
import Button from "../../admin/Components/Ui/Button";

import type { Course } from '../../../types/StudentTypes/MainTypes';

type TabKey = 'registered' | 'browse' | 'history';

export default function StudentCourse() {
    const { t } = useLang();
    const [params, setParams] = useSearchParams();

    // Tab lấy từ URL (?tab=browse) để trang Đăng ký public chuyển thẳng sang bước chọn khóa
    const tabParam = params.get('tab');
    const tab: TabKey = tabParam === 'browse' || tabParam === 'history' ? tabParam : 'registered';
    // Mỗi tab chỉ tải dữ liệu của chính nó lần đầu được mở (rồi giữ lại): catalog khóa học cho tab "Đăng ký khóa mới",
    // lịch sử cho tab "Lịch sử". Số đếm trên tab chỉ hiện khi tab đó đã tải.
    const [visited, setVisited] = useState<Set<TabKey>>(() => new Set([tab]));
    useEffect(() => { setVisited(prev => prev.has(tab) ? prev : new Set(prev).add(tab)); }, [tab]);

    // Ghi danh + yêu cầu chờ xếp lớp luôn cần (tab "Khóa của tôi"); catalog và lịch sử tải theo tab
    const { data: courses } = useStudentCourses(visited.has('browse') || tab === 'browse');
    const needMine = tab !== 'history' || visited.has('registered') || visited.has('browse');   // tab Lịch sử không cần ghi danh / yêu cầu chờ
    const { data: enrollments, reload: reloadEnrollments } = useStudentEnrollments(needMine);
    const { data: history } = useStudentScheduleHistory(visited.has('history') || tab === 'history');
    const api = useStudentApi();
    const registrations = useStudentQuery<CourseRegistration[]>(needMine ? "course-registrations" : null);
    const pending = (registrations.data ?? []).filter(r => r.status === "Pending");
    const [picking, setPicking] = useState<Course | null>(null);
    // Hộp xác nhận trong app (thay window.confirm / window.alert của trình duyệt)
    const [confirming, setConfirming] = useState<{ title: string; message: string; action: string; failMessage: string; run: () => Promise<void> } | null>(null);
    const [confirmBusy, setConfirmBusy] = useState(false);
    const [confirmError, setConfirmError] = useState("");
    const askConfirm = (c: NonNullable<typeof confirming>) => { setConfirmError(""); setConfirming(c); };
    async function runConfirmed() {
        if (!confirming || confirmBusy) return;
        setConfirmBusy(true); setConfirmError("");
        try { await confirming.run(); setConfirming(null); }
        catch (err) { setConfirmError(err instanceof Error ? err.message : confirming.failMessage); }
        finally { setConfirmBusy(false); }
    }

    const setTab = (key: TabKey) => setParams(key === 'registered' ? {} : { tab: key }, { replace: true });

    // "Khóa của tôi": ghi danh còn Active (chia Đang học / Sắp học / Đã học theo ngày lớp).
    // Lớp đã nghỉ / bảo lưu và lớp đã học xong cũng có trong tab Lịch sử.
    const activeEnrollments = enrollments.filter(e => e.status === 'Active');
    const lookup = Number(params.get('course'));
    useEffect(() => {
        if (tab === 'browse' && lookup && courses.length && !picking) {
            const found = courses.find(c => Number(c.id) === lookup);
            if (found) setPicking(found);
        }
    }, [tab, lookup, courses, picking]);

    // Hủy đăng ký: chỉ lớp chưa khai giảng và chưa đóng tiền (BE kiểm tra lại)
    const handleCancel = async (item: StudentEnrollmentItem) => askConfirm({
        title: t("sx.cancelTitle"), message: t("sx.confirmCancel", { code: item.className }),
        action: t("sx.cancelBtn"), failMessage: t("alerts.unregisterFailed"),
        run: async () => { await api.send("DELETE", `enrollments/${item.enrollmentId}`); reloadEnrollments(); },
    });

    const tabs: { key: TabKey; label: string; icon: string; count: number }[] = [
        { key: 'registered', label: t("courses.tabMine"), icon: 'fa-book-bookmark', count: activeEnrollments.length + pending.length },
        { key: 'browse', label: t("sx.tabRegister"), icon: 'fa-circle-plus', count: courses.length },
        { key: 'history', label: t("courses.tabHistory"), icon: 'fa-folder-tree', count: history.length }
    ];

    return (
        <div className="container">
            <div className="row g-3">
                <div className="col-12">
                    {/* Hero: tiêu đề + 3 tab */}
                    <section className="course-hero">
                        <div className="course-hero-head">
                            <div className="course-hero-icon">
                                <i className="fa-solid fa-graduation-cap"></i>
                            </div>
                            <div>
                                <h1 className="course-hero-title">{t("courses.title")}</h1>
                                <p className="course-hero-sub">{t("courses.sub")}</p>
                            </div>
                        </div>

                        <div className="course-tabs" role="tablist" aria-label="Course sections">
                            {tabs.map((item) => (
                                <button
                                    key={item.key}
                                    role="tab"
                                    aria-selected={tab === item.key}
                                    className={`course-tab ${tab === item.key ? 'active' : ''}`}
                                    onClick={() => setTab(item.key)}
                                >
                                    <i className={`fa-solid ${item.icon}`}></i>
                                    <span>{item.label}</span>
                                    {item.count > 0 && <span className="course-tab-count">{item.count}</span>}
                                </button>
                            ))}
                        </div>
                    </section>
                </div>

                <div className="col-12">
                    <div className="course-panel" key={tab}>
                        {registrations.error && <p role="alert">{registrations.error} <button type="button" onClick={registrations.reload}>Thử lại</button></p>}
                        {tab === 'registered' && pending.length > 0 && <section className="course-registration-pending"><h2>Khóa đã đăng ký — chờ xếp lớp</h2>{pending.map(row => <div className="course-registration-pending__row" key={row.id}><strong>{row.courseName}</strong><span>Trung tâm đang sắp xếp lớp và giáo viên.</span><button className="sx-btn" type="button" onClick={() => askConfirm({
                            title: t("sx.cancelRequestTitle"), message: t("sx.cancelRequestMsg", { name: row.courseName }),
                            action: t("sx.cancelRequestBtn"), failMessage: t("sx.cancelRequestFailed"),
                            run: async () => { await api.send("DELETE", `course-registrations/${row.id}`); registrations.reload(); },
                        })}>{t("sx.cancelRequestBtn")}</button></div>)}</section>}
                        {tab === 'registered' && (activeEnrollments.length > 0 || pending.length === 0) && (
                            <MyCourses items={activeEnrollments} onCancel={handleCancel} onBrowse={() => setTab('browse')} />
                        )}

                        {tab === 'browse' && (
                            <CourseMainFE courses={courses.filter(c => !pending.some(r => r.courseId === Number(c.id)) && !activeEnrollments.some(e => e.course.id === c.id))} onRegisterCourse={setPicking} />
                        )}

                        {tab === 'history' && (
                            <CourseHistoryFE items={history} />
                        )}
                    </div>
                </div>
            </div>

            {picking && (
                <CourseRegistrationDialog
                    course={picking}
                    onClose={() => { setPicking(null); if (params.get('course')) setTab('browse'); }}
                    onDone={() => { registrations.reload(); reloadEnrollments(); }}
                />
            )}

            <Dialog
                open={confirming !== null}
                title={confirming?.title ?? ""}
                busy={confirmBusy}
                onClose={() => setConfirming(null)}
                footer={<>
                    <Button autoFocus disabled={confirmBusy} onClick={() => setConfirming(null)}>{t("sx.keep")}</Button>
                    <Button variant="danger" loading={confirmBusy} onClick={() => void runConfirmed()}>{confirming?.action}</Button>
                </>}
            >
                <p style={{ margin: 0 }}>{confirming?.message}</p>
                {confirmError && <p className="sx-error" role="alert" style={{ margin: 0 }}>{confirmError}</p>}
            </Dialog>
        </div>
    );
}
