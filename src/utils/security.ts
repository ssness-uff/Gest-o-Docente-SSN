import type {
  DocenteBase,
  EcossistemaModuloExterno,
  EmentaVinculo,
  FuncionalDocente,
  GestaoStore,
  PlanilhaLink,
  PlenariaAnoDados,
  PlenariaDocente,
  PlenariaStatusCode,
  ProcessoSCDP,
  ProcessoSEI,
  ScdpStatus,
  VencimentoFuncional,
} from '../types/gestao';
import { createSeedStore } from '../data/seedData';
import { DEFAULT_ECOSYSTEM_MODULES, ECOSYSTEM_SCHEMA_VERSION } from './ecosystem';

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const FORMULA_PREFIX_RE = /^[\t\r ]*[=+\-@]/;

const VALID_PLENARIA_STATUS = new Set<PlenariaStatusCode>([
  '',
  'PRESENTE',
  'AUSENTE',
  'FALTA JUSTIFICADA POR EMAIL',
  'LICENÇA MÉDICA',
  'LICENÇA CAPACITAÇÃO',
  'AFASTAMENTO PÓS-DOUTORADO',
  'LICENÇA PRÊMIO',
]);

/**
 * Remove recursivamente chaves perigosas (__proto__, constructor, prototype)
 * de objetos vindos de JSON.parse (localStorage ou arquivos importados).
 */
export function stripUnsafeKeys<T>(input: T, depth = 0): T {
  if (depth > 20 || input === null || typeof input !== 'object') {
    return input;
  }
  if (Array.isArray(input)) {
    return input.map((item) => stripUnsafeKeys(item, depth + 1)) as unknown as T;
  }
  const clean: Record<string, unknown> = Object.create(null);
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (UNSAFE_KEYS.has(key)) continue;
    clean[key] = stripUnsafeKeys(value, depth + 1);
  }
  return Object.assign({}, clean) as T;
}

export function parseSafeJson<T = unknown>(raw: string): T | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw);
    return stripUnsafeKeys(parsed) as T;
  } catch {
    return null;
  }
}

/**
 * Permite exclusivamente URLs http:// ou https:// válidas para evitar esquemas inseguros.
 */
export function sanitizeHttpUrl(rawUrl: string | undefined | null): string {
  const trimmed = String(rawUrl ?? '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return '';
  } catch {
    return '';
  }
}

/**
 * Neutraliza prefixos de fórmula em planilhas (CSV / XLSX) conforme boas práticas de exportação segura.
 */
export function sanitizeSpreadsheetCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (!str) return '';
  if (FORMULA_PREFIX_RE.test(str) || str.startsWith('\t') || str.startsWith('\r')) {
    return `'${str}`;
  }
  return str;
}

export function escapeCsvCell(value: unknown): string {
  const neutralized = sanitizeSpreadsheetCell(value);
  const escaped = neutralized.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function sanitizeFilenamePart(value: string, fallback = 'arquivo'): string {
  const clean = String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\.{2,}/g, '_')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 64);
  return clean || fallback;
}

function asStr(v: unknown, max = 500): string {
  return typeof v === 'string' ? v.slice(0, max) : v === null || v === undefined ? '' : String(v).slice(0, max);
}

function asBool(v: unknown, fallback = false): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

function sanitizeDocente(d: unknown, idx: number): DocenteBase | null {
  if (!d || typeof d !== 'object') return null;
  const o = d as Record<string, unknown>;
  const nome = asStr(o.nome, 180).trim();
  if (!nome) return null;
  return {
    id: asStr(o.id, 80) || `DOC-${idx + 1}`,
    nome,
    siape: asStr(o.siape, 30) || undefined,
    cpf: asStr(o.cpf, 20) || undefined,
    email: asStr(o.email, 160) || undefined,
    vinculo: o.vinculo === 'substituto' ? 'substituto' : 'efetivo',
    depto: asStr(o.depto, 120) || 'Serviço Social - SSN',
  };
}

function sanitizeScdpStatus(raw: unknown): ScdpStatus {
  if (raw === 'Concluído' || raw === 'Em análise' || raw === 'Pendente' || raw === 'Cancelado') {
    return raw;
  }
  const norm = asStr(raw, 40).toLowerCase();
  if (norm === 'concluido' || norm === 'concluído') return 'Concluído';
  if (norm === 'cancelado') return 'Cancelado';
  if (norm === 'em análise' || norm === 'em analise' || norm === 'aprovado') return 'Em análise';
  return 'Pendente';
}

