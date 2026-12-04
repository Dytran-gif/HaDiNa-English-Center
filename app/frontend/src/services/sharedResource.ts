import { useEffect, useSyncExternalStore } from "react";
import { request } from "./apiClient";

// Kho dữ liệu dùng chung cho các danh sách công khai (khóa học, giáo viên, bài viết...):
// - MỘT request cho cả trang, mọi component dùng chung (trước đây mỗi component tự gọi lại);
// - dữ liệu còn "tươi" (STALE_MS) thì chuyển trang / mở lại component KHÔNG gọi lại API;
// - Admin sửa dữ liệu (sự kiện / storage event) thì tải lại ngay;
// - quay lại tab chỉ tải lại khi dữ liệu đã cũ.
export const STALE_MS = 60_000;

interface Options<TRaw, T> {
  path: string;
  initial: T;
  map?: (raw: TRaw) => T;
  errorMessage: string;
  /** sự kiện window / key localStorage do Admin gọi để báo dữ liệu đã đổi */
  changeEvent?: string;
  storageKey?: string;
  staleMs?: number;
}

export interface SharedState<T> { data: T; loading: boolean; error: string }

export function createSharedResource<TRaw, T = TRaw>(options: Options<TRaw, T>) {
  const { path, initial, errorMessage, changeEvent, storageKey, staleMs = STALE_MS } = options;
  const map = options.map ?? ((raw: TRaw) => raw as unknown as T);
  let state: SharedState<T> = { data: initial, loading: true, error: "" };
  let loadedAt = 0;
  let pending: Promise<void> | null = null;
  let reloadAgain = false;
  let mounts = 0;
  const listeners = new Set<() => void>();
  const publish = (next: SharedState<T>) => { state = next; listeners.forEach(listener => listener()); };

  function load(force: boolean): Promise<void> {
    if (pending) { if (force) reloadAgain = true; return pending; }
    const fresh = loadedAt > 0 && Date.now() - loadedAt < staleMs && !state.error;
    if (!force && fresh) return Promise.resolve();
    // Đã có dữ liệu thì tải ngầm, không bật lại "đang tải" (tránh nháy giao diện)
    publish({ ...state, loading: loadedAt === 0, error: "" });
    pending = request<TRaw>(path, null, { cache: "no-store" })
      .then(raw => { loadedAt = Date.now(); publish({ data: map(raw), loading: false, error: "" }); })
      .catch(reason => { loadedAt = 0; publish({ data: initial, loading: false, error: reason instanceof Error ? reason.message : errorMessage }); })
      .finally(() => { pending = null; if (reloadAgain) { reloadAgain = false; void load(true); } });
    return pending;
  }

  const forceReload = () => { void load(true); };
  const reloadIfStale = () => { void load(false); };
  const onStorage = (event: StorageEvent) => { if (storageKey && event.key === storageKey) forceReload(); };
  const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

  /** Báo cho mọi nơi đang dùng: dữ liệu đã đổi, tải lại ngay (cả tab khác) */
  function invalidate() {
    if (changeEvent) window.dispatchEvent(new Event(changeEvent));
    if (storageKey) { try { localStorage.setItem(storageKey, `${Date.now()}-${Math.random()}`); } catch { /* cùng tab vẫn nhận sự kiện */ } }
  }

  /**
   * enabled = false: chỉ ĐỌC dữ liệu nếu nơi khác đã tải, KHÔNG gọi API
   * (vd menu thả xuống của Header chỉ cần danh sách khi người dùng rê vào menu).
   */
  function useResource(enabled = true) {
    const snapshot = useSyncExternalStore(subscribe, () => state, () => ({ data: initial, loading: true, error: "" }));
    useEffect(() => {
      if (!enabled) return;
      if (mounts++ === 0) {
        window.addEventListener("focus", reloadIfStale);
        if (changeEvent) window.addEventListener(changeEvent, forceReload);
        window.addEventListener("storage", onStorage);
      }
      reloadIfStale();   // còn tươi thì không gọi API
      return () => {
        if (--mounts === 0) {
          window.removeEventListener("focus", reloadIfStale);
          if (changeEvent) window.removeEventListener(changeEvent, forceReload);
          window.removeEventListener("storage", onStorage);
        }
      };
    }, [enabled]);
    return { ...snapshot, reload: forceReload };
  }

  /** Đọc dữ liệu đã có sẵn, không bao giờ gọi API (cho trang chi tiết dùng làm bản hiện tạm) */
  function usePeek(): T {
    return useSyncExternalStore(subscribe, () => state.data, () => initial);
  }

  return { useResource, usePeek, invalidate, reload: forceReload };
}
