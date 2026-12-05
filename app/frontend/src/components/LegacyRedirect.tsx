import { lazy } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { normalizeLegacyPath } from "../data/publicPaths";

const NotFound = lazy(() => import("../pages/NotFound"));

// Đường dẫn tiếng Việt cũ (vd /khoa-hoc/ielts-65?x=1, /thanh-toan-qr/abc, /dang-nhap?returnTo=...)
// -> đường dẫn tiếng Anh mới, giữ nguyên phần sau (slug / token), query và hash. Thay thế lịch sử (replace).
export default function LegacyRedirect() {
  const { pathname, search, hash } = useLocation();
  const next = normalizeLegacyPath(pathname);
  // Route khớp nhưng không đổi được (vd đường dẫn mã hóa %xx lạ): báo 404, không chuyển hướng vòng về chính nó
  if (next === pathname) return <NotFound />;
  return <Navigate to={next + search + hash} replace />;
}
