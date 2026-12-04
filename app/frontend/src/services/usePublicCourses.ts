import { createSharedResource } from "./sharedResource";
import type { PublicCourse } from "./usePublicCourse";

// Danh mục khóa học công khai: một request dùng chung cho Header, Footer, trang Khóa học...
// (dữ liệu còn tươi thì chuyển trang không gọi lại; Admin / Học viên đổi dữ liệu thì tải lại ngay).
const catalog = createSharedResource<PublicCourse[]>({
  path: "/api/public/courses", initial: [], errorMessage: "Không tải được khóa học.",
  changeEvent: "courses-changed", storageKey: "ecw_courses_revision",
});

export const notifyCoursesChanged = catalog.invalidate;

/** enabled = false: không gọi API, chỉ đọc nếu đã có (menu Header chỉ tải khi người dùng rê vào) */
export default function usePublicCourses(enabled = true) {
  const { data, loading, error, reload } = catalog.useResource(enabled);
  return { courses: data, loading, error, reload };
}

/** Danh mục đã có sẵn (nếu có), không gọi API: trang chi tiết dùng để hiện tạm trong lúc tải đúng 1 khóa */
export const usePeekCourses = catalog.usePeek;

export const formatCoursePrice = (value: number) => new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", currencyDisplay: "code", maximumFractionDigits: 0 }).format(value);
export const courseBand = (course: PublicCourse) => `Band ${course.band_from} → ${course.band_to}`;
