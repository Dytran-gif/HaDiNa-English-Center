import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import Card from "../../../components/ui/Card";
import { useAdminApi, useAdminQuery } from "../../../services/admin/useAdminApi";
import ConfirmDialog from "../Components/Ui/ConfirmDialog";
import useToast from "../Components/Ui/useToast";
import Button from "../Components/Ui/Button";
import Notice from "../Components/Ui/Notice";
import EmptyState from "../Components/Ui/EmptyState";
import TableSkeleton from "../Components/Ui/TableSkeleton";
import Pagination from "../Components/Ui/Pagination";
import SearchField from "../Components/Api/SearchField";
import Dialog from "../Components/Ui/Dialog";
import Badge from "../Components/Ui/Badge";
import { InputField } from "../Components/Ui/FormField";
import { display, money } from "../Components/Api/adminFormat";
import { notifyCoursesChanged } from "../../../services/usePublicCourses";
import "../admin-shared.css";
import "./Consultations.css";

interface Consultation { id: number; fullName: string; phone: string; email: string; courseName: string; classId: number | null; className: string | null; createdAt: string }
interface Page { items: Consultation[]; total: number; page: number; pageSize: number }
const date = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" });

// GET consultations/{id}/enroll-options
interface EnrollClass { id: number; name: string; startDate: string; endDate: string; status: string; schedule: string; teacherName: string; enrolledCount: number; maxStudents: number; fee: number }
interface EnrollOptions {
  consultation: Consultation & { courseSlug: string };
  course: { id: number; name: string; slug: string } | null;
  class: EnrollClass | null;      // lớp khách đã chọn khi gửi form
  problem: string | null;         // lý do không ghi danh được (chưa chọn lớp, lớp đầy / kết thúc / bị xóa, khóa ngừng mở)
  matchedStudent: { id: number; code: string; fullName: string; email: string; phone: string; status: string; matchedBy: "email" | "phone" } | null;
}
interface EnrollResult { studentId: number; studentCode: string; enrollmentId: number; created: boolean; message: string }

