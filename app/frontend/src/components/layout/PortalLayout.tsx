import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink } from "react-router-dom";

// Khung dùng chung cho cổng Giáo viên / Học viên: tái dùng đúng component + CSS của Admin
// (sidebar nhóm, header, nút đăng xuất góc phải, token --admin-*) để 3 vai trò nhìn giống nhau.
import Icon from "../../pages/admin/Components/Ui/Icon";
import Button, { IconButton } from "../../pages/admin/Components/Ui/Button";
import Dialog from "../../pages/admin/Components/Ui/Dialog";
import AdminAvatar from "../../pages/admin/Components/Ui/AdminAvatar";
import type { IconName } from "../../pages/admin/Components/Ui/types";

import "../../pages/admin/Components/Ui/AdminTokens.css";
import "../../pages/admin/Components/Ui/AdminUi.css";
import "../../pages/admin/Components/Ui/AdminPanels.css";
import "../../pages/admin/Layout/AdminLayout.css";
import "../../pages/admin/Components/Header/Header.css";
import "../../pages/admin/Components/Sidebar/Sidebar.css";
import "./PortalLayout.css";

/** Icon Admin + vài icon riêng cho cổng GV/HV (cùng nét vẽ 24px, stroke 1.8). */
export type PortalIconName = IconName | "clock" | "attendance" | "message" | "user";

const extraShapes: Record<Exclude<PortalIconName, IconName>, ReactNode> = {
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  attendance: <><rect x="4" y="4" width="16" height="17" rx="2" /><path d="M8 2v4M16 2v4M4 10h16M9 15l2 2 4-4" /></>,
  message: <path d="M4 5h16v11H9l-5 4Z" />,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
};

export function PortalIcon({ name }: { name: PortalIconName }) {
  if (name in extraShapes) {
    return (
      <svg className="admin-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        {extraShapes[name as keyof typeof extraShapes]}
      </svg>
    );
  }
  return <Icon name={name as IconName} />;
}

/** Hàng "Thao tác nhanh" — cùng markup/CSS với QuickActions của Admin, nhưng cho chọn icon. */
export function PortalQuickActions({ title, actions }: { title: string; actions: { label: string; to: string; icon: PortalIconName; primary?: boolean }[] }) {
  return (
    <section className="admin-quick-actions" aria-label={title}>
      <h2>{title}</h2>
      <div className="admin-quick-actions-list">
        {actions.map(action => (
          <Button key={action.to} to={action.to} variant={action.primary ? "primary" : "secondary"}>
            <span className="portal-button-content"><PortalIcon name={action.icon} />{action.label}</span>
          </Button>
        ))}
      </div>
    </section>
  );
}

export interface PortalNavGroup {
  label: string;
  items: { label: string; path: string; icon: PortalIconName }[];
}

export interface PortalLogoutConfirm {
  title: string;
  message: string;
  cancelLabel: string;
}

interface PortalLayoutProps {
  /** class riêng của vai trò (vd "teacher-layout") — CSS cũ của trang vẫn bám được */
  className?: string;
  brandSubtitle: string;
  footerSubtitle: string;
  navLabel: string;
  groups: PortalNavGroup[];
  title: string;
  subtitle?: ReactNode;
  account: { name: string; email?: string; avatarUrl?: string | null; profilePath: string; profileLabel: string };
  /** chèn thêm vào cụm tài khoản bên phải header (vd nút đổi ngôn ngữ) */
  headerExtra?: ReactNode;
  menuLabel: string;
  /** tiêu đề drawer menu trên mobile (vd "Menu giáo viên") */
  drawerTitle: string;
  logoutLabel: string;
  onLogout: () => void;
  /** có thì hỏi lại trước khi đăng xuất */
  logoutConfirm?: PortalLogoutConfirm;
  children: ReactNode;
}

