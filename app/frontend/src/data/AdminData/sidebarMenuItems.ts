import type { SidebarMenuItem } from "../../types";
import type { IconName } from "../../pages/admin/Components/Ui/types";
interface AdminMenuGroup { label: string; items: { label: string; path: string; icon: IconName }[] }
export const adminSidebarMenuGroups: AdminMenuGroup[] = [
  { label: "Tổng quan", items: [
    { label: "Dashboard", path: "/portal/dashboard", icon: "dashboard" },
    { label: "Báo cáo", path: "/portal/reports", icon: "reports" },
  ] },
  { label: "Đào tạo", items: [
    { label: "Khóa học", path: "/portal/courses", icon: "book" },
    { label: "Lớp học", path: "/portal/classes", icon: "classes" },
    { label: "Giáo viên", path: "/portal/teachers", icon: "teachers" },
    { label: "Học viên", path: "/portal/students", icon: "students" },
  ] },
  { label: "Nội dung", items: [
    { label: "Yêu cầu tư vấn", path: "/portal/consultations", icon: "requests" },
    { label: "Tin tức / Blog", path: "/portal/blog", icon: "blog" },
    { label: "Đánh giá giáo viên", path: "/portal/reviews", icon: "teachers" },
  ] },
  { label: "Tài chính", items: [
    { label: "Học phí", path: "/portal/payments", icon: "payments" },
  ] },
  { label: "Hệ thống", items: [
    { label: "Phòng học", path: "/portal/rooms", icon: "rooms" },
    { label: "Cài đặt chung", path: "/portal/settings", icon: "settings" },
  ] },
];
// Preserve the old export for callers that need a flat route list.
export const adminSidebarMenuItems: SidebarMenuItem[] = adminSidebarMenuGroups.flatMap(group => group.items);
