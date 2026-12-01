import { Outlet, useLocation } from "react-router-dom";

import PortalLayout, { type PortalNavGroup } from "../../../components/layout/PortalLayout";
import { viNotificationTexts } from "../../../components/layout/useNotifications";
import { findTeacherPageTitle } from "../../../data/TeacherData/pageTitles";
import { useAuth } from "../../../context/AuthContext";
import { useTeacherQuery } from "../../../services/teacher/teacherApi";
import type { TeacherProfile } from "../../../types/teacherApi";

import "../teacher-shared.css";
import "./TeacherLayout.css";

// Cùng khung với Admin (PortalLayout): sidebar chia nhóm, header có tài khoản + nút Đăng xuất ở góc phải.
const groups: PortalNavGroup[] = [
    { label: "Tổng quan", items: [
        { label: "Dashboard", path: "/teacher/dashboard", icon: "dashboard" },
        { label: "Lịch dạy", path: "/teacher/schedule", icon: "clock" },
    ] },
    { label: "Giảng dạy", items: [
        { label: "Lớp phụ trách", path: "/teacher/classes", icon: "classes" },
        { label: "Điểm danh", path: "/teacher/attendance", icon: "attendance" },
        { label: "Học viên", path: "/teacher/students", icon: "students" },
        { label: "Bài tập", path: "/teacher/assignments", icon: "edit" },
        { label: "Nhận xét", path: "/teacher/feedback", icon: "message" },
    ] },
    { label: "Tài khoản", items: [
        { label: "Hồ sơ", path: "/teacher/profile", icon: "user" },
    ] },
];

// Chấm đỏ: bài nộp mới của học viên (mục Bài tập)
const notificationTexts = viNotificationTexts({ assignments: "Bài nộp mới (Bài tập)" });

function TeacherLayout() {
    const { pathname } = useLocation();
    const { user, token } = useAuth();
    const { data: profile } = useTeacherQuery<TeacherProfile>(token ? "profile" : null);

    const page = findTeacherPageTitle(pathname) ?? { title: "Giáo viên", subtitle: "Trang giáo viên." };

    return (
        <PortalLayout
            className="teacher-layout"
            brandSubtitle="Cổng giáo viên"
            homePath="/teacher/dashboard"
            homeLabel="HaDI English Center: về Dashboard giáo viên"
            footerSubtitle="Không gian giảng dạy"
            navLabel="Điều hướng giáo viên"
            menuLabel="Mở menu giáo viên"
            drawerTitle="Menu giáo viên"
            groups={groups}
            title={page.title}
            subtitle={page.subtitle}
            account={{
                name: profile?.fullName ?? user?.full_name ?? "Giáo viên",
                email: user?.email,
                avatarUrl: profile?.avatarUrl,
                profilePath: "/teacher/profile",
                profileLabel: "Xem hồ sơ",
            }}
            logoutLabel="Đăng xuất"
            notificationRole="teacher"
            notificationTexts={notificationTexts}
        >
            <Outlet />
        </PortalLayout>
    );
}

export default TeacherLayout;
