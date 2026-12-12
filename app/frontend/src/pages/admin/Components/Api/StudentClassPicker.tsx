import { useAdminQuery } from "../../../../services/admin/useAdminApi";
import type { AdminRecord } from "../../../../types/adminApi";
import Button from "../Ui/Button";
import { SelectField } from "../Ui/FormField";
import { money } from "./adminFormat";

export type ClassChoice = { courseId: string; classId: string; className: string };
// Form "Thêm học viên": chọn Khóa học -> Lớp để ghi danh ngay khi tạo (không bắt buộc).
// Chỉ lấy lớp chưa kết thúc và còn chỗ (GET classes/available); máy chủ vẫn kiểm sĩ số, trùng lịch, giới hạn đăng ký.
export default function StudentClassPicker({ value, onChange, disabled, dropped, error }: { value: ClassChoice; onChange: (value: ClassChoice) => void; disabled?: boolean; dropped: boolean; error?: string }) {
  const classes = useAdminQuery<AdminRecord[]>("classes/available");
  const items = classes.data ?? [];
  const courses = Array.from(new Map(items.map(item => [String(item.courseId), String(item.courseName ?? "")])).entries()).sort((a,b) => a[1].localeCompare(b[1],"vi"));
  const inCourse = items.filter(item => String(item.courseId) === value.courseId);
  const selected = inCourse.find(item => String(item.id) === value.classId);
  const off = disabled || dropped || classes.loading || Boolean(classes.error);
  return <fieldset className="admin-api-fieldset admin-api-stack admin-api-enroll">
    <legend><strong>Ghi danh vào lớp</strong> <span className="admin-api-muted">(không bắt buộc)</span></legend>
    {classes.error && <p className="field__error">Không tải được danh sách lớp: {classes.error} <Button variant="ghost" onClick={classes.reload}>Thử lại</Button></p>}
    <SelectField label="Khóa học" value={dropped ? "" : value.courseId} disabled={off} loading={classes.loading} onChange={event => onChange({ courseId: event.target.value, classId: "", className: "" })} options={[{ value: "", label: classes.loading ? "Đang tải khóa học…" : "Chưa ghi danh" }, ...courses.map(([id, name]) => ({ value: id, label: name }))]} help={dropped ? "Học viên ở trạng thái Nghỉ học không thể ghi danh." : !classes.loading && !classes.error && !courses.length ? "Hiện không có lớp nào còn chỗ. Có thể ghi danh sau ở hồ sơ học viên." : "Chỉ hiện khóa đang có lớp còn chỗ. Có thể bỏ trống và ghi danh sau ở hồ sơ học viên."}/>
    {!dropped && value.courseId && <SelectField label="Lớp" required value={value.classId} disabled={off} error={error} onChange={event => onChange({ ...value, classId: event.target.value, className: String(inCourse.find(item => String(item.id) === event.target.value)?.name ?? "") })} options={[{ value: "", label: "Chọn lớp" }, ...inCourse.map(item => ({ value: String(item.id), label: `${item.name} · GV ${item.teacherName} · ${item.enrolled}/${item.capacity} · ${money(item.finalTuition)}` }))]}/>}
    {!dropped && selected && <p className="admin-field-help">Học phí ghi danh: <strong>{money(selected.finalTuition)}</strong>{Number(selected.discountPercent) > 0 ? ` (đã giảm ${selected.discountPercent}% từ ${money(selected.tuition)})` : ""}. Thu tiền ở Học phí sau khi tạo.</p>}
  </fieldset>;
}