function sanitizeScdp(p: unknown, idx: number): ProcessoSCDP | null {
  if (!p || typeof p !== 'object') return null;
  const o = p as Record<string, unknown>;
  const docenteNome = asStr(o.docenteNome, 180).trim();
  if (!docenteNome) return null;
  const tipo =
    o.tipo === 'prorrogacao' || o.tipo === 'ferias' || o.tipo === 'afastamento' ? o.tipo : 'afastamento';
  return {
    id: asStr(o.id, 80) || `SCDP-${idx + 1}`,
    siape: asStr(o.siape, 30),
    docenteNome,
    tipo,
    inicio: asStr(o.inicio, 20),
    termino: asStr(o.termino, 20),
    pcdp: asStr(o.pcdp, 60),
    numero: asStr(o.numero, 60),
    local: asStr(o.local, 160),
    instituicao: asStr(o.instituicao, 200),
    pendencia: asStr(o.pendencia, 400),
    status: sanitizeScdpStatus(o.status),
    enviarDoc: asBool(o.enviarDoc, false),
    usufruida: asBool(o.usufruida, false),
    observacoes: asStr(o.observacoes ?? o.observacao, 1000),
    prazo: asStr(o.prazo, 60),
    cpf: asStr(o.cpf, 20),
    docForaPadrao: asBool(o.docForaPadrao, false),
    docForaPadraoMotivo: asStr(o.docForaPadraoMotivo, 300) || undefined,
    cobrancaDocRegistradaEm: asStr(o.cobrancaDocRegistradaEm, 30) || undefined,
  };
}

function sanitizeSei(p: unknown, idx: number): ProcessoSEI | null {
  if (!p || typeof p !== 'object') return null;
  const o = p as Record<string, unknown>;
  const numero = asStr(o.numero, 60).trim();
  if (!numero) return null;
  const historicoRaw = Array.isArray(o.historico) ? o.historico : [];
  const historico = historicoRaw
    .filter((h): h is Record<string, unknown> => Boolean(h && typeof h === 'object'))
    .map((h) => ({
      data: asStr(h.data, 20),
      hora: asStr(h.hora, 12) || undefined,
      unidade: asStr(h.unidade, 80) || undefined,
      desc: asStr(h.desc, 1000),
      autor: asStr(h.autor, 120),
    }));

  return {
    id: typeof o.id === 'number' && Number.isFinite(o.id) ? o.id : idx + 1,
    numero,
    assunto: asStr(o.assunto, 240),
    interessado: asStr(o.interessado, 180),
    dataEntrada: asStr(o.dataEntrada, 20),
    unidade: asStr(o.unidade, 80),
    usuario: asStr(o.usuario, 120),
    descricao: asStr(o.descricao, 1000),
    situacao: asStr(o.situacao, 80) || 'Em andamento',
    pendencia: asStr(o.pendencia, 200),
    unidadeEncaminhar: asStr(o.unidadeEncaminhar, 80),
    unidadeOrigem: asStr(o.unidadeOrigem, 80),
    linkDocumento: sanitizeHttpUrl(asStr(o.linkDocumento, 500)),
    vistoSSN: asBool(o.vistoSSN, false),
    cienciaChefia: asBool(o.cienciaChefia, false),
    cienciaInteressado: asBool(o.cienciaInteressado, false),
    encaminhado: asBool(o.encaminhado, false),
    dataEncaminhamento: asStr(o.dataEncaminhamento, 20),
    observacoes: asStr(o.observacoes, 1500),
    historico,
  };
}

