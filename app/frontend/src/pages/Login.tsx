import { useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import PageShell from "../components/layout/PageShell";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import { InputField } from "../components/ui/FormField";
import useCenterSettings from "../services/useCenterSettings";
import { siteName } from "../data/siteConfig";
import { PORTAL, portalPath, registerPath, safeReturnTo } from "../data/publicPaths";
import "./Auth.css";

export default function Login() {
  const [params] = useSearchParams();
  const chosenCourse = Number(params.get("course"));
  const validCourse = Number.isSafeInteger(chosenCourse) && chosenCourse > 0;
  // Trang đang mở trước khi bị đưa sang đăng nhập (ProtectedRoute gắn ?returnTo=); đường dẫn tiếng Việt cũ vẫn nhận
  const returnTo = params.get("returnTo");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const [busy, setBusy] = useState(false);

  const { loginApi } = useAuth();
  const { center } = useCenterSettings();
  const navigate = useNavigate();

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (email === "" || password === "") {
      setError("Vui lòng nhập đầy đủ email và mật khẩu.");
      return;
    }

    setBusy(true); setError("");
    try {
      const user = await loginApi(email, password);
      const back = safeReturnTo(returnTo, user.role);
      navigate(back ?? (user.role === "student" && validCourse ? `${portalPath("courses")}?tab=browse&course=${chosenCourse}` : PORTAL), { replace: true });
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Không đăng nhập được."); }
    finally { setBusy(false); }
  }

  return (
    <PageShell>
      <div className="auth-page container">
        <Card className="auth-card">
          <span className="kicker">{center?.name ?? siteName}</span>
          <h1>Đăng nhập</h1>

          <form onSubmit={handleSubmit} noValidate>
            <InputField
              label="Email"
              id="login-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <InputField
              label="Mật khẩu"
              id="login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <p className="auth-error" role="alert">{error}</p>
            <Button type="submit" variant="primary" disabled={busy} className="auth-submit">
              {busy ? "Đang đăng nhập…" : "Đăng nhập"}
            </Button>
          </form>

          <p className="auth-switch">
            Chưa có tài khoản? <Button to={registerPath({ course: validCourse ? chosenCourse : null, returnTo })} variant="ghost">Đăng ký</Button>
          </p>
        </Card>
      </div>
    </PageShell>
  );
}
