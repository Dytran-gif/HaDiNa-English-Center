export interface NavLink {
  label: string;
  to: string;
}

// Giá trị DỰ PHÒNG khi chưa tải được Cài đặt trung tâm từ API (GET /api/public/center).
// Phải khớp dữ liệu thật trong DB (Admin > Cài đặt chung) để web không đổi tên khi backend tắt.
// Địa chỉ / số điện thoại KHÔNG có dự phòng: chỉ hiện khi API trả về (không bịa thông tin liên hệ).
export const siteName = "HaDi English Center";
export const siteTagline =
  "Trung tâm Anh ngữ chuyên luyện thi IELTS, TOEIC và tiếng Anh giao tiếp cho mọi trình độ.";
export const siteAbout =
  "HaDi English Center đào tạo luyện thi IELTS, TOEIC cùng tiếng Anh giao tiếp và công sở cho mọi trình độ. Trung tâm kết hợp công nghệ học tập mới với đội ngũ giáo viên giàu chuyên môn để mang lại chất lượng giảng dạy tốt nhất.";

export const primaryNav: NavLink[] = [
  { label: "Trang chủ", to: "/" },
  { label: "Về chúng tôi", to: "/ve-chung-toi" },
  { label: "Khoá học", to: "/khoa-hoc" },
  { label: "Giáo viên", to: "/giao-vien" },
  { label: "Blog", to: "/blog" },
  { label: "Liên hệ", to: "/lien-he" },
];

// Email liên hệ: Cài đặt trung tâm chưa có trường email nên dùng giá trị cố định này
// (địa chỉ mẫu của đồ án, cùng thương hiệu HaDi English Center).
export const contactEmail = "lienhe@hadienglish.vn";

export const footerPolicyNav: NavLink[] = [
  { label: "Chính sách bảo hành", to: "/lien-he" },
  { label: "Chính sách bảo vệ thông tin người dùng", to: "/lien-he" },
  { label: "Điều khoản dịch vụ", to: "/lien-he" },
];
