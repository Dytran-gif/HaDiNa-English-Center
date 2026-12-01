import { useState } from "react";
import { useAuth } from "../../context/AuthContext";
import Dialog from "../../pages/admin/Components/Ui/Dialog";
import Button from "../../pages/admin/Components/Ui/Button";
import "./LogoutConfirm.css";

/**
 * Đăng xuất thống nhất cho Admin / Giáo viên / Học viên:
 * 1) luôn hỏi xác nhận trước, 2) xóa phiên, 3) về trang chủ công khai.
 * Dùng window.location.replace để guard của route (ProtectedRoute) không chen ngang
 * điều hướng SPA và đẩy người dùng sang /dang-nhap.
 * Lưu ý: hộp thoại dùng style Admin nên phải render bên trong .admin-layout (Admin / PortalLayout).
 */
export interface LogoutConfirmLabels {
  title: string;
  message: string;
  cancel: string;
  confirm: string;
}

export const defaultLogoutLabels: LogoutConfirmLabels = {
  title: "Đăng xuất tài khoản?",
  message: "Bạn có chắc muốn đăng xuất? Bạn sẽ cần đăng nhập lại để tiếp tục.",
  cancel: "Ở lại",
  confirm: "Đăng xuất",
};

export const LOGOUT_REDIRECT = "/";

export default function useLogoutConfirm(options: {
  labels?: Partial<LogoutConfirmLabels>;
  /** việc cần làm trước khi xóa phiên (vd gọi API thu hồi phiên); lỗi vẫn đăng xuất ở máy này */
  beforeLogout?: () => Promise<unknown>;
} = {}) {
  const { logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const labels = { ...defaultLogoutLabels, ...options.labels };

  async function confirm() {
    if (busy) return;
    setBusy(true);
    try { await options.beforeLogout?.(); } catch { /* token hết hạn / mất mạng: vẫn đăng xuất ở máy này */ }
    logout();
    window.location.replace(LOGOUT_REDIRECT);
  }

  const logoutDialog = (
    <Dialog
      open={open}
      title={labels.title}
      busy={busy}
      onClose={() => setOpen(false)}
      footer={<>
        <Button autoFocus disabled={busy} onClick={() => setOpen(false)}>{labels.cancel}</Button>
        <Button variant="danger" icon="logout" loading={busy} onClick={confirm}>{labels.confirm}</Button>
      </>}
    >
      <p className="logout-confirm-text">{labels.message}</p>
    </Dialog>
  );

  return { requestLogout: () => setOpen(true), logoutDialog };
}
