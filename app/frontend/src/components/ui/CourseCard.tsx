import type { PublicCourse } from "../../services/usePublicCourse";
import { courseBand, formatCoursePrice } from "../../services/usePublicCourses";
import { assetUrl } from "../../services/apiClient";
import Button from "./Button";
import "./CourseCard.css";
import { paths } from "../../data/publicPaths";

export default function CourseCard({ course }: { course: PublicCourse }) {
  const image = assetUrl(course.image);
  return <article className="course-card">
    {image && <img className="course-card__image" src={image} alt={course.course_name} loading="lazy" />}
    <span className="course-card__level">{courseBand(course)}</span>
    <h3 className="course-card__title">{course.course_name}</h3>
    <p className="course-card__desc">{course.description || "Liên hệ trung tâm để được tư vấn lộ trình phù hợp."}</p>
    {/* Mỗi cột 3 hàng: nhãn · giá gốc (hàng luôn giữ chỗ, kể cả khi không giảm giá) · giá trị,
        nên "16 buổi" thẳng hàng với giá sau giảm và mọi thẻ có khối meta cao bằng nhau */}
    <dl className="course-card__meta">
      <div><dt>Thời lượng</dt><dd className="course-card__value">{course.total_sessions} buổi</dd></div>
      <div><dt>Học phí</dt>{course.discount_percent > 0 && <dd className="course-card__was"><del><span className="course-card__sr">Giá gốc </span>{formatCoursePrice(course.price)}</del></dd>}<dd className="course-card__value course-card__price">{formatCoursePrice(course.final_price)}</dd></div>
    </dl>
    <Button to={paths.course(course.slug)} variant="outline" className="course-card__cta">Xem chi tiết</Button>
  </article>;
}
