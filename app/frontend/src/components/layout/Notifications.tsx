import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { NotificationCount, NotificationTexts, NotificationToast } from "./useNotifications";
import "./Notifications.css";

const BellIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8" /><path d="M10 20a2 2 0 0 0 4 0" />
  </svg>
);

/** Huy hiệu đỏ đếm số; không hiện khi 0 */
export function NotificationBadge({ count, className = "" }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return <span className={`notif-badge ${className}`.trim()} aria-hidden="true">{count > 99 ? "99+" : count}</span>;
}

/** Chuông ở header: tổng số đỏ + danh sách mục có yêu cầu mới */
export function NotificationBell({ counts, total, texts }: { counts: NotificationCount[]; total: number; texts: NotificationTexts }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [open]);

  const active = counts.filter(c => c.count > 0);
  return (
    <div className="notif-bell" ref={box}>
      <button type="button" className={`notif-bell__button${total > 0 ? " has-new" : ""}`} aria-haspopup="true" aria-expanded={open}
        aria-label={total > 0 ? `${texts.bell} (${texts.newCount(total)})` : texts.bell} title={texts.bell}
        onClick={() => setOpen(v => !v)}>
        <BellIcon />
        <NotificationBadge count={total} className="notif-badge--corner" />
      </button>
      {open && (
        <div className="notif-bell__panel" role="menu" aria-label={texts.bell}>
          <strong className="notif-bell__title">{texts.bell}</strong>
          {active.length === 0 ? <p className="notif-bell__empty">{texts.empty}</p> : (
            <ul>
              {active.map(c => (
                <li key={c.key}>
                  <Link role="menuitem" to={c.path} onClick={() => setOpen(false)}>
                    <span>{texts.labels[c.key] ?? c.key}</span>
                    <NotificationBadge count={c.count} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <span className="notif-sr" role="status" aria-live="polite">{total > 0 ? `${texts.bell}: ${texts.newCount(total)}` : ""}</span>
    </div>
  );
}

/** Pop-up đỏ góc phải khi có yêu cầu mới đến lúc đang mở trang */
export function NotificationToasts({ toasts, onDismiss, texts }: { toasts: NotificationToast[]; onDismiss: (id: number) => void; texts: NotificationTexts }) {
  if (toasts.length === 0) return null;
  return (
    <div className="notif-toasts">
      {toasts.map(t => (
        <div key={t.id} className="notif-toast" role="alert">
          <BellIcon />
          <span className="notif-toast__text">{texts.toast(texts.labels[t.key] ?? t.key, t.added)}</span>
          <Link className="notif-toast__open" to={t.path} onClick={() => onDismiss(t.id)}>{texts.open}</Link>
          <button type="button" className="notif-toast__close" aria-label={texts.close} onClick={() => onDismiss(t.id)}>×</button>
        </div>
      ))}
    </div>
  );
}
