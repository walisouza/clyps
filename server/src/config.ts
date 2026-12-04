import path from 'node:path';

function required(key: string): string {
  const v = process.env[key];
  if (!v) throw new Error(`Variável de ambiente ausente: ${key}`);
  return v;
}

/** Lê uma chave do .env sem espaços, quebra de linha do Windows (\r) ou aspas em volta. */
function secret(key: string): string {
  return (process.env[key] ?? '').trim().replace(/^(['"])(.*)\1$/, '$2').trim();
}

/** true se a chave ainda é o texto de exemplo das instruções. */
export const isPlaceholder = (v: string) => /cole_a_chave|cole_aqui|sua_chave|your[_-]?key/i.test(v);

function num(key: string, fallback: number): number {
  const v = Number(process.env[key]);
  return Number.isFinite(v) && v > 0 ? v : fallback;
}

export const config = {
  /** MOCK_AI=1 pula transcrição e LLM (gera dados falsos) para testar sem chaves. */
  get mock() {
    return process.env.MOCK_AI === '1';
  },

  port: num('PORT', 3000),
  /** Banco (SQLite), uploads e clipes ficam aqui. */
  dataDir: path.resolve(process.env.DATA_DIR || './data'),
  /** Build do app web servido pelo próprio servidor. */
  webDir: path.resolve(process.env.WEB_DIR || '../web/dist'),
  /** Por padrão só a primeira conta pode ser criada; ALLOW_SIGNUP=1 abre o cadastro. */
  get allowSignup() {
    return process.env.ALLOW_SIGNUP === '1';
  },

  // AssemblyAI: transcrição com tempo por palavra e, pela mesma chave, o LLM Gateway.
  get assemblyaiApiKey() {
    return secret('ASSEMBLYAI_API_KEY');
  },
  assemblyaiBaseUrl: process.env.ASSEMBLYAI_BASE_URL || 'https://api.assemblyai.com',

  /** Qual serviço transcreve: AssemblyAI se houver chave; senão, API compatível com OpenAI. */
  get sttProvider(): 'speaches' | 'assemblyai' | 'openai' | null {
    const forced = (process.env.STT_PROVIDER ?? '').trim().toLowerCase();
    if (forced === 'speaches' && this.speachesUrl) return 'speaches';
    if (forced === 'assemblyai' && this.assemblyaiApiKey) return 'assemblyai';
    if (forced === 'openai' && secret('STT_API_KEY')) return 'openai';
    if (this.speachesUrl) return 'speaches';
    if (this.assemblyaiApiKey) return 'assemblyai';
    if (secret('STT_API_KEY')) return 'openai';
    return null;
  },

  // Speaches: Whisper rodando na própria VPS (container "speaches" do docker compose). Sem chave nem custo.
  get speachesUrl() {
    return (process.env.SPEACHES_URL ?? '').trim().replace(/\/+$/, '');
  },
  get speachesModel() {
    return (process.env.SPEACHES_MODEL ?? '').trim() || 'Systran/faster-whisper-small';
  },

  // Auphonic: tratamento profissional de voz (ruído e eco), por clipe.
  get auphonicApiKey() {
    return secret('AUPHONIC_API_KEY');
  },
  auphonicBaseUrl: process.env.AUPHONIC_BASE_URL || 'https://auphonic.com',

  // Transcrição alternativa (API compatível com OpenAI /audio/transcriptions)
  get sttBaseUrl() {
    return process.env.STT_BASE_URL || 'https://api.openai.com/v1';
  },
  get sttApiKey() {
    return secret('STT_API_KEY') || required('STT_API_KEY');
  },
  get sttModel() {
    return process.env.STT_MODEL || 'whisper-1';
  },

  // LLM que escolhe os trechos e escreve as legendas.
  // Sem LLM_API_KEY, usa o LLM Gateway da AssemblyAI com a mesma chave da transcrição.
  /** true quando o LLM é o Gateway da AssemblyAI (autenticação sem "Bearer", sem response_format). */
  get llmViaAssemblyAI() {
    return !secret('LLM_API_KEY') && Boolean(this.assemblyaiApiKey);
  },
  get llmBaseUrl() {
    const custom = process.env.LLM_BASE_URL;
    // Um .env antigo traz LLM_BASE_URL da OpenAI; com a chave da AssemblyAI ele é ignorado.
    if (custom && !(this.llmViaAssemblyAI && /api\.openai\.com/.test(custom))) return custom;
    return this.llmViaAssemblyAI ? 'https://llm-gateway.assemblyai.com/v1' : 'https://api.openai.com/v1';
  },
  get llmApiKey() {
    return secret('LLM_API_KEY') || this.assemblyaiApiKey || required('LLM_API_KEY');
  },
  /** true se há um LLM configurado. Sem ele, os trechos são escolhidos sem IA de texto (energia + frases). */
  get llmConfigured() {
    return Boolean(secret('LLM_API_KEY') && (process.env.LLM_MODEL ?? '').trim()) || this.llmViaAssemblyAI;
  },
  get llmModel() {
    return process.env.LLM_MODEL || (this.llmViaAssemblyAI ? 'claude-sonnet-4-6' : required('LLM_MODEL'));
  },

  // Meta (Facebook e Instagram): publicar e agendar os clipes. App em developers.facebook.com.
  get metaAppId() {
    return secret('META_APP_ID');
  },
  get metaAppSecret() {
    return secret('META_APP_SECRET');
  },
  get metaConfigured() {
    return Boolean(this.metaAppId && this.metaAppSecret);
  },
  get metaGraphVersion() {
    return (process.env.META_GRAPH_VERSION ?? '').trim() || 'v25.0';
  },
  /** Endereços da Graph API (trocáveis só para teste). */
  get metaGraphUrl() {
    return (process.env.META_GRAPH_URL ?? '').trim().replace(/\/+$/, '') || 'https://graph.facebook.com';
  },
  get metaRuploadUrl() {
    return (process.env.META_RUPLOAD_URL ?? '').trim().replace(/\/+$/, '') || 'https://rupload.facebook.com';
  },
  get metaDialogUrl() {
    return (process.env.META_DIALOG_URL ?? '').trim().replace(/\/+$/, '') || 'https://www.facebook.com';
  },
  get metaScopes() {
    return (
      (process.env.META_SCOPES ?? '').trim() ||
      'pages_show_list,pages_read_engagement,pages_manage_posts,business_management,instagram_basic,instagram_content_publish'
    );
  },
  /** Endereço público do Clyps (ex.: https://clyps.wallie.site). Sem ele, usa o endereço da requisição. */
  get publicUrl() {
    return (process.env.PUBLIC_URL ?? '').trim().replace(/\/+$/, '');
  },

  /**
   * Estúdio: token que o Claude usa na API da ponte (/api/bridge) para pegar os pedidos de edição
   * avançada e devolver os arquivos. Vazio = ponte desligada. Gere com: openssl rand -hex 32
   */
  get bridgeToken() {
    return secret('BRIDGE_TOKEN');
  },

  maxDurationSeconds: num('MAX_DURATION_SECONDS', 4 * 3600),
  maxUploadBytes: num('MAX_UPLOAD_BYTES', 4 * 1024 ** 3),
  pollIntervalMs: num('POLL_INTERVAL_MS', 3000),
  creditsPerMinute: num('CREDITS_PER_MINUTE', 100),
  get enforceCredits() {
    return process.env.ENFORCE_CREDITS === '1';
  },
  captionFont: process.env.CAPTION_FONT || 'Inter',
  /** Modelo RNNoise usado no tratamento de voz "forte" (ausente = etapa pulada). */
  rnnoiseModel: process.env.RNNOISE_MODEL || '/usr/share/clyps/std.rnnn',
};
