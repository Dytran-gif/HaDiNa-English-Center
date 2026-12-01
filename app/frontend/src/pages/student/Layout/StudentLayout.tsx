import { Outlet, useLocation } from "react-router-dom";

import PortalLayout, { type PortalNavGroup } from "../../../components/layout/PortalLayout";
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
    const { user, logout } = useAuth();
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

    // Xóa phiên rồi về trang chủ công khai. Dùng location.replace để guard của route
    // /student không chen ngang điều hướng SPA (nếu không sẽ bị đẩy về /dang-nhap).
    const handleLogout = () => {
        logout();
        window.location.replace("/");
    };

    return (
        <PortalLayout
            className="student-layout"
            brandSubtitle={vi ? "Cổng học viên" : "Student portal"}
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
            logoutLabel={t("nav.logout")}
            onLogout={handleLogout}
            logoutConfirm={{
                title: t("logout.confirmTitle"),
                message: t("logout.confirmMsg"),
                cancelLabel: t("logout.cancel"),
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
