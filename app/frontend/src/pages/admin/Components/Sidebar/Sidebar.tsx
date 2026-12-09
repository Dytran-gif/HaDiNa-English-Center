import { Link, NavLink } from "react-router-dom";
import { adminSidebarMenuGroups } from "../../../../data/AdminData/sidebarMenuItems";
import Icon from "../Ui/Icon";
import "./Sidebar.css";
import { NotificationBadge } from "../../../../components/layout/Notifications";
import useBrandName, { brandInitial } from "../../../../services/useBrandName";
export default function Sidebar({ drawer = false, onNavigate, countFor }: { drawer?: boolean; onNavigate?: () => void; countFor?: (path: string) => number }) {
  const brand = useBrandName();   // tên + chữ cái logo lấy từ Cài đặt trung tâm
  return <aside className={`admin-sidebar ${drawer ? "admin-sidebar--drawer" : "admin-sidebar--desktop"}`}>
    {!drawer && <Link to="/portal/dashboard" className="admin-sidebar-brand" aria-label={`${brand}: về Dashboard quản trị`}><span className="admin-brand-mark" aria-hidden="true">{brandInitial(brand)}</span><div><strong title={brand}>{brand}</strong><p>Cổng quản trị</p></div></Link>}
    <nav className="admin-sidebar-menu" aria-label="Điều hướng quản trị">
      {adminSidebarMenuGroups.map(group => <section className="admin-menu-group" key={group.label} aria-label={group.label}><h2>{group.label}</h2>{group.items.map(item => <NavLink key={item.path} to={item.path} onClick={onNavigate} className={({ isActive }) => `admin-sidebar-link${isActive ? " is-active" : ""}`}><Icon name={item.icon}/><span>{item.label}</span><NotificationBadge count={countFor?.(item.path) ?? 0}/></NavLink>)}</section>)}
    </nav>
    <div className="admin-sidebar-footer"><strong>{brand}</strong><span>Không gian quản trị</span></div>
  </aside>;
}
