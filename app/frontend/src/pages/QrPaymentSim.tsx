import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { request } from "../services/apiClient";
import "./QrPaymentSim.css";

// TRANG NGÂN HÀNG GIẢ LẬP cho thanh toán học phí bằng mã QR (đồ án, KHÔNG phải ngân hàng thật).
// Mã QR trên trang Học phí trỏ tới đây: mở trang = "đã quét mã", bấm Xác nhận = ngân hàng chuyển tiền.
// API: GET/POST api/public/qr-payments/{token} (chỉ bật ở Development, xem BE QrPaymentsController).
// Hai loại mã: Tuition (trả nợ học phí) và Enrollment (học viên tự đăng ký lớp + trả đủ học phí).
// Mã Enrollment bị luật chặn lúc trả (lớp vừa đầy, trùng lịch...) -> Failed: hiện lý do, không trả lại được.

interface QrPaymentInfo {
  kind?: "Tuition" | "Enrollment";
  amount: number;
  reference: string;
  status: "Waiting" | "Paid" | "Expired" | "Cancelled" | "Failed";
  error?: string | null;
  prorated?: boolean;
  remainingSessions?: number;
  totalSessions?: number;
  secondsLeft: number;
  bankName: string;
  accountNumber: string;
  accountName: string;
  items: { className: string; courseName: string; amount: number }[];
  receiptNos: string[];
}

const money = (value: number) => `${value.toLocaleString("vi-VN")} đ`;

export default function QrPaymentSim() {
  const { token = "" } = useParams();
  const [info, setInfo] = useState<QrPaymentInfo | null>(null);
  const [deadline, setDeadline] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [loadError, setLoadError] = useState("");
  const [payError, setPayError] = useState("");
  const [paying, setPaying] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await request<QrPaymentInfo>(`/api/public/qr-payments/${encodeURIComponent(token)}`, null, { cache: "no-store" });
      setInfo(data);
      setDeadline(Date.now() + data.secondsLeft * 1000);
      setNow(Date.now());
      setLoadError("");
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Mã QR không hợp lệ");
    }
  }, [token]);

  useEffect(() => { void load(); }, [load]);

  const waiting = info?.status === "Waiting";
  const secondsLeft = waiting ? Math.max(0, Math.ceil((deadline - now) / 1000)) : 0;
  const failed = info?.status === "Failed";
  const expired = info !== null && !failed && (info.status === "Expired" || info.status === "Cancelled" || (waiting && secondsLeft === 0));
  const enrollment = info?.kind === "Enrollment";
  const backPage = enrollment ? "Khóa học" : "Học phí";

  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [waiting]);

  async function pay() {
    if (paying) return;
    setPaying(true); setPayError("");
    try {
      await request(`/api/public/qr-payments/${encodeURIComponent(token)}/pay`, null, { method: "POST" });
    } catch (err) {
      setPayError(err instanceof Error ? err.message : "Giao dịch không thành công");
    } finally {
      setPaying(false);
      void load();   // cập nhật trạng thái (Paid / Expired) từ máy chủ
    }
  }

  return (
    <main className="bank-sim">
      <div className="bank-sim__phone">
        <header className="bank-sim__head">
          <i className="fa-solid fa-building-columns" aria-hidden="true"></i>
          <div>
            <strong>Ngân hàng mô phỏng</strong>
            <span>Bản demo đồ án · không trừ tiền thật</span>
          </div>
        </header>

        {loadError && !info && (
          <section className="bank-sim__state is-error" role="alert">
            <i className="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
            <h1>Không đọc được mã QR</h1>
            <p>{loadError}</p>
          </section>
        )}

        {!info && !loadError && <p className="bank-sim__loading">Đang đọc mã QR…</p>}

        {info?.status === "Paid" && (
          <section className="bank-sim__state is-ok" role="status">
            <i className="fa-solid fa-circle-check" aria-hidden="true"></i>
            <h1>Giao dịch thành công</h1>
            <p className="bank-sim__big">{money(info.amount)}</p>
            <p>Đã chuyển tới {info.accountName}</p>
            <p className="bank-sim__muted">Mã giao dịch {info.reference} · Biên lai {info.receiptNos.join(", ")}</p>
            <p className="bank-sim__muted">Bạn có thể đóng trang này và quay lại trang {backPage}.</p>
          </section>
        )}

        {info && info.status !== "Paid" && expired && (
          <section className="bank-sim__state is-error" role="alert">
            <i className="fa-regular fa-clock" aria-hidden="true"></i>
            <h1>Mã QR đã hết hạn</h1>
            <p>Giao dịch phải hoàn tất trong 30 giây. Hãy quay lại trang {backPage} và tạo mã QR mới.</p>
          </section>
        )}

        {info && failed && (
          <section className="bank-sim__state is-error" role="alert">
            <i className="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
            <h1>Giao dịch bị từ chối</h1>
            <p>{info.error ?? "Không đăng ký được lớp này."}</p>
            <p className="bank-sim__muted">Không có khoản tiền nào bị trừ. Hãy quay lại trang Khóa học để chọn lớp khác.</p>
          </section>
        )}

        {info && waiting && !expired && (
          <section className="bank-sim__transfer">
            <p className="bank-sim__label">Chuyển tiền tới</p>
            <div className="bank-sim__payee">
              <strong>{info.accountName}</strong>
              <span>{info.bankName} · {info.accountNumber}</span>
            </div>
            <p className="bank-sim__label">Số tiền</p>
            <p className="bank-sim__big">{money(info.amount)}</p>
            {enrollment && <p className="bank-sim__label">Đăng ký lớp + học phí{info.prorated ? ` (tính theo ${info.remainingSessions}/${info.totalSessions} buổi còn lại)` : ""}</p>}
            <p className="bank-sim__label">Nội dung</p>
            <p className="bank-sim__ref">{info.reference}</p>
            <ul className="bank-sim__items">
              {info.items.map((item, index) => (
                <li key={index}><span>{item.className}<small>{item.courseName}</small></span><b>{money(item.amount)}</b></li>
              ))}
            </ul>
            <p className={`bank-sim__timer${secondsLeft <= 10 ? " is-low" : ""}`} aria-live="polite">
              <i className="fa-regular fa-clock" aria-hidden="true"></i> Mã hết hạn sau {secondsLeft} giây
            </p>
            {payError && <p className="bank-sim__error" role="alert">{payError}</p>}
            <button type="button" className="bank-sim__pay" disabled={paying} onClick={() => void pay()}>
              {paying ? "Đang chuyển tiền…" : "Xác nhận chuyển khoản"}
            </button>
          </section>
        )}
      </div>
    </main>
  );
}