function sanitizePlenarias(raw: unknown, fallback: Record<string, PlenariaAnoDados>): Record<string, PlenariaAnoDados> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback;
  const out: Record<string, PlenariaAnoDados> = {};
  for (const [anoKey, val] of Object.entries(raw as Record<string, unknown>)) {
    if (UNSAFE_KEYS.has(anoKey) || !val || typeof val !== 'object') continue;
    const obj = val as Record<string, unknown>;
    const datas = Array.isArray(obj.datas) ? obj.datas.map((d) => asStr(d, 40)).filter(Boolean) : [];
    const docsRaw = Array.isArray(obj.docentes) ? obj.docentes : [];
    const docentes: PlenariaDocente[] = docsRaw
      .filter((d): d is Record<string, unknown> => Boolean(d && typeof d === 'object'))
      .map((d) => {
        const presRaw = d.presencas && typeof d.presencas === 'object' ? (d.presencas as Record<string, unknown>) : {};
        const presencas: Record<string, PlenariaStatusCode> = {};
        for (const [k, v] of Object.entries(presRaw)) {
          if (UNSAFE_KEYS.has(k)) continue;
          if (typeof v === 'string' && VALID_PLENARIA_STATUS.has(v as PlenariaStatusCode)) {
            presencas[k] = v as PlenariaStatusCode;
          }
        }
        return {
          nome: asStr(d.nome, 180),
          substituto: asBool(d.substituto, false),
          inativoEm: asStr(d.inativoEm, 20) || undefined,
          motivoInativacao: asStr(d.motivoInativacao, 120) || undefined,
          presencas,
        };
      })
      .filter((d) => d.nome);

    out[anoKey] = {
      ano: asStr(obj.ano, 10) || anoKey,
      datas,
      docentes,
    };
  }
  return Object.keys(out).length ? out : fallback;
}

function sanitizeSimNao(raw: unknown): 'Sim' | 'Não' | '' {
  const s = asStr(raw, 10).trim().toLowerCase();
  if (s === 'sim') return 'Sim';
  if (s === 'não' || s === 'nao') return 'Não';
  return '';
}

function sanitizeEmenta(e: unknown): EmentaVinculo | null {
  if (!e || typeof e !== 'object') return null;
  const o = e as Record<string, unknown>;
  const coddisc = asStr(o.coddisc, 40).trim();
  const docente = asStr(o.docente, 180).trim();
  if (!coddisc || !docente) return null;
  return {
    semestre: asStr(o.semestre, 20),
    turma: asStr(o.turma, 20),
    docente,
    siape: asStr(o.siape, 30),
    coddisc,
    nomedisc: asStr(o.nomedisc, 220),
    enviou: sanitizeSimNao(o.enviou),
    modelo: sanitizeSimNao(o.modelo),
    obs: asStr(o.obs, 400) || undefined,
    cobrancaRegistradaEm: asStr(o.cobrancaRegistradaEm, 30) || undefined,
  };
}

function sanitizeVencimento(raw: unknown): VencimentoFuncional {
  if (raw === 'VENCIDA' || raw === 'EM ANDAMENTO' || raw === 'TETO' || raw === 'SEM INFORMAÇÕES') {
    return raw;
  }
  return 'SEM INFORMAÇÕES';
}

function sanitizeFuncional(f: unknown): FuncionalDocente | null {
  if (!f || typeof f !== 'object') return null;
  const o = f as Record<string, unknown>;
  const nome = asStr(o.nome, 180).trim();
  if (!nome) return null;
  return {
    nome,
    nivelAtual: asStr(o.nivelAtual, 120),
    proximoNivel: asStr(o.proximoNivel, 120),
    ultimaProgr: asStr(o.ultimaProgr, 20),
    proximaProgr: asStr(o.proximaProgr, 20),
    vencimento: sanitizeVencimento(o.vencimento),
  };
}

function sanitizePlanilha(p: unknown, idx: number): PlanilhaLink | null {
  if (!p || typeof p !== 'object') return null;
  const o = p as Record<string, unknown>;
  const nome = asStr(o.nome, 160).trim();
  if (!nome) return null;
  const modulo =
    o.modulo === 'scdp' ||
    o.modulo === 'sei' ||
    o.modulo === 'plenarias' ||
    o.modulo === 'ementas' ||
    o.modulo === 'funcional'
      ? o.modulo
      : 'scdp';
  return {
    id: asStr(o.id, 60) || `PLN-${idx + 1}`,
    nome,
    tituloPlanilha: asStr(o.tituloPlanilha, 200) || nome,
    modulo,
    spreadsheetId: asStr(o.spreadsheetId, 160),
    url: sanitizeHttpUrl(asStr(o.url, 500)),
    abas: Array.isArray(o.abas) ? o.abas.map((a) => asStr(a, 80)).filter(Boolean) : [],
    atualizacao: asStr(o.atualizacao, 30),
    descricao: asStr(o.descricao, 300),
  };
}

