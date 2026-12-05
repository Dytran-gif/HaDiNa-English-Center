import { useCallback, useEffect, useRef, useState } from "react";
import Dialog from "../../../admin/Components/Ui/Dialog";
import Button from "../../../admin/Components/Ui/Button";
import { useStudentApi } from "../../../../services/student/useStudentApi";
import { useLang } from "../../../../i18n/LanguageContext";
import QrCode from "./QrCode";
import "./QrPaymentDialog.css";
import { paths } from "../../../../data/publicPaths";

// Thanh toán học phí bằng mã QR (MÔ PHỎNG cổng thanh toán, xem BE Services/QrPaymentSimulator.cs):
// - mở hộp là tạo mã cho các khoản đã chọn; mã sống 30 giây (đếm lùi theo số giây máy chủ trả về);
// - hỏi trạng thái 2 giây một lần: Paid -> báo thành công + tải lại học phí; hết giờ -> phải tạo mã mới;
// - đóng hộp khi chưa trả -> hủy mã trên máy chủ.
// Mã QR chứa đường dẫn trang ngân hàng giả lập /qr-payment/:token (điện thoại cùng mạng quét được nếu mở FE bằng IP LAN).
// Hai chế độ:
// - trả nợ (trang Học phí): items = các khoản đã chọn -> POST tuition/qr-sessions;
// - đăng ký lớp (trang Khóa học): checkout = lớp đã chọn -> POST enrollment-checkouts { classId }. Trả xong mới được ghi danh;
//   luật chặn lúc trả (lớp vừa đầy...) -> mã Failed, hiện lý do. Số tiền luôn do máy chủ tính.
// Mỗi học viên chỉ một mã đang chờ: mã bị thay bằng mã mới (cancelReason = Replaced) thì báo rõ cho người dùng.

export interface QrPayItem { enrollmentId: number; amount: number; className: string }
export interface QrCheckout {
    classId: number; className: string; courseName: string; amount: number;
    prorated: boolean; remainingSessions: number; totalSessions: number;
}

interface QrSession {
    token: string;
    kind?: "Tuition" | "Enrollment";
    amount: number;
    reference: string;
    status: "Waiting" | "Paid" | "Expired" | "Cancelled" | "Failed";
    cancelReason?: "Closed" | "Replaced" | null;
    error?: string | null;
    secondsLeft: number;
    lifetimeSeconds: number;
    receiptNos: string[];
    className?: string;
    courseName?: string;
    prorated?: boolean;
    remainingSessions?: number;
    totalSessions?: number;
}

const POLL_MS = 2000;

