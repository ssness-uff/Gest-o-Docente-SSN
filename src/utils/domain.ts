import type {
  DocenteBase,
  EmentaVinculo,
  FuncionalDocente,
  GestaoStore,
  MovimentoHistoricoSEI,
  PendenciaSEI,
  PlenariaAnoDados,
  PlenariaDocente,
  PlenariaStatusCode,
  ProcessoSCDP,
  ProcessoSEI,
  ScdpStatus,
} from '../types/gestao';

export function normText(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function normNameKey(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

export function nomeVisivel(nome: string): string {
  return String(nome ?? '')
    .replace(/\s*[([ ]\s*SIAPE\b[^\])]*[\])]/gi, '')
    .replace(/\s*[-–—]\s*SIAPE\b[^\n]*$/gi, '')
    .replace(/\s*\bSIAPE\b[:\s]*\d+\s*$/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function formatarCPF(cpf: string): string {
  const digits = String(cpf || '').replace(/\D/g, '');
  if (digits.length !== 11) return '';
  return digits.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
}

export function mascararCPFInput(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  return digits
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
}

/**
 * Oculta os 3 primeiros dígitos, os 3 últimos dígitos antes do hífen e os 2 dígitos verificadores,
 * exibindo apenas os 3 dígitos centrais (formato ***.XXX.***-**).
 */
export function mascararCPFExibicao(cpf: string): string {
  const digits = String(cpf || '').replace(/\D/g, '');
  if (digits.length !== 11) return '—';
  return `***.${digits.slice(3, 6)}.***-**`;
}

export function fmtDataBR(iso: string): string {
  if (!iso || iso === '—') return '—';
  const clean = String(iso).slice(0, 10);
  if (clean === '1969-12-31' || clean === '1970-01-01') return '—';
  const [a, m, d] = clean.split('-');
  return a && m && d ? `${d}/${m}/${a}` : iso;
}

export function fmtDataPontoBR(iso: string): string {
  if (!iso) return '';
  const clean = String(iso).slice(0, 10);
  const [a, m, d] = clean.split('-');
  return a && m && d ? `${d}.${m}.${a}` : iso;
}

export function hojeISO(refDate?: Date): string {
  const d = refDate || new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function hojeAnoMes(refDate?: Date): string {
  return hojeISO(refDate).slice(0, 7);
}

export function diasDesde(iso: string, refDate?: Date): number {
  if (!iso || iso.startsWith('1969-') || iso.startsWith('1970-')) return 0;
  const x = new Date(iso.slice(0, 10) + 'T12:00:00');
  if (Number.isNaN(x.getTime())) return 0;
  const now = refDate || new Date();
  return Math.max(0, Math.floor((now.getTime() - x.getTime()) / 86400000));
}

export function diasRestantes(terminoISO: string, refDate?: Date): number | null {
  if (!terminoISO) return null;
  const hoje = refDate ? new Date(refDate) : new Date();
  hoje.setHours(0, 0, 0, 0);
  const fim = new Date(terminoISO.slice(0, 10) + 'T00:00:00');
  if (Number.isNaN(fim.getTime())) return null;
  return Math.ceil((fim.getTime() - hoje.getTime()) / 86400000);
}

/* ============================================================
   CONTROLE SCDP
   ============================================================ */
export function extrairAnoPcdp(pcdp: string): number {
  const s = String(pcdp || '').trim();
  const m4 = s.match(/\/(\d{4})(?:[-/]|$)/);
  if (m4) return parseInt(m4[1], 10);
  const m2 = s.match(/\/(\d{2})(?:[-/]|$)/);
  if (m2) return 2000 + parseInt(m2[1], 10);
  const mAny = s.match(/(\d{4})/);
  return mAny ? parseInt(mAny[1], 10) : 0;
}

export function ordenarPorPcdpDesc(lista: ProcessoSCDP[]): ProcessoSCDP[] {
  return lista.slice().sort((a, b) => {
    const anoA = extrairAnoPcdp(a.pcdp);
    const anoB = extrairAnoPcdp(b.pcdp);
    if (anoA !== anoB) return anoB - anoA;
    const pa = String(a.pcdp || '').trim();
    const pb = String(b.pcdp || '').trim();
    if (pa && pb) {
      const c = pb.localeCompare(pa, 'pt-BR');
      if (c !== 0) return c;
    } else if (pa) return -1;
    else if (pb) return 1;
    return String(b.inicio || '').localeCompare(String(a.inicio || ''));
  });
}

export function gerarTextoCobrancaDocScdp(proc: ProcessoSCDP, docente?: DocenteBase | null): string {
  const nome = nomeVisivel(proc.docenteNome);
  const motivo =
    proc.docForaPadraoMotivo?.trim() ||
    proc.pendencia?.trim() ||
    'Documentação comprobatória enviada fora das especificações exigidas pelo processo.';
  const emailLine = docente?.email ? `Para: ${docente.email}\n` : '';
  const seiLine = proc.numero ? `Nº Processo SEI: ${proc.numero}\n` : '';
  return `${emailLine}Assunto: Reenvio de documentação comprobatória — PCDP ${proc.pcdp || 'S/N'} (SSN/UFF)

Prezado(a) Prof(a). ${nome},

Identificamos que a documentação vinculada ao processo SCDP abaixo encontra-se fora dos padrões exigidos para regularização/prestação de contas e necessita de reenvio adequado:

• PCDP: ${proc.pcdp || '—'}
${seiLine}• Período: ${fmtDataBR(proc.inicio)} a ${fmtDataBR(proc.termino)} (${proc.local || 'SCDP'})
• Inconsistência identificada: ${motivo}

Solicitamos o envio da documentação corrigida em formato PDF legível/assinado para darmos prosseguimento à tramitação junto à unidade responsável.

Atenciosamente,
Secretaria do Departamento de Serviço Social de Niterói (SSN · UFF)`;
}

/* ============================================================
   ACOMPANHAMENTO SEI
   ============================================================ */
export function chaveProcesso(numero: string): string {
  return String(numero || '').replace(/\s+/g, '').trim().toUpperCase();
}

export function aplicarMascaraSEI(value: string): string {
  const d = value.replace(/\D/g, '').slice(0, 17);
  if (d.length <= 5) return d;
  if (d.length <= 11) return `${d.slice(0, 5)}.${d.slice(5)}`;
  if (d.length <= 15) return `${d.slice(0, 5)}.${d.slice(5, 11)}/${d.slice(11)}`;
  return `${d.slice(0, 5)}.${d.slice(5, 11)}/${d.slice(11, 15)}-${d.slice(15, 17)}`;
}

export function validarNumeroSEI(numero: string): boolean {
  return /^\d{5}\.\d{6}\/\d{4}-\d{2}$/.test(String(numero || '').trim());
}

export function converterDataBR(s: string, fallbackISO?: string): string {
  const m = String(s || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return fallbackISO || hojeISO();
  return `${m[3]}-${m[2]}-${m[1]}`;
}

export interface MovimentoParseadoSEI {
  dataHora: string;
  unidade: string;
  usuario: string;
  descricao: string;
}

export interface BlocoParseadoSEI {
  numero: string;
  assunto: string;
  interessado: string;
  movimentos: MovimentoParseadoSEI[];
}

export function parsearMovimentoSEI(linha: string): MovimentoParseadoSEI | null {
  const m = linha.trim().match(/^(\d{2}\/\d{2}\/\d{4})\s+(\d{2}:\d{2})(?::\d{2})?\s*(.*)$/);
  if (!m) return null;
  const resto = (m[3] || '').trim();
  let partes = resto.split('\t').map((s) => s.trim()).filter(Boolean);
  if (partes.length < 3) {
    const p2 = resto.split(/\s{2,}/).map((s) => s.trim()).filter(Boolean);
    if (p2.length >= 3) partes = p2;
  }
  if (partes.length < 3) {
    const tm = resto.match(/^([A-Z0-9/_-]{2,20})\s+(\S+)\s+(.+)$/i);
    if (tm) partes = [tm[1], tm[2], tm[3]];
  }
  if (partes.length < 3) {
    return { dataHora: `${m[1]} ${m[2]}`, unidade: '', usuario: '', descricao: resto || '—' };
  }
  return {
    dataHora: `${m[1]} ${m[2]}`,
    unidade: partes[0] || '',
    usuario: partes[1] || '',
    descricao: partes.slice(2).join(' ').trim(),
  };
}

export function parsearTextoSEI(texto: string): BlocoParseadoSEI[] {
  const norm = String(texto || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const regex = /\d{5}\.\d{6}\/\d{4}-\d{2}/g;
  const pos: { index: number; numero: string }[] = [];
  let m: RegExpExecArray | null;
  while ((m = regex.exec(norm)) !== null) {
    pos.push({ index: m.index, numero: m[0] });
  }
  if (!pos.length) return [];

  return pos.map((p, i) => {
    const ini = p.index;
    const fim = i + 1 < pos.length ? pos[i + 1].index : norm.length;
    const bloco = norm.substring(ini, fim);
    const linhas = bloco.split('\n');
    const primeira = (linhas[0] || '').trim();
    const assunto = primeira
      .replace(p.numero, '')
      .replace(/\(\*{2,}\d+\*{0,2}\)/g, '')
      .replace(/\t+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
    let interessado = '';
    const movimentos: MovimentoParseadoSEI[] = [];
    let emMovimentos = false;

    for (let j = 1; j < linhas.length; j++) {
      const l = linhas[j].trim();
      if (!l || /^♦/.test(l)) continue;
      const low = l.toLowerCase();
      if (low.startsWith('ultimo movimento') || low.startsWith('último movimento')) {
        emMovimentos = true;
        continue;
      }
      if (low.includes('data/hora') && (low.includes('descri') || low.includes('usu'))) {
        emMovimentos = true;
        continue;
      }
      if (low.startsWith('selecionar') || low.startsWith('lista de')) continue;
      const mov = parsearMovimentoSEI(l);
      if (mov) {
        movimentos.push(mov);
        emMovimentos = true;
        continue;
      }
      if (
        !interessado &&
        !emMovimentos &&
        l.length > 2 &&
        l !== '—' &&
        !/^\d{5}\./.test(l) &&
        !/^\(\*{2,}/.test(l)
      ) {
        interessado = l;
      }
    }

    return { numero: p.numero, assunto, interessado, movimentos };
  });
}

/**
 * Faz o parse das 4 colunas padrão de andamento do SEI:
 * Data/Hora | Unidade | Usuário | Descrição (suportando também continuações em linha seguinte).
 */
export function parsearApenasMovimentos(texto: string): MovimentoParseadoSEI[] {
  const norm = String(texto || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const movs: MovimentoParseadoSEI[] = [];
  for (const raw of norm.split('\n')) {
    const l = raw.trim();
    if (!l) continue;
    const low = l.toLowerCase();
    if (
      (low.includes('data/hora') && (low.includes('descri') || low.includes('usu') || low.includes('unidade'))) ||
      low.startsWith('andamento') ||
      low === 'histórico'
    ) {
      continue;
    }
    const mv = parsearMovimentoSEI(l);
    if (mv) {
      movs.push(mv);
    } else if (movs.length > 0 && !/^\d{5}\.\d{6}\/\d{4}-\d{2}/.test(l)) {
      // Linha de continuação da descrição anterior
      movs[movs.length - 1].descricao = `${movs[movs.length - 1].descricao} ${l}`.trim();
    }
  }
  return movs;
}

export function movimentosParaHistorico(movs: MovimentoParseadoSEI[]): MovimentoHistoricoSEI[] {
  return movs
    .slice()
    .reverse()
    .map((m) => {
      const [dataPart = '', horaPart = ''] = m.dataHora.split(' ');
      return {
        data: converterDataBR(dataPart),
        hora: horaPart || undefined,
        unidade: m.unidade || undefined,
        desc: (m.descricao || '—') + (m.unidade ? ` (${m.unidade})` : ''),
        autor: m.usuario || 'SEI',
      };
    });
}

export function isInteressadoAusente(proc: Pick<ProcessoSEI, 'interessado' | 'assunto'>): boolean {
  const val = String(proc.interessado || '').trim();
  if (!val) return true;
  const up = val.toUpperCase();
  if (up === '—' || up === '-' || up === 'NÃO INFORMADO' || up === 'NAO INFORMADO') return true;
  if (proc.assunto && normText(val) === normText(proc.assunto)) return true;
  return false;
}

export function extrairInteressadoDoTexto(texto: string, docentes: DocenteBase[]): string {
  const raw = String(texto || '').trim();
  if (!raw) return '';

  // 1. Procura rótulo explícito "Interessado(a):"
  const exp = raw.match(/interessad[oa](?:\(a\))?\s*[:\-–]\s*([^\n\r;()]+)/i);
  if (exp?.[1]) {
    const cand = exp[1].trim();
    if (cand.length >= 4 && cand !== '—') {
      const docMatch = docentes.find((d) => normNameKey(d.nome) === normNameKey(cand));
      return docMatch ? docMatch.nome : cand.toUpperCase();
    }
  }

  // 2. Procura nomes conhecidos da base unificada dentro do texto das movimentações
  const normRaw = ` ${normNameKey(raw)} `;
  const ordenados = docentes.slice().sort((a, b) => b.nome.length - a.nome.length);
  for (const d of ordenados) {
    const key = normNameKey(d.nome);
    if (key.length >= 6 && normRaw.includes(` ${key} `)) {
      return d.nome;
    }
  }
  for (const d of ordenados) {
    const key = normNameKey(d.nome);
    if (key.length >= 8 && normRaw.includes(key)) {
      return d.nome;
    }
  }

  return '';
}

export function inferirSituacaoSEI(desc: string): string {
  const d = normText(desc);
  if (!d) return 'Em andamento';
  if (d.includes('conclu')) return 'Concluído';
  if (d.includes('arquiv')) return 'Arquivado';
  if (d.includes('ciencia do interessado') || d.includes('para encaminhar')) return 'Para encaminhar';
  return 'Em andamento';
}

export interface RecomendacaoEncaminhamentoSEI {
  unidadeSugerida: string;
  confiancaPct: number;
  totalSimilares: number;
  pendenciaSugerida: PendenciaSEI | '';
  proximoPasso: string;
  alertasTexto: string[];
}

/**
 * Inteligência evolutiva: analisa o histórico de processos semelhantes já recebidos/encaminhados
 * no painel e recomenda destino provável, próxima etapa e ajustes de pendência.
 */
export function recomendarEncaminhamentoSEI(
  proc: ProcessoSEI,
  seiList: ProcessoSEI[],
  scdpList: ProcessoSCDP[]
): RecomendacaoEncaminhamentoSEI {
  const assuntoNorm = normText(proc.assunto);
  const palavrasChave = assuntoNorm
    .replace(/pessoal:|graduacao:|administracao geral:|assuntos transitorios:/g, '')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !['docente', 'para', 'classe', 'sobre'].includes(w));

  const similares = seiList.filter((other) => {
    if (other.id === proc.id) return false;
    const oNorm = normText(other.assunto);
    if (oNorm === assuntoNorm) return true;
    return palavrasChave.some((kw) => oNorm.includes(kw));
  });

  const tallyUnidades = new Map<string, number>();
  similares.forEach((s) => {
    const u = String(s.unidadeEncaminhar || '').trim().toUpperCase();
    if (u && u !== 'SSN') {
      tallyUnidades.set(u, (tallyUnidades.get(u) || 0) + 1);
    }
  });

  // Fallback heurístico baseado nas regras reais da UFF caso ainda não haja histórico encaminhado
  let fallbackUnidade = 'PROGEPE';
  if (assuntoNorm.includes('afastamento') || assuntoNorm.includes('capacitacao') || assuntoNorm.includes('apoio')) {
    fallbackUnidade = 'DACQ/CPD';
  } else if (assuntoNorm.includes('regime excepcional') || assuntoNorm.includes('graduacao')) {
    fallbackUnidade = 'PROGRAD';
  } else if (assuntoNorm.includes('substituicao') || assuntoNorm.includes('progressao') || assuntoNorm.includes('promocao') || assuntoNorm.includes('abono')) {
    fallbackUnidade = 'DAP/GEPE';
  }

  let unidadeSugerida = fallbackUnidade;
  let confiancaPct = 60;

  if (tallyUnidades.size > 0) {
    const sorted = Array.from(tallyUnidades.entries()).sort((a, b) => b[1] - a[1]);
    const totalVotos = sorted.reduce((acc, [, v]) => acc + v, 0);
    unidadeSugerida = sorted[0][0];
    confiancaPct = Math.min(98, Math.round((sorted[0][1] / totalVotos) * 100));
  }

  // Analisa última descrição e flags C/I/S para sugerir pendência e próximo passo
  const textoRecente = normText(
    `${proc.descricao} ${(proc.historico || []).slice(-2).map((h) => h.desc).join(' ')}`
  );

  let pendenciaSugerida: PendenciaSEI | '' = (proc.pendencia as PendenciaSEI) || '';
  let proximoPasso = 'Conferir documentos anexos e encaminhar à unidade de destino.';
  const alertasTexto: string[] = [];

  if (isInteressadoAusente(proc)) {
    alertasTexto.push('Interessado ainda não identificado na capa — vincule o nome dentro dos detalhes.');
  }

  if (!proc.cienciaChefia && !proc.cienciaInteressado) {
    pendenciaSugerida = 'Falta Documentação e Ciência da Chefia';
    proximoPasso = 'Solicitar ciência da Chefia (C) e confirmar ciência do Interessado (I).';
  } else if (!proc.cienciaChefia) {
    pendenciaSugerida = 'Falta Ciência da Chefia';
    proximoPasso = 'Coletar assinatura/ciência da Chefia do SSN antes do encaminhamento.';
  } else if (!proc.cienciaInteressado) {
    pendenciaSugerida = 'Falta Ciência do Interessado';
    proximoPasso = 'Aguardar ciência do(a) interessado(a) ou envio de correspondência eletrônica.';
  } else if (proc.vistoSSN) {
    pendenciaSugerida = 'Para encaminhar';
    proximoPasso = `Ciências concluídas (C·I·S) — pronto para encaminhar para ${unidadeSugerida}.`;
  }

  if (textoRecente.includes('fora do padrao') || textoRecente.includes('documentacao correta')) {
    pendenciaSugerida = 'Falta Envio da Documentação Correta';
    proximoPasso = 'Cobrar reenvio de documentação conforme padrão exigido.';
  } else if (textoRecente.includes('correspondencia eletronica')) {
    alertasTexto.push('E-mail já disparado no SEI; monitorar retorno/ciência.');
  } else if (textoRecente.includes('retornou') || textoRecente.includes('reabertura')) {
    alertasTexto.push('Processo reaberto/retornou à SSN — verificar nova exigência.');
  }

  const scdpMatch = scdpList.find(
    (s) =>
      (chaveProcesso(s.numero) && chaveProcesso(s.numero) === chaveProcesso(proc.numero)) ||
      (!isInteressadoAusente(proc) && normNameKey(s.docenteNome) === normNameKey(proc.interessado))
  );
  if (scdpMatch) {
    alertasTexto.push(
      `Vinculado à PCDP ${scdpMatch.pcdp || 'S/N'} (${scdpMatch.status}${scdpMatch.pendencia ? ` · ${scdpMatch.pendencia}` : ''}).`
    );
  }

  return {
    unidadeSugerida,
    confiancaPct,
    totalSimilares: similares.length,
    pendenciaSugerida,
    proximoPasso,
    alertasTexto,
  };
}

export interface SugestaoSyncScdp {
  scdp: ProcessoSCDP;
  novoStatus: ScdpStatus;
  novaPendencia: string;
  motivo: string;
}

export function sugerirSyncScdpPorAndamentoSEI(
  procSei: ProcessoSEI,
  scdpList: ProcessoSCDP[],
  textoMov = ''
): SugestaoSyncScdp | null {
  const scdp =
    scdpList.find((s) => chaveProcesso(s.numero) && chaveProcesso(s.numero) === chaveProcesso(procSei.numero)) ||
    (!isInteressadoAusente(procSei)
      ? scdpList.find((s) => normNameKey(s.docenteNome) === normNameKey(procSei.interessado))
      : undefined);

  if (!scdp) return null;

  const txt = normText(`${textoMov} ${procSei.descricao} ${procSei.situacao} ${procSei.pendencia}`);

  if (txt.includes('prestar contas') || txt.includes('relatorio final')) {
    return {
      scdp,
      novoStatus: 'Pendente',
      novaPendencia: 'Para prestar contas / Relatório pendente (atualizado via SEI)',
      motivo: 'Andamento SEI indica pendência de prestação de contas.',
    };
  }
  if (txt.includes('fora do padrao') || txt.includes('documentacao correta')) {
    return {
      scdp,
      novoStatus: 'Pendente',
      novaPendencia: 'Falta envio da documentação correta (via SEI)',
      motivo: 'Andamento SEI indica necessidade de reenvio documental.',
    };
  }
  if (procSei.encaminhado || txt.includes('concluido na unidade') || txt.includes('dacq/cpd')) {
    return {
      scdp,
      novoStatus: scdp.status === 'Pendente' ? 'Em análise' : scdp.status,
      novaPendencia: procSei.encaminhado
        ? `Encaminhado no SEI → ${procSei.unidadeEncaminhar || 'DACQ/CPD'}`
        : scdp.pendencia,
      motivo: 'Tramitação registrada no SEI pode atualizar a situação da PCDP.',
    };
  }

  return {
    scdp,
    novoStatus: scdp.status,
    novaPendencia: scdp.pendencia,
    motivo: `Vincular Nº SEI ${procSei.numero} à PCDP ${scdp.pcdp}.`,
  };
}

export function dataHistoricoMaisRecente(p: ProcessoSEI): number {
  const hist = Array.isArray(p?.historico) ? p.historico : [];
  const datas = hist.map((h) => String(h?.data || '').slice(0, 10)).filter(Boolean);
  const candidatas = [p?.dataEntrada, p?.dataEncaminhamento, ...datas].filter(
    (d) => d && !d.startsWith('1969-') && !d.startsWith('1970-')
  );
  if (!candidatas.length) return 0;
  return Math.max(
    ...candidatas.map((d) => {
      const t = new Date(String(d).slice(0, 10) + 'T12:00:00').getTime();
      return Number.isFinite(t) ? t : 0;
    })
  );
}

export function consolidarProcessosSEI(lista: ProcessoSEI[]): ProcessoSEI[] {
  if (!Array.isArray(lista)) return [];
  const grupos = new Map<string, ProcessoSEI[]>();
  lista.forEach((p) => {
    const chave = chaveProcesso(p.numero);
    if (!chave) return;
    const arr = grupos.get(chave) || [];
    arr.push(p);
    grupos.set(chave, arr);
  });

  const resultado: ProcessoSEI[] = [];
  grupos.forEach((grupo) => {
    grupo.sort((a, b) => dataHistoricoMaisRecente(b) - dataHistoricoMaisRecente(a));
    const maisRecente = grupo[0];
    const todosHistoricos: MovimentoHistoricoSEI[] = [];
    const seen = new Set<string>();

    grupo.forEach((item) => {
      (Array.isArray(item.historico) ? item.historico : []).forEach((h) => {
        const key = `${h.data || ''}|${h.desc || ''}|${h.autor || ''}`;
        if (!seen.has(key)) {
          seen.add(key);
          todosHistoricos.push({ ...h });
        }
      });
    });

    const consolidado: ProcessoSEI = { ...maisRecente };
    grupo.slice(1).forEach((antigo) => {
      const fields: (keyof ProcessoSEI)[] = [
        'assunto',
        'interessado',
        'unidade',
        'usuario',
        'descricao',
        'pendencia',
        'unidadeEncaminhar',
        'linkDocumento',
        'unidadeOrigem',
        'observacoes',
        'dataEntrada',
        'dataEncaminhamento',
      ];
      fields.forEach((c) => {
        if (!consolidado[c] && antigo[c]) {
          (consolidado[c] as unknown) = antigo[c];
        }
      });
    });

    consolidado.historico = todosHistoricos.sort((a, b) => {
      const ta = new Date(String(a.data || '').slice(0, 10) + 'T12:00:00').getTime() || 0;
      const tb = new Date(String(b.data || '').slice(0, 10) + 'T12:00:00').getTime() || 0;
      return ta - tb;
    });
    consolidado._duplicatasOcultas = Math.max(0, grupo.length - 1);
    resultado.push(consolidado);
  });

  return resultado.sort((a, b) => dataHistoricoMaisRecente(b) - dataHistoricoMaisRecente(a));
}

export interface ComparacaoCaixaResult {
  unicos: string[];
  duplicadosNoTexto: number;
  permaneceram: ProcessoSEI[];
  sairam: ProcessoSEI[];
  novosNaCaixa: string[];
  encaminhadosQueVoltaram: ProcessoSEI[];
  novosDeFato: string[];
}

export function compararCaixaSEI(texto: string, listaSEI: ProcessoSEI[]): ComparacaoCaixaResult {
  const raw = String(texto || '').match(/\d{5}\.\d{6}\/\d{4}-\d{2}/g) || [];
  const unicos: string[] = [];
  const seen = new Set<string>();
  raw.forEach((n) => {
    const k = chaveProcesso(n);
    if (!seen.has(k)) {
      seen.add(k);
      unicos.push(n);
    }
  });

  const caixaSet = new Set(unicos.map(chaveProcesso));
  const ativosAtuais = listaSEI.filter((p) => !p.encaminhado);
  const mapaAtivos = new Map(ativosAtuais.map((p) => [chaveProcesso(p.numero), p]));

  const permaneceram = unicos
    .filter((n) => mapaAtivos.has(chaveProcesso(n)))
    .map((n) => mapaAtivos.get(chaveProcesso(n))!);

  const sairam = ativosAtuais.filter((p) => !caixaSet.has(chaveProcesso(p.numero)));
  const novosNaCaixa = unicos.filter((n) => !mapaAtivos.has(chaveProcesso(n)));

  const encaminhadosQueVoltaram = novosNaCaixa
    .map((n) => listaSEI.find((p) => chaveProcesso(p.numero) === chaveProcesso(n)))
    .filter((p): p is ProcessoSEI => Boolean(p && p.encaminhado));

  const novosDeFato = novosNaCaixa.filter(
    (n) => !listaSEI.some((p) => chaveProcesso(p.numero) === chaveProcesso(n))
  );

  return {
    unicos,
    duplicadosNoTexto: Math.max(0, raw.length - unicos.length),
    permaneceram,
    sairam,
    novosNaCaixa,
    encaminhadosQueVoltaram,
    novosDeFato,
  };
}

/* ============================================================
   PLENÁRIAS
   ============================================================ */
export const PLENARIA_STATUS: {
  code: PlenariaStatusCode;
  label: string;
  short: string;
  cat: 'presente' | 'falta' | 'justificada' | 'neutro';
}[] = [
  { code: 'PRESENTE', label: 'Presente', short: 'Presente', cat: 'presente' },
  { code: 'AUSENTE', label: 'Ausente', short: 'Ausente', cat: 'falta' },
  { code: 'FALTA JUSTIFICADA POR EMAIL', label: 'Justificada (e-mail)', short: 'Just. e-mail', cat: 'justificada' },
  { code: 'LICENÇA MÉDICA', label: 'Licença médica', short: 'Lic. médica', cat: 'justificada' },
  { code: 'LICENÇA CAPACITAÇÃO', label: 'Licença capacitação', short: 'Lic. capacit.', cat: 'justificada' },
  { code: 'AFASTAMENTO PÓS-DOUTORADO', label: 'Afastamento pós-doc', short: 'Afast. pós-doc', cat: 'justificada' },
  { code: 'LICENÇA PRÊMIO', label: 'Licença prêmio', short: 'Lic. prêmio', cat: 'justificada' },
  { code: '', label: '— (em branco)', short: '—', cat: 'neutro' },
];

export function calcPersonStats(p: PlenariaDocente, datas: string[]) {
  let presencas = 0;
  let faltas = 0;
  let justificadas = 0;
  datas.forEach((d) => {
    const code = p.presencas[d] || '';
    if (!code) return;
    const meta = PLENARIA_STATUS.find((s) => s.code === code);
    if (!meta) return;
    if (meta.cat === 'presente') presencas++;
    else if (meta.cat === 'falta') faltas++;
    else if (meta.cat === 'justificada') justificadas++;
  });
  const base = presencas + faltas;
  const freq = base > 0 ? Math.round((presencas / base) * 100) : null;
  return { presencas, faltas, justificadas, freq };
}

export function calcMeetingStats(dataLabel: string, docentes: PlenariaDocente[]) {
  let presentes = 0;
  let ausentes = 0;
  let justificadas = 0;
  let total = 0;
  docentes.forEach((p) => {
    const code = p.presencas[dataLabel] || '';
    if (!code) return;
    const meta = PLENARIA_STATUS.find((s) => s.code === code);
    if (!meta) return;
    if (meta.cat === 'presente') presentes++;
    else if (meta.cat === 'falta') ausentes++;
    else if (meta.cat === 'justificada') justificadas++;
    total++;
  });
  return { presentes, ausentes, justificadas, total };
}

export function detectJustifiedStatus(motiveText: string): PlenariaStatusCode {
  const t = normNameKey(motiveText);
  if (!t) return 'FALTA JUSTIFICADA POR EMAIL';
  if (t.includes('MEDIC')) return 'LICENÇA MÉDICA';
  if (t.includes('CAPACIT')) return 'LICENÇA CAPACITAÇÃO';
  if (t.includes('POS-DOUT') || t.includes('POS DOUT') || t.includes('POSDOC')) {
    return 'AFASTAMENTO PÓS-DOUTORADO';
  }
  if (t.includes('PREMIO')) return 'LICENÇA PRÊMIO';
  return 'FALTA JUSTIFICADA POR EMAIL';
}

export function parseDataPlenariaISO(header: string): string | null {
  const m = String(header || '').match(/(\d{2})[./](\d{2})[./](\d{4})/);
  if (!m) return null;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

export interface SugestaoLicencaPlenaria {
  docenteNome: string;
  dataCol: string;
  statusSugerido: PlenariaStatusCode;
  motivo: string;
}

/**
 * Cruza períodos de afastamento/prorrogação do SCDP (e processos de licença no SEI) com
 * as datas das reuniões de Plenária, sugerindo preenchimento apenas para células em branco ou AUSENTE,
 * sem sobrescrever presenças ou justificativas já lançadas manualmente.
 */
export function sugerirLicencasPlenariaDeScdp(
  dadosAno: PlenariaAnoDados,
  scdpList: ProcessoSCDP[],
  seiList: ProcessoSEI[] = []
): SugestaoLicencaPlenaria[] {
  const sugestoes: SugestaoLicencaPlenaria[] = [];

  dadosAno.docentes.forEach((docente) => {
    if (docente.inativoEm) return;
    const dKey = normNameKey(docente.nome);
    const procs = scdpList.filter(
      (s) =>
        normNameKey(s.docenteNome) === dKey &&
        s.tipo !== 'ferias' &&
        s.status !== 'Cancelado' &&
        s.inicio &&
        s.termino
    );
    if (!procs.length) return;

    dadosAno.datas.forEach((dataCol) => {
      const atual = docente.presencas[dataCol] || '';
      if (atual !== '' && atual !== 'AUSENTE') return;

      const dataISO = parseDataPlenariaISO(dataCol);
      if (!dataISO) return;

      const match = procs.find((p) => dataISO >= p.inicio.slice(0, 10) && dataISO <= p.termino.slice(0, 10));
      if (!match) return;

      const sei = seiList.find(
        (x) => chaveProcesso(x.numero) && chaveProcesso(x.numero) === chaveProcesso(match.numero)
      );
      const contexto = `${match.instituicao} ${match.pendencia} ${match.observacoes} ${sei?.assunto || ''}`;
      let statusSugerido: PlenariaStatusCode = 'AFASTAMENTO PÓS-DOUTORADO';
      if (normText(contexto).includes('capacit')) statusSugerido = 'LICENÇA CAPACITAÇÃO';
      else if (normText(contexto).includes('medic')) statusSugerido = 'LICENÇA MÉDICA';
      else if (normText(contexto).includes('premio')) statusSugerido = 'LICENÇA PRÊMIO';

      sugestoes.push({
        docenteNome: docente.nome,
        dataCol,
        statusSugerido,
        motivo: `PCDP ${match.pcdp || 'S/N'} (${fmtDataBR(match.inicio)}–${fmtDataBR(match.termino)})`,
      });
    });
  });

  return sugestoes;
}

/* ============================================================
   CONTROLE DE EMENTAS — RELATÓRIO DE PLANEJAMENTO & COBRANÇA
   ============================================================ */
function splitCsvLine(line: string, sep: string): string[] {
  if (sep === '\t') return line.split('\t').map((c) => c.trim());
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === sep && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export interface ResultadoParsePlanejamento {
  novos: EmentaVinculo[];
  duplicados: number;
  ignorados: number;
}

/**
 * Recebe grade/relatório de planejamento (TSV/CSV copiado ou importado) nas colunas:
 * Semestre, Cod Turma, Nome Docente, SIAPE, Cod Disciplina, Nome Disciplina (ou 5 cols sem Semestre).
 */
export function parsearRelatorioPlanejamento(
  texto: string,
  semestrePadrao: string,
  docentesBase: DocenteBase[],
  existentes: EmentaVinculo[] = []
): ResultadoParsePlanejamento {
  const norm = String(texto || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const linhas = norm.split('\n').map((l) => l.trim()).filter(Boolean);
  const novos: EmentaVinculo[] = [];
  let duplicados = 0;
  let ignorados = 0;

  const keyOf = (e: Pick<EmentaVinculo, 'semestre' | 'turma' | 'docente' | 'coddisc'>) =>
    `${e.semestre}|${e.turma.toUpperCase()}|${normNameKey(e.docente)}|${e.coddisc.toUpperCase()}`;

  const existingKeys = new Set(existentes.map(keyOf));
  const batchKeys = new Set<string>();

  for (const linha of linhas) {
    const sep = linha.includes('\t') ? '\t' : linha.includes(';') ? ';' : ',';
    const cols = splitCsvLine(linha, sep);
    if (cols.length < 4) {
      ignorados++;
      continue;
    }

    const firstLow = normText(cols[0]);
    if (firstLow === 'semestre' || firstLow === 'cod turma' || firstLow === 'turma') {
      continue;
    }

    let semestre = semestrePadrao;
    let turma = '';
    let docente = '';
    let siape = '';
    let coddisc = '';
    let nomedisc = '';
    let enviou: 'Sim' | 'Não' = 'Não';
    let modelo: 'Sim' | 'Não' = 'Não';

    if (/^\d{4}\.[12]$/.test(cols[0])) {
      semestre = cols[0];
      turma = (cols[1] || 'A1').toUpperCase();
      docente = (cols[2] || '').toUpperCase();
      // Aceita formato com ou sem coluna SIAPE
      if (cols.length >= 6 && /^\d{4,10}$/.test(cols[3].replace(/\D/g, ''))) {
        siape = cols[3].replace(/\D/g, '');
        coddisc = (cols[4] || '').toUpperCase();
        nomedisc = (cols[5] || '').toUpperCase();
        enviou = normalizarSimNao(cols[6] || '') || 'Não';
        modelo = enviou === 'Sim' && normalizarSimNao(cols[7] || '') === 'Sim' ? 'Sim' : 'Não';
      } else {
        coddisc = (cols[3] || '').toUpperCase();
        nomedisc = (cols[4] || '').toUpperCase();
      }
    } else {
      // Sem coluna Semestre no início: Turma | Docente | (SIAPE?) | Cod | Disciplina
      turma = (cols[0] || 'A1').toUpperCase();
      docente = (cols[1] || '').toUpperCase();
      if (cols.length >= 5 && /^\d{4,10}$/.test(cols[2].replace(/\D/g, ''))) {
        siape = cols[2].replace(/\D/g, '');
        coddisc = (cols[3] || '').toUpperCase();
        nomedisc = (cols[4] || '').toUpperCase();
      } else {
        coddisc = (cols[2] || '').toUpperCase();
        nomedisc = (cols[3] || '').toUpperCase();
      }
    }

    if ((!docente && !siape) || !coddisc || !nomedisc) {
      ignorados++;
      continue;
    }

    const match = matchDocentePorChave(docentesBase, docente, siape);
    if (match) {
      if (!docente) docente = match.nome.toUpperCase();
      if (!siape && match.siape) siape = match.siape;
    }
    if (!docente) {
      ignorados++;
      continue;
    }

    const vinculo: EmentaVinculo = {
      semestre,
      turma: turma || 'A1',
      docente,
      siape,
      coddisc,
      nomedisc,
      enviou,
      modelo,
    };

    const k = keyOf(vinculo);
    if (existingKeys.has(k) || batchKeys.has(k)) {
      duplicados++;
      continue;
    }
    batchKeys.add(k);
    novos.push(vinculo);
  }

  return { novos, duplicados, ignorados };
}

export interface DocenteEmentaIrregular {
  docente: string;
  email: string;
  totalDisciplinas: number;
  faltandoEnvio: EmentaVinculo[];
  foraModelo: EmentaVinculo[];
}

/**
 * Agrupa vínculos de ementas a partir de `minSemestre` (padrão '2026.1') e retorna todos os docentes
 * que possuem pelo menos 1 disciplina não enviada OU enviada fora do modelo padrão,
 * mesmo quando outras disciplinas do mesmo docente estejam corretas.
 */
export function coletarDocentesEmentasIrregulares(
  ementas: EmentaVinculo[],
  docentesBase: DocenteBase[],
  minSemestre = '2026.1',
  apenasSemestre?: string
): DocenteEmentaIrregular[] {
  const escopo = ementas.filter((e) =>
    apenasSemestre ? e.semestre === apenasSemestre : e.semestre >= minSemestre
  );

  const porDoc = new Map<string, { docente: string; itens: EmentaVinculo[] }>();
  escopo.forEach((e) => {
    const key = normNameKey(e.docente);
    const cur = porDoc.get(key) || { docente: nomeVisivel(e.docente), itens: [] };
    cur.itens.push(e);
    porDoc.set(key, cur);
  });

  const result: DocenteEmentaIrregular[] = [];
  porDoc.forEach((grupo, key) => {
    const faltandoEnvio = grupo.itens.filter((i) => i.enviou !== 'Sim');
    const foraModelo = grupo.itens.filter((i) => i.enviou === 'Sim' && i.modelo !== 'Sim');
    if (faltandoEnvio.length === 0 && foraModelo.length === 0) return;

    const base = docentesBase.find((d) => normNameKey(d.nome) === key);
    result.push({
      docente: grupo.docente,
      email: base?.email || '',
      totalDisciplinas: grupo.itens.length,
      faltandoEnvio,
      foraModelo,
    });
  });

  return result.sort((a, b) => a.docente.localeCompare(b.docente, 'pt-BR'));
}

/* ============================================================
   ACOMPANHAMENTO FUNCIONAL
   ============================================================ */
export const NIVEL_OPTIONS = [
  'ASSISTENTE I - A1',
  'ADJUNTO I - B1',
  'ADJUNTO II - B2',
  'ADJUNTO III - B3',
  'ADJUNTO IV - B4',
  'ASSOCIADO I - C1',
  'ASSOCIADO II - C2',
  'ASSOCIADO III - C3',
  'ASSOCIADO IV - C4',
  'TITULAR - D1',
];

export const VENCIMENTO_OPTIONS = ['VENCIDA', 'EM ANDAMENTO', 'TETO', 'SEM INFORMAÇÕES'] as const;

export function getCategoriaCarreira(nivel: string): 'ASSISTENTE' | 'ADJUNTO' | 'ASSOCIADO' | 'TITULAR' | 'OUTRO' {
  const t = String(nivel || '').toUpperCase();
  if (t.startsWith('ASSISTENTE')) return 'ASSISTENTE';
  if (t.startsWith('ADJUNTO')) return 'ADJUNTO';
  if (t.startsWith('ASSOCIADO')) return 'ASSOCIADO';
  if (t.startsWith('TITULAR')) return 'TITULAR';
  return 'OUTRO';
}

export function normalizarMesAno(v: string): string | null {
  const s = String(v || '').trim();
  if (s === '') return '';
  const m = s.match(/^(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const mes = parseInt(m[1], 10);
  if (mes < 1 || mes > 12) return null;
  return `${String(mes).padStart(2, '0')}/${m[2]}`;
}

export function parseMesAno(s: string): number | null {
  const m = String(s || '').match(/(\d{1,2})\/(\d{4})/);
  if (!m) return null;
  return parseInt(m[2], 10) * 12 + parseInt(m[1], 10);
}

/* ============================================================
   INTEGRAÇÃO CRUZADA ENTRE OS 5 MÓDULOS (SCDP ↔ SEI ↔ DOCENTES)
   ============================================================ */
export interface ScdpSeiVinculo {
  scdp: ProcessoSCDP;
  sei: ProcessoSEI | null;
  correspondencia: 'numero-sei' | 'docente-assunto' | 'sem-vinculo';
}

export interface ReconciliacaoScdpSei {
  vinculos: ScdpSeiVinculo[];
  scdpSemSei: ProcessoSCDP[];
  seiAfastamentoSemScdp: ProcessoSEI[];
  integrados: number;
}

export function reconciliarScdpSei(
  scdpList: ProcessoSCDP[],
  seiList: ProcessoSEI[]
): ReconciliacaoScdpSei {
  const seiPorNumero = new Map<string, ProcessoSEI>();
  seiList.forEach((p) => {
    const k = chaveProcesso(p.numero);
    if (k) seiPorNumero.set(k, p);
  });

  const seiVinculadosIds = new Set<number>();
  const vinculos: ScdpSeiVinculo[] = [];
  const scdpSemSei: ProcessoSCDP[] = [];

  scdpList.forEach((scdp) => {
    const numKey = chaveProcesso(scdp.numero);
    if (numKey && seiPorNumero.has(numKey)) {
      const sei = seiPorNumero.get(numKey)!;
      seiVinculadosIds.add(sei.id);
      vinculos.push({ scdp, sei, correspondencia: 'numero-sei' });
      return;
    }

    const nomeKey = normNameKey(scdp.docenteNome);
    const candidato = seiList.find((sei) => {
      if (seiVinculadosIds.has(sei.id)) return false;
      const sameDoc = normNameKey(sei.interessado) === nomeKey;
      const assuntoLow = normText(sei.assunto);
      const isLeave =
        assuntoLow.includes('afastamento') ||
        assuntoLow.includes('capacitacao') ||
        assuntoLow.includes('licenca') ||
        assuntoLow.includes('ferias') ||
        assuntoLow.includes('prorrogacao');
      return sameDoc && isLeave;
    });

    if (candidato) {
      seiVinculadosIds.add(candidato.id);
      vinculos.push({ scdp, sei: candidato, correspondencia: 'docente-assunto' });
    } else {
      vinculos.push({ scdp, sei: null, correspondencia: 'sem-vinculo' });
      if (
        scdp.tipo !== 'ferias' &&
        scdp.status !== 'Concluído' &&
        scdp.status !== 'Cancelado'
      ) {
        scdpSemSei.push(scdp);
      }
    }
  });

  const seiAfastamentoSemScdp = seiList.filter((sei) => {
    if (seiVinculadosIds.has(sei.id)) return false;
    const assuntoLow = normText(sei.assunto);
    return (
      assuntoLow.includes('afastamento') ||
      assuntoLow.includes('capacitacao') ||
      assuntoLow.includes('prorrogacao') ||
      assuntoLow.includes('pos-doutorado')
    );
  });

  return {
    vinculos,
    scdpSemSei,
    seiAfastamentoSemScdp,
    integrados: vinculos.filter((v) => v.sei !== null).length,
  };
}

export interface DossieDocente {
  nome: string;
  funcional: FuncionalDocente | null;
  scdp: ProcessoSCDP[];
  sei: ProcessoSEI[];
  ementas: EmentaVinculo[];
  plenaria: {
    ano: string;
    presencas: number;
    faltas: number;
    justificadas: number;
    freq: number | null;
  } | null;
}

export function gerarDossieDocente(docenteNome: string, store: GestaoStore): DossieDocente {
  const key = normNameKey(docenteNome);

  const funcional =
    store.funcional.find((f) => normNameKey(f.nome) === key) || null;

  const scdp = store.scdp.filter((p) => normNameKey(p.docenteNome) === key);
  const sei = store.sei.filter((p) => normNameKey(p.interessado) === key);
  const ementas = store.ementas.filter((e) => normNameKey(e.docente) === key);

  const anos = Object.keys(store.plenarias).sort().reverse();
  let plenaria: DossieDocente['plenaria'] = null;
  for (const ano of anos) {
    const dadosAno = store.plenarias[ano];
    const pessoa = dadosAno?.docentes.find((d) => normNameKey(d.nome) === key);
    if (pessoa) {
      const stats = calcPersonStats(pessoa, dadosAno.datas);
      plenaria = { ano, ...stats };
      break;
    }
  }

  return {
    nome: nomeVisivel(docenteNome),
    funcional,
    scdp: ordenarPorPcdpDesc(scdp),
    sei,
    ementas,
    plenaria,
  };
}

export interface AlertaIntegrado {
  id: string;
  modulo: 'scdp' | 'sei' | 'funcional' | 'ementas' | 'cruzamento';
  severidade: 'critico' | 'atencao' | 'info';
  titulo: string;
  detalhe: string;
}

export function buildUnifiedAlerts(store: GestaoStore, refDate?: Date): AlertaIntegrado[] {
  const alerts: AlertaIntegrado[] = [];
  const rec = reconciliarScdpSei(store.scdp, store.sei);

  const docForaPadrao = store.scdp.filter((p) => p.docForaPadrao && p.status !== 'Cancelado');
  if (docForaPadrao.length > 0) {
    alerts.push({
      id: 'scdp-doc-fora-padrao',
      modulo: 'scdp',
      severidade: 'critico',
      titulo: `${docForaPadrao.length} processo(s) SCDP com documentação fora dos padrões`,
      detalhe: `Requer cobrança de reenvio: ${docForaPadrao.slice(0, 3).map((d) => nomeVisivel(d.docenteNome)).join(', ')}.`,
    });
  }

  if (rec.scdpSemSei.length > 0) {
    alerts.push({
      id: 'scdp-sem-sei',
      modulo: 'cruzamento',
      severidade: 'atencao',
      titulo: `${rec.scdpSemSei.length} processo(s) SCDP sem acompanhamento no SEI`,
      detalhe: 'Processos de afastamento/prorrogação cadastrados no SCDP que ainda não possuem trâmite correspondente no SEI.',
    });
  }

  const vencidas = store.funcional.filter((f) => f.vencimento === 'VENCIDA');
  if (vencidas.length > 0) {
    alerts.push({
      id: 'funcional-vencidas',
      modulo: 'funcional',
      severidade: 'critico',
      titulo: `${vencidas.length} progressão(ões) funcional(is) vencida(s)`,
      detalhe: `Prioridade: ${vencidas.slice(0, 3).map((v) => nomeVisivel(v.nome)).join(', ')}${vencidas.length > 3 ? '…' : ''}.`,
    });
  }

  const seiSemInteressado = store.sei.filter((p) => !p.encaminhado && isInteressadoAusente(p));
  if (seiSemInteressado.length > 0) {
    alerts.push({
      id: 'sei-sem-interessado',
      modulo: 'sei',
      severidade: 'atencao',
      titulo: `${seiSemInteressado.length} processo(s) SEI sem interessado identificado`,
      detalhe: 'Abra os detalhes do processo para extrair ou informar o interessado pelo andamento.',
    });
  }

  const sei45 = store.sei.filter((p) => !p.encaminhado && diasDesde(p.dataEntrada, refDate) > 45);
  if (sei45.length > 0) {
    alerts.push({
      id: 'sei-parados-45',
      modulo: 'sei',
      severidade: 'critico',
      titulo: `${sei45.length} processo(s) SEI sem movimentação há 45+ dias`,
      detalhe: 'Requer cobrança de ciência ou encaminhamento à unidade de destino.',
    });
  }

  const scdpVencendo = store.scdp.filter((p) => {
    const d = diasRestantes(p.termino, refDate);
    return p.status !== 'Concluído' && p.status !== 'Cancelado' && d !== null && d >= 0 && d <= 15;
  });
  if (scdpVencendo.length > 0) {
    alerts.push({
      id: 'scdp-prazo-15',
      modulo: 'scdp',
      severidade: 'atencao',
      titulo: `${scdpVencendo.length} afastamento(s)/prorrogação(ões) vencem em até 15 dias`,
      detalhe: 'Avalie necessidade de prestação de contas no SCDP ou abertura de prorrogação.',
    });
  }

  const ementasIrregulares = coletarDocentesEmentasIrregulares(store.ementas, store.docentes, '2026.1');
  if (ementasIrregulares.length > 0) {
    alerts.push({
      id: 'ementas-pendentes',
      modulo: 'ementas',
      severidade: 'info',
      titulo: `${ementasIrregulares.length} docente(s) com ementas pendentes ou fora do padrão (≥ 2026.1)`,
      detalhe: 'Acesse Controle de Ementas ou use Resumo de Pendências para copiar os e-mails de cobrança.',
    });
  }

  const conflitosEmentaScdp = cruzarEmentasComAfastamentosScdp(
    store.ementas,
    store.scdp,
    store.docentes
  );
  if (conflitosEmentaScdp.length > 0) {
    alerts.push({
      id: 'ementas-conflito-scdp',
      modulo: 'ementas',
      severidade: 'atencao',
      titulo: `${conflitosEmentaScdp.length} disciplina(s) alocada(s) a docente com afastamento SCDP`,
      detalhe: `Verifique alocação em Controle de Ementas: ${conflitosEmentaScdp
        .slice(0, 2)
        .map((c) => `${nomeVisivel(c.docenteNome)} (${c.vinculo.coddisc})`)
        .join(', ')}.`,
    });
  }

  return alerts;
}

/* ============================================================
   PADRONIZAÇÃO DE PLANILHAS (CHAVE SIAPE, SEI TEXTO, STATUS)
   ============================================================ */
export function matchDocentePorChave(
  docentes: DocenteBase[],
  nome: string,
  siape?: string
): DocenteBase | undefined {
  const sLimpo = String(siape || '').replace(/\D/g, '');
  if (sLimpo) {
    const porSiape = docentes.find((d) => String(d.siape || '').replace(/\D/g, '') === sLimpo);
    if (porSiape) return porSiape;
  }
  const nKey = normNameKey(nome);
  return nKey ? docentes.find((d) => normNameKey(d.nome) === nKey) : undefined;
}

export function formatarNumeroSEIPadrao(raw: string): string {
  const clean = String(raw || '').trim();
  if (validarNumeroSEI(clean)) return clean;
  const digits = clean.replace(/\D/g, '');
  if (digits.length === 17) {
    return `${digits.slice(0, 5)}.${digits.slice(5, 11)}/${digits.slice(11, 15)}-${digits.slice(15, 17)}`;
  }
  return aplicarMascaraSEI(clean);
}

export function normalizarSimNao(v: string): 'Sim' | 'Não' | '' {
  const t = normText(v);
  if (!t) return '';
  if (t === 'sim' || t === 's' || t === 'ok' || t === '1' || t === 'true') return 'Sim';
  if (t === 'nao' || t === 'n' || t === '0' || t === 'false') return 'Não';
  return '';
}

export function normalizarStatusScdp(v: string): ScdpStatus {
  const t = normText(v);
  if (t.includes('conclu')) return 'Concluído';
  if (t.includes('cancel')) return 'Cancelado';
  if (t.includes('penden')) return 'Pendente';
  return 'Em análise';
}

/* ============================================================
   CRIAÇÃO AUTOMÁTICA DE REGISTRO SCDP A PARTIR DO SEI
   ============================================================ */
export function isSeiRelacionadoScdp(procSei: Pick<ProcessoSEI, 'assunto' | 'descricao' | 'observacoes' | 'pendencia'>, textoExtra = ''): boolean {
  const txt = normText(
    `${procSei.assunto} ${procSei.descricao} ${procSei.observacoes} ${procSei.pendencia} ${textoExtra}`
  );
  return (
    txt.includes('afastamento') ||
    txt.includes('prorrogacao') ||
    txt.includes('ferias') ||
    txt.includes('capacitacao') ||
    txt.includes('pos-doutorado') ||
    txt.includes('scdp') ||
    txt.includes('pcdp') ||
    txt.includes('diarias')
  );
}

export function extrairDadosScdpDeSei(
  procSei: ProcessoSEI,
  docentesBase: DocenteBase[],
  textoExtra = ''
): Omit<ProcessoSCDP, 'id'> {
  const contextoCompleto = `${procSei.assunto}\n${procSei.descricao}\n${procSei.observacoes}\n${textoExtra}\n${(procSei.historico || []).map((h) => h.desc).join('\n')}`;
  const txtNorm = normText(contextoCompleto);

  const tipo: ProcessoSCDP['tipo'] = txtNorm.includes('prorrog')
    ? 'prorrogacao'
    : txtNorm.includes('ferias')
      ? 'ferias'
      : 'afastamento';

  // Extrai PCDP explícita se houver (ex.: "PCDP 000945/26" ou "000945/2026")
  const pcdpMatch =
    contextoCompleto.match(/PCDP\s*[:#\-]?\s*(\d{3,6}\/\d{2,4}(?:-\d+)?)/i) ||
    contextoCompleto.match(/\b(\d{4,6}\/\d{2})\b/);
  const pcdp = pcdpMatch?.[1] || '';

  // Extrai datas DD/MM/AAAA para tentar popular início/término quando informados no texto
  const datasBR = Array.from(contextoCompleto.matchAll(/\b(\d{2}\/\d{2}\/\d{4})\b/g)).map((m) =>
    converterDataBR(m[1])
  );
  const inicio = datasBR[0] || procSei.dataEntrada || hojeISO();
  const terminoDefault = new Date(new Date(`${inicio}T12:00:00`).getTime() + 30 * 86400000)
    .toISOString()
    .slice(0, 10);
  const termino = datasBR[1] && datasBR[1] >= inicio ? datasBR[1] : terminoDefault;

  const docenteNomeRaw = isInteressadoAusente(procSei)
    ? extrairInteressadoDoTexto(contextoCompleto, docentesBase) || 'DOCENTE A IDENTIFICAR'
    : procSei.interessado;
  const docenteMatch = matchDocentePorChave(docentesBase, docenteNomeRaw);

  const docForaPadrao =
    txtNorm.includes('fora do padrao') ||
    txtNorm.includes('documentacao correta') ||
    normText(procSei.pendencia).includes('documentacao correta');

  let status: ScdpStatus = 'Em análise';
  if (normText(procSei.situacao).includes('conclu') || txtNorm.includes('concluido na unidade')) {
    status = procSei.encaminhado ? 'Concluído' : 'Em análise';
  } else if (docForaPadrao || normText(procSei.pendencia).includes('falta')) {
    status = 'Pendente';
  }

  let local = '';
  if (txtNorm.includes('exterior') || txtNorm.includes('internacional')) local = 'Exterior';
  else if (txtNorm.includes('pais') || txtNorm.includes('nacional')) local = 'No País';

  return {
    siape: docenteMatch?.cpf || docenteMatch?.siape || '',
    cpf: docenteMatch?.cpf || '',
    docenteNome: docenteMatch?.nome || docenteNomeRaw.toUpperCase(),
    tipo,
    inicio,
    termino,
    pcdp,
    numero: procSei.numero,
    local,
    instituicao: procSei.assunto.replace(/^Pessoal:\s*/i, '').trim(),
    pendencia: procSei.pendencia || (procSei.encaminhado ? `Encaminhado SEI → ${procSei.unidadeEncaminhar}` : ''),
    status,
    enviarDoc: Boolean(procSei.pendencia),
    usufruida: false,
    observacoes: `Gerado automaticamente via Acompanhamento SEI (${procSei.numero}).`,
    prazo: '',
    docForaPadrao,
    docForaPadraoMotivo: docForaPadrao
      ? 'Sinalizado no acompanhamento SEI como documentação fora do padrão / pendente de correção.'
      : undefined,
  };
}

/* ============================================================
   CRUZAMENTO EMENTAS × AFASTAMENTOS SCDP
   ============================================================ */
export interface ConflitoEmentaScdp {
  vinculo: EmentaVinculo;
  scdp: ProcessoSCDP;
  docenteNome: string;
}

export function intervaloSemestreISO(semestre: string): { inicio: string; fim: string } | null {
  const m = String(semestre || '').trim().match(/^(\d{4})\.([12])$/);
  if (!m) return null;
  const ano = m[1];
  return m[2] === '1'
    ? { inicio: `${ano}-02-01`, fim: `${ano}-07-31` }
    : { inicio: `${ano}-08-01`, fim: `${ano}-12-31` };
}

export function cruzarEmentasComAfastamentosScdp(
  ementas: EmentaVinculo[],
  scdpList: ProcessoSCDP[],
  docentesBase: DocenteBase[] = []
): ConflitoEmentaScdp[] {
  const conflitos: ConflitoEmentaScdp[] = [];
  const afastamentos = scdpList.filter(
    (s) => s.tipo !== 'ferias' && s.status !== 'Cancelado' && s.inicio && s.termino
  );

  for (const v of ementas) {
    const semRange = intervaloSemestreISO(v.semestre);
    if (!semRange) continue;
    const docVinculo = matchDocentePorChave(docentesBase, v.docente, v.siape);
    const vKey = docVinculo ? normNameKey(docVinculo.nome) : normNameKey(v.docente);

    const matchScdp = afastamentos.find((s) => {
      const sDoc = matchDocentePorChave(docentesBase, s.docenteNome, s.siape);
      const sKey = sDoc ? normNameKey(sDoc.nome) : normNameKey(s.docenteNome);
      const mesmoDocente =
        (docVinculo?.siape && sDoc?.siape && docVinculo.siape === sDoc.siape) || sKey === vKey;
      if (!mesmoDocente) return false;
      return s.inicio <= semRange.fim && s.termino >= semRange.inicio;
    });

    if (matchScdp) {
      conflitos.push({
        vinculo: v,
        scdp: matchScdp,
        docenteNome: nomeVisivel(v.docente),
      });
    }
  }

  return conflitos;
}

/* ============================================================
   MÉTRICAS DE SLA (SEI) E JANELA DE RETORNO (SCDP)
   ============================================================ */
export interface SlaUnidadeResumo {
  unidade: string;
  ativos: number;
  encaminhados: number;
  mediaDiasAtivos: number;
}

export interface MetricasPrazoDepartamento {
  mediaAtivosDias: number;
  mediaEncaminhamentoDias: number;
  slaPorUnidade: SlaUnidadeResumo[];
  retornosScdpJanela: ProcessoSCDP[];
  janelaDias: number;
}

export function calcularMetricasPrazoDepartamento(
  store: GestaoStore,
  janelaDias = 30,
  refDate?: Date
): MetricasPrazoDepartamento {
  const ativos = store.sei.filter((p) => !p.encaminhado);
  const encaminhados = store.sei.filter((p) => p.encaminhado && p.dataEntrada && p.dataEncaminhamento);

  const mediaAtivosDias = ativos.length
    ? Math.round(ativos.reduce((acc, p) => acc + diasDesde(p.dataEntrada, refDate), 0) / ativos.length)
    : 0;

  const temposEnc = encaminhados.map((p) => {
    const tIni = new Date(`${p.dataEntrada.slice(0, 10)}T12:00:00`).getTime();
    const tFim = new Date(`${p.dataEncaminhamento.slice(0, 10)}T12:00:00`).getTime();
    if (!Number.isFinite(tIni) || !Number.isFinite(tFim)) return 0;
    return Math.max(0, Math.round((tFim - tIni) / 86400000));
  });
  const mediaEncaminhamentoDias = temposEnc.length
    ? Math.round(temposEnc.reduce((a, b) => a + b, 0) / temposEnc.length)
    : 0;

  const unitMap = new Map<string, { ativos: ProcessoSEI[]; encaminhados: number }>();
  for (const p of store.sei) {
    const u = (p.unidadeEncaminhar || 'A definir').trim().toUpperCase();
    const cur = unitMap.get(u) || { ativos: [], encaminhados: 0 };
    if (p.encaminhado) cur.encaminhados++;
    else cur.ativos.push(p);
    unitMap.set(u, cur);
  }
  const slaPorUnidade: SlaUnidadeResumo[] = Array.from(unitMap.entries())
    .map(([unidade, grp]) => ({
      unidade,
      ativos: grp.ativos.length,
      encaminhados: grp.encaminhados,
      mediaDiasAtivos: grp.ativos.length
        ? Math.round(
            grp.ativos.reduce((acc, p) => acc + diasDesde(p.dataEntrada, refDate), 0) /
              grp.ativos.length
          )
        : 0,
    }))
    .sort((a, b) => b.ativos + b.encaminhados - (a.ativos + a.encaminhados))
    .slice(0, 6);

  const retornosScdpJanela = store.scdp
    .filter((p) => {
      if (p.status === 'Concluído' || p.status === 'Cancelado') return false;
      const d = diasRestantes(p.termino, refDate);
      return d !== null && d >= -15 && d <= janelaDias;
    })
    .sort((a, b) => (diasRestantes(a.termino, refDate) ?? 999) - (diasRestantes(b.termino, refDate) ?? 999));

  return {
    mediaAtivosDias,
    mediaEncaminhamentoDias,
    slaPorUnidade,
    retornosScdpJanela,
    janelaDias,
  };
}

/* ============================================================
   CALENDÁRIO DEPARTAMENTAL UNIFICADO
   ============================================================ */
export interface EventoCalendario {
  id: string;
  dataISO: string; // YYYY-MM-DD
  tipo: 'plenaria' | 'scdp-inicio' | 'scdp-termino' | 'ferias' | 'funcional';
  titulo: string;
  subtitulo: string;
  modulo: 'plenarias' | 'scdp' | 'funcional';
  critico?: boolean;
}

export function construirEventosCalendario(store: GestaoStore, anoMes: string): EventoCalendario[] {
  const eventos: EventoCalendario[] = [];
  const [ano = '', mes = ''] = String(anoMes || '').split('-');
  if (!ano || !mes) return eventos;

  // 1. Presença em Plenárias no mês
  const dadosAno = store.plenarias[ano];
  if (dadosAno) {
    dadosAno.datas.forEach((dt) => {
      const iso = parseDataPlenariaISO(dt);
      if (iso && iso.startsWith(anoMes)) {
        const stats = calcMeetingStats(dt, dadosAno.docentes);
        eventos.push({
          id: `plen-${dt}`,
          dataISO: iso,
          tipo: 'plenaria',
          titulo: `Plenária Departamental (${dt})`,
          subtitulo: stats.total > 0 ? `${stats.presentes}P · ${stats.ausentes}F · ${stats.justificadas}J` : 'Reunião agendada/registrada',
          modulo: 'plenarias',
        });
      }
    });
  }

  // 2. SCDP (Afastamentos, Prorrogações e Férias)
  store.scdp.forEach((p) => {
    if (p.status === 'Cancelado') return;
    const nome = nomeVisivel(p.docenteNome);
    if (p.inicio && p.inicio.startsWith(anoMes)) {
      eventos.push({
        id: `scdp-ini-${p.id}`,
        dataISO: p.inicio.slice(0, 10),
        tipo: p.tipo === 'ferias' ? 'ferias' : 'scdp-inicio',
        titulo: `${p.tipo === 'ferias' ? 'Início Férias' : p.tipo === 'prorrogacao' ? 'Início Prorrogação' : 'Início Afastamento'} — ${nome}`,
        subtitulo: `PCDP ${p.pcdp || 'S/N'} · ${p.local || 'SSN'}`,
        modulo: 'scdp',
      });
    }
    if (p.termino && p.termino.startsWith(anoMes)) {
      eventos.push({
        id: `scdp-fim-${p.id}`,
        dataISO: p.termino.slice(0, 10),
        tipo: p.tipo === 'ferias' ? 'ferias' : 'scdp-termino',
        titulo: `${p.tipo === 'ferias' ? 'Retorno Férias' : 'Término SCDP'} — ${nome}`,
        subtitulo: `PCDP ${p.pcdp || 'S/N'} · ${p.status}`,
        modulo: 'scdp',
        critico: p.status !== 'Concluído',
      });
    }
  });

  // 3. Progressões Funcionais com previsão no mês (MM/AAAA)
  const mmAaaa = `${mes}/${ano}`;
  store.funcional.forEach((f) => {
    if (f.proximaProgr === mmAaaa) {
      eventos.push({
        id: `func-${f.nome}`,
        dataISO: `${anoMes}-01`,
        tipo: 'funcional',
        titulo: `Progressão Funcional — ${nomeVisivel(f.nome)}`,
        subtitulo: `${f.nivelAtual} → ${f.proximoNivel} (${f.vencimento})`,
        modulo: 'funcional',
        critico: f.vencimento === 'VENCIDA',
      });
    }
  });

  return eventos.sort((a, b) => a.dataISO.localeCompare(b.dataISO));
}

/* ============================================================
   RESUMO DE PENDÊNCIAS — TEMPLATE CONSOLIDADO DE E-MAIL
   ============================================================ */
export interface ResumoPendenciasSemestreGrupo {
  semestre: string;
  docentes: DocenteEmentaIrregular[];
}

export interface ResumoPendenciasEmail {
  assunto: string;
  destinatarios: string[];
  destinatariosTexto: string;
  corpo: string;
  scdpIrregulares: ProcessoSCDP[];
  ementasPorSemestre: ResumoPendenciasSemestreGrupo[];
  totalDocentesUnicos: number;
}

export function gerarTemplateResumoPendencias(
  store: GestaoStore,
  minSemestre = '2026.1'
): ResumoPendenciasEmail {
  const scdpIrregulares = ordenarPorPcdpDesc(
    store.scdp.filter((p) => p.docForaPadrao && p.status !== 'Cancelado')
  );

  const semestres = Array.from(
    new Set(store.ementas.filter((e) => e.semestre >= minSemestre).map((e) => e.semestre))
  )
    .sort()
    .reverse();

  const ementasPorSemestre: ResumoPendenciasSemestreGrupo[] = semestres
    .map((sem) => ({
      semestre: sem,
      docentes: coletarDocentesEmentasIrregulares(store.ementas, store.docentes, minSemestre, sem),
    }))
    .filter((g) => g.docentes.length > 0);

  const emailSet = new Set<string>();
  const nomesUnicos = new Set<string>();

  scdpIrregulares.forEach((p) => {
    nomesUnicos.add(normNameKey(p.docenteNome));
    const doc = matchDocentePorChave(store.docentes, p.docenteNome, p.siape);
    if (doc?.email) emailSet.add(doc.email);
  });

  ementasPorSemestre.forEach((g) => {
    g.docentes.forEach((d) => {
      nomesUnicos.add(normNameKey(d.docente));
      if (d.email) emailSet.add(d.email);
    });
  });

  const destinatarios = Array.from(emailSet).sort();
  const destinatariosTexto = destinatarios.join('; ');
  const listaSemestresLabel =
    ementasPorSemestre.map((g) => g.semestre).join(', ') || minSemestre;
  const assunto = `Resumo de Pendências Departamentais — Ementas (${listaSemestresLabel}) e Documentação SCDP (SSN/UFF)`;

  const linhas: string[] = [
    `Assunto: ${assunto}`,
    ...(destinatariosTexto ? [`CCO / Destinatários: ${destinatariosTexto}`, ''] : ['']),
    'Prezados(as) Docentes,',
    '',
    'Encaminhamos o resumo consolidado das pendências registradas na Secretaria do Departamento de Serviço Social de Niterói (SSN/UFF), organizado por semestre letivo e processos SCDP:',
    '',
  ];

  if (ementasPorSemestre.length > 0) {
    linhas.push('1. EMENTAS PENDENTES OU FORA DO MODELO PADRÃO (CONSOLIDADO POR SEMESTRE)');
    ementasPorSemestre.forEach((grp) => {
      linhas.push(`\n--- Semestre ${grp.semestre} (${grp.docentes.length} docente(s)) ---`);
      grp.docentes.forEach((d) => {
        const pends = [
          ...d.faltandoEnvio.map((x) => `${x.turma} ${x.coddisc} (não enviada)`),
          ...d.foraModelo.map((x) => `${x.turma} ${x.coddisc} (fora do modelo)`),
        ].join('; ');
        linhas.push(`• ${d.docente}${d.email ? ` <${d.email}>` : ''}: ${pends}`);
      });
    });
    linhas.push('');
  } else {
    linhas.push('1. EMENTAS: Nenhuma pendência registrada a partir de ' + minSemestre + '.', '');
  }

  if (scdpIrregulares.length > 0) {
    linhas.push(`2. DOCUMENTAÇÃO SCDP FORA DO PADRÃO (${scdpIrregulares.length} processo(s))`);
    scdpIrregulares.forEach((p) => {
      const doc = matchDocentePorChave(store.docentes, p.docenteNome, p.siape);
      const motivo =
        p.docForaPadraoMotivo?.trim() ||
        p.pendencia?.trim() ||
        'Documentação fora das especificações exigidas.';
      linhas.push(
        `• ${nomeVisivel(p.docenteNome)}${doc?.email ? ` <${doc.email}>` : ''} — PCDP ${p.pcdp || 'S/N'}${p.numero ? ` (SEI ${p.numero})` : ''}: ${motivo}`
      );
    });
    linhas.push('');
  } else {
    linhas.push('2. DOCUMENTAÇÃO SCDP: Nenhuma pendência de reenvio registrada.', '');
  }

  linhas.push(
    'Solicitamos a gentileza de regularizar os envios correspondentes no modelo oficial do SSN/UFF ou responder a este e-mail com a documentação corrigida em PDF.',
    '',
    'Atenciosamente,',
    'Secretaria do Departamento de Serviço Social de Niterói (SSN · UFF)'
  );

  return {
    assunto,
    destinatarios,
    destinatariosTexto,
    corpo: linhas.join('\n'),
    scdpIrregulares,
    ementasPorSemestre,
    totalDocentesUnicos: nomesUnicos.size,
  };
}

