import { useEffect, useRef, useState } from "react";
import { request } from "./apiClient";
import usePublicItem from "./usePublicItem";
import { mapTeachers, usePeekTeachers } from "./usePublicTeachers";
import type { Teacher } from "../types";

// Trang chi tiết giáo viên: chỉ tải ĐÚNG giáo viên này (GET /api/public/teachers/{slug}),
// hiện ngay bản đã có trong danh sách chung (nếu có) trong lúc tải bản mới nhất.
export default function usePublicTeacher(slug: string) {
  const cached = usePeekTeachers().find(t => t.slug === slug) ?? null;   // chỉ đọc bản có sẵn, không tải cả danh sách
  const { item, loading, error, notFound, reload } = usePublicItem<Teacher>(`/api/public/teachers/${encodeURIComponent(slug)}`, cached, "Không tải được giáo viên.");
  return { teacher: item ? mapTeachers([item])[0] : null, loading, error, notFound, reload };
}

/**
 * Giáo viên theo danh sách slug (vd giáo viên của các lớp đang mở trong một khóa): chỉ tải những người
 * CHƯA có sẵn trong danh sách chung, mỗi người một request nhỏ — không tải cả danh sách giáo viên.
 */
export function usePublicTeachersBySlugs(slugs: string[]): Teacher[] {
  const peeked = usePeekTeachers();
  const peekedRef = useRef(peeked);
  peekedRef.current = peeked;
  const key = [...new Set(slugs.filter(Boolean))].sort().join(",");
  const [fetched, setFetched] = useState<Teacher[]>([]);
  useEffect(() => {
    const missing = (key ? key.split(",") : []).filter(slug => !peekedRef.current.some(t => t.slug === slug));
    if (missing.length === 0) { setFetched([]); return; }
    const controller = new AbortController();
    Promise.all(missing.map(slug => request<Teacher>(`/api/public/teachers/${encodeURIComponent(slug)}`, null, { signal: controller.signal, cache: "no-store" }).catch(() => null)))
      .then(list => { if (!controller.signal.aborted) setFetched(mapTeachers(list.filter((t): t is Teacher => t !== null))); });
    return () => controller.abort();
  }, [key]);
  const wanted = new Set(key ? key.split(",") : []);
  return [...peeked.filter(t => wanted.has(t.slug)), ...fetched.filter(t => wanted.has(t.slug) && !peeked.some(p => p.slug === t.slug))];
}
