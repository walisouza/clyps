// Ganchos montados por modelo de texto local (sem IA): sorteia uma frase e encaixa o assunto.
const FRASES = [
  'Ninguém está falando sobre {assunto}…',
  'O que {assunto} tem a ver com a sua fé?',
  'Se você viu {assunto} hoje, assista até o fim.',
  'Todo mundo comenta {assunto}, mas ninguém lembra do que a Bíblia diz.',
  'Pare de rolar a tela: {assunto} e a palavra que Deus tem para você.',
  'E se {assunto} for um sinal para você?',
  '3 coisas que {assunto} pode te ensinar sobre Deus.',
  'Você viu {assunto}? Veja o que isso muda na sua vida com Deus.',
];

export function ganchoParaAssunto(assunto: string, hashtag: string): string {
  const frase = FRASES[Math.floor(Math.random() * FRASES.length)].replace('{assunto}', assunto);
  return hashtag ? `${frase}\n${hashtag}` : frase;
}

export async function copiar(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    return false;
  }
}
