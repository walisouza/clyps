import { useState, type FormEvent } from "react";
import { Logo } from "../App";
import InstallButton from "../components/InstallButton";
import { api, type User } from "../lib/api";

export default function Login({
  signupOpen,
  onAuth,
}: {
  signupOpen: boolean;
  onAuth: (user: User) => void;
}) {
  const [mode, setMode] = useState<"in" | "up">(signupOpen ? "up" : "in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { user } =
        mode === "in"
          ? await api.login(email, password)
          : await api.signup(email, password);
      onAuth(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Algo deu errado.");
      setBusy(false);
    }
  }

  return (
    <main className="auth-shell">
      <section className="auth-story">
        <Logo />
        <span className="auth-kicker">CORTES QUE MOVEM SEU CONTEÚDO</span>
        <h1>
          Vídeo longo.
          <br />
          Cortes prontos.
          <br />
          <span>Mais alcance.</span>
        </h1>
        <p>
          O Clyps transcreve, escolhe os melhores trechos e entrega cada clipe
          reenquadrado e legendado, pronto para postar.
        </p>
        <small>Cortes · Legendas · Publicação · Estúdio com Adobe</small>
        <div className="auth-install">
          <InstallButton />
        </div>
      </section>
      <section className="auth-panel">
        <form className="auth-card" onSubmit={submit}>
          <h2>
            {mode === "up"
              ? "Crie a conta de administrador."
              : "Seu próximo corte começa aqui."}
          </h2>
          <p className="muted small">
            {mode === "up"
              ? "A primeira conta criada administra as outras."
              : "Entre na sua conta para acessar o Clyps."}
          </p>
          <label>
            E-mail
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label>
            Senha
            <input
              type="password"
              required
              minLength={8}
              autoComplete={mode === "in" ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {error && <p className="error">{error}</p>}
          <button className="primary" disabled={busy}>
            {busy
              ? "Aguarde…"
              : mode === "in"
                ? "Entrar no Clyps"
                : "Criar conta"}
          </button>
          {signupOpen && (
            <button
              type="button"
              className="link"
              onClick={() => setMode(mode === "in" ? "up" : "in")}
            >
              {mode === "in" ? "Criar uma conta" : "Já tenho conta"}
            </button>
          )}
          <p className="muted small legal-links">
            <a href="/privacidade">Privacidade</a> ·{" "}
            <a href="/termos">Termos</a> ·{" "}
            <a href="/exclusao-de-dados">Exclusão de dados</a>
          </p>
        </form>
      </section>
    </main>
  );
}
