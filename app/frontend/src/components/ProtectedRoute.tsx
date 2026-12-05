import { Navigate, useLocation } from "react-router-dom";
import type { ReactNode } from "react";
import type { UserRole } from "../types";
import { useAuth } from "../context/AuthContext";
import { loginPath } from "../data/publicPaths";

interface Props {
  role?: UserRole;
  children: ReactNode;
}

export default function ProtectedRoute({ role, children }: Props) {
  const { user } = useAuth();
  const { pathname, search, hash } = useLocation();
  // Chưa đăng nhập: sang /login, đăng nhập xong quay lại đúng trang đang mở
  if (!user) return <Navigate to={loginPath({ returnTo: pathname + search + hash })} replace />;
  if (role && user.role !== role) return <Navigate to="/" replace />;
  return <>{children}</>;
}