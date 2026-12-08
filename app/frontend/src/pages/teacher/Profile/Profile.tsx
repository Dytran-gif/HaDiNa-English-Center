import { useEffect, useState } from "react";
import "../teacher-shared.css";
import Card from "../../../components/ui/Card";
import Button from "../../../components/ui/Button";
import { useAuth } from "../../../context/AuthContext";
import { assetUrl } from "../../../services/apiClient";
import { errorMessage, TEACHER_PROFILE_CHANGED, useTeacherApi, useTeacherQuery } from "../../../services/teacher/teacherApi";
import type { TeacherProfile } from "../../../types/teacherApi";
import { Notice, QueryState } from "../Components/Common/Feedback";
import { fmtDate } from "../Components/Common/format";
import { MyReviewsCard, PublicProfileCard } from "./PublicProfileCard";
import useLogoutConfirm from "../../../components/layout/useLogoutConfirm";

type NoticeState = { text: string; tone: "ok" | "error" };

export default function Profile() {
  const api = useTeacherApi();
  const { replaceToken } = useAuth();
  const { data: p, loading, error, reload } = useTeacherQuery<TeacherProfile>("profile");
  const [notice, setNotice] = useState<NoticeState>({ text: "", tone: "ok" });
  const [pw, setPw] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });

  // Chọn ảnh -> xem trước -> bấm "Lưu ảnh" mới tải lên (trước đây chọn là thay luôn, không hủy được)
  const [pending, setPending] = useState<{ file: File; url: string } | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => () => { if (pending) URL.revokeObjectURL(pending.url); }, [pending]);

  function pickAvatar(file: File) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { setNotice({ text: "Ảnh đại diện phải là JPG, PNG hoặc WebP", tone: "error" }); return; }
    if (file.size > 5 * 1024 * 1024) { setNotice({ text: "Ảnh đại diện tối đa 5 MB", tone: "error" }); return; }
    setNotice({ text: "", tone: "ok" });
    setPending({ file, url: URL.createObjectURL(file) });
  }
  async function saveAvatar() {
    if (!pending) return;
    setSaving(true);
    try {
      await api.upload("profile/avatar", pending.file);
      setPending(null);
      setNotice({ text: "Đã lưu ảnh đại diện", tone: "ok" });
      reload();
      window.dispatchEvent(new Event(TEACHER_PROFILE_CHANGED));   // header cập nhật ảnh ngay
    } catch (e) { setNotice({ text: errorMessage(e), tone: "error" }); }
    finally { setSaving(false); }
  }
  async function changePassword() {
    try {
      const r = await api.send<{ message: string; token: string }>("POST", "profile/change-password", pw);
      replaceToken(r.token);
      setPw({ currentPassword: "", newPassword: "", confirmPassword: "" });
      setNotice({ text: r.message, tone: "ok" });
    } catch (e) { setNotice({ text: errorMessage(e), tone: "error" }); }
  }
  // Thu hồi phiên ở máy chủ rồi đăng xuất — có hỏi xác nhận như mọi nút Đăng xuất khác
  const { requestLogout, logoutDialog } = useLogoutConfirm({
    labels: { message: "Mọi phiên đăng nhập của bạn sẽ bị thu hồi và bạn cần đăng nhập lại. Tiếp tục?" },
    beforeLogout: () => api.send("POST", "profile/logout"),
  });

  return (
    <div className="t-page">
      {logoutDialog}
      <Notice message={notice.text} tone={notice.tone} onClose={() => setNotice({ text: "", tone: "ok" })} />
      <QueryState loading={loading} error={error} onRetry={reload}>
        {p && (
          <div className="t-grid--2">
            <Card>
              <div className="t-row" style={{ alignItems: "flex-start" }}>
                <div className="t-avatar">
                  {pending ? <img src={pending.url} alt="Ảnh mới (chưa lưu)" />
                    : p.avatarUrl ? <img src={assetUrl(p.avatarUrl) ?? p.avatarUrl} alt="Ảnh đại diện" /> : p.fullName.charAt(0)}
                </div>
                <div style={{ flex: 1 }}>
                  <h2 style={{ margin: 0 }}>{p.fullName}</h2>
                  <p className="t-muted" style={{ margin: "4px 0 12px" }}>{p.specialty ?? "Giáo viên"}</p>
                  {pending ? (
                    <div className="t-row" style={{ gap: 8 }}>
                      <Button disabled={saving} onClick={saveAvatar}>{saving ? "Đang lưu..." : "Lưu ảnh"}</Button>
                      <Button variant="ghost" disabled={saving} onClick={() => setPending(null)}>Hủy</Button>
                      <span className="t-muted t-small" style={{ width: "100%" }}>Đang xem trước ảnh mới — bấm "Lưu ảnh" để áp dụng.</span>
                    </div>
                  ) : (
                    <label className="t-btn-outline">
                      {p.avatarUrl ? "Đổi ảnh đại diện" : "Tải ảnh đại diện"}
                      <input type="file" accept="image/jpeg,image/png,image/webp" hidden
                        onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) pickAvatar(f); }} />
                    </label>
                  )}
                  {!pending && <div className="t-muted t-small" style={{ marginTop: 6 }}>JPG, PNG, WebP · tối đa 5 MB</div>}
                </div>
              </div>
              <dl className="t-kv" style={{ marginTop: 16 }}>
                <dt>Email</dt><dd>{p.email}</dd>
                <dt>Số điện thoại</dt><dd>{p.phone ?? "—"}</dd>
                <dt>Ngày vào làm</dt><dd>{fmtDate(p.hireDate)}</dd>
                <dt>Số lớp đã phụ trách</dt><dd>{p.classCount}</dd>
              </dl>
              <p className="t-muted t-small" style={{ marginTop: 14 }}>Email, số điện thoại, ngày vào làm do Admin cập nhật. Bằng cấp bạn tự khai ở mục "Hồ sơ trên website".</p>
            </Card>

            <Card>
              <h3 className="t-card-title">Đổi mật khẩu</h3>
              <div className="t-form">
                <label className="t-label">Mật khẩu hiện tại
                  <input className="t-input" type="password" autoComplete="current-password" value={pw.currentPassword} onChange={e => setPw({ ...pw, currentPassword: e.target.value })} />
                </label>
                <label className="t-label"><span>Mật khẩu mới <span className="t-label__hint">(ít nhất 8 ký tự)</span></span>
                  <input className="t-input" type="password" autoComplete="new-password" value={pw.newPassword} onChange={e => setPw({ ...pw, newPassword: e.target.value })} />
                </label>
                <label className="t-label">Nhập lại mật khẩu mới
                  <input className="t-input" type="password" autoComplete="new-password" value={pw.confirmPassword} onChange={e => setPw({ ...pw, confirmPassword: e.target.value })} />
                </label>
                {pw.confirmPassword && pw.newPassword !== pw.confirmPassword && <span className="t-danger-text t-small">Mật khẩu nhập lại chưa khớp.</span>}
                <div className="t-actions">
                  <Button variant="ghost" onClick={requestLogout}>Đăng xuất (thu hồi phiên)</Button>
                  <Button disabled={!pw.currentPassword || pw.newPassword.length < 8 || pw.newPassword !== pw.confirmPassword} onClick={changePassword}>Đổi mật khẩu</Button>
                </div>
              </div>
            </Card>

            <PublicProfileCard />
            <MyReviewsCard />
          </div>
        )}
      </QueryState>
    </div>
  );
}
