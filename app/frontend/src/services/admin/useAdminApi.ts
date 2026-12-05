import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { ApiError, request } from "../apiClient";
import { notifyCoursesChanged } from "../usePublicCourses";
import { notifyNotificationsChanged } from "../notificationEvents";

// ---------- GET dùng chung khi đang chạy ----------
// Các GET GIỐNG HỆT NHAU (cùng tài khoản + đường dẫn) đang chạy thì dùng chung MỘT request:
// - StrictMode (dev) gắn effect 2 lần -> vẫn chỉ 1 request thật (trước đây 1 request bị "canceled");
// - nhiều component cùng cần một dữ liệu cùng lúc không gọi trùng.
// Chỉ gộp request ĐANG CHẠY, không cache kết quả. Sau mỗi lệnh ghi (send/upload) GET mới luôn gọi lại máy chủ,
// không ghép vào request đã bắt đầu trước khi ghi xong (tránh nhận dữ liệu cũ).
// Các nơi chờ chung nhận CÙNG một object kết quả: coi là chỉ đọc (muốn sắp xếp / sửa thì sao chép trước, vd [...items].sort()).
interface Flight { promise: Promise<unknown>; controller: AbortController; users: number; generation: number; abortTimer?: number }
const flights = new Map<string, Flight>();
let writeGeneration = 0;

function sharedGet<T>(token: string, path: string, signal?: AbortSignal): Promise<T> {
  const key = `${token}\n${path}`;
  let flight = flights.get(key);
  if (!flight || flight.generation !== writeGeneration) {
    const controller = new AbortController();
    const created: Flight = { controller, users: 0, generation: writeGeneration, promise: Promise.resolve() };
    created.promise = request<T>(`/api/admin/${path}`, token, { signal: controller.signal })
      .finally(() => { if (flights.get(key) === created) flights.delete(key); });
    created.promise.catch(() => { /* lỗi được trả cho từng nơi gọi bên dưới */ });
    flights.set(key, created);
    flight = created;
  }
  const shared = flight;
  window.clearTimeout(shared.abortTimer);
  shared.users++;
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const leave = () => {
      if (settled) return false;
      settled = true;
      signal?.removeEventListener("abort", onAbort);
      shared.users--;
      return true;
    };
    function onAbort() {
      if (!leave()) return;
      // Không còn ai chờ thì hủy request thật, nhưng chờ một nhịp: effect gắn lại ngay (StrictMode) vẫn dùng tiếp được
      if (shared.users === 0) shared.abortTimer = window.setTimeout(() => {
        if (shared.users > 0) return;
        if (flights.get(key) === shared) flights.delete(key);
        shared.controller.abort();
      }, 0);
      reject(new DOMException("Aborted", "AbortError"));
    }
    if (signal?.aborted) { onAbort(); return; }
    signal?.addEventListener("abort", onAbort);
    shared.promise.then(
      value => { if (leave()) resolve(value as T); },
      error => { if (leave()) reject(error); });
  });
}

export function useAdminApi() {
  const { token, logout } = useAuth();
  return useMemo(() => ({
    async get<T>(path: string, signal?: AbortSignal) {
      if (!token) throw new ApiError(401, "Đăng nhập bằng tài khoản thật để tải và lưu dữ liệu.");
      try { return await sharedGet<T>(token, path, signal); }
      catch (error) { if (error instanceof ApiError && error.status === 401) logout(); throw error; }
    },
    async send<T = void>(method: string, path: string, body?: unknown) {
      if (!token) throw new ApiError(401, "Đăng nhập bằng tài khoản thật để lưu dữ liệu.");
      try {
        const result = await request<T>(`/api/admin/${path}`, token, { method, body: body === undefined ? undefined : JSON.stringify(body) });
        writeGeneration++;
        if (/^(courses|classes|teachers|students)(\/|$)/.test(path)) notifyCoursesChanged();
        // Thao tác làm đổi số trên chuông (yêu cầu tư vấn, phiếu thu, đánh giá GV): chuông hỏi lại một lần
        if (/^(consultations|payments|reviews)(\/|$)/.test(path)) notifyNotificationsChanged();
        return result;
      }
      catch (error) { writeGeneration++; if (error instanceof ApiError && error.status === 401) logout(); throw error; }
    },
    async upload<T>(path: string, body: FormData) {
      if (!token) throw new ApiError(401, "Vui lòng đăng nhập để tải ảnh lên.");
      try { return await request<T>(`/api/admin/${path}`, token, { method: "POST", body }); }
      catch (error) { if (error instanceof ApiError && error.status === 401) logout(); throw error; }
      finally { writeGeneration++; }
    },
  }), [token, logout]);
}

