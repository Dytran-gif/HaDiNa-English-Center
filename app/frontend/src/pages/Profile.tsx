import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { loginPath, paths, portalPath } from "../data/publicPaths";
export default function Profile() {
  const { user, token } = useAuth();
  if (!user || !token) return <Navigate to={loginPath({ returnTo: paths.account })} replace/>;
  const target = portalPath(user.role === "student" ? "dashboard" : "profile");
  return <Navigate to={target} replace/>;
}
