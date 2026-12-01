import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { request } from "../../services/apiClient";

// Chấm đỏ thông báo cho 3 vai trò. Máy chủ trả số đếm; FE:
// - hỏi lại mỗi 30 giây và khi quay lại tab,
// - với mục "mới kể từ lần xem" (seenParam): lưu mốc đã xem = giờ MÁY CHỦ khi người dùng mở trang đó,
// - so với lần hỏi trước để bật pop-up đỏ khi số tăng.
export type NotificationRole = "admin" | "teacher" | "student";

interface Source { key: string; path: string; seenParam?: string }

const SOURCES: Record<NotificationRole, { endpoint: string; items: Source[] }> = {
  admin: {
    endpoint: "/api/admin/notifications",
    items: [
      { key: "course-registrations", path: "/admin/course-registrations" },
      { key: "payments", path: "/admin/payments" },
      { key: "reviews", path: "/admin/reviews" },
      { key: "consultations", path: "/admin/consultations", seenParam: "consultationsSince" },
    ],
  },
  teacher: {
    endpoint: "/api/teacher/notifications",
    items: [{ key: "assignments", path: "/teacher/assignments", seenParam: "submissionsSince" }],
  },
  student: {
    endpoint: "/api/student/notifications",
    items: [
      { key: "courses", path: "/student/courses", seenParam: "coursesSince" },
      { key: "tuition", path: "/student/tuition", seenParam: "tuitionSince" },
      { key: "feedback", path: "/student/feedback", seenParam: "feedbackSince" },
    ],
  },
};

export const POLL_MS = 30_000;
const TOAST_MS = 8_000;

export interface NotificationCount { key: string; path: string; count: number }
export interface NotificationToast { id: number; key: string; path: string; added: number }
interface Response { now: string; items: { key: string; count: number }[] }

const storageKey = (role: string, userId: number, key: string) => `notif.seen.${role}.${userId}.${key}`;
function readSeen(k: string) { try { return localStorage.getItem(k); } catch { return null; } }
function writeSeen(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* chỉ mất mốc đã xem */ } }

export default function useNotifications(role: NotificationRole) {
  const { user, token } = useAuth();
  const { pathname } = useLocation();
  const source = SOURCES[role];
  const [counts, setCounts] = useState<NotificationCount[]>(source.items.map(i => ({ key: i.key, path: i.path, count: 0 })));
  const [toasts, setToasts] = useState<NotificationToast[]>([]);
  const previous = useRef<Record<string, number> | null>(null);
  const toastId = useRef(0);

  const refresh = useCallback(async () => {
    if (!token || !user) return;
    const onPage = (s: Source) => pathname === s.path || pathname.startsWith(s.path + "/");
    const params = new URLSearchParams();
    for (const s of source.items) {
      const seen = s.seenParam ? readSeen(storageKey(role, user.user_id, s.key)) : null;
      if (s.seenParam && seen) params.set(s.seenParam, seen);
    }
    let data: Response;
    try {
      const qs = params.toString();
      data = await request<Response>(`${source.endpoint}${qs ? `?${qs}` : ""}`, token);
    } catch { return; } // mất mạng / 401: giữ số cũ, lần sau hỏi lại

    const next = source.items.map(s => {
      let count = data.items.find(i => i.key === s.key)?.count ?? 0;
      // Đang mở đúng trang: coi như đã xem tới giờ máy chủ hiện tại
      if (s.seenParam && onPage(s)) { writeSeen(storageKey(role, user.user_id, s.key), data.now); count = 0; }
      return { key: s.key, path: s.path, count };
    });

    // Số tăng so với lần trước (không tính lần tải đầu) -> pop-up đỏ; trang đang mở thì không báo
    const before = previous.current;
    if (before) {
      const fresh = next.filter(n => n.count > (before[n.key] ?? 0) && !onPage(source.items.find(s => s.key === n.key)!))
        .map(n => ({ id: ++toastId.current, key: n.key, path: n.path, added: n.count - (before[n.key] ?? 0) }));
      if (fresh.length) setToasts(t => [...t, ...fresh].slice(-4));
    }
    previous.current = Object.fromEntries(next.map(n => [n.key, n.count]));
    setCounts(next);
  }, [token, user, pathname, role, source]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => { if (!document.hidden) void refresh(); }, POLL_MS);
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", onFocus); };
  }, [refresh]);

  // Pop-up tự tắt sau vài giây
  useEffect(() => {
    if (toasts.length === 0) return;
    const timer = window.setTimeout(() => setToasts(t => t.slice(1)), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [toasts]);

  const dismiss = useCallback((id: number) => setToasts(t => t.filter(x => x.id !== id)), []);
  const total = counts.reduce((s, c) => s + c.count, 0);
  const countFor = useCallback((path: string) => counts.find(c => c.path === path)?.count ?? 0, [counts]);
  return { counts, total, countFor, toasts, dismiss };
}

// Chữ hiển thị do layout từng vai trò truyền vào (Học viên có song ngữ VI/EN)
export interface NotificationTexts {
  labels: Record<string, string>;      // key -> tên mục, vd "Đăng ký khóa học"
  bell: string;                        // "Thông báo"
  empty: string;                       // "Không có yêu cầu mới"
  newCount: (n: number) => string;     // "3 mới"
  toast: (label: string, n: number) => string; // "Có 1 yêu cầu mới: Đăng ký khóa học"
  open: string;                        // "Xem"
  close: string;                       // "Đóng"
}

export const viNotificationTexts = (labels: Record<string, string>): NotificationTexts => ({
  labels,
  bell: "Thông báo",
  empty: "Không có yêu cầu mới",
  newCount: n => `${n} mới`,
  toast: (label, n) => `Có ${n} yêu cầu mới: ${label}`,
  open: "Xem",
  close: "Đóng thông báo",
});
