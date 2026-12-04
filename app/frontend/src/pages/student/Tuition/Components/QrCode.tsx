import { useMemo } from "react";
import { encodeQr, QR_SIZE } from "./qrEncode";

/** Ảnh QR dạng SVG (có viền trắng 4 ô theo chuẩn). Mã hóa bằng qrEncode.ts, không dùng thư viện. */
export default function QrCode({ text, size = 200, label }: { text: string; size?: number; label?: string }) {
  const path = useMemo(() => {
    const matrix = encodeQr(text);
    if (!matrix) return null;
    let d = "";
    matrix.forEach((row, y) => row.forEach((dark, x) => { if (dark) d += `M${x + 4},${y + 4}h1v1h-1z`; }));
    return d;
  }, [text]);
  if (path === null) return null;
  const n = QR_SIZE + 8;
  return (
    <svg className="qr-code" viewBox={`0 0 ${n} ${n}`} width={size} height={size} shapeRendering="crispEdges"
      role="img" aria-label={label ?? "QR code"}>
      <rect width={n} height={n} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}
