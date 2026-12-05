import { useParams } from "react-router-dom";
import PageShell from "../components/layout/PageShell";
import Button from "../components/ui/Button";
import InitialsBlock from "../components/ui/InitialsBlock";
import usePublicTeacher from "../services/usePublicTeacher";
import TeacherLoadState from "../components/ui/TeacherLoadState";
import NotFound from "./NotFound";
import "./TeacherDetail.css";
import { paths } from "../data/publicPaths";

export default function TeacherDetail() {
  const { slug = "" } = useParams();
  // Chỉ tải ĐÚNG giáo viên này (không tải cả danh sách)
  const { teacher, loading, error, reload } = usePublicTeacher(slug);
  if (loading || error) return <PageShell><div className="container teacher-detail"><TeacherLoadState loading={loading} error={error} empty={false} reload={reload}/></div></PageShell>;
  if (!teacher) return <NotFound/>;

  return <PageShell>
    <div className="container teacher-detail">
      <Button to={paths.teachers} variant="ghost" className="teacher-detail__back">← Đội ngũ giáo viên</Button>
      <div className="teacher-detail__head">
        {teacher.avatar ? <img src={teacher.avatar} alt={teacher.full_name} className="teacher-detail__avatar"/> : <InitialsBlock initials={teacher.initials} size="lg" tone="green"/>}
        <h1>{teacher.full_name}</h1>
      </div>
      <dl className="teacher-detail__qualifications">
        <div><dt>Bằng cấp</dt><dd>{teacher.degree?.trim() || "Chưa cập nhật"}</dd></div>
        <div><dt>Trình độ / chuyên môn</dt><dd>{teacher.specialty?.trim() || "Chưa cập nhật"}</dd></div>
        <div><dt>Kinh nghiệm giảng dạy</dt><dd>{teacher.teaching_experience?.trim() || "Chưa cập nhật"}</dd></div>
      </dl>
    </div>
  </PageShell>;
}
