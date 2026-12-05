import { usePeekCourses } from "./usePublicCourses";
import usePublicItem from "./usePublicItem";

export interface PublicOpenClass {
  id: number;
  name: string;
  start_date: string;
  end_date: string;
  status: "Upcoming" | "Ongoing";
  teacher_name: string;
  teacher_slug?: string | null;
  max_students: number;   // sĩ số tối đa
  seats_left: number;     // chỗ còn trống = max_students - số đang học
  schedule: string;
}

export interface PublicCourse {
  course_id: number;
  code: string;
  slug: string;
  course_name: string;
  description: string;
  band_from: number;
  band_to: number;
  total_sessions: number;
  sessions_per_week: number;
  image: string | null;
  price: number;
  discount_percent: number;
  final_price: number;
  open_classes: PublicOpenClass[];
}

// Trang chi tiết khóa học: chỉ tải ĐÚNG khóa này (GET /api/public/courses/{slug}) để số chỗ còn lại luôn mới;
// bản đã có trong danh mục chung (nếu có) hiện ngay trong lúc tải. Slug không tồn tại / chưa công bố -> course = null.
export default function usePublicCourse(slug: string) {
  const cached = usePeekCourses().find(course => course.slug === slug) ?? null;   // chỉ đọc bản có sẵn, không tải cả danh mục
  const { item, loading, error, reload } = usePublicItem<PublicCourse>(`/api/public/courses/${encodeURIComponent(slug)}`, cached, "Không tải được khóa học.");
  return { course: item, loading, error, reload };
}
