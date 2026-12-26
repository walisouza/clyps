import assert from 'node:assert/strict';
import { test } from 'node:test';
import { run } from '../src/exec.js';
import { explainYtError } from '../src/ytErrors.js';

const cases: Array<[string, string, RegExp]> = [
  ['bot', "ERROR: [youtube] abc: Sign in to confirm you’re not a bot. Use --cookies-from-browser or --cookies for the authentication", /bloqueou o acesso/],
  ['idade', 'ERROR: [youtube] abc: Sign in to confirm your age. This video may be inappropriate for some users. Use --cookies', /restrição de idade/],
  ['privado', "ERROR: [youtube] abc: Private video. Sign in if you've been granted access to this video", /privado/],
  ['limite', "ERROR: [youtube] abc: This content isn't available, try again later. The current session has been rate-limited by YouTube", /limitou os acessos/],
  ['país', 'ERROR: [youtube] abc: Video unavailable. The uploader has not made this video available in your country', /país/],
  ['removido', 'ERROR: [youtube] abc: Video unavailable. This video has been removed by the uploader', /não está disponível/],
  ['link sem vídeo', 'ERROR: Unsupported URL: https://example.com/login', /Não encontramos um vídeo/],
  ['formato', 'ERROR: [youtube] abc: Requested format is not available. Use --list-formats', /não liberou/],
  ['desconhecido', 'ERROR: algo novo', /Não foi possível ler/],
];
for (const [name, raw, expected] of cases) {
  test(`explica: ${name}`, () => assert.match(explainYtError(new Error(`yt-dlp saiu com código 1: ${raw}`)), expected));
}

test('estouro de tempo vira mensagem de demora', async () => {
  const err = await run('sleep', ['5'], 50).catch((e) => e);
  assert.match(explainYtError(err), /demorou demais/);
});
