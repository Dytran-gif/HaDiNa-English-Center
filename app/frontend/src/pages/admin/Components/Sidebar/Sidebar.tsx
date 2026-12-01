import { Link, NavLink } from "react-router-dom";
import { adminSidebarMenuGroups } from "../../../../data/AdminData/sidebarMenuItems";
import Icon from "../Ui/Icon";
import "./Sidebar.css";
import { NotificationBadge } from "../../../../components/layout/Notifications";
export default function Sidebar({ drawer = false, onNavigate, countFor }: { drawer?: boolean; onNavigate?: () => void; countFor?: (path: string) => number }) {
  return <aside className={`admin-sidebar ${drawer ? "admin-sidebar--drawer" : "admin-sidebar--desktop"}`}>
    {!drawer && <Link to="/admin/dashboard" className="admin-sidebar-brand" aria-label="HaDI English Center: về Dashboard quản trị"><span className="admin-brand-mark" aria-hidden="true">H</span><div><strong>HaDI</strong><p>English Center</p></div></Link>}
    <nav className="admin-sidebar-menu" aria-label="Điều hướng quản trị">
      {adminSidebarMenuGroups.map(group => <section className="admin-menu-group" key={group.label} aria-label={group.label}><h2>{group.label}</h2>{group.items.map(item => <NavLink key={item.path} to={item.path} onClick={onNavigate} className={({ isActive }) => `admin-sidebar-link${isActive ? " is-active" : ""}`}><Icon name={item.icon}/><span>{item.label}</span><NotificationBadge count={countFor?.(item.path) ?? 0}/></NavLink>)}</section>)}
    </nav>
    <div className="admin-sidebar-footer"><strong>HaDI English Center</strong><span>Không gian quản trị</span></div>
  </aside>;
}
