import { Outlet, useLocation } from "react-router-dom";

import PortalLayout, { type PortalNavGroup } from "../../../components/layout/PortalLayout";
import { viNotificationTexts, type NotificationTexts } from "../../../components/layout/useNotifications";
import LanguageSwitch from "../Components/Header/LanguageSwitch";
import { LanguageProvider, useLang } from "../../../i18n/LanguageContext";
import { useAuth } from "../../../context/AuthContext";
import { useStudentProfile } from "../../../services/student/useStudentApi";

import "./StudentLayout.css";

const pageTitleKeys: Record<string, string> = {
    "/student/dashboard": "page.dashboard",
    "/student/courses": "page.courses",
    "/student/schedule": "page.schedule",
    "/student/tuition": "page.tuition",
    "/student/feedback": "page.feedback",
    "/student/profile": "page.profile",
};

// Cùng khung với Admin (PortalLayout); nhãn theo ngôn ngữ đang chọn (VI/EN).
function StudentShell() {
    const { pathname } = useLocation();
    const { user } = useAuth();
    const { t, lang } = useLang();
    const { data: profile } = useStudentProfile();
    const vi = lang === "vi";

    const groups: PortalNavGroup[] = [
        { label: vi ? "Tổng quan" : "Overview", items: [
            { label: t("nav.dashboard"), path: "/student/dashboard", icon: "dashboard" },
        ] },
        { label: vi ? "Học tập" : "Learning", items: [
            { label: t("nav.schedule"), path: "/student/schedule", icon: "clock" },
            { label: t("nav.courses"), path: "/student/courses", icon: "book" },
            { label: t("nav.feedback"), path: "/student/feedback", icon: "message" },
        ] },
        { label: vi ? "Tài khoản" : "Account", items: [
            { label: t("nav.tuition"), path: "/student/tuition", icon: "payments" },
            { label: t("nav.profile"), path: "/student/profile", icon: "user" },
        ] },
    ];

    const name = profile?.fullName ?? user?.full_name ?? "";

    // Chấm đỏ: phản hồi mới cho học viên (song ngữ theo nút VI/EN)
    const notificationTexts: NotificationTexts = vi
        ? viNotificationTexts({ courses: "Khóa học đã được xếp lớp", tuition: "Học phí", feedback: "Nhận xét mới của giáo viên", assignments: "Bài tập mới" })
        : {
            labels: { courses: "Course assigned to a class", tuition: "Tuition", feedback: "New teacher feedback", assignments: "New assignment" },
            bell: "Notifications", empty: "No notifications yet", newCount: n => `${n} new`,
            toast: (label, n) => `${n} new: ${label}`, open: "View", close: "Dismiss",
            history: "Notification history", markAll: "Mark all as read",
            time: iso => {
                const d = new Date(iso);
                return isNaN(d.getTime()) ? "" : d.toLocaleString("en-GB", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
            },
        };

    return (
        <PortalLayout
            className="student-layout"
            brandSubtitle={vi ? "Cổng học viên" : "Student portal"}
            homePath="/student/dashboard"
            homeLabel={vi ? "về trang Tổng quan" : "go to Dashboard"}
            footerSubtitle={vi ? "Không gian học tập" : "Learning space"}
            navLabel={vi ? "Điều hướng học viên" : "Student navigation"}
            menuLabel={vi ? "Mở menu" : "Open menu"}
            drawerTitle={vi ? "Menu học viên" : "Student menu"}
            groups={groups}
            title={t(pageTitleKeys[pathname] ?? "page.dashboard")}
            subtitle={t("header.welcome", { name })}
            account={{
                name,
                email: profile?.email ?? user?.email,
                avatarUrl: profile?.avatarUrl,
                profilePath: "/student/profile",
                profileLabel: t("profile.title"),
            }}
            headerExtra={<LanguageSwitch />}
            notificationRole="student"
            notificationTexts={notificationTexts}
            logoutLabel={t("nav.logout")}
            logoutConfirmLabels={{
                title: t("logout.confirmTitle"),
                message: t("logout.confirmMsg"),
                cancel: t("logout.cancel"),
            }}
        >
            <Outlet />
        </PortalLayout>
    );
}

function StudentLayout() {
    return (
        <LanguageProvider>
            <StudentShell />
        </LanguageProvider>
    );
}

export default StudentLayout;
