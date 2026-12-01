import { useEffect, useSyncExternalStore } from "react";
import { request } from "./apiClient";
import type { BlogPost } from "../types";

// Blog công khai đọc từ API (GET /api/public/posts) — trước đây là dữ liệu minh họa lưu trên trình duyệt,
// nên vẫn hiện bài khi backend tắt. Một lần tải dùng chung cho Header, trang chủ và trang Blog.
interface PublicPostDto {
  id: number; slug: string; title: string; category: string | null;
  thumbnailUrl: string | null; publishedAt: string; content: string[];
}
type State = { posts: BlogPost[]; loading: boolean; error: string };

const DEFAULT_CATEGORY = "Tin tức";
const toPost = (p: PublicPostDto): BlogPost => ({
  post_id: p.id, slug: p.slug, title: p.title, category: p.category || DEFAULT_CATEGORY,
  published_at: p.publishedAt, content: p.content, thumbnailUrl: p.thumbnailUrl,
  excerpt: (p.content[0] ?? "").length > 180 ? `${p.content[0].slice(0, 177)}…` : p.content[0] ?? "",
});

let snapshot: State = { posts: [], loading: true, error: "" };
let pending: Promise<void> | null = null;
const listeners = new Set<() => void>();
const publish = (value: State) => { snapshot = value; listeners.forEach(listener => listener()); };

function reload() {
  if (pending) return pending;
  publish({ ...snapshot, loading: true, error: "" });
  pending = request<PublicPostDto[]>("/api/public/posts", null, { cache: "no-store" })
    .then(rows => publish({ posts: rows.map(toPost), loading: false, error: "" }))
    .catch(reason => publish({ posts: [], loading: false, error: reason instanceof Error ? reason.message : "Không tải được bài viết." }))
    .finally(() => { pending = null; });
  return pending;
}

/** Gọi sau khi Admin thêm / sửa / xóa bài để trang công khai tải lại (cả tab khác). */
export function notifyPostsChanged() {
  window.dispatchEvent(new Event("posts-changed"));
  try { localStorage.setItem("ecw_posts_revision", `${Date.now()}`); } catch { /* cùng tab vẫn nhận sự kiện */ }
}

const refresh = () => { void reload(); };
const onStorage = (event: StorageEvent) => { if (event.key === "ecw_posts_revision") refresh(); };
function subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
let mounts = 0;

export default function usePublicPosts() {
  const state = useSyncExternalStore(subscribe, () => snapshot);
  useEffect(() => {
    if (mounts++ === 0) {
      window.addEventListener("focus", refresh);
      window.addEventListener("posts-changed", refresh);
      window.addEventListener("storage", onStorage);
      void reload();
    }
    return () => {
      if (--mounts === 0) {
        window.removeEventListener("focus", refresh);
        window.removeEventListener("posts-changed", refresh);
        window.removeEventListener("storage", onStorage);
      }
    };
  }, []);
  return state;
}
