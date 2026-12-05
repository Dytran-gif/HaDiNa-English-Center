import { useSyncExternalStore } from "react";
import { request } from "./apiClient";
import type { CenterResponse } from "../types/adminApi";

type State = { center: CenterResponse | null; loading: boolean; error: string };
const initial: State = { center: null, loading: true, error: "" };
let state = initial;
let pending: Promise<void> | undefined;
let revision = 0;
let loadedAt = 0;                 // lúc tải thành công gần nhất: còn tươi thì không gọi lại API
const STALE_MS = 60_000;
const listeners = new Set<() => void>();
const getSnapshot = () => state;
const notify = () => listeners.forEach(listener => listener());

export function reloadCenterSettings() {
  if (pending) return pending;
  const version = ++revision;
  state = { ...state, loading: true, error: "" }; notify();
  pending = request<CenterResponse>("/api/public/center", null, { cache: "no-store" })
    .then(center => { if (revision === version) { loadedAt = Date.now(); state = { center, loading: false, error: "" }; notify(); } })
    .catch(reason => { if (revision === version) { loadedAt = 0; state = { ...state, loading: false, error: reason instanceof Error ? reason.message : "Không tải được thông tin trung tâm." }; notify(); } })
    .finally(() => { pending = undefined; });
  return pending;
}

export function publishCenterSettings(center: CenterResponse) {
  revision++;
  loadedAt = Date.now();
  state = { center, loading: false, error: "" }; notify();
  try { localStorage.setItem("ecw_center_revision", `${Date.now()}-${Math.random()}`); } catch { /* Same-tab updates still work. */ }
}
// Chuyển trang / quay lại tab: chỉ tải lại khi dữ liệu đã cũ. Admin lưu cài đặt thì publishCenterSettings cập nhật ngay.
const refresh = () => { if (!loadedAt || Date.now() - loadedAt >= STALE_MS) void reloadCenterSettings(); };
const forceRefresh = () => { void reloadCenterSettings(); };
// Quay lại tab (ẩn -> hiện), không dùng "focus": bấm DevTools / cửa sổ khác rồi quay lại không gọi API
const refreshWhenVisible = () => { if (document.visibilityState === "visible") refresh(); };
const onStorage = (event: StorageEvent) => { if (event.key === "ecw_center_revision") forceRefresh(); };
function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    document.addEventListener("visibilitychange", refreshWhenVisible);
    window.addEventListener("storage", onStorage);
    refresh();
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size) { document.removeEventListener("visibilitychange", refreshWhenVisible); window.removeEventListener("storage", onStorage); }
  };
}
export default function useCenterSettings() {
  return { ...useSyncExternalStore(subscribe, getSnapshot, () => initial), reload: reloadCenterSettings };
}
