import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import InstallButton from './components/InstallButton';
import { api, type User } from './lib/api';
import type { Features } from './lib/types';
import AccountPage from './pages/Account';
import ClipEditor from './pages/ClipEditor';
import History from './pages/History';
import JobDetail from './pages/JobDetail';
import Login from './pages/Login';
import Modelos from './pages/Modelos';
import NewClip from './pages/NewClip';
import Studio from './pages/Studio';
import Trends from './pages/Trends';

export function Logo() {
  return (
    <span className="logo" aria-label="Clyps">
      clyps<span className="logo-dot">.</span>
    </span>
  );
}

const I = (d: string) => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);

/** Itens da navegação (barra lateral no computador, abas no celular). `also` = outras rotas que contam como "dentro" do item. */
const NAV: { to: string; label: string; icon: JSX.Element; end?: boolean; also?: string[] }[] = [
  { to: '/', label: 'Início', end: true, icon: I('M3 11.5 12 4l9 7.5M5.5 10v9.5h13V10') },
  { to: '/modelos', label: 'Modelos', icon: I('M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z') },
  { to: '/em-alta', label: 'Trends', icon: I('M3 17l6-6 4 4 8-8M15 7h6v6') },
  { to: '/historico', label: 'Projetos', also: ['/jobs', '/clips'], icon: I('M3 7.5A1.5 1.5 0 0 1 4.5 6H10l2 2.5h7.5A1.5 1.5 0 0 1 21 10v8.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z') },
  { to: '/estudio', label: 'Estúdio', icon: I('M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM18.5 16l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z') },
  { to: '/conta', label: 'Conta', icon: I('M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20a7.5 7.5 0 0 1 15 0') },
];

function NavItems({ className }: { className: string }) {
  const { pathname } = useLocation();
  return (
    <>
      {NAV.map((n) => {
        const inside = n.also?.some((p) => pathname.startsWith(p)) ?? false;
        return (
          <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `${className}${isActive || inside ? ' active' : ''}`}>
            {n.icon}
            <span>{n.label}</span>
          </NavLink>
        );
      })}
    </>
  );
}

type Session = { user: User | null; signupOpen: boolean; mock?: boolean; features?: Features };

export default function App() {
  const [session, setSession] = useState<Session | undefined>(undefined);
  const [error, setError] = useState(false);
  const { pathname } = useLocation();
  // O editor de corte ocupa a tela toda (sem barra lateral nem abas), como um editor de vídeo.
  const editing = /^\/clips\/[^/]+\/editar/.test(pathname);

  useEffect(() => {
    api.me().then(setSession).catch(() => setError(true));
  }, []);

  if (error) return <main className="center-screen error">Não foi possível falar com o servidor.</main>;
  if (!session) return <main className="center-screen muted">Carregando…</main>;
  if (!session.user) {
    return <Login signupOpen={session.signupOpen} onAuth={(user) => setSession({ ...session, user, signupOpen: false })} />;
  }

  const user = session.user;
  async function logout() {
    await api.logout().catch(() => {});
    setSession({ ...session, user: null, signupOpen: false });
  }

  return (
    <div className={`app${editing ? ' editing' : ''}`}>
      <aside className="sidebar">
        <Link to="/" className="side-logo" aria-label="Clyps, início">
          <Logo />
        </Link>
        <nav className="side-nav" aria-label="Principal">
          <NavItems className="side-link" />
        </nav>
        <Link to="/" className="primary side-new">
          + Novo corte
        </Link>
        <div className="side-foot">
          <InstallButton />
          <span className="muted small side-email" title={user.email}>
            {user.email}
          </span>
          <button className="link" onClick={logout}>
            Sair
          </button>
        </div>
      </aside>
      <div className="app-main">
      <header className="mobilebar">
        <Link to="/" aria-label="Clyps, início">
          <Logo />
        </Link>
        <div className="account">
          <InstallButton />
          <button className="link" onClick={logout}>
            Sair
          </button>
        </div>
      </header>
      {session.mock && (
        <div className="mock-banner" role="status">
          <strong>Modo de teste.</strong> A transcrição e a escolha dos trechos são simuladas, por isso a legenda mostra
          sempre a mesma frase. Para cortes reais, configure as chaves de IA no <code>.env</code> da VPS e remova{' '}
          <code>MOCK_AI=1</code>.
        </div>
      )}
      {!session.mock && session.features && !session.features.transcription && (
        <div className="mock-banner" role="alert">
          <strong>Transcrição não configurada.</strong> O servidor não encontrou o Speaches nem uma chave de transcrição; os cortes vão falhar até isso ser configurado e o
          app reiniciado.
        </div>
      )}
      <main className={editing ? 'ed-host' : `page${(pathname.startsWith('/modelos') || pathname.startsWith('/em-alta') || pathname.startsWith('/historico')) ? ' wide' : ''}`}>
        <Routes>
          <Route path="/" element={<NewClip features={session.features} />} />
          <Route path="/modelos" element={<Modelos />} />
          <Route path="/historico" element={<History />} />
          <Route path="/em-alta" element={<Trends />} />
          <Route path="/estudio" element={<Studio />} />
          <Route path="/jobs/:id" element={<JobDetail />} />
          <Route path="/clips/:id/editar" element={<ClipEditor />} />
          <Route path="/conta" element={<AccountPage user={user} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      </div>
      <nav className="tabbar" aria-label="Principal">
        <NavItems className="tab" />
      </nav>
    </div>
  );
}
