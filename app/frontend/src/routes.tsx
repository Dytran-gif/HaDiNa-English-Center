import { lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";

// Mỗi trang tách thành 1 file JS riêng, chỉ tải khi mở trang đó (trước đây 1 file ~600 KB tải hết từ đầu).
// Trang chủ tải ngay để vào web nhanh nhất.
import Home from "./pages/Home";
const About = lazy(() => import("./pages/About"));
const Courses = lazy(() => import("./pages/Courses"));
const CourseDetail = lazy(() => import("./pages/CourseDetail"));
const Teachers = lazy(() => import("./pages/Teachers"));
const TeacherDetail = lazy(() => import("./pages/TeacherDetail"));
const Blog = lazy(() => import("./pages/Blog"));
const BlogDetail = lazy(() => import("./pages/BlogDetail"));
const Contact = lazy(() => import("./pages/Contact"));
const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const Profile = lazy(() => import("./pages/Profile"));
const NotFound = lazy(() => import("./pages/NotFound"));
// Trang ngân hàng giả lập cho thanh toán học phí bằng mã QR (mô phỏng)
const QrPaymentSim = lazy(() => import("./pages/QrPaymentSim"));
import ProtectedRoute from "./components/ProtectedRoute";
import LegacyRedirect from "./components/LegacyRedirect";
import { LEGACY_PATHS, PORTAL, portalPath, routePaths } from "./data/publicPaths";
import { useAuth } from "./context/AuthContext";
const StudentLayout = lazy(() => import("./pages/student/Layout/StudentLayout"));
const StudentDashboard = lazy(() => import("./pages/student/Dashboard/Dashboard"));
const StudentCourse = lazy(() => import("./pages/student/Course/Course"));
const StudentSchedule = lazy(() => import("./pages/student/Schedule/Schedule"));
const StudentTuition = lazy(() => import("./pages/student/Tuition/Tuition"));
const StudentFeedback = lazy(() => import("./pages/student/Feedback/Feedback"));
const StudentProfile = lazy(() => import("./pages/student/Profile/Profile"));

const AdminLayout = lazy(() => import("./pages/admin/Layout/AdminLayout"));
const AdminDashboard = lazy(() => import("./pages/admin/Dashboard/Dashboard"));
const CoursesManagement = lazy(() => import("./pages/admin/Courses/CoursesManagement"));
const BlogManagement = lazy(() => import("./pages/admin/Blog/BlogManagement"));
const PaymentsManagement = lazy(() => import("./pages/admin/Payments/PaymentsManagement"));
const ReviewsManagement = lazy(() => import("./pages/admin/Reviews/ReviewsManagement"));
const Reports = lazy(() => import("./pages/admin/Reports/Reports"));
const Consultations = lazy(() => import("./pages/admin/Consultations/Consultations"));
const RoomsManagement = lazy(() => import("./pages/admin/Rooms/RoomsManagement"));
const TeachersManagement = lazy(() => import("./pages/admin/Teachers/TeachersManagement"));
const StudentsManagement = lazy(() => import("./pages/admin/Students/StudentsManagement"));
const ClassesManagement = lazy(() => import("./pages/admin/Classes/ClassesManagement"));
const ClassProfile = lazy(() => import("./pages/admin/Classes/ClassProfile"));
const AdminProfile = lazy(() => import("./pages/admin/Profile/Profile"));
const Settings = lazy(() => import("./pages/admin/Settings/Settings"));
const AccountProfile = lazy(() => import("./pages/admin/Components/Api/AccountProfile"));
const TeacherLayout = lazy(() => import("./pages/teacher/Layout/TeacherLayout"));
const TeacherDashboard = lazy(() => import("./pages/teacher/Dashboard/Dashboard"));
const TeacherClasses = lazy(() => import("./pages/teacher/Classes/Classes"));
const TeacherSchedule = lazy(() => import("./pages/teacher/Schedule/Schedule"));
const TeacherProfile = lazy(() => import("./pages/teacher/Profile/Profile"));
const TeacherAssignments = lazy(() => import("./pages/teacher/Assignments/Assignments"));
const TeacherClassDetail = lazy(() => import("./pages/teacher/Classes/ClassDetail"));
const TeacherStudents = lazy(() => import("./pages/teacher/Students/Students"));
const TeacherStudentDetail = lazy(() => import("./pages/teacher/Students/StudentDetail"));
const TeacherFeedback = lazy(() => import("./pages/teacher/Feedback/Feedback"));
const TeacherAttendance = lazy(() => import("./pages/teacher/Attendance/Attendance"));

// Hiện trong lúc tải file JS của trang (thường chỉ vài trăm ms)
function RouteFallback() {
    return <div role="status" style={{ minHeight: "60vh", display: "grid", placeItems: "center", color: "#64748b", fontSize: 14 }}>Đang tải…</div>;
}

export default function AppRoutes() {
    // Cổng /portal: chỉ khai báo trang của ĐÚNG vai trò đang đăng nhập. URL không chứa vai trò;
    // trang của vai trò khác không tồn tại với người này (404), API vẫn chặn bằng JWT.
    const role = useAuth().user?.role;
    return (
        <Suspense fallback={<RouteFallback />}>
        <Routes>
            <Route path="/" element={<Home />} />
            <Route path={routePaths.about} element={<About />} />
            <Route path={routePaths.courses} element={<Courses />} />
            <Route path={routePaths.course} element={<CourseDetail />} />
            <Route path={routePaths.teachers} element={<Teachers />} />
            <Route path={routePaths.teacher} element={<TeacherDetail />} />
            <Route path="/blog" element={<Blog />} />
            <Route path="/blog/:slug" element={<BlogDetail />} />
            <Route path={routePaths.contact} element={<Contact />} />
            <Route path={routePaths.login} element={<Login />} />
            <Route path={routePaths.register} element={<Register />} />
            <Route path={routePaths.account} element={<Profile />} />
            <Route path={routePaths.qrPayment} element={<QrPaymentSim />} />
            {/* Đường dẫn tiếng Việt cũ -> tiếng Anh (giữ slug / token, query, hash) */}
            {LEGACY_PATHS.map(legacy => <Route key={legacy.from} path={`${legacy.from}/*`} element={<LegacyRedirect />} />)}
            {/* Chưa đăng nhập: mọi /portal/... sang /login?returnTo=... */}
            {!role && <Route path={`${PORTAL}/*`} element={<ProtectedRoute>{null}</ProtectedRoute>} />}
            {role === "student" && <Route
                path={PORTAL}
                element={
                    <ProtectedRoute role="student">
                        <StudentLayout />
                    </ProtectedRoute>
                }
            >
                <Route index element={<Navigate to={portalPath("dashboard")} replace />} />
                <Route path="dashboard" element={<StudentDashboard />} />
                <Route path="courses" element={<StudentCourse />} />
                <Route path="schedule" element={<StudentSchedule />} />
                <Route path="tuition" element={<StudentTuition />} />
                <Route path="feedback" element={<StudentFeedback />} />
                <Route path="profile" element={<StudentProfile />} />
            </Route>}
            {role === "admin" && <Route
                path={PORTAL}
                element={
                    <ProtectedRoute role="admin">
                        <AdminLayout />
                    </ProtectedRoute>
                }
            >
                <Route index element={<Navigate to={portalPath("dashboard")} replace />} />
                <Route path="dashboard" element={<AdminDashboard />} />
                <Route path="courses" element={<CoursesManagement />} />
                <Route path="users" element={<Navigate to={portalPath("students")} replace />} />
                <Route path="blog" element={<BlogManagement />} />
                <Route path="payments" element={<PaymentsManagement />} />
                <Route path="reviews" element={<ReviewsManagement />} />
                <Route path="reports" element={<Reports />} />
                <Route path="consultations" element={<Consultations />} />
                <Route path="rooms" element={<RoomsManagement />} />
                <Route path="teachers" element={<TeachersManagement />} />
                <Route path="teachers/:id" element={<AccountProfile kind="teachers" />} />
                <Route path="students" element={<StudentsManagement />} />
                <Route path="students/:id" element={<AccountProfile kind="students" />} />
                <Route path="classes" element={<ClassesManagement />} />
                <Route path="classes/:id" element={<ClassProfile />} />
                <Route path="settings" element={<Settings />} />
                <Route path="profile" element={<AdminProfile />} />
            </Route>}
            {role === "teacher" && <Route
                path={PORTAL}
                element={
                    <ProtectedRoute role="teacher">
                        <TeacherLayout />
                    </ProtectedRoute>
                }
            >
                <Route index element={<Navigate to={portalPath("dashboard")} replace />} />
                <Route path="dashboard" element={<TeacherDashboard />} />
                <Route path="classes" element={<TeacherClasses />} />
                <Route path="classes/:id" element={<TeacherClassDetail />} />
                <Route path="students" element={<TeacherStudents />} />
                <Route path="students/:id" element={<TeacherStudentDetail />} />
                <Route path="feedback" element={<TeacherFeedback />} />
                <Route path="attendance" element={<TeacherAttendance />} />
                <Route path="assignments" element={<TeacherAssignments />} />
                <Route path="schedule" element={<TeacherSchedule />} />
                <Route path="profile" element={<TeacherProfile />} />
            </Route>}
            <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
    );
}
