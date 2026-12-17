import type { CleanKind, Framing } from './framing';
export type JobStatus = 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled';

export type JobOptions = {
  language: 'pt' | 'en' | 'es';
  maxClips: number;
  clipLength: 'short' | 'medium' | 'long';
  aspect: '9:16' | '1:1' | '4:5' | 'original';
  layout: 'fill' | 'blur';
  captionStyle: 'karaoke' | 'bold' | 'minimal' | 'pregacao' | 'impacto' | 'limpo' | 'jovem' | 'cinema' | 'none';
  captionPosition: 'bottom' | 'center' | 'top';
  highlightColor: string;
  captionSize: 'small' | 'medium' | 'large';
  captionTone?: 'escuro' | 'meio' | 'claro';
  audioEnhance: 'off' | 'light' | 'strong' | 'auphonic';
  context?: string;
};

export type Job = {
  id: string;
  status: JobStatus;
  stage: string | null;
  progress: number;
  source_type: 'url' | 'upload';
  source_url: string | null;
  title: string | null;
  duration_seconds: number | null;
  options: Partial<JobOptions>;
  error: string | null;
  notice: string | null;
  created_at: string;
};

export type Features = {
  auphonic: boolean;
  transcription: 'speaches' | 'assemblyai' | 'openai' | null;
  textAi?: boolean;
  meta?: boolean;
  /** Estúdio: ponte com o Claude ligada (BRIDGE_TOKEN no servidor). */
  studio?: boolean;
};

export type StudioOperation = { id: string; label: string; description: string };
export type StudioStatus = 'pending' | 'working' | 'done' | 'failed' | 'cancelled';
export type StudioResult = { id: string; label: string; mime: string; size: number; createdAt: string };
export type StudioRequest = {
  id: string;
  clipId: string;
  operations: string[];
  instructions: string;
  status: StudioStatus;
  note: string | null;
  error: string | null;
  createdAt: string;
  completedAt: string | null;
  results: StudioResult[];
};

export type Clip = {
  id: string;
  idx: number;
  title: string;
  reason: string | null;
  score: number | null;
  start_ms: number;
  end_ms: number;
  transcript: string | null;
  aspect: string;
  post_caption: string | null;
  energy: number | null;
  version: number;
  rerendering: boolean;
  render_error: string | null;
  editable: boolean;
};

export type CaptionSettings = {
  enabled: boolean;
  style: 'karaoke' | 'bold' | 'minimal' | 'pregacao' | 'impacto' | 'limpo' | 'jovem' | 'cinema';
  position: 'bottom' | 'center' | 'top';
  highlightColor: string;
  size: 'small' | 'medium' | 'large';
  /** Só no template Pregação. */
  tone?: 'escuro' | 'meio' | 'claro';
  lineGap?: number;
  /** Templates: vinheta (0–150%), brilho (−30 a 30) e escurecimento do gancho (0–90%). */
  vignette?: number;
  brightness?: number;
  hookDim?: number;
  /** Templates: LUT ('auto', 'none' ou o nome do LUT), intensidade, correção automática e texto atrás da pessoa. */
  lut?: string;
  lutStrength?: number;
  autoColor?: boolean;
  behind?: boolean;
};

export type Word = { word: string; start: number; end: number };
export type Segment = { start: number; end: number; text: string };

export type EditorData = {
  clip: {
    id: string;
    jobId: string;
    title: string;
    postCaption: string | null;
    startMs: number;
    endMs: number;
    version: number;
    rerendering: boolean;
    aspect: string;
    position: number;
    total: number;
  };
  clean: { startMs: number; endMs: number };
  captions: CaptionSettings;
  framing: Framing;
  cleanKind: CleanKind;
  segments: Segment[];
  /** Texto de cada trecho já com o dicionário pessoal aplicado. */
  suggested: string[];
  dictionary: Record<string, string>;
  /** Palavras-chave escolhidas à mão (null = automáticas). */
  keywords: string[] | null;
  words: Word[];
};

export type KeywordChip = { form: string; label: string; auto: boolean; count: number };

export type VideoPreview = {
  title: string;
  duration: number;
  thumbnail: string | null;
  uploader: string | null;
  site: string | null;
  tooLong: boolean;
};

export const STATUS_LABEL: Record<JobStatus, string> = {
  queued: 'Na fila',
  processing: 'Processando',
  completed: 'Pronto',
  failed: 'Falhou',
  cancelled: 'Cancelado',
};

export const STAGE_LABEL: Record<string, string> = {
  starting: 'Iniciando',
  downloading: 'Baixando o vídeo',
  analyzing: 'Medindo a energia do áudio',
  preparing_stt: 'Preparando a transcrição (na primeira vez baixa o modelo)',
  transcribing: 'Transcrevendo a fala',
  selecting: 'Escolhendo os melhores trechos',
  enhancing: 'Tratando a voz no Auphonic',
  rendering: 'Renderizando os clipes',
  done: 'Concluído',
};

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
    : `${m}:${String(sec).padStart(2, '0')}`;
}

export type Network = 'instagram' | 'facebook';
export type PostStatus = 'scheduled' | 'publishing' | 'published' | 'failed' | 'cancelled';
export type Post = {
  id: string;
  account: string | null;
  clipId: string;
  network: Network;
  pageId: string;
  caption: string;
  scheduledAt: string;
  status: PostStatus;
  permalink: string | null;
  error: string | null;
  createdAt: string;
  publishedAt: string | null;
  resultId: string | null;
  version: string;
};
export type MetaAccount = {
  pageId: string;
  pageName: string;
  pagePicture: string | null;
  instagram: { id: string; username: string | null; picture: string | null } | null;
  updatedAt: string;
};
export type MetaStatus = { configured: boolean; callbackUrl: string; accounts: MetaAccount[] };

export type TrendNews = { title: string; url: string; source: string };
export type Trend = { title: string; traffic: string; startedAt: string | null; picture: string | null; news: TrendNews[]; niche: boolean; hashtag: string };
export type NicheQuery = { query: string; value: string; kind: 'rising' | 'top'; seed: string; hashtag: string };
export type TrendsData = {
  geo: string;
  niche: { name: string; seeds: string[] };
  trending: Trend[];
  nicheQueries: NicheQuery[];
  trendingAt: string | null;
  nicheAt: string | null;
  trendingError: string | null;
  nicheError: string | null;
  refreshing: boolean;
};
export type EstiloEmAlta = { modeloId: string; nome: string; categoria: ModeloCategoria; motivo: string; previewUrl: string; previewPronto: boolean };
export type EstilosData = { atualizadoEm: string | null; estilos: EstiloEmAlta[] };
export type Gancho = { tipo: string; texto: string };
export type GanchosData = { atualizadoEm: string | null; ganchos: Gancho[] };
export type HashtagSuggestion = { tag: string; reason: 'em alta' | 'nicho em alta' | 'nicho' };

export type ModeloCategoria = 'cor' | 'texto' | 'ritmo' | 'formato' | 'igreja' | 'meus';

export type Modelo = {
  id: string;
  nome: string;
  categoria: ModeloCategoria;
  descricao: string;
  emAlta: boolean;
  /** Os "Meus modelos" não têm prévia em imagem. */
  previewUrl: string | null;
  /** Estilo da legenda, nos "Meus modelos". */
  style?: string;
  /** A prévia já foi gerada (a primeira vez leva alguns segundos por modelo). */
  previewPronto: boolean;
};

export type AplicarModeloResult = {
  queued: number;
  modelos: { clipId: string; modeloId: string; nome: string }[];
  skipped: { clipId: string; motivo: string }[];
};
