import { useEffect, useState, type FormEvent } from "react";
import Button from "../Components/Ui/Button";
import { InputField, TextareaField } from "../Components/Ui/FormField";
import Notice from "../Components/Ui/Notice";
import SectionCard from "../Components/Ui/SectionCard";
import useToast from "../Components/Ui/useToast";
import { useAdminApi } from "../../../services/admin/useAdminApi";
import type { AdminPost, AdminPostInput } from "./postTypes";

// Soạn / sửa bài viết: lưu qua API (api/admin/posts), ảnh bìa tải lên máy chủ (api/admin/posts/thumbnail).
export default function PostEntry({ selector, saved, back }: { selector: string; saved: (post: AdminPost) => void; back: () => void }) {
  const api = useAdminApi();
  const { notify } = useToast();
  const [post, setPost] = useState<AdminPost | null>(null);
  const [loading, setLoading] = useState(selector !== "new"); const [error, setError] = useState("");
  const [title, setTitle] = useState(""); const [content, setContent] = useState(""); const [category, setCategory] = useState("");
  const [cover, setCover] = useState<string | null>(null);
  const [coverError, setCoverError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [categories, setCategories] = useState<string[]>([]);
  const [busy, setBusy] = useState(false); const [titleError, setTitleError] = useState(""); const [contentError, setContentError] = useState("");

  useEffect(() => {
    api.send<string[]>("GET", "posts/categories").then(setCategories).catch(() => setCategories([]));
    if (selector === "new") return;
    let active = true;
    api.send<AdminPost>("GET", `posts/${Number(selector)}`)
      .then(item => { if (!active) return; setPost(item); setTitle(item.title); setContent(item.content.join("\n\n")); setCategory(item.category ?? ""); setCover(item.thumbnailUrl); })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "Không tải được bài viết."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [api, selector]);

  const dirty = title !== (post?.title ?? "") || content !== (post?.content.join("\n\n") ?? "")
    || category !== (post?.category ?? "") || cover !== (post?.thumbnailUrl ?? null);

  async function chooseCover(file?: File) {
    if (!file) return;
    setCoverError("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024) {
      setCoverError("Chọn ảnh JPG, PNG hoặc WebP không quá 2 MB."); return;
    }
    setUploading(true);
    try {
      const body = new FormData(); body.append("file", file);
      const result = await api.upload<{ url: string }>("posts/thumbnail", body);
      setCover(result.url);
    } catch (reason) { setCoverError(reason instanceof Error ? reason.message : "Không tải được ảnh lên."); }
    finally { setUploading(false); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy || uploading) return;
    const button = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const status = button?.value === "Published" ? "Published" : "Draft";
    if (!dirty && post?.status === status) return;
    setTitleError(""); setContentError("");
    if (!title.trim() || title.trim().length > 250) { setTitleError("Tiêu đề bắt buộc, tối đa 250 ký tự."); document.getElementById("post-title")?.focus(); return; }
    if (status === "Published" && !content.trim()) { setContentError("Nội dung không được để trống khi đăng bài."); document.getElementById("post-content")?.focus(); return; }
    setBusy(true);
    try {
      const input: AdminPostInput = {
        title: title.trim(), status, category: category.trim() || null, thumbnailUrl: cover,
        content: content.split(/\n\s*\n/).map(part => part.trim()).filter(Boolean),
      };
      const result = post
        ? await api.send<AdminPost>("PUT", `posts/${post.id}`, input)
        : await api.send<AdminPost>("POST", "posts", input);
      setPost(result); setTitle(result.title); setContent(result.content.join("\n\n")); setCategory(result.category ?? ""); setCover(result.thumbnailUrl);
      notify({ title: status === "Draft" ? "Đã lưu bản nháp." : "Đã đăng bài lên trang Blog.", tone: "success" });
      saved(result);
    } catch (reason) { notify({ title: reason instanceof Error ? reason.message : "Không lưu được bài viết.", tone: "error" }); }
    finally { setBusy(false); }
  }

  return <div className="admin-content-manager"><Button variant="ghost" icon="chevron-left" onClick={back} disabled={busy}>Quay lại danh sách</Button>
    <SectionCard title={selector === "new" ? "Thêm bài viết" : "Sửa bài viết"}>
      {loading ? <p role="status">Đang tải bài viết…</p> : error ? <Notice tone="error" action={<Button onClick={back}>Về danh sách</Button>}>{error}</Notice> : <form className="admin-panel-form" onSubmit={submit}>
        <InputField id="post-title" label="Tiêu đề" placeholder="Nhập tiêu đề bài viết" value={title} maxLength={250} required disabled={busy} error={titleError} help={post ? `${title.length}/250 ký tự · Đường dẫn: /blog/${post.slug}` : `${title.length}/250 ký tự · Đường dẫn tạo tự động từ tiêu đề`} onChange={event => setTitle(event.target.value)}/>
        <InputField label="Danh mục" placeholder="Vd: Tips luyện thi, IELTS Reading" value={category} maxLength={100} disabled={busy} list="post-categories" help="Hiện trong menu Blog và bộ lọc trang Blog. Bỏ trống = Tin tức." onChange={event => setCategory(event.target.value)}/>
        <datalist id="post-categories">{categories.map(item => <option key={item} value={item}/>)}</datalist>
        <InputField type="file" label="Ảnh bìa" accept="image/jpeg,image/png,image/webp" disabled={busy || uploading} help="JPG, PNG, WebP tối đa 2 MB, nên dùng ảnh ngang 16:9. Ảnh chỉ gắn vào bài khi bạn lưu." error={coverError} onChange={event => { void chooseCover(event.target.files?.[0]); event.target.value = ""; }}/>
        {uploading && <p role="status">Đang tải ảnh lên…</p>}
        {cover && <div className="admin-post-cover-editor"><img className="admin-post-cover-preview" src={cover} alt="Xem trước ảnh bìa"/><div><Button type="button" variant="danger" icon="trash" disabled={busy || uploading} onClick={() => { setCover(null); setCoverError(""); }}>Xóa ảnh bìa</Button></div></div>}
        {!cover && post?.thumbnailUrl && <Notice tone="info">Đã bỏ ảnh khỏi bản soạn. Bấm “Cập nhật” hoặc “Lưu nháp” bên dưới để lưu việc xóa ảnh.</Notice>}
        <TextareaField id="post-content" label="Nội dung" placeholder="Mỗi đoạn cách nhau một dòng trống" rows={10} value={content} disabled={busy} error={contentError} onChange={event => setContent(event.target.value)}/>
        <div className="admin-content-actions"><Button type="submit" name="intent" value="Draft" disabled={(!dirty && post?.status !== "Published") || busy} loading={busy}>Lưu nháp</Button><Button type="submit" name="intent" value="Published" variant="primary" disabled={(!dirty && post?.status !== "Draft") || busy} loading={busy}>{post?.status === "Published" ? "Cập nhật" : "Đăng bài"}</Button></div>
      </form>}
    </SectionCard>
  </div>;
}
