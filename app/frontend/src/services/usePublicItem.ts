import { useCallback, useEffect, useState } from "react";
import { ApiError, request } from "./apiClient";

// Tải ĐÚNG MỘT mục (vd /api/public/courses/{slug}) cho trang chi tiết, thay cho việc tải cả danh sách rồi .find().
// `cached` (nếu danh sách chung đã có sẵn mục đó) hiện ngay trong lúc tải bản mới nhất.
export default function usePublicItem<T>(path: string, cached: T | null = null, errorMessage = "Không tải được dữ liệu.") {
  const [state, setState] = useState<{ item: T | null; loading: boolean; error: string; notFound: boolean }>({ item: null, loading: true, error: "", notFound: false });
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setState({ item: null, loading: true, error: "", notFound: false });
    request<T>(path, null, { signal: controller.signal, cache: "no-store" })
      .then(item => { if (!controller.signal.aborted) setState({ item, loading: false, error: "", notFound: false }); })
      .catch(reason => {
        if (controller.signal.aborted) return;
        if (reason instanceof ApiError && reason.status === 404) setState({ item: null, loading: false, error: "", notFound: true });
        else setState({ item: null, loading: false, error: reason instanceof Error ? reason.message : errorMessage, notFound: false });
      });
    return () => controller.abort();
  }, [path, revision, errorMessage]);
  const reload = useCallback(() => setRevision(value => value + 1), []);
  const item = state.notFound ? null : state.item ?? cached;
  return { item, loading: state.loading && !item, error: item ? "" : state.error, notFound: state.notFound, reload };
}
