import { useState } from 'react';
import { useInstall } from '../lib/pwa';

export default function InstallButton({ className = 'install-btn' }: { className?: string }) {
  const { canPrompt, needsIOSHelp, install } = useInstall();
  const [iosHelp, setIosHelp] = useState(false);

  if (!canPrompt && !needsIOSHelp) return null;

  return (
    <>
      <button type="button" className={className} onClick={() => (canPrompt ? void install() : setIosHelp(true))}>
        <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
          <path d="M12 3v12m0 0-5-5m5 5 5-5M5 21h14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Instalar app
      </button>
      {iosHelp && (
        <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setIosHelp(false)}>
          <div className="modal card" role="dialog" aria-modal="true" aria-labelledby="ios-install-title">
            <div className="modal-head">
              <h2 id="ios-install-title">Instalar o Clyps no iPhone</h2>
              <button type="button" className="link" onClick={() => setIosHelp(false)}>
                Fechar
              </button>
            </div>
            <ol className="install-steps">
              <li>
                Toque no botão <strong>Compartilhar</strong> do Safari (o quadrado com a seta para cima).
              </li>
              <li>
                Role a lista e toque em <strong>Adicionar à Tela de Início</strong>.
              </li>
              <li>
                Toque em <strong>Adicionar</strong>. O Clyps aparece na tela como um app.
              </li>
            </ol>
          </div>
        </div>
      )}
    </>
  );
}
