import { createSharedResource } from "./sharedResource";
import usePublicItem from "./usePublicItem";
import type { BlogPost } from "../types";

// Blog công khai đọc từ API (GET /api/public/posts). Một request dùng chung cho Header, trang chủ, trang Blog.
interface PublicPostDto {
  id: number; slug: string; title: string; category: string | null;
  thumbnailUrl: string | null; publishedAt: string; content: string[];
}

const DEFAULT_CATEGORY = "Tin tức";
const toPost = (p: PublicPostDto): BlogPost => ({
  post_id: p.id, slug: p.slug, title: p.title, category: p.category || DEFAULT_CATEGORY,
  published_at: p.publishedAt, content: p.content, thumbnailUrl: p.thumbnailUrl,
  excerpt: (p.content[0] ?? "").length > 180 ? `${p.content[0].slice(0, 177)}…` : p.content[0] ?? "",
});

const feed = createSharedResource<PublicPostDto[], BlogPost[]>({
  path: "/api/public/posts", initial: [], map: rows => rows.map(toPost), errorMessage: "Không tải được bài viết.",
  changeEvent: "posts-changed", storageKey: "ecw_posts_revision",
});

/** Gọi sau khi Admin thêm / sửa / xóa bài để trang công khai tải lại (cả tab khác). */
export const notifyPostsChanged = feed.invalidate;

export default function usePublicPosts(enabled = true) {
  const { data, loading, error } = feed.useResource(enabled);
  return { posts: data, loading, error };
}

/** Trang chi tiết bài viết: chỉ tải ĐÚNG bài này (GET /api/public/posts/{slug}). */
export function usePublicPost(slug: string) {
  const cached = feed.usePeek().find(p => p.slug === slug) ?? null;   // chỉ đọc bản có sẵn, không tải cả danh sách
  const { item, loading, error, notFound } = usePublicItem<PublicPostDto>(`/api/public/posts/${encodeURIComponent(slug)}`, null, "Không tải được bài viết.");
  return { post: notFound ? null : item ? toPost(item) : cached, loading, error, notFound };   // 404 thắng bản cũ trong cache (bài đã gỡ)
}
