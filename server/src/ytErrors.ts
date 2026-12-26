/** Erro do yt-dlp que estourou o tempo (o processo foi encerrado sem escrever o motivo). */
export const TIMEOUT_MARK = 'tempo esgotado';

const FALLBACK_FILE = 'Se preferir, baixe o arquivo e envie pela aba "Arquivo".';

/** Do mais específico para o mais genérico: a primeira regra que casar vence. */
const RULES: Array<[RegExp, string]> = [
  [/confirm your age|age.?restricted|age.?verification/i,
    'Esse vídeo tem restrição de idade. Envie os cookies do navegador de uma conta que possa assistir a ele.'],
  [/not a bot|captcha/i,
    `O YouTube bloqueou o acesso do nosso servidor a esse vídeo (o vídeo pode ser público). Envie os cookies do navegador para liberar. ${FALLBACK_FILE}`],
  [/rate.?limit|HTTP Error 429|Too Many Requests/i,
    `O site limitou os acessos do nosso servidor por enquanto. Tente de novo em cerca de uma hora. ${FALLBACK_FILE}`],
  [/private video|video is private/i,
    'Esse vídeo é privado. Deixe-o público ou envie os cookies do navegador de uma conta com acesso.'],
  [/members.?only|join this channel|available to this channel's members/i,
    'Esse vídeo é só para membros do canal. Envie os cookies do navegador de uma conta que seja membro.'],
  [/premieres? in|live event will begin|is upcoming/i, 'Esse vídeo ainda não foi ao ar. Tente de novo depois da estreia.'],
  [/not (?:made this video )?available in your country|geo.?restrict|not available from your location/i,
    `Esse vídeo não está liberado no país do nosso servidor. ${FALLBACK_FILE}`],
  [/has been removed|account.*terminated|video (?:is )?unavailable|does not exist|HTTP Error 404/i,
    'Esse vídeo não está disponível. Ele pode ter sido removido, ou o link está errado.'],
  [/unsupported url/i, 'Não encontramos um vídeo nesse link. Confira se ele abre direto na página do vídeo.'],
  [/drm/i, 'Esse vídeo tem proteção contra cópia (DRM) e não pode ser baixado.'],
  [/login required|log ?in|sign in|cookies/i,
    'Esse vídeo exige login. Envie os cookies do navegador de uma conta que possa assistir a ele.'],
  [new RegExp(`${TIMEOUT_MARK}|timed out`, 'i'), 'O site demorou demais para responder. Tente de novo em instantes.'],
  [/requested format is not available|only images are available|HTTP Error 403/i,
    `O site não liberou o vídeo para o nosso servidor. ${FALLBACK_FILE}`],
];

/** Traduz a saída do yt-dlp para o motivo que a pessoa vê. O texto original só vai para o log. */
export function explainYtError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  // Só as linhas de erro: o resto (avisos, link) pode ter palavras que confundem as regras.
  const errors = raw.split('\n').flatMap((l) => l.match(/ERROR: .*/)?.[0] ?? []);
  const text = (errors.length ? errors.join('\n') : raw).replace(/[’‘]/g, "'");
  return RULES.find(([re]) => re.test(text))?.[1] ?? `Não foi possível ler esse link agora. Confira o link e tente de novo. ${FALLBACK_FILE}`;
}

/** Registra o erro completo no log do servidor e devolve a mensagem para a pessoa. */
export function reportYtError(where: string, err: unknown): string {
  console.error(`[yt-dlp] ${where}:`, err instanceof Error ? err.message : err);
  return explainYtError(err);
}