// Dữ liệu cũ hơn mức này thì khi quay lại tab (ẩn -> hiện) mới tải lại
const STALE_MS = 60_000;
// Danh sách có thể đổi do nơi khác (tab khác, trang public gửi tư vấn, Admin sửa khóa/lớp...): nghe sự kiện để tải lại
const LIVE_PATH = /^(classes|courses|students|teachers|dashboard|consultations)([/?]|$)/;

/**
 * enabled = false: chưa tải gì (vd danh sách để chọn trong dropdown chỉ cần khi người dùng thật sự mở nó).
 * loading: CHƯA có dữ liệu cho path hiện tại (lần tải đầu / đổi trang, tìm kiếm) -> hiện khung "đang tải".
 * refreshing: đang tải lại ngầm; dữ liệu cũ vẫn hiện, không nháy về khung "đang tải".
 */
export function useAdminQuery<T>(path: string, allPages = false, enabled = true) {
  const api = useAdminApi();
  const key = `${allPages ? "all" : "one"}:${path}`;
  const [result, setResult] = useState<{ key: string; data: T } | null>(null);
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [revision, setRevision] = useState(0);
  const loadedAt = useRef(0);
  const failed = useRef(false);
  useEffect(() => {
    if (!enabled || !LIVE_PATH.test(path)) return;
    const consultation = /^consultations([/?]|$)/.test(path);
    const eventName = consultation ? "consultations-changed" : "courses-changed";
    const storageKey = consultation ? "ecw_consultations_revision" : "ecw_courses_revision";
    const refresh = () => setRevision(value => value + 1);
    const storage = (event: StorageEvent) => { if (event.key === storageKey) refresh(); };
    // Quay lại tab sau khi ẩn: tải lại nếu dữ liệu đã cũ hoặc lần tải trước bị lỗi (vd mất mạng rồi có lại).
    // KHÔNG nghe "focus": bấm sang DevTools / cửa sổ khác rồi quay lại không gọi API.
    const visible = () => {
      if (document.visibilityState !== "visible") return;
      if (failed.current || (loadedAt.current > 0 && Date.now() - loadedAt.current >= STALE_MS)) refresh();
    };
    window.addEventListener(eventName, refresh);
    window.addEventListener("storage", storage);
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.removeEventListener(eventName, refresh);
      window.removeEventListener("storage", storage);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [path, enabled]);
  useEffect(() => {
    if (!enabled) { setRefreshing(false); return; }
    const controller = new AbortController();
    setFailure(null); setRefreshing(true);
    async function load() {
      const first = await api.get<T>(path, controller.signal);
      if (!allPages) return first;
      const paged = first as T & { items: unknown[]; totalPages: number };
      if (!Array.isArray(paged.items)) return first;
      const items = [...paged.items];
      const [resource, search] = path.split("?");
      for (let page = 2; page <= paged.totalPages; page++) {
        const query = new URLSearchParams(search);
        query.set("page", String(page));
        const next = await api.get<{ items: unknown[] }>(`${resource}?${query}`, controller.signal);
        items.push(...next.items);
      }
      return { ...paged, items } as T;
    }
    load().then(value => {
      if (controller.signal.aborted) return;
      loadedAt.current = Date.now(); failed.current = false;
      setResult({ key, data: value });
    }).catch(reason => {
      if (controller.signal.aborted) return;
      failed.current = true;
      setFailure({ key, message: reason instanceof Error ? reason.message : "Không tải được dữ liệu." });
    }).finally(() => { if (!controller.signal.aborted) setRefreshing(false); });
    return () => controller.abort();
  }, [api, key, path, revision, allPages, enabled]);
  // Tải lại cùng path: giữ dữ liệu cũ tới khi có dữ liệu mới. Đổi path: dữ liệu của path cũ không hiện nữa.
  const has = enabled && result !== null && result.key === key;
  const error = enabled && failure?.key === key ? failure.message : "";
  return {
    data: has ? result.data : undefined,
    error,
    loading: enabled && !has && !error,
    refreshing: enabled && refreshing,
    reload: () => setRevision(v => v + 1),
  };
}