function PortalSidebar({ groups, navLabel, brandSubtitle, footerSubtitle, drawer = false, onNavigate }: Pick<PortalLayoutProps, "groups" | "navLabel" | "brandSubtitle" | "footerSubtitle"> & { drawer?: boolean; onNavigate?: () => void }) {
  return (
    <aside className={`admin-sidebar ${drawer ? "admin-sidebar--drawer" : "admin-sidebar--desktop"}`}>
      {!drawer && (
        <div className="admin-sidebar-brand">
          <span className="admin-brand-mark" aria-hidden="true">H</span>
          <div><strong>HaDI</strong><p>{brandSubtitle}</p></div>
        </div>
      )}
      <nav className="admin-sidebar-menu" aria-label={navLabel}>
        {groups.map(group => (
          <section className="admin-menu-group" key={group.label} aria-label={group.label}>
            <h2>{group.label}</h2>
            {group.items.map(item => (
              <NavLink key={item.path} to={item.path} onClick={onNavigate} className={({ isActive }) => `admin-sidebar-link${isActive ? " is-active" : ""}`}>
                <PortalIcon name={item.icon} />
                <span>{item.label}</span>
              </NavLink>
            ))}
          </section>
        ))}
      </nav>
      <div className="admin-sidebar-footer"><strong>HaDI English Center</strong><span>{footerSubtitle}</span></div>
    </aside>
  );
}

export default function PortalLayout(props: PortalLayoutProps) {
  const { className = "", title, subtitle, account, headerExtra, menuLabel, drawerTitle, logoutLabel, onLogout, logoutConfirm, children } = props;
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  // Giống Admin: lên màn hình rộng thì tự đóng drawer
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 48.001em)");
    const closeOnDesktop = () => { if (desktop.matches) setMenuOpen(false); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  return (
    <div className={`admin-layout portal-layout ${className}`.trim()}>
      <a className="admin-skip-link" href="#portal-main-content">Đến nội dung chính</a>
      <PortalSidebar {...props} />
      <Dialog open={menuOpen} title={drawerTitle} className="admin-nav-drawer" onClose={() => setMenuOpen(false)}>
        <PortalSidebar {...props} drawer onNavigate={() => setMenuOpen(false)} />
      </Dialog>

      <div className="admin-main">
        <header className="admin-header">
          <div className="admin-header-heading">
            <IconButton className="admin-menu-toggle" icon="menu" label={menuLabel} aria-expanded={menuOpen} aria-haspopup="dialog" onClick={() => setMenuOpen(true)} />
            <div className="admin-header-title">
              <h1>{title}</h1>
              {subtitle && <p>{subtitle}</p>}
            </div>
          </div>
          <div className="admin-header-account">
            {headerExtra}
            <Link className="admin-avatar-trigger" to={account.profilePath} aria-label={account.profileLabel} tabIndex={-1}>
              <AdminAvatar className="admin-user-avatar" url={account.avatarUrl} name={account.name || "?"} />
            </Link>
            <Button className="admin-profile-trigger" variant="ghost" to={account.profilePath} aria-label={`${account.profileLabel}: ${account.name}`}>
              <span className="admin-user-info"><strong title={account.name}>{account.name}</strong>{account.email && <span title={account.email}>{account.email}</span>}</span>
            </Button>
            <Button className="admin-header-logout" variant="ghost" icon="logout" onClick={() => (logoutConfirm ? setConfirmOpen(true) : onLogout())}>{logoutLabel}</Button>
          </div>
        </header>

        <main className="admin-content portal-content" id="portal-main-content" tabIndex={-1}>
          {children}
        </main>
      </div>

      {logoutConfirm && (
        <Dialog
          open={confirmOpen}
          title={logoutConfirm.title}
          onClose={() => setConfirmOpen(false)}
          footer={<>
            <Button autoFocus onClick={() => setConfirmOpen(false)}>{logoutConfirm.cancelLabel}</Button>
            <Button variant="danger" icon="logout" onClick={() => { setConfirmOpen(false); onLogout(); }}>{logoutLabel}</Button>
          </>}
        >
          <p className="portal-dialog-text">{logoutConfirm.message}</p>
        </Dialog>
      )}
    </div>
  );
}
