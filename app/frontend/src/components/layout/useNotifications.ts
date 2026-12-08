import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { request } from "../../services/apiClient";
import { NOTIFICATIONS_CHANGED } from "../../services/notificationEvents";

// Chấm đỏ thông báo cho 3 vai trò. Máy chủ trả số đếm; FE:
// - hỏi khi mở layout, rồi mỗi 60 giây khi tab đang hiện; quay lại tab (ẩn -> hiện) thì hỏi nếu lần trước đã ≥ 30 giây.
//   KHÔNG hỏi lại khi cửa sổ chỉ lấy lại focus (bấm DevTools rồi quay lại) và KHÔNG hỏi khi chuyển trang;
// - người dùng vừa thao tác làm đổi số (sự kiện NOTIFICATIONS_CHANGED, vd Admin xóa yêu cầu tư vấn / xác nhận phiếu thu)
//   hoặc có yêu cầu tư vấn mới từ tab khác (storage) -> hỏi lại đúng một lần;
// - mỗi lúc chỉ một request; lượt hỏi định kỳ bỏ qua nếu đang có request,
// - với mục "mới kể từ lần xem" (seenParam): lưu mốc đã xem = giờ MÁY CHỦ khi người dùng mở trang đó,
// - so với lần hỏi trước để bật pop-up đỏ khi số tăng.
export type NotificationRole = "admin" | "teacher" | "student";

interface Source { key: string; path: string; seenParam?: string }

// changeEvents / storageKeys: sự kiện cùng tab / key localStorage (tab khác) báo số đếm có thể đã đổi -> hỏi lại 1 lần
// readOnOpen: mở trang của mục thì coi cả mục đã đọc (Admin: mục "đang chờ xử lý").
//   Giáo viên / Học viên KHÔNG dùng: chấm đỏ = số thông báo chưa đọc, bấm thông báo nào chỉ thông báo đó mờ (giống Moodle).
const SOURCES: Record<NotificationRole, { endpoint: string; items: Source[]; changeEvents?: string[]; storageKeys?: string[]; readOnOpen?: boolean }> = {
  admin: {
    endpoint: "/api/admin/notifications",
    // Trang public gửi yêu cầu tư vấn (services/consultations.ts)
    changeEvents: ["consultations-changed"],
    storageKeys: ["ecw_consultations_revision"],
    readOnOpen: true,
    items: [
      { key: "payments", path: "/admin/payments" },
      { key: "reviews", path: "/admin/reviews" },
      { key: "consultations", path: "/admin/consultations", seenParam: "consultationsSince" },
      // Học phí đã về qua mã QR (mô phỏng cổng thanh toán): mới kể từ lần mở trang Học phí
      { key: "qr-payments", path: "/admin/payments", seenParam: "qrPaymentsSince" },
    ],
  },
  teacher: {
    endpoint: "/api/teacher/notifications",
    items: [
      { key: "assignments", path: "/teacher/assignments" },     // học viên nộp bài
      { key: "enrollments", path: "/teacher/classes" },         // học viên mới vào lớp
      { key: "classes", path: "/teacher/classes" },             // được phân công lớp mới
      { key: "reviews", path: "/teacher/feedback" },            // học viên đánh giá mình
    ],
  },
  student: {
    endpoint: "/api/student/notifications",
    items: [
      { key: "courses", path: "/student/courses" },
      { key: "tuition", path: "/student/tuition" },
      { key: "feedback", path: "/student/feedback" },
      { key: "assignments", path: "/student/courses" },   // GV giao bài tập mới
    ],
  },
};

export const POLL_MS = 60_000;
// Quay lại tab / lượt hỏi định kỳ: bỏ qua nếu lần hỏi trước chưa được chừng này
const MIN_GAP_MS = 30_000;
// Nhiều sự kiện "đã đổi" liền nhau (vd ghi danh: POST + tải lại danh sách) chỉ gây một lượt hỏi
const CHANGE_DEBOUNCE_MS = 300;
const TOAST_MS = 8_000;

export interface NotificationCount { key: string; path: string; count: number }
// detail: nội dung cụ thể khi chỉ có 1 thông báo mới (vd "HV0012 … đã thanh toán … cho lớp …")
export interface NotificationToast { id: number; key: string; path: string; added: number; detail?: string | null }

