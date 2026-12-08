import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import "../teacher-shared.css";
import Button from "../../../components/ui/Button";
import Card from "../../../components/ui/Card";
import Modal from "../../../components/ui/Modal";
import { errorMessage, query, useTeacherApi, useTeacherQuery } from "../../../services/teacher/teacherApi";
import type { AssignmentSubmissions, ClassOption, TeacherAssignment } from "../../../types/teacherApi";
import { Empty, Notice, QueryState } from "../Components/Common/Feedback";
import FilePicker from "../Components/Common/FilePicker";
import { defaultDue, fmtDateTime, fromInputDateTime, toInputDateTime } from "../Components/Common/format";
import ConfirmDialog from "../../admin/Components/Ui/ConfirmDialog";

const ACCEPT = ".pdf,.doc,.docx";
const MAX_MB = 15;
type NoticeState = { text: string; tone: "ok" | "error" };

/** "2026-12-10T23:59:00" (giờ VN, không Z) -> Date theo giờ máy */
function parseLocal(value: string) {
  const [d, t = "00:00"] = value.split("T");
  const [y, m, day] = d.split("-").map(Number);
  const [h, mi] = t.split(":").map(Number);
  return new Date(y, m - 1, day, h, mi);
}

/** Nhãn hạn nộp: còn bao lâu / đã hết hạn */
function DueBadge({ dueAt }: { dueAt?: string | null }) {
  if (!dueAt) return <span className="t-muted t-small">Không đặt hạn</span>;
  const ms = parseLocal(dueAt).getTime() - Date.now();
  const hours = ms / 36e5;
  let cls = "t-due--open", text: string;
  if (ms <= 0) { cls = "t-due--over"; text = "Đã hết hạn"; }
  else if (hours < 24) { cls = "t-due--soon"; text = `Còn ${Math.max(1, Math.floor(hours))} giờ`; }
  else { text = `Còn ${Math.floor(hours / 24)} ngày`; if (hours < 72) cls = "t-due--soon"; }
  return (
    <span>
      <div>{fmtDateTime(dueAt)}</div>
      <span className={`t-due ${cls}`}>{text}</span>
    </span>
  );
}