function sanitizeModulo(m: unknown, idx: number): EcossistemaModuloExterno | null {
  if (!m || typeof m !== 'object') return null;
  const o = m as Record<string, unknown>;
  const nome = asStr(o.nome, 160).trim();
  if (!nome) return null;
  const categoria =
    o.categoria === 'academico' ||
    o.categoria === 'extensao' ||
    o.categoria === 'administrativo' ||
    o.categoria === 'pesquisa' ||
    o.categoria === 'outro'
      ? o.categoria
      : 'outro';
  const chavePrimaria =
    o.chavePrimaria === 'siape' ||
    o.chavePrimaria === 'numeroSei' ||
    o.chavePrimaria === 'email' ||
    o.chavePrimaria === 'semestre'
      ? o.chavePrimaria
      : 'siape';
  const status = o.status === 'conectado' || o.status === 'preparado' ? o.status : 'preparado';
  return {
    id: asStr(o.id, 80) || `eco-${idx + 1}`,
    nome,
    categoria,
    url: sanitizeHttpUrl(asStr(o.url, 500)) || undefined,
    chavePrimaria,
    status,
    ultimaSincronizacao: asStr(o.ultimaSincronizacao, 30) || undefined,
    totalRegistros:
      typeof o.totalRegistros === 'number' && Number.isFinite(o.totalRegistros) ? o.totalRegistros : undefined,
    descricao: asStr(o.descricao, 300) || undefined,
  };
}

/**
 * Higieniza um objeto GestaoStore importado ou recuperado do localStorage,
 * removendo chaves perigosas, validando URLs e preservando fallbacks seguros.
 */
export function sanitizeGestaoStore(raw: unknown): GestaoStore | null {
  const clean = stripUnsafeKeys(raw);
  if (!clean || typeof clean !== 'object' || Array.isArray(clean)) return null;
  const obj = clean as Record<string, unknown>;
  if (!Array.isArray(obj.docentes) || !Array.isArray(obj.scdp) || !Array.isArray(obj.sei)) {
    return null;
  }

  const seed = createSeedStore();
  const docentes = obj.docentes.map(sanitizeDocente).filter((d): d is DocenteBase => Boolean(d));
  const scdp = obj.scdp.map(sanitizeScdp).filter((p): p is ProcessoSCDP => Boolean(p));
  const sei = obj.sei.map(sanitizeSei).filter((p): p is ProcessoSEI => Boolean(p));
  const plenarias = sanitizePlenarias(obj.plenarias, seed.plenarias);
  const ementas = Array.isArray(obj.ementas)
    ? obj.ementas.map(sanitizeEmenta).filter((e): e is EmentaVinculo => Boolean(e))
    : seed.ementas;
  const funcional = Array.isArray(obj.funcional)
    ? obj.funcional.map(sanitizeFuncional).filter((f): f is FuncionalDocente => Boolean(f))
    : seed.funcional;
  const planilhas = Array.isArray(obj.planilhas)
    ? obj.planilhas.map(sanitizePlanilha).filter((p): p is PlanilhaLink => Boolean(p))
    : seed.planilhas;
  const unidadesUff = Array.isArray(obj.unidadesUff)
    ? obj.unidadesUff.map((u) => asStr(u, 80)).filter(Boolean)
    : seed.unidadesUff;
  const ecossistemaModulos =
    Array.isArray(obj.ecossistemaModulos) && obj.ecossistemaModulos.length > 0
      ? obj.ecossistemaModulos.map(sanitizeModulo).filter((m): m is EcossistemaModuloExterno => Boolean(m))
      : DEFAULT_ECOSYSTEM_MODULES;

  return {
    schemaVersion:
      typeof obj.schemaVersion === 'number' && Number.isFinite(obj.schemaVersion)
        ? obj.schemaVersion
        : ECOSYSTEM_SCHEMA_VERSION,
    docentes,
    scdp,
    sei,
    plenarias,
    ementas,
    funcional,
    planilhas,
    unidadesUff,
    ecossistemaModulos: ecossistemaModulos.length ? ecossistemaModulos : DEFAULT_ECOSYSTEM_MODULES,
  };
}