// Một thông báo trong lịch sử (bảng Notifications ở DB - đồng bộ mọi máy)
export interface NotificationEvent {
  id: string;          // Id dòng trong DB
  key: string;         // Type: courses | tuition | feedback | assignments | ...
  path: string;        // trang đích khi bấm vào
  detail?: string | null;
  at: string;          // ISO
  read: boolean;
}

// link: đường dẫn riêng của thông báo (vd biên lai QR); không có thì mở trang của mục
interface HistoryItem { id: number; type: string; detail?: string | null; at: string; read: boolean; link?: string | null }
interface Response { now: string; items: { key: string; count: number }[]; history?: HistoryItem[] }

const storageKey = (role: string, userId: number, key: string) => `notif.seen.${role}.${userId}.${key}`;
function readSeen(k: string) { try { return localStorage.getItem(k); } catch { return null; } }
function writeSeen(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* chỉ mất mốc đã xem */ } }

export default function useNotifications(role: NotificationRole) {
  const { user, token } = useAuth();
  const { pathname } = useLocation();
  const source = SOURCES[role];
  const [counts, setCounts] = useState<NotificationCount[]>(source.items.map(i => ({ key: i.key, path: i.path, count: 0 })));
  const [events, setEvents] = useState<NotificationEvent[]>([]);
  const [toasts, setToasts] = useState<NotificationToast[]>([]);
  const previous = useRef<Record<string, number> | null>(null);
  const toastId = useRef(0);
  // Chuyển trang KHÔNG gọi lại API thông báo: refresh đọc đường dẫn qua ref nên không bị tạo lại mỗi lần đổi trang
  const pathRef = useRef(pathname);
  pathRef.current = pathname;
  const lastNow = useRef<string | null>(null);   // giờ máy chủ lần hỏi gần nhất, dùng làm mốc "đã xem" khi mở trang
  const eventsRef = useRef<NotificationEvent[]>([]);
  eventsRef.current = events;
  const userId = user?.user_id;
  const inFlight = useRef(false);   // đang có request: lượt hỏi khác bỏ qua (StrictMode gắn effect 2 lần cũng chỉ 1 request)
  const again = useRef(false);      // có thay đổi trong lúc đang hỏi -> hỏi thêm đúng 1 lần sau khi xong
  const lastFetch = useRef(0);
  // Tài khoản hiện tại (đọc qua ref): đổi tài khoản khi đang có request thì kết quả cũ bị bỏ và hỏi lại cho tài khoản mới
  const session = useRef({ token, userId });
  session.current = { token, userId };
  const flightUser = useRef<number | undefined>(undefined);   // tài khoản của request đang chạy
  const countsUser = useRef<number | undefined>(undefined);   // tài khoản của số đếm "lần trước" (so để bật pop-up)

  // Một lượt hỏi số đếm + lịch sử (chỉ đọc ref / state setter nên không đổi theo mỗi lần render)
  const load = useCallback(async (token: string, userId: number) => {
    const pathname = pathRef.current;
    const onPage = (s: Source) => pathname === s.path || pathname.startsWith(s.path + "/");
    const params = new URLSearchParams();
    for (const s of source.items) {
      const seen = s.seenParam ? readSeen(storageKey(role, userId, s.key)) : null;
      if (s.seenParam && seen) params.set(s.seenParam, seen);
    }
    let data: Response;
    try {
      const qs = params.toString();
      data = await request<Response>(`${source.endpoint}${qs ? `?${qs}` : ""}`, token);
    } catch { return; } // mất mạng / 401: giữ số cũ, lần sau hỏi lại
    if (session.current.userId !== userId) return;   // đã đổi tài khoản trong lúc chờ: bỏ kết quả của tài khoản cũ
    if (countsUser.current !== userId) { previous.current = null; countsUser.current = userId; }

    lastNow.current = data.now;
    const next = source.items.map(s => {
      let count = data.items.find(i => i.key === s.key)?.count ?? 0;
      // Đang mở đúng trang: coi như đã xem tới giờ máy chủ hiện tại
      if (s.seenParam && onPage(s)) { writeSeen(storageKey(role, userId, s.key), data.now); count = 0; }
      return { key: s.key, path: s.path, count };
    });

    // Số tăng so với lần trước (không tính lần tải đầu) -> pop-up đỏ; trang đang mở thì không báo
    const before = previous.current;
    if (before) {
      const fresh = next.filter(n => n.count > (before[n.key] ?? 0) && !onPage(source.items.find(s => s.key === n.key)!))
        .map(n => {
          const added = n.count - (before[n.key] ?? 0);
          // Đúng 1 thông báo mới: hiện nội dung cụ thể (ai, lớp nào) và mở thẳng nơi liên quan
          const latest = added === 1 ? (data.history ?? []).find(h => h.type === n.key && !h.read) : undefined;
          return { id: ++toastId.current, key: n.key, path: latest?.link ?? n.path, added, detail: latest?.detail };
        });
      if (fresh.length) setToasts(t => [...t, ...fresh].slice(-4));
    }
    previous.current = Object.fromEntries(next.map(n => [n.key, n.count]));
    setCounts(next);

    // Lịch sử từ DB: đang mở đúng trang thì đánh dấu đã xem (làm mờ) ngay trên máy chủ
    const history = data.history ?? [];
    const readKeys = new Set(!source.readOnOpen ? [] :
      history.filter(h => !h.read && source.items.some(s => s.key === h.type && onPage(s))).map(h => h.type));
    if (readKeys.size > 0) {
      try {
        await request(`${source.endpoint}/read`, token, { method: "POST", body: JSON.stringify({ types: [...readKeys] }) });
      } catch { /* để lượt sau thử lại; chỉ ảnh hưởng trạng thái mờ */ }
    }
    setEvents(history.map(h => ({
      id: String(h.id),
      key: h.type,
      path: h.link ?? source.items.find(i => i.key === h.type)?.path ?? "/",
      detail: h.detail,
      at: h.at,
      read: h.read || readKeys.has(h.type),
    })));
  }, [role, source]);

  // force = true: do thao tác làm đổi số -> nếu đang có request thì hỏi thêm một lần sau đó (kết quả đang chờ có thể là số cũ).
  // Request đang chạy là của tài khoản khác (vừa đổi tài khoản) cũng hỏi lại một lần.
  const refresh = useCallback(async (force = false) => {
    if (!token || userId === undefined) return;
    if (inFlight.current) { if (force || flightUser.current !== userId) again.current = true; return; }
    inFlight.current = true;
    try {
      do {
        again.current = false;
        const current = session.current;
        if (!current.token || current.userId === undefined) break;
        flightUser.current = current.userId;
        lastFetch.current = Date.now();
        await load(current.token, current.userId);
      } while (again.current);
    } finally { inFlight.current = false; }
  }, [token, userId, load]);

  // Vừa chuyển sang một trang có chấm đỏ: xóa chấm + lưu mốc "đã xem" ngay tại máy, và đánh dấu đã đọc lịch sử
  // của mục đó (1 lệnh POST, chỉ khi thật sự còn thông báo chưa đọc). Không gọi lại API đếm thông báo.
  useEffect(() => {
    if (!token || userId === undefined || !source.readOnOpen) return;
    const opened = source.items.filter(s => pathname === s.path || pathname.startsWith(s.path + "/"));
    if (opened.length === 0) return;
    for (const s of opened) {
      if (s.seenParam && lastNow.current) writeSeen(storageKey(role, userId, s.key), lastNow.current);
      if (previous.current) previous.current[s.key] = 0;
    }
    setCounts(prev => prev.map(c => opened.some(s => s.key === c.key) ? { ...c, count: 0 } : c));
    const unread = [...new Set(eventsRef.current.filter(e => !e.read && opened.some(s => s.key === e.key)).map(e => e.key))];
    if (unread.length === 0) return;
    setEvents(prev => prev.map(e => unread.includes(e.key) ? { ...e, read: true } : e));
    request(`${source.endpoint}/read`, token, { method: "POST", body: JSON.stringify({ types: unread }) }).catch(() => { /* lượt hỏi sau đồng bộ lại */ });
  }, [pathname, token, userId, role, source]);

  // Bấm vào MỘT thông báo: chỉ thông báo đó được đánh dấu đã xem (DB) và hiển thị mờ; chấm đỏ giảm 1
  const markRead = useCallback(async (event: NotificationEvent) => {
    if (!token || event.read) return;
    setEvents(prev => prev.map(e => e.id === event.id ? { ...e, read: true } : e));
    if (!source.readOnOpen) {
      setCounts(prev => prev.map(c => c.key === event.key ? { ...c, count: Math.max(0, c.count - 1) } : c));
      if (previous.current) previous.current[event.key] = Math.max(0, (previous.current[event.key] ?? 0) - 1);
    }
    try {
      await request(`${source.endpoint}/read`, token, { method: "POST", body: JSON.stringify({ ids: [Number(event.id)] }) });
    } catch { /* lần hỏi sau sẽ đồng bộ lại từ DB */ }
  }, [token, source]);

  // "Đánh dấu tất cả đã đọc"
  const markAllRead = useCallback(async () => {
    if (!token) return;
    const keys = [...new Set(eventsRef.current.filter(e => !e.read).map(e => e.key))];
    if (keys.length === 0) return;
    setEvents(prev => prev.map(e => ({ ...e, read: true })));
    if (!source.readOnOpen) {
      setCounts(prev => prev.map(c => ({ ...c, count: 0 })));
      if (previous.current) for (const k of Object.keys(previous.current)) previous.current[k] = 0;
    }
    try {
      await request(`${source.endpoint}/read`, token, { method: "POST", body: JSON.stringify({ types: keys }) });
    } catch { /* lần hỏi sau sẽ đồng bộ lại từ DB */ }
  }, [token, source]);

  useEffect(() => {
    void refresh();
    const due = () => Date.now() - lastFetch.current >= MIN_GAP_MS;
    // Hỏi định kỳ: bỏ qua khi tab đang ẩn, đang có request (refresh tự bỏ qua) hoặc vừa hỏi chưa lâu
    const timer = window.setInterval(() => { if (!document.hidden && due()) void refresh(); }, POLL_MS);
    const onVisible = () => { if (document.visibilityState === "visible" && due()) void refresh(); };
    let changeTimer: number | undefined;
    const onChanged = () => {
      window.clearTimeout(changeTimer);
      changeTimer = window.setTimeout(() => void refresh(true), CHANGE_DEBOUNCE_MS);
    };
    const onStorage = (event: StorageEvent) => { if (event.key && source.storageKeys?.includes(event.key)) onChanged(); };
    const changeEvents = [NOTIFICATIONS_CHANGED, ...(source.changeEvents ?? [])];
    document.addEventListener("visibilitychange", onVisible);
    changeEvents.forEach(name => window.addEventListener(name, onChanged));
    window.addEventListener("storage", onStorage);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(changeTimer);
      document.removeEventListener("visibilitychange", onVisible);
      changeEvents.forEach(name => window.removeEventListener(name, onChanged));
      window.removeEventListener("storage", onStorage);
    };
  }, [refresh, source]);

  // Pop-up tự tắt sau vài giây
  useEffect(() => {
    if (toasts.length === 0) return;
    const timer = window.setTimeout(() => setToasts(t => t.slice(1)), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [toasts]);

  const dismiss = useCallback((id: number) => setToasts(t => t.filter(x => x.id !== id)), []);
  const total = counts.reduce((s, c) => s + c.count, 0);
  // Một trang có thể có nhiều loại thông báo (vd Học phí: chờ xác nhận + đã nhận qua QR) -> cộng lại
  const countFor = useCallback((path: string) => counts.filter(c => c.path === path).reduce((s, c) => s + c.count, 0), [counts]);
  return { counts, events, total, countFor, toasts, dismiss, markRead, markAllRead };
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
  /** Định dạng giờ nhận thông báo trong lịch sử (mặc định: dd/mm hh:mm) */
  time?: (iso: string) => string;
  /** nhãn phụ của lịch sử, vd "Lịch sử thông báo" */
  history?: string;
  /** "Đánh dấu tất cả đã đọc" */
  markAll?: string;
}

export const viNotificationTexts = (labels: Record<string, string>): NotificationTexts => ({
  labels,
  bell: "Thông báo",
  empty: "Chưa có thông báo nào",
  newCount: n => `${n} mới`,
  toast: (label, n) => `Có ${n} yêu cầu mới: ${label}`,
  open: "Xem",
  close: "Đóng thông báo",
  time: iso => {
    const d = new Date(iso);
    return isNaN(d.getTime()) ? "" : d.toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  },
  history: "Lịch sử thông báo",
  markAll: "Đánh dấu tất cả đã đọc",
});