export default function QrPaymentDialog({ items, checkout, onClose, onPaid }: {
    items: QrPayItem[]; checkout?: QrCheckout; onClose: (paid: boolean) => void; onPaid: () => void;
}) {
    const api = useStudentApi();
    const { t, money } = useLang();
    const [session, setSession] = useState<QrSession | null>(null);
    const [deadline, setDeadline] = useState(0);
    const [now, setNow] = useState(() => Date.now());
    const [error, setError] = useState("");
    const [creating, setCreating] = useState(false);
    const sessionRef = useRef<QrSession | null>(null);
    sessionRef.current = session;
    const paidReported = useRef(false);
    // Danh sách khoản + chữ lỗi đọc qua ref: hàm tạo mã không đổi theo mỗi lần trang cha render lại
    const itemsRef = useRef(items);
    itemsRef.current = items;
    const checkoutClassId = checkout?.classId;
    const failText = t("sx.qrFailed");
    const failRef = useRef(failText);
    failRef.current = failText;
    const createSeq = useRef(0);   // chỉ nhận kết quả của lần tạo mã mới nhất
    const started = useRef(false);   // đã tạo mã cho lần mở hộp này chưa
    const closed = useRef(false);    // hộp đã đóng THẬT (bấm đóng / bị tháo khỏi trang)
    const cancelled = useRef(new Set<string>());   // mã đã gửi lệnh hủy (không gửi lại)

    // Hủy mã còn chờ trên máy chủ (mỗi mã một lần). Lỗi bỏ qua: mã tự hết hạn sau 30 giây.
    const cancel = useCallback((target: QrSession | null) => {
        if (!target || target.status !== "Waiting" || cancelled.current.has(target.token)) return;
        cancelled.current.add(target.token);
        api.send("DELETE", `tuition/qr-sessions/${target.token}`).catch(() => { /* mã tự hết hạn */ });
    }, [api]);

    const create = useCallback(async () => {
        const seq = ++createSeq.current;
        setCreating(true); setError("");
        try {
            const created = checkoutClassId
                ? await api.send<QrSession>("POST", "enrollment-checkouts", { classId: checkoutClassId })
                : await api.send<QrSession>("POST", "tuition/qr-sessions", {
                    items: itemsRef.current.map(i => ({ enrollmentId: i.enrollmentId, amount: i.amount })),
                });
            // Hộp đã đóng trong lúc chờ máy chủ: hủy luôn mã vừa tạo, không để treo 30 giây
            if (closed.current) { cancel(created); return; }
            if (seq !== createSeq.current) return;
            sessionRef.current = created;   // cập nhật ngay (không chờ render) để lệnh hủy khi tháo hộp thấy mã này
            setSession(created);
            setDeadline(Date.now() + created.secondsLeft * 1000);
            setNow(Date.now());
        } catch (err) {
            if (closed.current || seq !== createSeq.current) return;
            setSession(null);
            setError(err instanceof Error ? err.message : failRef.current);
        } finally { if (seq === createSeq.current) setCreating(false); }
    }, [api, cancel, checkoutClassId]);

    // Tạo mã khi mở hộp: đúng MỘT lần mỗi lần mở. StrictMode (npm run dev) chạy effect hai lần trên cùng một hộp
    // (ref giữ nguyên) -> trước đây 2 POST, mã tạo sau thay mã tạo trước và hộp có thể báo ngay "mã đã bị thay".
    useEffect(() => {
        if (started.current) return;
        started.current = true;
        void create();
    }, [create]);

    // Tháo hộp (đổi trang, trang cha đóng hộp...): hủy mã còn chờ. Hoãn một nhịp: StrictMode giả tháo rồi gắn lại
    // ngay trong cùng lượt -> lần gắn lại xóa hẹn giờ, mã không bị hủy nhầm; tháo thật thì hẹn giờ chạy.
    const unmountTimer = useRef(0);
    useEffect(() => {
        window.clearTimeout(unmountTimer.current);
        return () => {
            unmountTimer.current = window.setTimeout(() => { closed.current = true; cancel(sessionRef.current); }, 0);
        };
    }, [cancel]);

    const waiting = session?.status === "Waiting";
    const secondsLeft = waiting ? Math.max(0, Math.ceil((deadline - now) / 1000)) : 0;
    const expired = session !== null && (session.status === "Expired" || session.status === "Cancelled" || (waiting && secondsLeft === 0));
    const replaced = session?.status === "Cancelled" && session.cancelReason === "Replaced";
    const failed = session?.status === "Failed";
    const paid = session?.status === "Paid";

    // Đồng hồ đếm lùi
    useEffect(() => {
        if (!waiting) return;
        const timer = window.setInterval(() => setNow(Date.now()), 250);
        return () => window.clearInterval(timer);
    }, [waiting]);

    // Hỏi trạng thái mã: chỉ khi đang chờ (cả vài giây sau hạn, phòng ngân hàng vừa kịp trả lúc giây cuối).
    // Dừng trong lúc đang tạo mã mới; bỏ kết quả về muộn của mã không còn là mã hiện tại
    // (vd mã cũ vừa bị "Tạo mã QR mới" thay thế thì không được hiện "mã đã bị thay").
    const token = session?.token;
    useEffect(() => {
        if (!token || !waiting || creating) return;
        let stop = false;
        const poll = async () => {
            const seq = createSeq.current;
            try {
                const latest = await api.get<QrSession>(`tuition/qr-sessions/${token}`);
                if (!stop && !closed.current && seq === createSeq.current && sessionRef.current?.token === token) setSession(latest);
            } catch { /* lần sau hỏi lại */ }
        };
        const timer = window.setInterval(() => void poll(), POLL_MS);
        const onFocus = () => void poll();   // quay lại từ tab "ngân hàng" thì cập nhật ngay
        window.addEventListener("focus", onFocus);
        return () => { stop = true; window.clearInterval(timer); window.removeEventListener("focus", onFocus); };
    }, [api, token, waiting, creating]);

    // Trả xong: tải lại bảng học phí một lần
    useEffect(() => {
        if (paid && !paidReported.current) { paidReported.current = true; onPaid(); }
    }, [paid, onPaid]);

    function close() {
        const current = sessionRef.current;
        closed.current = true;   // mã đang tạo dở (nếu có) sẽ bị hủy khi máy chủ trả về
        cancel(current);
        onClose(current?.status === "Paid");
    }

    const payUrl = session ? `${window.location.origin}${paths.qrPayment(session.token)}` : "";
    const total = session?.amount ?? checkout?.amount ?? items.reduce((s, i) => s + i.amount, 0);
    const prorated = session?.prorated ?? checkout?.prorated;
    const sessionsLeft = session?.remainingSessions ?? checkout?.remainingSessions ?? 0;
    const sessionsTotal = session?.totalSessions ?? checkout?.totalSessions ?? 0;

    return (
        <Dialog open title={paid ? t("sx.qrPaid") : t("sx.qrTitle")} onClose={close} className="qr-pay-dialog"
            footer={paid
                ? <Button variant="primary" onClick={() => onClose(true)}>{t("sx.close")}</Button>
                : failed
                ? <Button variant="primary" onClick={close}>{t("sx.ckChooseOther")}</Button>
                : <>
                    <Button onClick={close}>{t("sx.close")}</Button>
                    {expired
                        ? <Button variant="primary" loading={creating} onClick={() => void create()}>{t("sx.qrNew")}</Button>
                        : <Button variant="primary" disabled={!waiting} onClick={() => window.open(payUrl, "_blank", "noopener")}>{t("sx.qrSimulate")}</Button>}
                </>}>
            {paid ? (
                <div className="qr-pay qr-pay--done" role="status">
                    <i className="fa-solid fa-circle-check qr-pay__ok" aria-hidden="true"></i>
                    <p>{checkout ? t("sx.ckPaidMsg", { amount: money(session.amount), name: checkout.className }) : t("sx.qrPaidMsg", { amount: money(session.amount) })}</p>
                    <p className="sx-muted">{t("sx.qrReceipts")}: <strong>{session.receiptNos.join(", ")}</strong></p>
                </div>
            ) : failed ? (
                <div className="qr-pay qr-pay--done" role="alert">
                    <i className="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
                    <p><strong>{t("sx.ckFailedTitle")}</strong></p>
                    <p className="sx-error">{session?.error}</p>
                    <p className="sx-muted">{t("sx.ckFailedHint")}</p>
                </div>
            ) : (
                <div className="qr-pay">
                    <div className={`qr-pay__code${expired ? " is-expired" : ""}`}>
                        {session ? <QrCode text={payUrl} size={208} label={t("sx.qrTitle")} /> : <div className="qr-pay__placeholder">{creating ? t("sx.qrCreating") : ""}</div>}
                        {expired && (
                            <div className="qr-pay__overlay" role="alert">
                                <strong>{replaced ? t("sx.qrReplacedTitle") : t("sx.qrExpired")}</strong>
                                <span>{replaced ? t("sx.qrReplaced") : t("sx.qrExpiredHint")}</span>
                            </div>
                        )}
                    </div>
                    <div className="qr-pay__info">
                        {waiting && secondsLeft > 0 && (
                            <div className={`qr-pay__timer${secondsLeft <= 10 ? " is-low" : ""}`} aria-live="polite">
                                <i className="fa-regular fa-clock" aria-hidden="true"></i> {t("sx.qrSecondsLeft", { s: secondsLeft })}
                                <span className="qr-pay__bar"><span style={{ width: `${(secondsLeft / (session?.lifetimeSeconds || 30)) * 100}%` }} /></span>
                            </div>
                        )}
                        <dl>
                            <div><dt>{t("sx.qrAmount")}</dt><dd className="qr-pay__amount">{money(total)}</dd></div>
                            {session && <div><dt>{t("sx.qrRef")}</dt><dd><strong>{session.reference}</strong></dd></div>}
                        </dl>
                        {checkout
                            ? <ul className="qr-pay__items"><li><span>{t("sx.ckItem", { name: checkout.className, course: checkout.courseName })}</span><b>{money(total)}</b></li></ul>
                            : <ul className="qr-pay__items">{items.map(i => <li key={i.enrollmentId}><span>{i.className}</span><b>{money(i.amount)}</b></li>)}</ul>}
                        {checkout && prorated && <p className="sx-muted">{t("sx.ckProrated", { n: sessionsLeft, total: sessionsTotal })}</p>}
                        {waiting && secondsLeft > 0 && <p className="sx-muted">{t("sx.qrWaiting")}</p>}
                        <p className="sx-muted qr-pay__hint">{t("sx.qrSimulateHint")}</p>
                        {error && <p className="sx-error" role="alert">{error}</p>}
                    </div>
                </div>
            )}
        </Dialog>
    );
}