// "Ghi danh" từ yêu cầu tư vấn: chỉ hiển thị đúng những gì khách đã đăng ký (khóa + lớp), Admin KHÔNG chọn lại lớp.
// Bấm Ghi danh -> (tạo tài khoản nếu chưa có) -> ghi danh vào lớp khách chọn -> yêu cầu tự xóa.
function EnrollDialog({ item, onClose, onDone }: { item: Consultation; onClose: () => void; onDone: (result: EnrollResult) => void }) {
  const api = useAdminApi();
  const options = useAdminQuery<EnrollOptions>(`consultations/${item.id}/enroll-options`);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const data = options.data; const matched = data?.matchedStudent ?? null; const chosen = data?.class ?? null;
  const className = chosen?.name ?? data?.consultation.className ?? item.className;
  const blocked = !data || !!data.problem;
  async function submit() {
    if (busy || blocked) return;
    const errors: Record<string, string> = {};
    if (!matched && password.length < 8) errors.tempPassword = "Mật khẩu tạm tối thiểu 8 ký tự";
    setFieldErrors(errors); if (Object.keys(errors).length) return;
    setBusy(true); setError("");
    try {
      const result = await api.send<EnrollResult>("POST", `consultations/${item.id}/enroll`, { studentId: matched?.id ?? null, tempPassword: matched ? null : password });
      onDone(result);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Không ghi danh được. Vui lòng thử lại."); }
    finally { setBusy(false); }
  }
  return <Dialog open title="Ghi danh từ yêu cầu tư vấn" busy={busy} onClose={() => { if (!busy) onClose(); }} footer={<><Button disabled={busy} onClick={onClose}>Hủy</Button><Button variant="primary" loading={busy} disabled={blocked || options.loading} onClick={() => void submit()}>Ghi danh</Button></>}>
    <div className="admin-api-stack">
      <dl className="admin-management-fields">
        <div><dt>Họ tên</dt><dd>{item.fullName}</dd></div><div><dt>Điện thoại</dt><dd>{item.phone}</dd></div>
        <div><dt>Email</dt><dd>{item.email || "—"}</dd></div><div><dt>Khóa học / Lớp</dt><dd>{item.courseName} · {className ? `Lớp ${className}` : "chưa chọn lớp"}</dd></div>
        {chosen && <><div><dt>Lịch học</dt><dd>{chosen.schedule || "Chưa có lịch"}</dd></div><div><dt>Giáo viên</dt><dd>{chosen.teacherName}</dd></div><div><dt>Thời gian</dt><dd>{display(chosen.startDate)} – {display(chosen.endDate)}</dd></div><div><dt>Sĩ số</dt><dd>{chosen.enrolledCount}/{chosen.maxStudents}</dd></div><div><dt>Học phí</dt><dd>{money(chosen.fee)}</dd></div></>}
      </dl>
      {options.error ? <Notice tone="error" action={<Button onClick={options.reload}>Thử lại</Button>}>{options.error}</Notice> : options.loading && !data ? <p role="status">Đang tải thông tin đăng ký…</p> : data && (data.problem
        ? <Notice tone="warning" title="Không ghi danh được">{data.problem}</Notice>
        : <>
          {matched
            ? <Notice tone="info" title="Học viên đã có tài khoản">{matched.code} · {matched.fullName} (trùng {matched.matchedBy === "email" ? "email" : "số điện thoại"}) <Badge status={matched.status}/> — sẽ ghi danh vào tài khoản này, không tạo tài khoản mới.</Notice>
            : <Notice tone="info" title="Chưa có tài khoản">Sẽ tạo học viên mới từ họ tên, email và số điện thoại trong yêu cầu. Đặt mật khẩu tạm để báo cho học viên.</Notice>}
          {!matched && <InputField label="Mật khẩu tạm" type="password" autoComplete="new-password" minLength={8} required value={password} error={fieldErrors.tempPassword} onChange={event => setPassword(event.target.value)}/>}
        </>)}
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  </Dialog>;
}

export default function Consultations() {
  const api = useAdminApi();
  const { notify } = useToast();
  const [deletion, setDeletion] = useState<Consultation | null>(null);
  const [enrolling, setEnrolling] = useState<Consultation | null>(null);
  const [params, setParams] = useSearchParams();
  const search = params.get("search") ?? "";
  const number = Number(params.get("page") ?? 1);
  const page = Number.isSafeInteger(number) && number > 0 ? number : 1;
  const list = useAdminQuery<Page>(`consultations?${new URLSearchParams({ search, page: String(page), pageSize: "10" })}`);
  function update(key: string, value: string) {
    setParams(previous => { const next = new URLSearchParams(previous); if (value) next.set(key, value); else next.delete(key); if (key === "search") next.delete("page"); return next; });
  }
  return <div className="admin-api-stack">
    <div className="admin-api-toolbar"><p role="status">{list.loading ? "Đang tải yêu cầu…" : list.error ? "Chưa tải được dữ liệu" : `${list.data?.total ?? 0} yêu cầu tư vấn`}</p><Button icon="refresh" loading={list.loading || list.refreshing} onClick={list.reload}>Tải lại</Button></div>
    <SearchField label="Tìm yêu cầu tư vấn" placeholder="Họ tên, điện thoại, email hoặc khóa học…" value={search} onSearch={value => update("search", value)}/>
    {list.error ? <Notice tone="error" action={<Button onClick={list.reload}>Thử lại</Button>}>{list.error}</Notice> : <Card><div className="admin-api-table" role="region" aria-label="Danh sách yêu cầu tư vấn" tabIndex={0}><table className="admin-table consultation-table" aria-busy={list.loading}>
      <thead><tr><th scope="col">Họ tên</th><th scope="col">Điện thoại</th><th scope="col">Email</th><th scope="col">Khóa học / Lớp</th><th scope="col">Thời gian gửi</th><th scope="col">Thao tác</th></tr></thead>
      <tbody>{list.loading ? <TableSkeleton columns={6}/> : list.data?.items.map(item => <tr key={item.id}><td>{item.fullName}</td><td>{item.phone}</td><td>{item.email}</td><td>{item.courseName}{item.className && <span className="admin-management-subtitle">Lớp {item.className}</span>}</td><td>{date.format(new Date(item.createdAt))}</td><td><div className="admin-row-actions consultation-actions"><Button icon="plus" variant="primary" aria-label={`Ghi danh ${item.fullName}`} onClick={() => setEnrolling(item)}>Ghi danh</Button><Button icon="trash" variant="danger" aria-label={`Xóa yêu cầu của ${item.fullName}`} onClick={() => setDeletion(item)}>Xóa</Button></div></td></tr>)}</tbody>
    </table></div>{!list.loading && !list.data?.items.length && <EmptyState title={search ? "Không tìm thấy yêu cầu phù hợp" : "Chưa có yêu cầu tư vấn"} description={search ? "Thử từ khóa khác hoặc xóa tìm kiếm." : "Các đăng ký từ form tư vấn trên trang chủ sẽ xuất hiện tại đây."}/>}</Card>}
    {!list.error && <Pagination page={list.data?.page ?? page} total={list.data?.total ?? 0} loading={list.loading} itemLabel="yêu cầu" onChange={value => update("page", String(value))}/>}
    <ConfirmDialog open={Boolean(deletion)} title="Xóa yêu cầu tư vấn" confirmLabel="Xóa yêu cầu" onClose={() => setDeletion(null)} onConfirm={async () => {
      if (!deletion) return;
      await api.send("DELETE", `consultations/${deletion.id}`);
      list.reload();
      notify({ title: "Đã xóa yêu cầu tư vấn" });
    }}><p>Xóa yêu cầu tư vấn của <strong>{deletion?.fullName}</strong>?</p><p>Khách không phù hợp: xóa vĩnh viễn yêu cầu và thông tin liên hệ này. Không tạo tài khoản, không ghi danh.</p></ConfirmDialog>
    {enrolling && <EnrollDialog key={enrolling.id} item={enrolling} onClose={() => setEnrolling(null)} onDone={result => { setEnrolling(null); list.reload(); notifyCoursesChanged(); notify({ title: result.message, description: result.created ? `Mã học viên ${result.studentCode}. Báo email + mật khẩu tạm cho học viên.` : undefined }); }}/>}
  </div>;
}
