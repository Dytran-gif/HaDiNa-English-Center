import { siteName } from "../data/siteConfig";
import useCenterSettings from "./useCenterSettings";

/** Chữ cái đại diện cho logo (ô vuông "H" ở sidebar): ký tự đầu của tên trung tâm */
export function brandInitial(name: string): string {
  return (Array.from(name.trim())[0] ?? "H").toLocaleUpperCase("vi-VN");
}

// Tên trung tâm lấy từ Cài đặt (Admin), không viết cứng tên thương hiệu trong từng trang.
// Lưu cài đặt ở Admin thì mọi nơi dùng hook này (public, Admin, Giáo viên, Học viên) đổi theo ngay.
export default function useBrandName() {
  const { center } = useCenterSettings();
  return center?.name ?? siteName;
}
