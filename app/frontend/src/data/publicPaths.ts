// Đường dẫn các trang CÔNG KHAI (tiếng Anh, từ 05/12/2026). Chữ trên giao diện vẫn tiếng Việt.
// Mọi link tới trang public dựng từ đây (routes.tsx, menu, nút, thẻ khóa học / giáo viên, mã QR...),
// không viết tay chuỗi đường dẫn trong component. Slug trong DB giữ nguyên, chỉ phần đường dẫn đổi.
// /blog, /student/*, /teacher/*, /admin/* không đổi.
export const paths = {
  home: "/",
  about: "/about",
  courses: "/courses",
  course: (slug: string) => `/courses/${encodeURIComponent(slug)}`,
  teachers: "/teachers",
  teacher: (slug: string) => `/teachers/${encodeURIComponent(slug)}`,
  blog: "/blog",
  contact: "/contact",
  login: "/login",
  register: "/register",
  account: "/account",
  qrPayment: (token: string) => `/qr-payment/${encodeURIComponent(token)}`,
} as const;

// Cổng sau đăng nhập (từ 09/12/2026): MỘT tiền tố chung cho cả 3 vai trò, URL không lộ vai trò.
// /portal/payments là trang Học phí của Admin nếu đăng nhập Admin; học viên / giáo viên mở cùng URL thì là 404
// (routes.tsx chỉ khai báo trang của đúng vai trò đang đăng nhập). Quyền thật vẫn do API kiểm tra theo JWT.
export const PORTAL = "/portal";
export const portalPath = (page: string) => `${PORTAL}/${page}`;

// Pattern cho <Route path> (routes.tsx)
export const routePaths = {
  about: paths.about,
  courses: paths.courses,
  course: `${paths.courses}/:slug`,
  teachers: paths.teachers,
  teacher: `${paths.teachers}/:slug`,
  contact: paths.contact,
  login: paths.login,
  register: paths.register,
  account: paths.account,
  qrPayment: "/qr-payment/:token",
} as const;

/** /login, kèm trang cần quay lại sau khi đăng nhập và/hoặc khóa học đang chọn */
export function loginPath(options: { returnTo?: string | null; course?: number | null } = {}) {
  return withQuery(paths.login, { returnTo: options.returnTo, course: options.course });
}

/** /register, kèm khóa học đang chọn */
export function registerPath(options: { course?: number | null; returnTo?: string | null } = {}) {
  return withQuery(paths.register, { course: options.course, returnTo: options.returnTo });
}

function withQuery(path: string, query: Record<string, string | number | null | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value !== null && value !== undefined && value !== "") params.set(key, String(value));
  const qs = params.toString();
  return qs ? `${path}?${qs}` : path;
}

// ---------- Đường dẫn tiếng Việt cũ ----------
// Link cũ (bookmark, bài blog trong DB, mã QR đã in...) vẫn dùng được: routes.tsx chuyển hướng (giữ phần sau,
// query, hash), và returnTo cũ được chuẩn hóa trước khi dùng. ĐÂY là nơi duy nhất còn đường dẫn cũ.
export const LEGACY_PATHS: readonly { from: string; to: string }[] = [
  { from: "/ve-chung-toi", to: paths.about },
  { from: "/khoa-hoc", to: paths.courses },
  { from: "/giao-vien", to: paths.teachers },
  { from: "/lien-he", to: paths.contact },
  { from: "/dang-nhap", to: paths.login },
  { from: "/dang-ky", to: paths.register },
  { from: "/tai-khoan", to: paths.account },
  { from: "/thanh-toan-qr", to: "/qr-payment" },
  // Cổng cũ theo vai trò (trước 09/12/2026) -> /portal. Link cũ / bookmark vẫn mở được, URL hiện ra không còn vai trò.
  { from: "/admin", to: PORTAL },
  { from: "/teacher", to: PORTAL },
  { from: "/student", to: PORTAL },
];

/**
 * "/khoa-hoc/ielts-65?x=1#lop" -> "/courses/ielts-65?x=1#lop"; đường dẫn không thuộc bảng cũ giữ nguyên.
 * Không phân biệt hoa thường (như route của react-router): "/Khoa-Hoc/x" cũng chuyển được.
 */
export function normalizeLegacyPath(path: string): string {
  for (const { from, to } of LEGACY_PATHS) {
    if (path.slice(0, from.length).toLowerCase() !== from) continue;
    const next = path.charAt(from.length);
    if (next === "" || next === "/" || next === "?" || next === "#") return to + path.slice(from.length);
  }
  return path;
}

// Vai trò của đường dẫn cổng CŨ (/admin, /teacher, /student; đúng một đoạn: /teachers là trang public)
export function portalRoleOf(path: string): "admin" | "teacher" | "student" | null {
  const match = /^\/(admin|teacher|student)(?=[/?#]|$)/i.exec(path);
  return match ? match[1].toLowerCase() as "admin" | "teacher" | "student" : null;
}

/**
 * Trang quay lại sau khi đăng nhập (?returnTo=). Chỉ nhận đường dẫn TRONG web, chuẩn hóa đường dẫn tiếng Việt cũ,
 * bỏ qua trang đăng nhập / đăng ký và trang của vai trò khác.
 */
export function safeReturnTo(raw: string | null | undefined, role: string): string | null {
  if (!raw || !raw.startsWith("/")) return null;
  // Để trình duyệt tự phân tích: "//evil.com", "/\evil.com", "/<tab>/evil.com"... đều ra trang web khác -> bỏ
  let url: URL;
  try { url = new URL(raw, window.location.origin); } catch { return null; }
  if (url.origin !== window.location.origin) return null;
  // Link cổng cũ của vai trò khác (vd học viên với returnTo=/admin/...): bỏ
  const legacyRole = portalRoleOf(url.pathname);
  if (legacyRole && legacyRole !== role) return null;
  const path = normalizeLegacyPath(url.pathname + url.search + url.hash);
  const page = path.split(/[?#]/)[0].toLowerCase().replace(/\/+$/, "");   // "/Login/" cũng là trang đăng nhập
  if (page === paths.login || page === paths.register) return null;
  return path;
}
