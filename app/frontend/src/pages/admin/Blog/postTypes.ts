// Bài viết blog lấy từ API Admin (api/admin/posts). Nội dung là danh sách đoạn văn bản thuần.
export interface AdminPost {
  id: number;
  title: string;
  slug: string;
  category: string | null;
  content: string[];
  thumbnailUrl: string | null;
  status: "Draft" | "Published";
  publishedAt: string | null;   // yyyy-MM-dd
  createdAt: string;
}
export interface AdminPostPage { items: AdminPost[]; total: number; page: number; pageSize: number; totalPages: number }
export interface AdminPostInput {
  title: string;
  content: string[];
  status: "Draft" | "Published";
  category: string | null;
  thumbnailUrl: string | null;
}
