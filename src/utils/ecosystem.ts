import type {
  DocenteBase,
  EcossistemaModuloExterno,
  EmentaVinculo,
  GestaoStore,
  ProcessoSCDP,
  ProcessoSEI,
} from '../types/gestao';
import { chaveProcesso, hojeISO, normNameKey } from './domain';
import { sanitizeHttpUrl, stripUnsafeKeys } from './security';

export const ECOSYSTEM_CHANNEL_NAME = 'gestao_docente_ssn_uff_v1';
export const ECOSYSTEM_SCHEMA_VERSION = 2;

export const DEFAULT_ECOSYSTEM_MODULES: EcossistemaModuloExterno[] = [
  {
    id: 'eco-monitoria-tcc',
    nome: 'Monitoria, Estágio & TCC (SSN)',
    categoria: 'academico',
    chavePrimaria: 'siape',
    status: 'preparado',
    descricao: 'Módulo departamental compatível via chave SIAPE + Semestre para cruzar orientações e carga docente.',
  },
  {
    id: 'eco-extensao-pesquisa',
    nome: 'Projetos de Extensão & Pesquisa',
    categoria: 'extensao',
    chavePrimaria: 'numeroSei',
    status: 'preparado',
    descricao: 'Sincronização futura por Nº SEI e SIAPE para editais, bolsas e atas departamentais.',
  },
];

export interface EcossistemaPacoteImport {
  origemAppId: string;
  origemNome: string;
  schemaVersion: number;
  exportadoEm?: string;
  docentes?: Partial<DocenteBase>[];
  scdp?: ProcessoSCDP[];
  sei?: ProcessoSEI[];
  ementas?: EmentaVinculo[];
}

export interface ResultadoImportEcossistema {
  nextStore: GestaoStore;
  docentesMesclados: number;
  scdpAdicionados: number;
  seiAdicionados: number;
  ementasAdicionadas: number;
}

export function criarManifestoEcossistema(store: GestaoStore) {
  return {
    plataforma: 'Gestao Docente SSN-UFF',
    schemaVersion: ECOSYSTEM_SCHEMA_VERSION,
    geradoEm: new Date().toISOString(),
    chavesCompartilhadas: ['siape', 'numeroSei', 'email', 'semestre'],
    totais: {
      docentes: store.docentes.length,
      scdp: store.scdp.length,
      sei: store.sei.length,
      ementas: store.ementas.length,
      funcional: store.funcional.length,
    },
    modulosRegistrados: store.ecossistemaModulos || DEFAULT_ECOSYSTEM_MODULES,
    docentesReferencia: store.docentes.map((d) => ({
      id: d.id,
      nome: d.nome,
      siape: d.siape || '',
      email: d.email || '',
      vinculo: d.vinculo,
    })),
  };
}

/**
 * Mescla pacotes JSON exportados por outros aplicativos do ecossistema SSN/UFF
 * usando SIAPE, Nº SEI e chave Semestre+Turma+CodDisciplina para evitar duplicidades.
 */
