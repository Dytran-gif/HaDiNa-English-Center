import { Outlet, useLocation } from "react-router-dom";
import { useEffect, useState } from "react";
import { useAuth } from "../../../context/AuthContext";

import Header from "../Components/Header/Header";
import Sidebar from "../Components/Sidebar/Sidebar";
import ToastProvider from "../Components/Ui/ToastProvider";
import Dialog from "../Components/Ui/Dialog";
import Button from "../Components/Ui/Button";
import Notice from "../Components/Ui/Notice";
import useNotifications, { viNotificationTexts } from "../../../components/layout/useNotifications";
import { NotificationBell, NotificationToasts } from "../../../components/layout/Notifications";

// Chấm đỏ: yêu cầu đang chờ Admin xử lý (key khớp api/admin/notifications)
const notificationTexts = viNotificationTexts({
    "course-registrations": "Đăng ký khóa học chờ xếp lớp",
    payments: "Chuyển khoản chờ xác nhận",
    reviews: "Đánh giá giáo viên chờ duyệt",
    consultations: "Yêu cầu tư vấn mới",
});

import "./AdminLayout.css";
import "../Components/Api/AdminApi.css";
import "../Components/Ui/AdminTokens.css";
import "../Components/Ui/AdminUi.css";
import "../Components/Ui/AdminPanels.css";

function AdminLayout() {
    const { token } = useAuth();
    const [menuOpen, setMenuOpen] = useState(false);
    const notifications = useNotifications("admin");
    useEffect(() => {
        const desktop = window.matchMedia("(min-width: 48.001em)");
        const closeOnDesktop = () => { if (desktop.matches) setMenuOpen(false); };
        desktop.addEventListener("change", closeOnDesktop);
        return () => desktop.removeEventListener("change", closeOnDesktop);
    }, []);
    const { pathname } = useLocation();
    const illustrative = ["/admin/blog"].includes(pathname);
    return (
        <div className="admin-layout">
            <ToastProvider>
            <a className="admin-skip-link" href="#admin-main-content">Đến nội dung chính</a>
            <Sidebar countFor={notifications.countFor} />
            <Dialog open={menuOpen} title="Menu quản trị" className="admin-nav-drawer" onClose={() => setMenuOpen(false)}>
                <Sidebar drawer countFor={notifications.countFor} onNavigate={() => setMenuOpen(false)}/>
            </Dialog>
            <div className="admin-main">
                <Header menuOpen={menuOpen} onOpenMenu={() => setMenuOpen(true)} notificationBell={<NotificationBell counts={notifications.counts} total={notifications.total} texts={notificationTexts} />}/>
                <main className="admin-content" id="admin-main-content" tabIndex={-1}>
                    {(!token || illustrative) && <div className="admin-content-notice"><Notice tone="info" inlineAction={pathname === "/admin/blog"} action={!token ? <Button to="/dang-nhap" variant="secondary">Đăng nhập tài khoản thật</Button> : undefined}>
                        {pathname === "/admin/blog" ? "Dữ liệu bài viết hiện chỉ lưu minh họa trên trình duyệt, chưa đồng bộ với máy chủ." : !token ? `Bạn đang xem chế độ demo.${illustrative ? " Dữ liệu trên trang này chỉ để minh họa." : ""} Đăng nhập bằng máy chủ để xem và lưu dữ liệu thật.` : "Dữ liệu trên trang này chỉ để minh họa, chưa kết nối với dữ liệu quản lý thật."}
                    </Notice></div>}
                    <Outlet />
                </main>
            </div>
            <NotificationToasts toasts={notifications.toasts} onDismiss={notifications.dismiss} texts={notificationTexts} />
            </ToastProvider>
        </div>
    );
}

export default AdminLayout;
