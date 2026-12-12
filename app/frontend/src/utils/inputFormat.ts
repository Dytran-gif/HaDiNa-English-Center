import type { ChangeEvent } from "react";

// Ô nhập dùng chung cho Public, Admin, Student: số điện thoại và số tiền.

// ---- Số điện thoại cá nhân: đúng 10 chữ số, bắt đầu bằng 0 (cùng luật BE Dtos/VnPhoneAttribute.cs) ----
// Không dùng cho số của trung tâm (Cài đặt): hotline / máy bàn có thể 8 hoặc 11 số.
export const PHONE_LENGTH = 10;
export const PHONE_ERROR = "Số điện thoại phải gồm đúng 10 chữ số, bắt đầu bằng 0.";
export const isPhone = (value: string) => /^0\d{9}$/.test(value.trim());
/** Chỉ giữ chữ số; dán "+84 912 345 678" -> "0912345678". Không cắt độ dài (dùng khi nạp số cũ để còn báo lỗi). */
export function normalizePhone(value: string) {
  const digits = value.replace(/\D/g, "");
  return digits.length === 11 && digits.startsWith("84") ? `0${digits.slice(2)}` : digits;
}
/** onChange của ô số điện thoại: chỉ nhận chữ số, tối đa 10. Ô nhập KHÔNG đặt maxLength=10: dán "0912.345.678" sẽ bị trình duyệt cắt trước khi lọc */
export const phoneInput = (value: string) => normalizePhone(value).slice(0, PHONE_LENGTH);

// ---- Số tiền (VND, số nguyên): state giữ chuỗi chữ số "3000000", ô hiển thị "3.000.000" ----
export const moneyDigits = (value: string) => value.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 12);
export const moneyText = (digits: string) => (digits ? Number(digits).toLocaleString("vi-VN") : "");
/** Số tiền từ API (có thể có phần lẻ) -> chuỗi chữ số cho ô nhập */
export const moneyFromNumber = (value: unknown) => String(Math.max(0, Math.round(Number(value) || 0)));
/** onChange của ô số tiền: bỏ ký tự không phải số, định dạng lại, giữ con trỏ ngay sau chữ số vừa gõ */
export function onMoneyChange(event: ChangeEvent<HTMLInputElement>, set: (digits: string) => void) {
  const input = event.target;
  const digits = moneyDigits(input.value);
  const keep = Math.min(digits.length, input.value.slice(0, input.selectionStart ?? input.value.length).replace(/\D/g, "").length);
  set(digits);
  // Chờ React ghi giá trị đã có dấu chấm rồi mới đặt lại con trỏ (không thì con trỏ nhảy về cuối khi sửa giữa số)
  requestAnimationFrame(() => {
    if (document.activeElement !== input) return;
    let position = 0;
    for (let seen = 0; position < input.value.length && seen < keep; position++) if (/\d/.test(input.value[position])) seen++;
    input.setSelectionRange(position, position);
  });
}
