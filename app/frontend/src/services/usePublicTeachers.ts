import { createSharedResource } from "./sharedResource";
import { assetUrl } from "./apiClient";
import type { Teacher } from "../types";

const mapTeachers = (rows: Teacher[]): Teacher[] => rows.map(t => ({ ...t, avatar: assetUrl(t.avatar) }));

// Danh sách giáo viên công khai: một request dùng chung (trước đây mỗi component gọi riêng nên 1 lần bấm = nhiều request).
const roster = createSharedResource<Teacher[], Teacher[]>({
  path: "/api/public/teachers", initial: [], map: mapTeachers, errorMessage: "Không tải được giáo viên.",
  changeEvent: "teachers-changed", storageKey: "ecw_teachers_revision",
});

export const notifyTeachersChanged = roster.invalidate;
export { mapTeachers };

export default function usePublicTeachers(enabled = true) {
  const { data, loading, error, reload } = roster.useResource(enabled);
  return { teachers: data, loading, error, reload };
}

export const usePeekTeachers = roster.usePeek;