export function importarPacoteEcossistema(
  store: GestaoStore,
  rawPacote: EcossistemaPacoteImport
): ResultadoImportEcossistema {
  const pacote = stripUnsafeKeys(rawPacote);
  let docentesMesclados = 0;
  let scdpAdicionados = 0;
  let seiAdicionados = 0;
  let ementasAdicionadas = 0;

  const nextDocentes = store.docentes.slice();
  for (const ext of Array.isArray(pacote.docentes) ? pacote.docentes : []) {
    if (!ext || !ext.nome) continue;
    const extNome = String(ext.nome).trim().slice(0, 180);
    if (!extNome) continue;
    const extSiape = String(ext.siape || '').replace(/\D/g, '').slice(0, 20);
    const extEmail = ext.email ? String(ext.email).trim().slice(0, 160) : undefined;
    const extKey = normNameKey(extNome);
    const existingIdx = nextDocentes.findIndex(
      (d) =>
        (extSiape && d.siape && d.siape === extSiape) ||
        normNameKey(d.nome) === extKey
    );
    if (existingIdx >= 0) {
      const cur = nextDocentes[existingIdx];
      nextDocentes[existingIdx] = {
        ...cur,
        siape: cur.siape || extSiape || undefined,
        email: cur.email || extEmail || undefined,
      };
      docentesMesclados++;
    } else {
      nextDocentes.push({
        id: String(ext.id || `ECO-${Date.now()}-${nextDocentes.length}`).slice(0, 80),
        nome: extNome.toUpperCase(),
        siape: extSiape || undefined,
        email: extEmail || undefined,
        vinculo: ext.vinculo === 'substituto' ? 'substituto' : 'efetivo',
        depto: String(ext.depto || 'Serviço Social - SSN').slice(0, 120),
      });
      docentesMesclados++;
    }
  }

  const seiKeys = new Set(store.sei.map((p) => chaveProcesso(p.numero)).filter(Boolean));
  const nextSei = store.sei.slice();
  let maxSeiId = Math.max(0, ...nextSei.map((p) => p.id));
  for (const s of Array.isArray(pacote.sei) ? pacote.sei : []) {
    if (!s || !s.numero) continue;
    const k = chaveProcesso(s.numero);
    if (!k || seiKeys.has(k)) continue;
    seiKeys.add(k);
    nextSei.unshift({
      ...s,
      id: ++maxSeiId,
      numero: String(s.numero).slice(0, 60),
      assunto: String(s.assunto || '').slice(0, 240),
      interessado: String(s.interessado || '').slice(0, 180),
      linkDocumento: sanitizeHttpUrl(s.linkDocumento),
      historico: Array.isArray(s.historico) ? s.historico : [],
    });
    seiAdicionados++;
  }

  const scdpKeys = new Set(
    store.scdp.map((p) => `${chaveProcesso(p.numero)}|${p.pcdp}|${normNameKey(p.docenteNome)}`)
  );
  const nextScdp = store.scdp.slice();
  for (const s of Array.isArray(pacote.scdp) ? pacote.scdp : []) {
    if (!s || !s.docenteNome) continue;
    const k = `${chaveProcesso(s.numero)}|${s.pcdp || ''}|${normNameKey(s.docenteNome)}`;
    if (scdpKeys.has(k)) continue;
    scdpKeys.add(k);
    nextScdp.unshift({
      ...s,
      id: String(s.id || `SCDP-ECO-${Date.now()}-${nextScdp.length}`).slice(0, 80),
      docenteNome: String(s.docenteNome).slice(0, 180),
    });
    scdpAdicionados++;
  }

  const emKeys = new Set(
    store.ementas.map(
      (e) => `${e.semestre}|${e.turma.toUpperCase()}|${normNameKey(e.docente)}|${e.coddisc.toUpperCase()}`
    )
  );
  const nextEmentas = store.ementas.slice();
  for (const e of Array.isArray(pacote.ementas) ? pacote.ementas : []) {
    if (!e || !e.coddisc || !e.docente) continue;
    const k = `${e.semestre}|${String(e.turma || '').toUpperCase()}|${normNameKey(e.docente)}|${String(e.coddisc).toUpperCase()}`;
    if (emKeys.has(k)) continue;
    emKeys.add(k);
    nextEmentas.unshift(e);
    ementasAdicionadas++;
  }

  const currentModulos = store.ecossistemaModulos || DEFAULT_ECOSYSTEM_MODULES;
  const origemId = String(pacote.origemAppId || 'eco-externo').slice(0, 80);
  const origemNome = String(pacote.origemNome || 'Módulo Externo').slice(0, 160);
  const modIdx = currentModulos.findIndex((m) => m.id === origemId);
  const updatedMod: EcossistemaModuloExterno = {
    id: origemId,
    nome: origemNome,
    categoria: modIdx >= 0 ? currentModulos[modIdx].categoria : 'outro',
    url: modIdx >= 0 ? sanitizeHttpUrl(currentModulos[modIdx].url) || undefined : undefined,
    chavePrimaria: modIdx >= 0 ? currentModulos[modIdx].chavePrimaria : 'siape',
    status: 'conectado',
    ultimaSincronizacao: hojeISO(),
    totalRegistros:
      (pacote.docentes?.length || 0) +
      (pacote.sei?.length || 0) +
      (pacote.scdp?.length || 0) +
      (pacote.ementas?.length || 0),
    descricao:
      modIdx >= 0
        ? currentModulos[modIdx].descricao
        : 'Aplicativo externo sincronizado ao ecossistema SSN/UFF.',
  };

  const nextModulos =
    modIdx >= 0
      ? currentModulos.map((m, i) => (i === modIdx ? updatedMod : m))
      : [...currentModulos, updatedMod];

  return {
    nextStore: {
      ...store,
      schemaVersion: ECOSYSTEM_SCHEMA_VERSION,
      docentes: nextDocentes,
      sei: nextSei,
      scdp: nextScdp,
      ementas: nextEmentas,
      ecossistemaModulos: nextModulos,
    },
    docentesMesclados,
    scdpAdicionados,
    seiAdicionados,
    ementasAdicionadas,
  };
}

export function emitirEventoEcossistema(tipo: string, payload: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent('gestao-docente:sync', { detail: { tipo, payload } }));
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(ECOSYSTEM_CHANNEL_NAME);
      ch.postMessage({ tipo, payload, at: new Date().toISOString() });
      ch.close();
    }
  } catch {
    // Ignora caso BroadcastChannel não esteja disponível
  }
}
