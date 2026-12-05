import { Link, useParams } from "react-router-dom";
import { useState } from "react";
import PageShell from "../components/layout/PageShell";
import Button from "../components/ui/Button";
import Tag from "../components/ui/Tag";
import usePublicCourse, { type PublicOpenClass } from "../services/usePublicCourse";
import NotFound from "./NotFound";
import ConsultationDialog from "../components/ui/ConsultationDialog";
import "./CourseDetail.css";
import { paths } from "../data/publicPaths";

// Trang /courses/:slug: chỉ hiện danh sách lớp đang mở của khóa (không hiện tên khóa, giá, giáo viên tổng hợp).
// Nút "Đăng ký" trên từng lớp mở form đăng ký kèm lớp đó; "Để lại thông tin" (chưa có lớp) gửi form không kèm lớp.

// "yyyy-MM-dd" -> "dd/MM/yyyy": tách chuỗi, không qua new Date (tránh lệch ngày do múi giờ)
const viDate = (value: string) => value.split("-").reverse().join("/");
const classStatus: Record<PublicOpenClass["status"], { label: string; tone: "yellow" | "green" }> = {
  Upcoming: { label: "Sắp khai giảng", tone: "yellow" },
  Ongoing: { label: "Đang học", tone: "green" },
};
// API cũ chưa có max_students thì chỉ hiện số chỗ còn lại, không bao giờ in "undefined"
const seatsText = (c: PublicOpenClass) => c.seats_left <= 0 ? "Đã đủ"
  : typeof c.max_students === "number" && c.max_students > 0 ? `Còn ${c.seats_left}/${c.max_students} chỗ` : `Còn ${c.seats_left} chỗ`;

export default function CourseDetail() {
  const { slug = "" } = useParams();
  const [registrationOpen, setRegistrationOpen] = useState(false);
  const [chosenClass, setChosenClass] = useState<{ id: number; name: string } | undefined>();
  const { course, loading, error, reload } = usePublicCourse(slug);

  if (loading && !course) return <PageShell title="Lớp đang mở"><div className="container course-detail" role="status">Đang tải lớp học…</div></PageShell>;
  if (error) return <PageShell title="Lớp đang mở"><div className="container course-detail" role="alert"><p>{error}</p><Button onClick={() => void reload()}>Thử lại</Button></div></PageShell>;

  if (!course) {
    return <NotFound />;
  }

  return (
    <PageShell title="Lớp đang mở">
      <div className="container course-detail">
        <Button to={paths.courses} variant="ghost" className="course-detail__back">
          ← Tất cả khoá học
        </Button>

        <section className="course-classes" aria-labelledby="open-classes">
          <h1 id="open-classes">Lớp đang mở</h1>
          <p className="course-classes__help">Chọn lớp phù hợp lịch của bạn, rồi bấm Đăng ký để trung tâm liên hệ xếp lớp.</p>
          {course.open_classes.length === 0 ? (
            <div className="course-classes__empty">
              <p>Hiện chưa có lớp mới. Để lại thông tin để trung tâm báo khi mở lớp.</p>
              <Button type="button" variant="primary" onClick={() => { setChosenClass(undefined); setRegistrationOpen(true); }}>Để lại thông tin</Button>
            </div>
          ) : (
            <div className="course-classes__list">
              {course.open_classes.map(c => (
                <article key={c.id} className="course-classes__item">
                  <div className="course-classes__intro">
                    <div className="course-classes__head">
                      <h2>{c.name}</h2>
                      <Tag tone={classStatus[c.status]?.tone ?? "ink"}>{classStatus[c.status]?.label ?? c.status}</Tag>
                    </div>
                    <p>{c.schedule || "Đang cập nhật lịch học"}</p>
                  </div>
                  <dl>
                    <div><dt>Thời gian học</dt><dd><span className="course-classes__nowrap">{viDate(c.start_date)}</span> – <span className="course-classes__nowrap">{viDate(c.end_date)}</span></dd></div>
                    <div><dt>Giáo viên</dt><dd>{c.teacher_slug ? <Link className="course-classes__teacher" to={paths.teacher(c.teacher_slug)}>{c.teacher_name}</Link> : c.teacher_name}</dd></div>
                    <div><dt>Sĩ số</dt><dd className={`course-classes__nowrap${c.seats_left > 0 ? "" : " course-classes__full"}`}>{seatsText(c)}</dd></div>
                  </dl>
                  <div className="course-classes__actions">
                    <Button type="button" variant="primary" onClick={() => { setChosenClass({ id: c.id, name: c.name }); setRegistrationOpen(true); }} aria-label={`Đăng ký lớp ${c.name}`}>Đăng ký</Button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
      {registrationOpen && <ConsultationDialog key={`${course.course_id}-${chosenClass?.id ?? 0}`} course={course} chosenClass={chosenClass} onClose={() => setRegistrationOpen(false)} />}
    </PageShell>
  );
}
