import { useEffect, useState } from "react";
import Card from "../../../components/ui/Card";
import Button from "../../../components/ui/Button";
import { errorMessage, useTeacherApi, useTeacherQuery } from "../../../services/teacher/teacherApi";
import type { TeacherPublicProfile, TeacherReviewList } from "../../../types/teacherApi";
import { Empty, Notice, QueryState } from "../Components/Common/Feedback";
import { fmtDate } from "../Components/Common/format";
import { paths } from "../../../data/publicPaths";

// Hồ sơ hiển thị trên trang /teachers của website: giáo viên tự viết giới thiệu, bằng cấp và bật/tắt hiển thị.
// Tên, ảnh lấy từ tài khoản; "Khóa phụ trách" tự lấy từ các lớp thật -> trang public luôn khớp với cổng Giáo viên.
export function PublicProfileCard() {
  const api = useTeacherApi();
  const { data, loading, error, reload } = useTeacherQuery<TeacherPublicProfile>("profile/public");
  const [title, setTitle] = useState("");
  const [bio, setBio] = useState("");
  // Bằng cấp: mỗi mục một ô (trước đây là một ô văn bản "mỗi dòng một mục", dễ nhầm)
  const [credentials, setCredentials] = useState<string[]>([""]);
  const [published, setPublished] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: "ok" | "error" }>({ text: "", tone: "ok" });

  useEffect(() => {
    if (!data) return;
    setTitle(data.title ?? "");
    setBio(data.bio ?? "");
    setCredentials(data.credentials?.length ? data.credentials : [""]);
    setPublished(data.isPublished);
  }, [data]);

  const cleanCreds = credentials.map(x => x.trim()).filter(Boolean);
  const dirty = !!data && (title !== (data.title ?? "") || bio !== (data.bio ?? "") || published !== data.isPublished
    || JSON.stringify(cleanCreds) !== JSON.stringify(data.credentials ?? []));
  const missing: string[] = [];
  if (!title.trim()) missing.push("nhập chức danh");
  if (bio.trim().length < 20) missing.push(`viết giới thiệu thêm ${20 - bio.trim().length} ký tự`);

  async function save() {
    setBusy(true);
    try {
      const r = await api.send<{ message: string }>("PUT", "profile/public", {
        title: title.trim(), bio: bio.trim(), isPublished: published, credentials: cleanCreds,
      });
      setNotice({ text: r.message, tone: "ok" });
      reload();
    } catch (e) { setNotice({ text: errorMessage(e), tone: "error" }); }
    finally { setBusy(false); }
  }

  const setCred = (i: number, v: string) => setCredentials(list => list.map((x, k) => k === i ? v : x));
  const removeCred = (i: number) => setCredentials(list => list.length === 1 ? [""] : list.filter((_, k) => k !== i));

  return (
    <Card>
      <div className="t-row t-row--between">
        <h3 className="t-card-title" style={{ margin: 0 }}>Hồ sơ trên website</h3>
        {data?.exists && data.isPublished && data.slug && (
          <a className="t-link t-small" href={paths.teacher(data.slug)} target="_blank" rel="noreferrer">Xem trang công khai ↗</a>
        )}
      </div>
      <p className="t-muted t-small" style={{ margin: "4px 0 12px" }}>Thông tin học viên và phụ huynh thấy ở trang Giáo viên của website.</p>
      <Notice message={notice.text} tone={notice.tone} onClose={() => setNotice({ text: "", tone: "ok" })} />
      <QueryState loading={loading} error={error} onRetry={reload}>
        {data && (
          <div className="t-form">
            <label className="t-label">
              <span>Chức danh / chuyên môn<span className="t-req">*</span></span>
              <input className="t-input" maxLength={300} value={title} onChange={e => setTitle(e.target.value)} placeholder="VD: IELTS 8.5 · Thạc sĩ TESOL" />
            </label>
            <label className="t-label">
              <span>Giới thiệu<span className="t-req">*</span> <span className="t-label__hint">({bio.trim().length}/4000, tối thiểu 20 ký tự)</span></span>
              <textarea className="t-input" rows={5} maxLength={4000} value={bio} onChange={e => setBio(e.target.value)}
                placeholder="Kinh nghiệm giảng dạy, phương pháp, thành tích nổi bật của học viên..." />
            </label>
            <div className="t-label">
              <span>Bằng cấp & chứng chỉ</span>
              <div className="t-list-edit">
                {credentials.map((c, i) => (
                  <div key={i} className="t-list-edit__row">
                    <input className="t-input" maxLength={200} value={c} onChange={e => setCred(i, e.target.value)}
                      placeholder={i === 0 ? "VD: IELTS 8.5 (2025)" : "VD: Chứng chỉ TESOL"} aria-label={`Bằng cấp ${i + 1}`} />
                    <button type="button" className="t-icon-btn" aria-label="Xóa mục này" onClick={() => removeCred(i)}>×</button>
                  </div>
                ))}
                <div><button type="button" className="teacher-action-link" onClick={() => setCredentials(l => [...l, ""])}>+ Thêm bằng cấp</button></div>
              </div>
            </div>
            <p className="t-muted t-small" style={{ margin: 0 }}>Khóa phụ trách hiển thị: {data.courses.length ? data.courses.join(", ") : "chưa có lớp"} (tự lấy từ lớp bạn dạy).</p>
            <label className="t-switch">
              <input type="checkbox" checked={published} onChange={e => setPublished(e.target.checked)} />
              <span><strong>Hiển thị trên website</strong><br /><span className="t-muted t-small">Tắt để ẩn hồ sơ khỏi trang Giáo viên.</span></span>
            </label>
            <div className="t-form__footer">
              <span className="t-muted t-small">{missing.length ? `Để lưu, hãy ${missing.join(" và ")}.` : dirty ? "Có thay đổi chưa lưu." : "Đã lưu."}</span>
              <div className="t-actions">
                <Button disabled={busy || missing.length > 0 || !dirty} onClick={save}>{busy ? "Đang lưu..." : "Lưu hồ sơ"}</Button>
              </div>
            </div>
          </div>
        )}
      </QueryState>
    </Card>
  );
}

// Đánh giá của học viên về mình (đã duyệt + chờ duyệt). Tên học viên hiển thị dạng viết tắt.
export function MyReviewsCard() {
  const { data, loading, error, reload } = useTeacherQuery<TeacherReviewList>("reviews");
  return (
    <Card>
      <h3 className="t-card-title">Học viên đánh giá</h3>
      <QueryState loading={loading} error={error} onRetry={reload}>
        {data && (data.count === 0 ? <Empty>Chưa có đánh giá nào.</Empty> : (
          <>
            <p style={{ margin: "0 0 10px" }}><strong style={{ color: "#f59e0b" }}>★ {data.average.toFixed(1)}</strong> <span className="t-muted">· {data.count} đánh giá</span></p>
            <ul className="t-list">
              {data.items.map(r => (
                <li key={r.id}>
                  <div>
                    <strong>{r.studentName}</strong> <span className="t-muted t-small">· lớp <span className="t-code">{r.className}</span> · {fmtDate(r.createdAt)}</span>
                    <div><span style={{ color: "#f59e0b" }}>{"★".repeat(r.rating)}</span><span style={{ color: "#d1d5db" }}>{"★".repeat(5 - r.rating)}</span></div>
                    <div className="t-muted t-small t-pre">{r.comment}</div>
                  </div>
                  <span className="t-muted t-small">{r.isPublished ? "Đang hiển thị" : "Chờ Admin duyệt"}</span>
                </li>
              ))}
            </ul>
          </>
        ))}
      </QueryState>
    </Card>
  );
}
