# Clyps como app (PWA)

O Clyps pode ser instalado como app, sem loja, direto de https://clyps.wallie.site.

- **Android (Chrome)** e **computador (Chrome ou Edge)**: aparece o botão **Instalar app** no topo do Clyps (e na tela de login). Também dá pelo menu do navegador: "Instalar Clyps".
- **iPhone/iPad (Safari)**: o botão **Instalar app** mostra o passo a passo: Compartilhar → Adicionar à Tela de Início.

Instalado, o Clyps abre em janela própria, com ícone, sem barra de endereço.

## O que vem junto

- **Compartilhar para o Clyps (Android)**: no YouTube ou Instagram, toque em Compartilhar e escolha Clyps. O link já entra no "Novo corte".
- **Atalhos**: segurar o ícone mostra Novo corte, Histórico e Estúdio.
- **Sem internet**: abre a última tela guardada (ou um aviso de "Sem conexão"). Os cortes continuam precisando do servidor.

## Arquivos

- `web/public/manifest.webmanifest`: nome, cores, ícones, atalhos e o "Compartilhar".
- `web/public/sw.js`: service worker. Nunca guarda `/api`; páginas vêm da rede primeiro, então cada deploy chega no app sozinho.
- `web/public/icons/`: ícones (os `.svg` são a fonte dos `.png`).
- `web/src/lib/pwa.ts` e `web/src/components/InstallButton.tsx`: registro e botão de instalar.
- O servidor manda `sw.js` e o manifesto com `Cache-Control: no-cache` (`server/src/api.ts`).

Se mudar o `sw.js` de um jeito que quebre o cache antigo, troque `VERSION` lá dentro.