export default function Assignments() {
  const api = useTeacherApi();
  const [params, setParams] = useSearchParams();
  // Bài tập theo LỚP (?class=id). Link cũ ?course=id vẫn lọc theo khóa. ?open=id mở thẳng danh sách bài nộp (từ thông báo).
  const classFilter = params.get("class") ?? "";
  const courseFilter = params.get("course") ?? "";
  const openId = Number(params.get("open") ?? 0);
  const { data: classes } = useTeacherQuery<ClassOption[]>("assignments/classes");
  const { data, loading, error, reload } = useTeacherQuery<TeacherAssignment[]>(`assignments${query({ classId: classFilter, courseId: classFilter ? "" : courseFilter })}`);
  const [notice, setNotice] = useState<NoticeState>({ text: "", tone: "ok" });
  // Form giao / sửa bài: null = đóng, "new" = giao mới, object = đang sửa bài đó
  const [editing, setEditing] = useState<TeacherAssignment | "new" | null>(null);
  const [viewingId, setViewingId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<TeacherAssignment | null>(null);
  const viewingByLink = openId > 0 && viewingId === null && data?.some(a => a.id === openId) ? openId : null;
  const viewing = data?.find(a => a.id === (viewingId ?? viewingByLink)) ?? null;

  async function download(path: string, name: string) {
    try { await api.download(path, name); }
    catch (e) { setNotice({ text: errorMessage(e), tone: "error" }); }
  }
  // Lỗi (vd đã có bài nộp) hiện ngay trong hộp xác nhận nhờ ConfirmDialog
  async function confirmRemove() {
    if (!deleting) return;
    try { await api.send("DELETE", `assignments/${deleting.id}`); }
    catch (e) { throw new Error(errorMessage(e)); }
    setNotice({ text: "Đã xóa bài tập", tone: "ok" }); reload();
  }
  function closeViewing() {
    setViewingId(null);
    if (openId) { const next = new URLSearchParams(params); next.delete("open"); setParams(next, { replace: true }); }
  }

  const activeClasses = (classes ?? []).filter(c => c.status !== "Finished");

  return (
    <div className="t-page">
      <Notice message={notice.text} tone={notice.tone} onClose={() => setNotice({ text: "", tone: "ok" })} />
      <ConfirmDialog open={deleting !== null} title="Xóa bài tập?" confirmLabel="Xóa bài tập"
        onClose={() => setDeleting(null)} onConfirm={confirmRemove}>
        Xóa bài tập "{deleting?.title}"? Học viên sẽ không còn thấy bài này.
      </ConfirmDialog>
      <div className="t-row t-row--between">
        <select className="t-input" value={classFilter} aria-label="Lọc theo lớp"
          onChange={e => setParams(e.target.value ? { class: e.target.value } : {})}>
          <option value="">Tất cả lớp của tôi</option>
          {classes?.map(c => <option key={c.id} value={c.id}>{c.name} · {c.courseName}{c.status === "Finished" ? " (đã kết thúc)" : ""}</option>)}
        </select>
        <Button onClick={() => setEditing("new")}>+ Giao bài tập</Button>
      </div>

      <QueryState loading={loading} error={error} onRetry={reload}>
        {data && (data.length === 0 ? <Empty>Chưa giao bài tập nào. Bấm "+ Giao bài tập" để bắt đầu.</Empty> : (
          <Card padded={false} className="t-table-wrap">
            <table className="teacher-table">
              <thead><tr><th>Bài tập</th><th>Lớp nhận bài</th><th>Hạn nộp</th><th>File đề</th><th>Đã nộp</th><th>Ngày giao</th><th></th></tr></thead>
              <tbody>
                {data.map(a => (
                  <tr key={a.id}>
                    <td className="t-wrap">
                      <strong>{a.title}</strong>
                      {a.description && <div className="t-muted t-small t-clamp" title={a.description}>{a.description}</div>}
                    </td>
                    <td>{a.className ? <span className="t-code">{a.className}</span> : <span className="t-muted t-small">Mọi lớp của tôi</span>}
                      <div className="t-muted t-small">{a.courseName ?? "—"}</div></td>
                    <td><DueBadge dueAt={a.dueAt} /></td>
                    <td>{a.hasFile
                      ? <button type="button" className="teacher-action-link" onClick={() => download(`assignments/${a.id}/download`, a.fileName)}>{a.fileName}</button>
                      : <span className="t-muted t-small">{a.fileName ? "File đã dọn" : "Không có file"}</span>}</td>
                    <td>
                      <strong>{a.submittedCount}</strong>/{a.studentCount}
                      {!!a.lateCount && <div><span className="t-due t-due--late">{a.lateCount} nộp trễ</span></div>}
                    </td>
                    <td>{fmtDateTime(a.createdAt)}{a.updatedAt && <div className="t-muted t-small">Sửa {fmtDateTime(a.updatedAt)}</div>}</td>
                    <td>
                      <div className="teacher-row-actions">
                        <button type="button" className="teacher-action-link" onClick={() => setViewingId(a.id)}>Bài nộp</button>
                        {a.canEdit !== false && <button type="button" className="teacher-action-link" onClick={() => setEditing(a)}>Sửa</button>}
                        {a.canEdit !== false && a.submittedCount === 0 && <button type="button" className="teacher-action-link teacher-action-danger" onClick={() => setDeleting(a)}>Xóa</button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        ))}
      </QueryState>
      <p className="t-muted t-small">Bài giao cho một lớp thì chỉ học viên lớp đó thấy. Học viên vẫn nộp được sau hạn nhưng sẽ bị đánh dấu "nộp trễ". File đề và bài nộp được giữ đến 30 ngày sau khi lớp kết thúc.</p>

      <Modal open={editing !== null} title={editing === "new" ? "Giao bài tập mới" : "Sửa bài tập"} onClose={() => setEditing(null)}>
        {editing !== null && (
          <AssignmentForm key={editing === "new" ? "new" : editing.id} editing={editing === "new" ? null : editing}
            classes={activeClasses} defaultClass={classFilter}
            onCancel={() => setEditing(null)}
            onDone={msg => { setEditing(null); setNotice({ text: msg, tone: "ok" }); reload(); }} />
        )}
      </Modal>

      <Modal open={viewing !== null} title={`Bài nộp: ${viewing?.title ?? ""}`} onClose={closeViewing}>
        {viewing && <SubmissionList assignmentId={viewing.id} dueAt={viewing.dueAt} onDownload={download} />}
      </Modal>
    </div>
  );
}

function AssignmentForm({ editing, classes, defaultClass, onCancel, onDone }: {
  editing: TeacherAssignment | null; classes: ClassOption[]; defaultClass: string;
  onCancel: () => void; onDone: (message: string) => void;
}) {
  const api = useTeacherApi();
  // Giao mới: chỉ chọn sẵn lớp khi đang lọc theo lớp (tránh giao nhầm vào lớp đầu danh sách)
  const [classId, setClassId] = useState(editing ? String(editing.classId ?? "") : (classes.some(c => String(c.id) === defaultClass) ? defaultClass : ""));
  const [allClasses, setAllClasses] = useState(false);
  const [title, setTitle] = useState(editing?.title ?? "");
  const [description, setDescription] = useState(editing?.description ?? "");
  const [hasDue, setHasDue] = useState(editing ? !!editing.dueAt : true);
  const [due, setDue] = useState(editing?.dueAt ? toInputDateTime(editing.dueAt) : defaultDue(7));
  const [file, setFile] = useState<File | null>(null);
  const [removeCurrent, setRemoveCurrent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const chosen = classes.find(c => String(c.id) === classId);
  const sameCourse = chosen ? classes.filter(c => c.courseId === chosen.courseId) : [];
  const currentFile = editing?.hasFile && !removeCurrent ? editing.fileName : null;
  const dueChanged = editing ? (hasDue ? fromInputDateTime(due) : null) !== (editing.dueAt ?? null) : true;

  // Thiếu gì thì nói rõ ngay cạnh nút, thay vì chỉ làm mờ nút
  const missing = useMemo(() => {
    const m: string[] = [];
    if (!editing && !classId) m.push("chọn lớp nhận bài");
    if (!title.trim()) m.push("nhập tiêu đề");
    if (!file && !currentFile && !description.trim()) m.push("đính kèm file đề hoặc nhập mô tả");
    if (hasDue && !due) m.push("chọn hạn nộp");
    else if (hasDue && dueChanged && new Date(due) <= new Date()) m.push("hạn nộp phải ở tương lai");
    return m;
  }, [editing, classId, title, file, currentFile, description, hasDue, due, dueChanged]);

  async function submit() {
    if (missing.length) return;
    const form = new FormData();
    form.append("title", title.trim());
    if (description.trim()) form.append("description", description.trim());
    if (hasDue && due) form.append("dueAt", fromInputDateTime(due));
    if (file) form.append("file", file, file.name);
    setBusy(true); setErr("");
    try {
      if (editing) {
        if (removeCurrent && !file) form.append("removeFile", "true");
        const r = await api.putForm<{ message: string }>(`assignments/${editing.id}`, form);
        onDone(r.message);
      } else {
        form.append("classId", classId);
        if (allClasses) form.append("allClasses", "true");
        const r = await api.postForm<{ message: string }>("assignments", form);
        onDone(r.message);
      }
    } catch (e) { setErr(errorMessage(e)); }
    finally { setBusy(false); }
  }

  if (!editing && classes.length === 0) return <Empty>Bạn chưa có lớp đang/sắp học nên chưa giao được bài.</Empty>;

  const quick = (days: number) => setDue(defaultDue(days));

  return (
    <div className="t-form">
      <Notice message={err} tone="error" onClose={() => setErr("")} />
      {editing ? (
        <div className="t-label"><span>Lớp nhận bài</span>
          <span>{editing.className ? <span className="t-code">{editing.className}</span> : "Mọi lớp của tôi trong khóa"} <span className="t-label__hint">· {editing.courseName} (không đổi được sau khi giao)</span></span>
        </div>
      ) : (
        <>
          <label className="t-label">
            <span>Lớp nhận bài<span className="t-req">*</span></span>
            <select className="t-input" value={classId} onChange={e => { setClassId(e.target.value); setAllClasses(false); }}>
              <option value="">— Chọn lớp —</option>
              {classes.map(c => <option key={c.id} value={c.id}>{c.name} ({c.courseName})</option>)}
            </select>
          </label>
          {sameCourse.length > 1 && (
            <label className="t-check">
              <input type="checkbox" checked={allClasses} onChange={e => setAllClasses(e.target.checked)} />
              Giao cho mọi lớp của tôi trong khóa {chosen?.courseName} ({sameCourse.map(c => c.name).join(", ")})
            </label>
          )}
        </>
      )}

      <label className="t-label">
        <span>Tiêu đề<span className="t-req">*</span></span>
        <input className="t-input" maxLength={250} value={title} onChange={e => setTitle(e.target.value)} placeholder="VD: Writing Task 2 - Education" />
      </label>

      <div className="t-label">
        <label className="t-check" style={{ fontWeight: 600 }}>
          <input type="checkbox" checked={hasDue} onChange={e => setHasDue(e.target.checked)} />
          Đặt hạn nộp
        </label>
        {hasDue && (
          <>
            <input className="t-input" type="datetime-local" value={due} onChange={e => setDue(e.target.value)} aria-label="Hạn nộp" />
            <div className="t-quick">
              <button type="button" onClick={() => quick(1)}>Ngày mai</button>
              <button type="button" onClick={() => quick(3)}>+3 ngày</button>
              <button type="button" onClick={() => quick(7)}>+1 tuần</button>
              <button type="button" onClick={() => quick(14)}>+2 tuần</button>
            </div>
          </>
        )}
      </div>

      <label className="t-label">
        <span>Mô tả / yêu cầu <span className="t-label__hint">({description.length}/2000)</span></span>
        <textarea className="t-input" rows={4} maxLength={2000} value={description} onChange={e => setDescription(e.target.value)}
          placeholder="Yêu cầu bài làm, số từ, tài liệu tham khảo..." />
      </label>

      <div className="t-label">
        <span>File đề bài <span className="t-label__hint">(PDF, DOC, DOCX ≤ {MAX_MB} MB)</span></span>
        <FilePicker file={file} onChange={setFile} accept={ACCEPT} maxMb={MAX_MB}
          current={currentFile} onRemoveCurrent={() => setRemoveCurrent(true)} />
        {removeCurrent && !file && <span className="t-muted t-small">File cũ sẽ bị gỡ khi lưu. <button type="button" className="teacher-action-link" onClick={() => setRemoveCurrent(false)}>Hoàn tác</button></span>}
      </div>

      <div className="t-form__footer">
        <span className="t-muted t-small">{missing.length ? `Còn thiếu: ${missing.join(", ")}.` : " "}</span>
        <div className="t-actions">
          <Button variant="ghost" onClick={onCancel}>Hủy</Button>
          <Button disabled={missing.length > 0 || busy} onClick={submit}>
            {busy ? "Đang lưu..." : editing ? "Lưu thay đổi" : "Giao bài"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function SubmissionList({ assignmentId, dueAt, onDownload }: {
  assignmentId: number; dueAt?: string | null; onDownload: (path: string, name: string) => void;
}) {
  const { data, loading, error, reload } = useTeacherQuery<AssignmentSubmissions>(`assignments/${assignmentId}/submissions`);
  return (
    <QueryState loading={loading} error={error} onRetry={reload}>
      {data && (data.items.length === 0 ? <Empty>Lớp nhận bài chưa có học viên.</Empty> : (
        <>
          <p className="t-muted t-small">
            {data.items.filter(i => i.submission).length}/{data.items.length} học viên đã nộp
            {dueAt ? ` · hạn ${fmtDateTime(dueAt)}` : " · không đặt hạn"}
          </p>
          <ul className="t-list">
            {data.items.map(i => (
              <li key={i.studentId}>
                <div>
                  <strong>{i.fullName}</strong> <span className="t-muted t-small">({i.code} · {i.className})</span>
                  <div className="t-muted t-small">
                    {i.submission
                      ? <>Nộp lúc {fmtDateTime(i.submission.submittedAt)}{i.attemptCount > 1 ? ` · nộp ${i.attemptCount} lần` : ""}</>
                      : "Chưa nộp"}
                    {i.isLate && <> <span className="t-due t-due--late">Nộp trễ</span></>}
                  </div>
                </div>
                {i.submission && (i.submission.hasFile
                  ? <button type="button" className="teacher-action-link" onClick={() => onDownload(`submissions/${i.submission!.id}/download`, i.submission!.fileName)}>Tải bài</button>
                  : <span className="t-muted t-small">File đã dọn</span>)}
              </li>
            ))}
          </ul>
        </>
      ))}
    </QueryState>
  );
}
