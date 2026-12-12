import { useCallback, useState } from "react";
import "../General.css";
import "./Tuition.css";
import "../StudentExtra.css";
import { useStudentApi, useStudentBankInfo, useStudentTuition, type StudentTuitionItem } from "../../../services/student/useStudentApi";
import { useLang } from "../../../i18n/LanguageContext";
import { moneyText, onMoneyChange } from "../../../utils/inputFormat";
import PaymentHistory from "./Components/PaymentHistory";
import QrPaymentDialog, { type QrPayItem } from "./Components/QrPaymentDialog";

// Học phí: học viên XEM phải đóng / đã đóng / còn nợ và BÁO đã chuyển khoản.
// Không tự tạo phiếu thu: yêu cầu chờ trung tâm đối soát và xác nhận (Admin > Học phí > Chờ xác nhận).
export default function StudentTuition() {
    const { data: items, reload } = useStudentTuition();
    const { data: bank } = useStudentBankInfo();
    const api = useStudentApi();
    const { t, money } = useLang();
    // Chọn được nhiều lớp để báo MỘT lần chuyển khoản cho tất cả (null = mặc định lớp đầu tiên còn phải đóng)
    const [selectedIds, setSelectedIds] = useState<number[] | null>(null);
    const [amount, setAmount] = useState("");
    const [transferRef, setTransferRef] = useState("");
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
    // Thanh toán bằng mã QR (mô phỏng): các khoản đang trả trong hộp QR, null = hộp đóng
    const [qrItems, setQrItems] = useState<QrPayItem[] | null>(null);
    const onQrPaid = useCallback(() => { setSelectedIds(null); reload(); }, [reload]);

    const owing = items.filter(i => i.enrollmentStatus !== "Dropped" && i.remainingAmount > 0);
    // Số còn được báo chuyển của một lớp (trừ phần đã báo, đang chờ xác nhận)
    const canOf = (i: StudentTuitionItem) => Math.max(0, i.remainingAmount - i.pendingAmount);
    const payable = owing.filter(i => canOf(i) > 0);
    const chosenIds = (selectedIds ?? (payable[0] ? [payable[0].enrollmentId] : []))
        .filter(id => payable.some(i => i.enrollmentId === id));
    const selected = payable.filter(i => chosenIds.includes(i.enrollmentId));
    const single = selected.length === 1 ? selected[0] : undefined;
    const canRequest = selected.reduce((s, i) => s + canOf(i), 0);
    // "Còn phải đóng" = số học viên CÒN PHẢI CHUYỂN (đã trừ phần đã báo, đang chờ xác nhận) —
    // trước đây tính cả phần đang chờ nên cùng một khoản hiện ở cả 2 ô, trông như nợ gấp đôi.
    const totalRemaining = owing.reduce((s, i) => s + canOf(i), 0);
    const totalPending = owing.reduce((s, i) => s + i.pendingAmount, 0);
    // Lớp đã báo chuyển khoản đủ số còn nợ, chỉ chờ trung tâm xác nhận
    const isAwaiting = (i: StudentTuitionItem) => i.pendingAmount > 0 && canOf(i) <= 0;
    const transferContent = selected.map(i => i.className).join(", ");
    const allChosen = payable.length > 0 && selected.length === payable.length;

    function toggle(id: number) {
        setMessage(null);
        setSelectedIds(chosenIds.includes(id) ? chosenIds.filter(x => x !== id) : [...chosenIds, id]);
    }

    async function submit() {
        if (selected.length === 0 || busy) return;
        setBusy(true); setMessage(null);
        try {
            const ref = transferRef.trim() || null;
            // 1 lớp: cho nhập số tiền (đóng một phần). Nhiều lớp: mỗi lớp báo đủ số còn phải đóng, gửi gộp
            // một request để tất cả cùng được ghi hoặc không lớp nào được ghi.
            const res = single
                ? await api.send<{ message: string }>("POST", "tuition/transfer-requests", {
                    enrollmentId: single.enrollmentId, amount: Number(amount.replace(/\D/g, "")) || canRequest, transferRef: ref,
                })
                : await api.send<{ message: string }>("POST", "tuition/transfer-requests/batch", {
                    items: selected.map(i => ({ enrollmentId: i.enrollmentId, amount: canOf(i) })), transferRef: ref,
                });
            setMessage({ ok: true, text: res.message });
            setAmount(""); setTransferRef(""); setSelectedIds(null);
            reload();
        } catch (err) {
            setMessage({ ok: false, text: err instanceof Error ? err.message : t("alerts.payFailed") });
        } finally { setBusy(false); }
    }

    return (
        <div className="container">
            <section className="tuition-hero">
                <div className="tuition-hero-icon">
                    <i className="fa-solid fa-file-invoice-dollar"></i>
                </div>
                <div>
                    <h1>{t("tuition.title")}</h1>
                    <p>{t("sx.tuitionSub")}</p>
                </div>
            </section>

            <div className="row g-3">
                <div className="col-12">
                    <section className="sx-panel" style={{ display: "grid", gap: 16 }}>
                        <div className="sx-stats tuition-stats" style={{ marginTop: 0 }}>
                            <div className="sx-stat"><span>{t("sx.totalRemaining")}</span><b style={{ color: totalRemaining > 0 ? "#b42318" : "#11733f" }}>{money(totalRemaining)}</b></div>
                            <div className="sx-stat"><span>{t("sx.totalPending")}</span><b style={{ color: "#a35b00" }}>{money(totalPending)}</b></div>
                            <div className="sx-stat"><span>{t("sx.classesOwing")}</span><b>{owing.length}</b></div>
                        </div>

                        {owing.length === 0 ? (
                            <div className="sx-empty">{t("sx.noDebt")}</div>
                        ) : (
                            <div className="tuition-layout">
                                <div className="tuition-table-wrap">
                                    <table className="sx-table tuition-table">
                                        <thead>
                                            <tr><th>{payable.length > 0 && <input type="checkbox" aria-label={t("sx.selectAll")} title={t("sx.selectAll")}
                                                checked={allChosen}
                                                onChange={() => { setMessage(null); setSelectedIds(allChosen ? [] : payable.map(i => i.enrollmentId)); }} />}</th><th>{t("sx.className")}</th><th className="is-money">{t("sx.mustPay")}</th><th className="is-money">{t("sx.remainingCol")}</th></tr>
                                        </thead>
                                        <tbody>
                                            {owing.map(i => (
                                                <tr key={i.enrollmentId} className={canOf(i) > 0 ? "sx-clickable" : undefined}
                                                    aria-selected={chosenIds.includes(i.enrollmentId)}
                                                    onClick={e => { if (canOf(i) > 0 && !(e.target as HTMLElement).closest("input")) toggle(i.enrollmentId); }}>
                                                    <td>{isAwaiting(i)
                                                        ? <i className="fa-regular fa-clock tuition-awaiting-icon" role="img"
                                                            aria-label={t("sx.awaitingHint")} title={t("sx.awaitingHint")}></i>
                                                        : <input type="checkbox" aria-label={t("sx.selectClass", { name: i.className })}
                                                            checked={chosenIds.includes(i.enrollmentId)}
                                                            onChange={() => toggle(i.enrollmentId)} />}</td>
                                                    <td>
                                                        <span className="sx-code">{i.className}</span>
                                                        <div style={{ fontWeight: 700, marginTop: 4 }}>{i.courseName}</div>
                                                        {isAwaiting(i)
                                                            // Đã báo đủ: một nhãn "Chờ xác nhận" thay cho "Chưa đóng" + "chờ xác nhận ..." mâu thuẫn
                                                            ? <span className="sx-chip is-pending">{t("sx.pay.Awaiting")}</span>
                                                            : <>
                                                                <span className={`sx-chip is-${i.paymentStatus.toLowerCase()}`}>{t(`sx.pay.${i.paymentStatus}`)}</span>
                                                                {i.pendingAmount > 0 && <span className="sx-chip is-pending">{t("sx.pendingShort", { amount: money(i.pendingAmount) })}</span>}
                                                            </>}
                                                    </td>
                                                    <td className="is-money" data-label={t("sx.mustPay")}>
                                                        <div className="tuition-amount">
                                                            {money(i.finalTuitionFee)}
                                                            {i.discountAmount > 0 && <div className="sx-muted">{t("sx.discounted", { amount: money(i.discountAmount) })}</div>}
                                                            {i.discountNote && <div className="sx-muted">{i.discountNote}</div>}
                                                        </div>
                                                    </td>
                                                    <td className={`is-money tuition-remaining${isAwaiting(i) ? " is-awaiting" : ""}`} data-label={t("sx.remainingCol")}>
                                                        <div className="tuition-amount">
                                                            {money(i.remainingAmount)}
                                                            {isAwaiting(i) && <div className="tuition-awaiting-note">{t("sx.pay.Awaiting")}</div>}
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>

                                {payable.length === 0 ? (
                                    // Mọi khoản đã báo chuyển khoản: không hiện form chuyển khoản rỗng, chỉ báo đang chờ
                                    <div className="sx-card tuition-transfer tuition-waiting" style={{ borderTopColor: "#a35b00" }}>
                                        <h4><i className="fa-regular fa-clock" aria-hidden="true"></i> {t("sx.pay.Awaiting")}</h4>
                                        <p>{t("sx.allPending")}</p>
                                        {message && <p className={message.ok ? "sx-ok" : "sx-error"} role="status">{message.text}</p>}
                                        <p className="sx-muted">{t("sx.cashNote")}</p>
                                    </div>
                                ) : (
                                    <div className="sx-card tuition-transfer" style={{ borderTopColor: "#1e3a8a" }}>
                                        <h4>{t("sx.transferTitle")}{selected.length > 1 && <span className="sx-chip is-neutral" style={{ marginLeft: 8 }}>{t("sx.selectedCount", { n: selected.length })}</span>}</h4>
                                        {/* Cách chính: trả đúng số còn phải đóng của các lớp đã chọn bằng mã QR (sống 30 giây) */}
                                        <button type="button" className="sx-btn is-primary is-block tuition-qr-btn"
                                            disabled={selected.length === 0 || canRequest <= 0}
                                            onClick={() => { setMessage(null); setQrItems(selected.map(i => ({ enrollmentId: i.enrollmentId, amount: canOf(i), className: i.className }))); }}>
                                            <i className="fa-solid fa-qrcode" aria-hidden="true"></i> {t("sx.qrPay")}{canRequest > 0 && <> · {money(canRequest)}</>}
                                        </button>
                                        <p className="tuition-or"><span>{t("sx.orManual")}</span></p>
                                        <div className="sx-bank">
                                            <div className="sx-muted" style={{ lineHeight: 1.7 }}>
                                                {bank?.bankName} · <strong style={{ color: "#111827" }}>{bank?.accountNumber}</strong><br />
                                                {bank?.accountName}<br />
                                                {t("sx.transferContent")}: <strong style={{ color: "#111827" }}>{transferContent}</strong>
                                            </div>
                                        </div>
                                        {single ? (
                                            <label className="sx-field">
                                                {t("sx.amount", { max: money(canRequest) })}
                                                <input inputMode="numeric" placeholder={canRequest.toLocaleString("vi-VN")}
                                                    value={moneyText(amount)} onChange={e => onMoneyChange(e, setAmount)} />
                                            </label>
                                        ) : selected.length > 1 ? (
                                            <div className="tuition-multi-total">
                                                <ul>{selected.map(i => <li key={i.enrollmentId}><span>{i.className}</span><b>{money(canOf(i))}</b></li>)}</ul>
                                                <p><span>{t("sx.totalTransfer")}</span><b>{money(canRequest)}</b></p>
                                                <small className="sx-muted">{t("sx.multiNote")}</small>
                                            </div>
                                        ) : null}
                                        <label className="sx-field">
                                            {t("sx.transferRef")}
                                            <input maxLength={100} value={transferRef} onChange={e => setTransferRef(e.target.value)} placeholder="VD: FT2633..." />
                                        </label>
                                        <button type="button" className="sx-btn is-primary is-block" disabled={busy || selected.length === 0 || canRequest <= 0} onClick={submit}>
                                            <i className="fa-solid fa-paper-plane"></i> {busy ? t("sx.saving") : t("sx.iTransferred")}
                                        </button>
                                        {selected.length === 0 && <p className="sx-muted">{t("sx.pickOne")}</p>}
                                        {message && <p className={message.ok ? "sx-ok" : "sx-error"} role="status">{message.text}</p>}
                                        <p className="sx-muted">{t("sx.cashNote")}</p>
                                    </div>
                                )}
                            </div>
                        )}
                    </section>
                </div>

                <div className="col-12">
                    <div className="tuition-section-head">
                        <h2>{t("payHistory.title")}</h2>
                        <p>{t("sx.historyPaySub")}</p>
                    </div>
                    <PaymentHistory items={items} />
                </div>
            </div>

            {qrItems && <QrPaymentDialog items={qrItems} onClose={() => setQrItems(null)} onPaid={onQrPaid} />}
        </div>
    );
}
