export const money = (value: unknown) => new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", currencyDisplay: "code" }).format(Number(value ?? 0));
const labels: Record<string, string> = { Teaching: "Đang dạy", OnLeave: "Tạm nghỉ", Studying: "Đang học", OnHold: "Bảo lưu", Dropped: "Đã nghỉ", Upcoming: "Sắp mở", Ongoing: "Đang học", Finished: "Đã kết thúc", Active: "Đang ghi danh", Cash: "Tiền mặt", Transfer: "Chuyển khoản", Pending: "Chờ duyệt", Approved: "Đã duyệt", Rejected: "Từ chối", Cancelled: "Đã hủy", Leave: "Xin nghỉ", Reschedule: "Đổi lịch", AttendanceUnlock: "Mở điểm danh" };
export function display(value: unknown): string {
  if (value === true) return "Đã khóa";
  if (value === false) return "Đang mở";
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value.split("-").reverse().join("/");
  return labels[String(value)] ?? String(value);
}
// Toast sau DELETE: máy chủ trả 200 { archived: true, message } khi chỉ lưu trữ (xóa mềm), 204 khi xóa hẳn.
export function deleteMessage(result: unknown, fallback: string): string {
  const body = result as { archived?: unknown; message?: unknown } | null | undefined;
  return body?.archived === true && typeof body.message === "string" ? body.message : fallback;
}
// Props cho <Badge> của một ghi danh theo ngữ cảnh lớp: lớp đã kết thúc mà ghi danh vẫn Active (DB không đổi) thì hiện "Đã ghi danh" (tone info).
// Các trạng thái khác giữ nhãn chung (Dropped → "Đã nghỉ"...). KHÔNG đổi mapping Active chung vì lớp đang học vẫn cần "Đang ghi danh".
export function enrollmentBadge(status: unknown, classStatus: unknown): { status: string; tone?: "info"; children?: string } {
  return status === "Active" && classStatus === "Finished" ? { status: "Active", tone: "info", children: "Đã ghi danh" } : { status: String(status ?? "") };
}
