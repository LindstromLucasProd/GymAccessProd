import { useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { AuthShell } from '../../components/AuthShell';
import { AuthCard } from '../../components/AuthCard';
import { Logo } from '../../components/Logo';
import { ThemeToggle } from '../../components/ThemeToggle';
import { useAuth } from '../../data/auth';
import '../student/student.css';

/** Acceso discreto para personal del gimnasio y administrador: email + contraseña (Supabase Auth). */
export default function StaffLogin() {
  const { role, isDoor, checking, login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  if (role) return <Navigate to="/admin" replace />;
  if (isDoor) return <Navigate to="/puerta" replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSending(true);
    setError(await login(email, password));
    setSending(false);
  };

  return (
    <AuthShell variant="personal">
      <div className="st-top">
        <div className="st-brand">
          <Logo kind="mark" height={34} />
          <span>Personal</span>
        </div>
        <ThemeToggle className="wk-theme" />
      </div>

      <AuthCard
        title="Ingreso del personal"
        description="Administrador o entrenador. Las cuentas las crea el administrador."
        action={<Link to="/">Alumnos</Link>}
        footer={
          <button className="wk-cta" form="staff-form" disabled={sending || checking}>
            {sending ? 'Entrando…' : 'Entrar'}
          </button>
        }
      >
        <form id="staff-form" className="staff-form" onSubmit={submit}>
          <label className="field">
            <span>Email</span>
            <input
              className="input"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoFocus
            />
          </label>
          <label className="field">
            <span>Contraseña</span>
            <input
              className="input"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
        </form>
      </AuthCard>
    </AuthShell>
  );
}
