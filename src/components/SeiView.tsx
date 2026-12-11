import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ClipboardPaste,
  Copy,
  Edit3,
  Eye,
  FilePlus2,
  GitCompare,
  History,
  Plane,
  Printer,
  Search,
  Send,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import type { DocenteBase, PendenciaSEI, ProcessoSCDP, ProcessoSEI, ScdpStatus } from '../types/gestao';
import {
  aplicarMascaraSEI,
  chaveProcesso,
  compararCaixaSEI,
  consolidarProcessosSEI,
  diasDesde,
  extrairDadosScdpDeSei,
  extrairInteressadoDoTexto,
  fmtDataBR,
  formatarNumeroSEIPadrao,
  hojeISO,
  inferirSituacaoSEI,
  isInteressadoAusente,
  isSeiRelacionadoScdp,
  movimentosParaHistorico,
  nomeVisivel,
  normText,
  parsearApenasMovimentos,
  parsearTextoSEI,
  recomendarEncaminhamentoSEI,
  reconciliarScdpSei,
  sugerirSyncScdpPorAndamentoSEI,
  validarNumeroSEI,
} from '../utils/domain';
import { sanitizeHttpUrl } from '../utils/security';
import { ConfirmModal } from './ConfirmModal';
import { CopyActionButton } from './CopyActionButton';

interface SeiViewProps {
  subTab: string;
  processos: ProcessoSEI[];
  scdpList: ProcessoSCDP[];
  docentes: DocenteBase[];
  unidadesUff: string[];
  onReplaceAllSei: (lista: ProcessoSEI[]) => void;
  onSaveProcesso: (proc: ProcessoSEI, isNew: boolean) => void;
  onDeleteProcesso: (id: number) => void;
  onAddDocenteQuick: (nome: string) => void;
  onAbrirScdp: (scdp: ProcessoSCDP) => void;
  onSyncScdpFromSei?: (scdp: ProcessoSCDP, novoStatus: ScdpStatus, novaPendencia: string) => void;
  onCreateScdpFromSei?: (procSei: ProcessoSEI, textoExtra?: string) => ProcessoSCDP | null;
  onAutoSyncScdpFromSei?: (procSei: ProcessoSEI, textoExtra?: string, createIfMissing?: boolean) => void;
  onOpenPrintPreview?: () => void;
  onNotify: (tipo: 'success' | 'error' | 'info' | 'warn', titulo: string, msg: string) => void;
}

const PENDENCIA_OPTIONS: { value: PendenciaSEI; label: string }[] = [
  { value: '', label: 'Sem pendência' },
  { value: 'Falta Documentação e Ciência da Chefia', label: 'Falta Doc. e Chefia' },
  { value: 'Falta Documentação e Ciência do Interessado', label: 'Falta Doc. e Interessado' },
  { value: 'Falta Ciência do Interessado', label: 'Falta Interessado' },
  { value: 'Falta Ciência da Chefia', label: 'Falta Chefia' },
  { value: 'Falta Documentação: Relatório, Formulário ou Ata', label: 'Falta Documentação' },
  { value: 'Falta Envio da Documentação Correta', label: 'Doc. Fora do Padrão' },
  { value: 'Para encaminhar', label: 'Para encaminhar' },
  { value: 'Processo Comum em andamento', label: 'Processo Comum' },
];

const TEMPLATES_ANDAMENTO = [
  'Processo recebido na unidade (SSN)',
  'Ciência da Chefia registrada no processo',
  'Ciência do Interessado anexada ao processo',
  'Aguardando juntada de relatório/formulário/ata',
  'Retornou à SSN para novas providências',
];

const EMPTY_SEI = (): Omit<ProcessoSEI, 'id'> => ({
  numero: '',
  assunto: '',
  interessado: '',
  dataEntrada: hojeISO(),
  unidade: 'SSN',
  usuario: 'Secretaria SSN',
  descricao: 'Processo recebido na unidade',
  situacao: 'Em andamento',
  pendencia: 'Para encaminhar',
  unidadeEncaminhar: 'PROGEPE',
  unidadeOrigem: 'SSN',
  linkDocumento: '',
  vistoSSN: false,
  cienciaChefia: false,
  cienciaInteressado: false,
  encaminhado: false,
  dataEncaminhamento: '',
  observacoes: '',
  historico: [{ data: hojeISO(), desc: 'Processo cadastrado no painel (SSN)', autor: 'Secretaria SSN' }],
});

export const SeiView: React.FC<SeiViewProps> = ({
  subTab,
  processos,
  scdpList,
  docentes,
  unidadesUff,
  onReplaceAllSei,
  onSaveProcesso,
  onDeleteProcesso,
  onAddDocenteQuick,
  onAbrirScdp,
  onSyncScdpFromSei,
  onCreateScdpFromSei,
  onAutoSyncScdpFromSei,
  onOpenPrintPreview,
  onNotify,
}) => {
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');
  const [pendFilter, setPendFilter] = useState<string>('todas');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  // Modais
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<Omit<ProcessoSEI, 'id'>>(EMPTY_SEI);
  const [autoSyncScdpOnForm, setAutoSyncScdpOnForm] = useState(true);
  const [quickInteressadoOpen, setQuickInteressadoOpen] = useState(false);
  const [quickInteressadoNome, setQuickInteressadoNome] = useState('');

  const [detailProcId, setDetailProcId] = useState<number | null>(null);
  const [detailInteressadoInput, setDetailInteressadoInput] = useState('');
  const [detailAndamentoTexto, setDetailAndamentoTexto] = useState('');

  const [andamentoProcId, setAndamentoProcId] = useState<number | null>(null);
  const [andamentoTexto, setAndamentoTexto] = useState('');
  const [autoSyncScdpOnAndamento, setAutoSyncScdpOnAndamento] = useState(true);

  const [inserirControleOpen, setInserirControleOpen] = useState(false);
  const [controleTexto, setControleTexto] = useState('');

  const [compararOpen, setCompararOpen] = useState(false);
  const [compararTexto, setCompararTexto] = useState('');

  const [rascunhoOpen, setRascunhoOpen] = useState(false);

  const [bulkPendOpen, setBulkPendOpen] = useState(false);
  const [bulkPendValue, setBulkPendValue] = useState<PendenciaSEI>('Para encaminhar');

  const [bulkEncOpen, setBulkEncOpen] = useState(false);
  const [bulkEncUnidade, setBulkEncUnidade] = useState('PROGEPE');

  const [deleteTarget, setDeleteTarget] = useState<ProcessoSEI | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
      if (e.key === 'Escape') {
        setFormOpen(false);
        setDetailProcId(null);
        setAndamentoProcId(null);
        setInserirControleOpen(false);
        setCompararOpen(false);
        setRascunhoOpen(false);
        setBulkPendOpen(false);
        setBulkEncOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const consolidados = useMemo(() => consolidarProcessosSEI(processos), [processos]);
  const detailProc = useMemo(
    () => (detailProcId !== null ? consolidados.find((p) => p.id === detailProcId) || null : null),
    [consolidados, detailProcId]
  );
  const andamentoProc = useMemo(
    () => (andamentoProcId !== null ? consolidados.find((p) => p.id === andamentoProcId) || null : null),
    [consolidados, andamentoProcId]
  );
  const reconciliacao = useMemo(() => reconciliarScdpSei(scdpList, consolidados), [scdpList, consolidados]);
  const scdpBySeiId = useMemo(() => {
    const m = new Map<number, ProcessoSCDP>();
    reconciliacao.vinculos.forEach((v) => {
      if (v.sei) m.set(v.sei.id, v.scdp);
    });
    return m;
  }, [reconciliacao]);

  const ativos = useMemo(() => consolidados.filter((p) => !p.encaminhado), [consolidados]);
  const encaminhados = useMemo(() => consolidados.filter((p) => p.encaminhado), [consolidados]);

  const listaBaseSubTab = subTab === 'encaminhados' ? encaminhados : ativos;

  const filtered = useMemo(() => {
    const q = normText(search);
    return listaBaseSubTab.filter((p) => {
      if (subTab === 'ativos' && pendFilter !== 'todas') {
        if (pendFilter === 'sem' && p.pendencia !== '') return false;
        if (pendFilter !== 'sem' && p.pendencia !== pendFilter) return false;
      }
      if (!q) return true;
      return (
        normText(p.numero).includes(q) ||
        normText(p.assunto).includes(q) ||
        normText(p.interessado).includes(q) ||
        normText(p.pendencia).includes(q) ||
        normText(p.unidadeEncaminhar).includes(q)
      );
    });
  }, [listaBaseSubTab, subTab, pendFilter, search]);

  const porInteressado = useMemo(() => {
    const q = normText(search);
    const map = new Map<string, ProcessoSEI[]>();
    ativos.forEach((p) => {
      if (
        q &&
        !normText(p.interessado).includes(q) &&
        !normText(p.numero).includes(q) &&
        !normText(p.assunto).includes(q)
      ) {
        return;
      }
      const key = p.interessado || 'Não informado';
      const arr = map.get(key) || [];
      arr.push(p);
      map.set(key, arr);
    });
    return Array.from(map.entries()).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  }, [ativos, search]);

  const historicoGlobal = useMemo(() => {
    const eventos: { data: string; numero: string; interessado: string; desc: string; autor: string }[] = [];
    consolidados.forEach((p) => {
      (p.historico || []).forEach((h) => {
        eventos.push({
          data: h.data,
          numero: p.numero,
          interessado: p.interessado,
          desc: h.desc,
          autor: h.autor,
        });
      });
    });
    return eventos.sort((a, b) => b.data.localeCompare(a.data));
  }, [consolidados]);

  // Gráfico 8 semanas Entradas x Saídas (âncora dinâmica pela movimentação mais recente)
  const chartSemanas = useMemo(() => {
    const weeks: { label: string; start: string; end: string; entradas: number; saidas: number }[] = [];
    let maxTime = Date.now();
    consolidados.forEach((p) => {
      const datas = [p.dataEntrada, p.dataEncaminhamento, ...(p.historico || []).map((h) => h.data)];
      datas.forEach((d) => {
        if (d && /^\d{4}-\d{2}-\d{2}/.test(d)) {
          const t = new Date(`${d.slice(0, 10)}T12:00:00`).getTime();
          if (!Number.isNaN(t) && t > maxTime) maxTime = t;
        }
      });
    });
    const base = new Date(maxTime);
    for (let i = 7; i >= 0; i--) {
      const startD = new Date(base.getTime() - (i * 7 + 6) * 86400000);
      const endD = new Date(base.getTime() - i * 7 * 86400000);
      const start = hojeISO(startD);
      const end = hojeISO(endD);
      const entradas = consolidados.filter((p) => p.dataEntrada >= start && p.dataEntrada <= end).length;
      const saidas = consolidados.filter(
        (p) => p.encaminhado && p.dataEncaminhamento >= start && p.dataEncaminhamento <= end
      ).length;
      weeks.push({
        label: `${end.slice(8, 10)}/${end.slice(5, 7)}`,
        start,
        end,
        entradas,
        saidas,
      });
    }
    const maxVal = Math.max(2, ...weeks.map((w) => Math.max(w.entradas, w.saidas)));
    return { weeks, maxVal };
  }, [consolidados]);

  // Parser preview para Inserir do Controle
  const parsedControle = useMemo(() => {
    if (!controleTexto.trim()) return null;
    const blocos = parsearTextoSEI(controleTexto);
    const byKey = new Map(processos.map((p) => [chaveProcesso(p.numero), p]));
    let novos = 0;
    let atualizados = 0;
    let reativados = 0;
    const itens = blocos.map((b) => {
      const ex = byKey.get(chaveProcesso(b.numero));
      if (!ex) {
        novos++;
        return { ...b, status: 'novo' as const };
      }
      if (ex.encaminhado) {
        reativados++;
        return { ...b, status: 'reativado' as const };
      }
      atualizados++;
      return { ...b, status: 'atualizado' as const };
    });
    return { itens, novos, atualizados, reativados };
  }, [controleTexto, processos]);

  const comparacaoCaixa = useMemo(() => {
    if (!compararTexto.trim()) return null;
    return compararCaixaSEI(compararTexto, consolidados);
  }, [compararTexto, consolidados]);

  function toggleSelect(id: number) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function toggleScienceChip(proc: ProcessoSEI, field: 'cienciaChefia' | 'cienciaInteressado' | 'vistoSSN') {
    const updated: ProcessoSEI = { ...proc, [field]: !proc[field] };
    onSaveProcesso(updated, false);
  }

  function openNewForm() {
    setEditingId(null);
    setForm(EMPTY_SEI());
    setFormOpen(true);
  }

  function openEditForm(proc: ProcessoSEI) {
    setEditingId(proc.id);
    const { id: _id, _duplicatasOcultas: _dup, ...rest } = proc;
    setForm({ ...rest });
    setFormOpen(true);
  }

  function submitForm(e: React.FormEvent) {
    e.preventDefault();
    const numeroPadrao = formatarNumeroSEIPadrao(form.numero);
    if (!validarNumeroSEI(numeroPadrao)) {
      onNotify('warn', 'Número SEI inválido', 'Utilize o formato 23069.XXXXXX/AAAA-DD.');
      return;
    }
    if (!form.assunto.trim()) {
      onNotify('warn', 'Assunto obrigatório', 'Informe o tipo/assunto do processo.');
      return;
    }
    const nextId = editingId || Math.max(0, ...processos.map((p) => p.id)) + 1;
    const savedProc: ProcessoSEI = {
      ...form,
      id: nextId,
      numero: numeroPadrao,
      interessado: form.interessado.trim().toUpperCase(),
      linkDocumento: sanitizeHttpUrl(form.linkDocumento),
    };
    onSaveProcesso(savedProc, !editingId);
    if (autoSyncScdpOnForm && onAutoSyncScdpFromSei && isSeiRelacionadoScdp(savedProc)) {
      onAutoSyncScdpFromSei(savedProc, '', true);
    }
    setFormOpen(false);
  }

  function applyInserirControle() {
    if (!parsedControle || !parsedControle.itens.length) return;
    let nextId = Math.max(0, ...processos.map((p) => p.id)) + 1;
    const nextList = processos.map((p) => ({ ...p, historico: [...p.historico] }));
    const idxMap = new Map(nextList.map((p, idx) => [chaveProcesso(p.numero), idx]));
    const touchedScdpRelated: ProcessoSEI[] = [];

    parsedControle.itens.forEach((b) => {
      const k = chaveProcesso(b.numero);
      const hist = movimentosParaHistorico(b.movimentos);
      const ultimo = b.movimentos[0];
      const existingIdx = idxMap.get(k);

      if (existingIdx !== undefined) {
        const cur = nextList[existingIdx];
        const wasForwarded = cur.encaminhado;
        const mergedHist = [...cur.historico];
        hist.forEach((h) => {
          if (!mergedHist.some((m) => m.data === h.data && m.desc === h.desc)) {
            mergedHist.push(h);
          }
        });
        const atualizado: ProcessoSEI = {
          ...cur,
          assunto: b.assunto || cur.assunto,
          interessado: b.interessado ? b.interessado.toUpperCase() : cur.interessado,
          descricao: ultimo?.descricao || cur.descricao,
          situacao: inferirSituacaoSEI(ultimo?.descricao || cur.situacao),
          encaminhado: false,
          pendencia: wasForwarded ? 'Retornou à SSN — verificar' : cur.pendencia,
          historico: mergedHist,
        };
        nextList[existingIdx] = atualizado;
        if (isSeiRelacionadoScdp(atualizado)) touchedScdpRelated.push(atualizado);
      } else {
        const novo: ProcessoSEI = {
          id: nextId++,
          numero: formatarNumeroSEIPadrao(b.numero),
          assunto: b.assunto || 'Processo importado do SEI',
          interessado: b.interessado ? b.interessado.toUpperCase() : 'NÃO INFORMADO',
          dataEntrada: hist[0]?.data || hojeISO(),
          unidade: ultimo?.unidade || 'SSN',
          usuario: ultimo?.usuario || 'SEI',
          descricao: ultimo?.descricao || 'Processo recebido na unidade',
          situacao: inferirSituacaoSEI(ultimo?.descricao || ''),
          pendencia: 'Para encaminhar',
          unidadeEncaminhar: 'PROGEPE',
          unidadeOrigem: 'SSN',
          linkDocumento: '',
          vistoSSN: false,
          cienciaChefia: false,
          cienciaInteressado: false,
          encaminhado: false,
          dataEncaminhamento: '',
          observacoes: '',
          historico: hist.length
            ? hist
            : [{ data: hojeISO(), desc: 'Importado via Controle SEI', autor: 'SEI' }],
        };
        nextList.push(novo);
        idxMap.set(k, nextList.length - 1);
        if (isSeiRelacionadoScdp(novo)) touchedScdpRelated.push(novo);
      }
    });

    onReplaceAllSei(nextList);
    if (onAutoSyncScdpFromSei) {
      touchedScdpRelated.forEach((p) => onAutoSyncScdpFromSei(p, '', true));
    }
    setInserirControleOpen(false);
    setControleTexto('');
    onNotify(
      'success',
      'Controle importado',
      `${parsedControle.novos} novo(s), ${parsedControle.atualizados} atualizado(s) e ${parsedControle.reativados} reativado(s).`
    );
  }

  function openDetailsModal(p: ProcessoSEI) {
    setDetailProcId(p.id);
    setDetailInteressadoInput(isInteressadoAusente(p) ? '' : nomeVisivel(p.interessado));
    setDetailAndamentoTexto('');
  }

  function mergeAndSaveAndamento(proc: ProcessoSEI, rawTexto: string, closeModalAfter: boolean) {
    const trimmed = rawTexto.trim();
    if (!trimmed) return;
    const movs = parsearApenasMovimentos(trimmed);
    const novosHist =
      movs.length > 0
        ? movimentosParaHistorico(movs)
        : [{ data: hojeISO(), desc: trimmed, autor: 'Secretaria SSN' }];

    const retornou =
      proc.encaminhado &&
      (normText(trimmed).includes('ssn') || normText(trimmed).includes('retorn'));

    const mergedHist = [...proc.historico];
    novosHist.forEach((h) => {
      if (!mergedHist.some((m) => m.data === h.data && m.desc === h.desc && m.autor === h.autor)) {
        mergedHist.push(h);
      }
    });

    const latest = novosHist[novosHist.length - 1];
    const detectedInteressado = isInteressadoAusente(proc)
      ? extrairInteressadoDoTexto(`${trimmed} ${proc.descricao}`, docentes)
      : '';

    const updated: ProcessoSEI = {
      ...proc,
      interessado: detectedInteressado || proc.interessado,
      unidade: latest.unidade || proc.unidade,
      usuario: latest.autor || proc.usuario,
      descricao: latest.desc,
      situacao: inferirSituacaoSEI(latest.desc),
      encaminhado: retornou ? false : proc.encaminhado,
      historico: mergedHist,
    };
    onSaveProcesso(updated, false);
    if (
      autoSyncScdpOnAndamento &&
      onAutoSyncScdpFromSei &&
      isSeiRelacionadoScdp(updated, trimmed)
    ) {
      onAutoSyncScdpFromSei(updated, trimmed, true);
    }
    if (detectedInteressado) {
      setDetailInteressadoInput(detectedInteressado);
    }
    if (closeModalAfter) {
      setAndamentoProcId(null);
      setAndamentoTexto('');
    } else {
      setDetailAndamentoTexto('');
    }
    onNotify(
      'success',
      'Andamento agregado ao processo',
      `${novosHist.length} movimentação(ões) incorporada(s) em ${proc.numero}${
        detectedInteressado ? ` · Interessado identificado: ${detectedInteressado}` : ''
      }.`
    );
  }

  function applyAndamento(e: React.FormEvent) {
    e.preventDefault();
    if (!andamentoProc) return;
    mergeAndSaveAndamento(andamentoProc, andamentoTexto, true);
  }

  function marcarSairamComoEncaminhados() {
    if (!comparacaoCaixa || !comparacaoCaixa.sairam.length) return;
    const idsSairam = new Set(comparacaoCaixa.sairam.map((p) => p.id));
    const nextList = processos.map((p) =>
      idsSairam.has(p.id)
        ? {
            ...p,
            encaminhado: true,
            dataEncaminhamento: hojeISO(),
            situacao: 'Concluído',
            pendencia: '',
            historico: [
              ...p.historico,
              {
                data: hojeISO(),
                desc: `Encaminhado para ${p.unidadeEncaminhar || 'unidade de destino'} (conferência de caixa)`,
                autor: 'Secretaria SSN',
              },
            ],
          }
        : p
    );
    onReplaceAllSei(nextList);
    onNotify(
      'success',
      'Saídas baixadas',
      `${comparacaoCaixa.sairam.length} processo(s) marcado(s) como encaminhado(s).`
    );
  }

  function applyBulkPendencia(e: React.FormEvent) {
    e.preventDefault();
    const sel = new Set(selectedIds);
    onReplaceAllSei(
      processos.map((p) => (sel.has(p.id) ? { ...p, pendencia: bulkPendValue } : p))
    );
    setSelectedIds([]);
    setBulkPendOpen(false);
    onNotify('success', 'Pendência atualizada em lote', `${sel.size} processo(s) atualizado(s).`);
  }

  function applyBulkEncaminhar(e: React.FormEvent) {
    e.preventDefault();
    const sel = new Set(selectedIds);
    const destino = bulkEncUnidade.trim() || 'PROGEPE';
    onReplaceAllSei(
      processos.map((p) =>
        sel.has(p.id)
          ? {
              ...p,
              encaminhado: true,
              unidadeEncaminhar: destino,
              dataEncaminhamento: hojeISO(),
              situacao: 'Concluído',
              pendencia: '',
              historico: [
                ...p.historico,
                { data: hojeISO(), desc: `Encaminhado em lote para ${destino}`, autor: 'Secretaria SSN' },
              ],
            }
          : p
      )
    );
    setSelectedIds([]);
    setBulkEncOpen(false);
    onNotify('success', 'Processos encaminhados', `${sel.size} processo(s) enviado(s) para ${destino}.`);
  }

  function applyBulkCiencias() {
    const sel = new Set(selectedIds);
    onReplaceAllSei(
      processos.map((p) =>
        sel.has(p.id)
          ? { ...p, vistoSSN: true, cienciaChefia: true, cienciaInteressado: true }
          : p
      )
    );
    setSelectedIds([]);
    onNotify('success', 'Ciências marcadas', `${sel.size} processo(s) com C/I/S concluídos.`);
  }

  const rascunhoText = useMemo(() => {
    const linhas = [
      `RELATÓRIO SEMANAL DE PROCESSOS SEI — SSN/UFF (${fmtDataBR(hojeISO())})`,
      `Processos ativos na unidade: ${ativos.length} | Encaminhados: ${encaminhados.length}`,
      '',
      '1. PROCESSOS ATIVOS COM PENDÊNCIAS PRIORITÁRIAS:',
      ...ativos.map(
        (p) =>
          `- ${p.numero} | ${p.interessado} | ${p.assunto} | Pendência: ${p.pendencia || 'Pronto para encaminhar'} (${diasDesde(p.dataEntrada)}d)`
      ),
      '',
      '2. ENCAMINHADOS RECENTEMENTE:',
      ...encaminhados.slice(0, 8).map(
        (p) =>
          `- ${p.numero} | ${p.interessado} -> ${p.unidadeEncaminhar} em ${fmtDataBR(p.dataEncaminhamento)}`
      ),
    ];
    return linhas.join('\n');
  }, [ativos, encaminhados]);

  return (
    <div className="space-y-4">
      {/* Barra de Ferramentas */}
      <div className="gd-surface-card no-print flex flex-col gap-3 rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-3.5">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-3)]" />
            <input
              ref={searchInputRef}
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar Nº SEI, interessado, assunto ou destino (atalho /)..."
              aria-label="Buscar processos SEI"
              className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] py-2 pl-9 pr-3 text-xs text-[var(--ink-0)]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setInserirControleOpen(true)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-xs font-medium text-[var(--ink-1)] hover:bg-[var(--paper-2)]"
            >
              <Upload className="h-3.5 w-3.5 text-[var(--brand)]" />
              Inserir do Controle
            </button>

            <button
              type="button"
              onClick={() => setCompararOpen(true)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-xs font-medium text-[var(--ink-1)] hover:bg-[var(--paper-2)]"
            >
              <GitCompare className="h-3.5 w-3.5 text-[var(--brand)]" />
              Comparar Caixa SEI
            </button>

            <button
              type="button"
              onClick={() => setRascunhoOpen(true)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-xs font-medium text-[var(--ink-1)] hover:bg-[var(--paper-2)]"
            >
              <Copy className="h-3.5 w-3.5 text-[var(--brand)]" />
              Rascunho Semanal
            </button>

            {onOpenPrintPreview && (
              <button
                type="button"
                onClick={onOpenPrintPreview}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-xs font-medium text-[var(--ink-1)] hover:bg-[var(--paper-2)]"
              >
                <Printer className="h-3.5 w-3.5 text-[var(--brand)]" />
                Imprimir A4
              </button>
            )}

            <button
              type="button"
              onClick={openNewForm}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--brand)] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              Novo Processo SEI
            </button>
          </div>
        </div>

        {/* Filtros de Pendência na aba Ativos */}
        {subTab === 'ativos' && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--line-1)] pt-2.5">
            <button
              type="button"
              onClick={() => setPendFilter('todas')}
              className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                pendFilter === 'todas'
                  ? 'bg-[var(--brand)] text-white'
                  : 'bg-[var(--paper-2)] text-[var(--ink-2)] hover:text-[var(--ink-0)]'
              }`}
            >
              Todas ({ativos.length})
            </button>
            {PENDENCIA_OPTIONS.map((opt) => {
              const filterVal = opt.value === '' ? 'sem' : opt.value;
              const count = ativos.filter((p) => p.pendencia === opt.value).length;
              const active = pendFilter === filterVal;
              return (
                <button
                  key={filterVal}
                  type="button"
                  onClick={() => setPendFilter(filterVal)}
                  className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? 'bg-[var(--brand)] text-white'
                      : 'bg-[var(--paper-2)] text-[var(--ink-2)] hover:text-[var(--ink-0)]'
                  }`}
                >
                  {opt.label} ({count})
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Barra de Ação em Lote */}
      {selectedIds.length > 0 && (
        <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--brand)] bg-[var(--brand-soft)] px-4 py-2.5 text-xs">
          <span className="font-semibold text-[var(--brand-text)]">
            {selectedIds.length} processo(s) selecionado(s)
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setBulkPendOpen(true)}
              className="rounded-lg border border-[var(--line-2)] bg-[var(--paper-1)] px-3 py-1.5 font-medium text-[var(--ink-0)]"
            >
              Alterar Pendência
            </button>
            <button
              type="button"
              onClick={applyBulkCiencias}
              className="rounded-lg border border-[var(--line-2)] bg-[var(--paper-1)] px-3 py-1.5 font-medium text-[var(--ink-0)]"
            >
              Marcar Ciências (C/I/S)
            </button>
            <button
              type="button"
              onClick={() => setBulkEncOpen(true)}
              className="rounded-lg bg-[var(--brand)] px-3 py-1.5 font-semibold text-white"
            >
              Encaminhar Selecionados
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="rounded-lg px-2 py-1.5 text-[var(--ink-2)] hover:underline"
            >
              Limpar
            </button>
          </div>
        </div>
      )}

      {/* SUB-ABA: Ativos ou Encaminhados */}
      {(subTab === 'ativos' || subTab === 'encaminhados') && (
        <div className="gd-surface-card overflow-hidden rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)]">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--line-1)] bg-[var(--paper-2)]/70 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
                  <th className="no-print w-9 px-3 py-3">
                    <input
                      type="checkbox"
                      aria-label="Selecionar todos os processos listados"
                      checked={filtered.length > 0 && filtered.every((p) => selectedIds.includes(p.id))}
                      onChange={(e) =>
                        setSelectedIds(e.target.checked ? filtered.map((p) => p.id) : [])
                      }
                      className="h-3.5 w-3.5 accent-[var(--brand)]"
                    />
                  </th>
                  <th className="px-3 py-3">Processo SEI</th>
                  <th className="px-3 py-3">Interessado / Assunto</th>
                  <th className="px-3 py-3">Pendência / Destino</th>
                  <th className="px-3 py-3">Ciências (C·I·S)</th>
                  <th className="px-3 py-3">Tempo / Origem</th>
                  <th className="no-print px-3 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line-1)]">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-xs text-[var(--ink-3)]">
                      Nenhum processo nesta visão.
                    </td>
                  </tr>
                ) : (
                  filtered.map((p) => {
                    const dias = diasDesde(p.dataEntrada);
                    const scdpMatch = scdpBySeiId.get(p.id);
                    return (
                      <tr key={p.id} className="hover:bg-[var(--paper-2)]/40">
                        <td className="no-print px-3 py-3 align-top">
                          <input
                            type="checkbox"
                            aria-label={`Selecionar processo ${p.numero}`}
                            checked={selectedIds.includes(p.id)}
                            onChange={() => toggleSelect(p.id)}
                            className="h-3.5 w-3.5 accent-[var(--brand)]"
                          />
                        </td>

                        <td className="px-3 py-3 align-top">
                          <button
                            type="button"
                            onClick={() => openDetailsModal(p)}
                            className="font-mono-code font-semibold text-[var(--brand)] hover:underline"
                          >
                            {p.numero}
                          </button>
                          <div className="mt-1 flex flex-wrap items-center gap-2">
                            {p._duplicatasOcultas ? (
                              <span
                                title="Registros consolidados com histórico unificado"
                                className="inline-flex items-center gap-1.5 text-[10.5px] font-medium text-[var(--info)] tabular-nums"
                              >
                                <span className="gd-status-dot bg-[var(--info)]" />
                                +{p._duplicatasOcultas} consolidado(s)
                              </span>
                            ) : null}
                            {scdpMatch && (
                              <button
                                type="button"
                                onClick={() => onAbrirScdp(scdpMatch)}
                                className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[var(--gold-2)] hover:underline"
                              >
                                <Plane className="h-2.5 w-2.5" />
                                SCDP {scdpMatch.pcdp}
                              </button>
                            )}
                          </div>
                        </td>

                        <td className="px-3 py-3 align-top max-w-xs">
                          {isInteressadoAusente(p) ? (
                            <button
                              type="button"
                              onClick={() => openDetailsModal(p)}
                              className="inline-flex items-center gap-1 rounded bg-[var(--warn-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--warn)] hover:opacity-85"
                            >
                              <UserCheck className="h-3 w-3" />
                              Informar interessado
                            </button>
                          ) : (
                            <div className="font-semibold text-[var(--ink-0)]">
                              {nomeVisivel(p.interessado)}
                            </div>
                          )}
                          <div className="mt-0.5 text-[11px] text-[var(--ink-2)]">{p.assunto}</div>
                        </td>

                        <td className="px-3 py-3 align-top max-w-xs">
                          <div className="font-medium text-[var(--ink-1)]">
                            {p.encaminhado
                              ? `Encaminhado → ${p.unidadeEncaminhar}`
                              : p.pendencia || 'Sem pendência aberta'}
                          </div>
                          {!p.encaminhado && p.unidadeEncaminhar && (
                            <div className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                              Destino previsto: {p.unidadeEncaminhar}
                            </div>
                          )}
                        </td>

                        <td className="px-3 py-3 align-top">
                          <div className="inline-flex items-center gap-1">
                            {(
                              [
                                ['cienciaChefia', 'C', 'Ciência da Chefia'],
                                ['cienciaInteressado', 'I', 'Ciência do Interessado'],
                                ['vistoSSN', 'S', 'Visto SSN'],
                              ] as const
                            ).map(([field, letra, title]) => {
                              const on = p[field];
                              return (
                                <button
                                  key={field}
                                  type="button"
                                  title={`${title}: ${on ? 'Concluído' : 'Pendente'}`}
                                  aria-label={`${title} do processo ${p.numero}`}
                                  aria-pressed={on}
                                  onClick={() => toggleScienceChip(p, field)}
                                  className={`h-6 w-6 rounded text-[11px] font-bold transition-colors ${
                                    on
                                      ? 'bg-[var(--brand)] text-white'
                                      : 'border border-[var(--line-2)] bg-[var(--paper-0)] text-[var(--ink-3)] hover:border-[var(--brand)]'
                                  }`}
                                >
                                  {letra}
                                </button>
                              );
                            })}
                          </div>
                        </td>

                        <td className="px-3 py-3 align-top tabular-nums">
                          <div className="text-[var(--ink-1)]">
                            {p.encaminhado ? fmtDataBR(p.dataEncaminhamento) : fmtDataBR(p.dataEntrada)}
                          </div>
                          {!p.encaminhado && (
                            <div
                              className="text-[11px] font-medium"
                              style={{
                                color:
                                  dias > 45
                                    ? 'var(--danger)'
                                    : dias > 20
                                      ? 'var(--warn)'
                                      : 'var(--ink-3)',
                              }}
                            >
                              {dias}d na caixa
                            </div>
                          )}
                        </td>

                        <td className="no-print px-3 py-3 align-top text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openDetailsModal(p)}
                              aria-label={`Ver detalhes do processo ${p.numero}`}
                              className="rounded p-1.5 text-[var(--ink-2)] hover:bg-[var(--paper-2)]"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setAndamentoProcId(p.id);
                                setAndamentoTexto('');
                              }}
                              title="Colar andamento / movimentação (4 colunas SEI)"
                              aria-label={`Colar andamento em ${p.numero}`}
                              className="rounded p-1.5 text-[var(--brand)] hover:bg-[var(--brand-soft)]"
                            >
                              <ClipboardPaste className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditForm(p)}
                              aria-label={`Editar processo ${p.numero}`}
                              className="rounded p-1.5 text-[var(--ink-2)] hover:bg-[var(--paper-2)]"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(p)}
                              aria-label={`Excluir processo ${p.numero}`}
                              className="rounded p-1.5 text-[var(--danger)] hover:bg-[var(--danger-bg)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-ABA: Por Interessado */}
      {subTab === 'interessado' && (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {porInteressado.map(([nome, itens]) => (
            <div
              key={nome}
              className="gd-surface-card rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-4"
            >
              <div className="flex items-center justify-between border-b border-[var(--line-1)] pb-2.5">
                <h3 className="text-sm font-bold text-[var(--ink-0)]">{nomeVisivel(nome)}</h3>
                <span className="font-mono-code inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--brand-text)] tabular-nums">
                  <span className="gd-status-dot bg-[var(--brand)]" />
                  {itens.length} ativo(s)
                </span>
              </div>
              <ul className="mt-1 divide-y divide-[var(--line-1)] text-xs">
                {itens.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-start justify-between gap-2 py-2.5"
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() => openDetailsModal(p)}
                        className="font-mono-code font-semibold text-[var(--brand)] hover:underline"
                      >
                        {p.numero}
                      </button>
                      <div className="mt-0.5 text-[var(--ink-1)]">{p.assunto}</div>
                      <div className="text-[11px] text-[var(--ink-3)] tabular-nums">
                        {p.pendencia || 'Sem pendência'} · {diasDesde(p.dataEntrada)}d
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {/* SUB-ABA: Movimentações (Gráfico SVG 8 semanas) */}
      {subTab === 'movimentacoes' && (
        <div className="gd-surface-card rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line-1)] pb-3">
            <div>
              <h3 className="font-serif-title text-base font-bold text-[var(--ink-0)]">
                Fluxo Semanal na Caixa SSN (Últimas 8 Semanas)
              </h3>
              <p className="text-xs text-[var(--ink-2)]">
                Comparativo de entradas registradas vs encaminhamentos concluídos.
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <span className="inline-flex items-center gap-1.5 text-[var(--ink-1)]">
                <span className="gd-status-dot bg-[var(--brand)]" /> Entradas
              </span>
              <span className="inline-flex items-center gap-1.5 text-[var(--ink-1)]">
                <span className="gd-status-dot bg-[var(--gold)]" /> Saídas / Encaminhados
              </span>
            </div>
          </div>

          <div className="mt-6 overflow-x-auto">
            <svg viewBox="0 0 720 220" className="h-56 w-full min-w-[520px]" role="img" aria-label="Gráfico de entradas e saídas semanais SEI">
              <defs>
                <pattern id="gd-sei-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <rect width="6" height="6" fill="var(--brand)" fillOpacity="0.16" />
                  <line x1="0" y1="0" x2="0" y2="6" stroke="var(--brand)" strokeWidth="2.2" strokeOpacity="0.72" />
                </pattern>
              </defs>
              {[0.25, 0.5, 0.75, 1].map((step) => {
                const y = Math.round(170 - step * 140);
                return (
                  <line
                    key={step}
                    x1="28"
                    y1={y}
                    x2="700"
                    y2={y}
                    stroke="var(--line-1)"
                    strokeDasharray="3 3"
                    strokeWidth="1"
                  />
                );
              })}
              {chartSemanas.weeks.map((w, idx) => {
                const xBase = 48 + idx * 82;
                const hEnt = Math.round((w.entradas / chartSemanas.maxVal) * 140);
                const hSai = Math.round((w.saidas / chartSemanas.maxVal) * 140);
                return (
                  <g key={w.start}>
                    <rect
                      x={xBase}
                      y={170 - hEnt}
                      width={22}
                      height={Math.max(3, hEnt)}
                      rx={5}
                      fill="url(#gd-sei-hatch)"
                      stroke="var(--brand)"
                      strokeWidth="1.2"
                    />
                    <text
                      x={xBase + 11}
                      y={163 - hEnt}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="600"
                      fill="var(--ink-1)"
                    >
                      {w.entradas}
                    </text>

                    <rect
                      x={xBase + 28}
                      y={170 - hSai}
                      width={18}
                      height={Math.max(3, hSai)}
                      rx={5}
                      fill="var(--gold)"
                    />
                    <text
                      x={xBase + 37}
                      y={163 - hSai}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="600"
                      fill="var(--ink-1)"
                    >
                      {w.saidas}
                    </text>

                    <text
                      x={xBase + 23}
                      y={194}
                      textAnchor="middle"
                      fontSize="11"
                      fill="var(--ink-3)"
                    >
                      {w.label}
                    </text>
                  </g>
                );
              })}
              <line x1="28" y1="170" x2="700" y2="170" stroke="var(--line-2)" strokeWidth="1" />
            </svg>
          </div>
        </div>
      )}

      {/* SUB-ABA: Histórico Global */}
      {subTab === 'historico' && (
        <div className="rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-5">
          <h3 className="font-serif-title flex items-center gap-2 text-base font-bold text-[var(--ink-0)]">
            <History className="h-4 w-4 text-[var(--brand)]" />
            Linha do Tempo Consolidada de Movimentações
          </h3>
          <div className="mt-4 divide-y divide-[var(--line-1)]">
            {historicoGlobal.map((h, i) => (
              <div key={`${h.numero}-${i}`} className="flex flex-col gap-1 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <span className="font-mono-code font-semibold text-[var(--brand)]">{h.numero}</span>
                  <span className="mx-2 text-[var(--ink-3)]">·</span>
                  <span className="font-medium text-[var(--ink-0)]">{nomeVisivel(h.interessado)}</span>
                  <div className="mt-0.5 text-[var(--ink-2)]">{h.desc}</div>
                </div>
                <div className="shrink-0 text-right tabular-nums text-[11px] text-[var(--ink-3)]">
                  <div>{fmtDataBR(h.data)}</div>
                  <div>{h.autor}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODAL: Novo / Editar Processo SEI */}
      {formOpen && (
        <div className="gd-modal-backdrop no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="gd-modal-panel max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)]">
            <div className="flex items-center justify-between border-b border-[var(--line-1)] px-5 py-4">
              <h3 className="font-serif-title text-base font-bold text-[var(--ink-0)]">
                {editingId ? 'Editar Processo SEI' : 'Novo Processo SEI'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                aria-label="Fechar formulário SEI"
                className="rounded p-1 text-[var(--ink-3)] hover:bg-[var(--paper-2)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={submitForm} className="space-y-4 p-5 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold" htmlFor="sei-num">
                    Número do Processo *
                  </label>
                  <input
                    id="sei-num"
                    value={form.numero}
                    onChange={(e) => setForm({ ...form, numero: aplicarMascaraSEI(e.target.value) })}
                    placeholder="23069.170101/2026-03"
                    required
                    className="font-mono-code w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold" htmlFor="sei-entrada">
                    Data de Entrada
                  </label>
                  <input
                    id="sei-entrada"
                    type="date"
                    value={form.dataEntrada}
                    onChange={(e) => setForm({ ...form, dataEntrada: e.target.value })}
                    className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold" htmlFor="sei-assunto">
                  Assunto / Tipo *
                </label>
                <input
                  id="sei-assunto"
                  value={form.assunto}
                  onChange={(e) => setForm({ ...form, assunto: e.target.value })}
                  placeholder="Pessoal: Progressão funcional de docente"
                  required
                  className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="font-semibold" htmlFor="sei-interessado">
                    Interessado
                  </label>
                  <button
                    type="button"
                    onClick={() => setQuickInteressadoOpen((v) => !v)}
                    className="text-[11px] font-semibold text-[var(--brand)] hover:underline"
                  >
                    + Adicionar interessado à base
                  </button>
                </div>
                <input
                  id="sei-interessado"
                  list="sei-docentes-list"
                  value={form.interessado}
                  onChange={(e) => setForm({ ...form, interessado: e.target.value })}
                  className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                />
                <datalist id="sei-docentes-list">
                  {docentes.map((d) => (
                    <option key={d.id} value={d.nome} />
                  ))}
                </datalist>
                {quickInteressadoOpen && (
                  <div className="mt-2 flex gap-2">
                    <input
                      value={quickInteressadoNome}
                      onChange={(e) => setQuickInteressadoNome(e.target.value)}
                      placeholder="Nome completo do novo interessado"
                      aria-label="Novo interessado"
                      className="flex-1 rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-1.5"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!quickInteressadoNome.trim()) return;
                        const n = quickInteressadoNome.trim().toUpperCase();
                        onAddDocenteQuick(n);
                        setForm((f) => ({ ...f, interessado: n }));
                        setQuickInteressadoNome('');
                        setQuickInteressadoOpen(false);
                      }}
                      className="rounded-lg bg-[var(--brand)] px-3 py-1.5 font-semibold text-white"
                    >
                      Salvar
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-semibold" htmlFor="sei-pendencia">
                    Pendência
                  </label>
                  <select
                    id="sei-pendencia"
                    value={form.pendencia}
                    onChange={(e) => setForm({ ...form, pendencia: e.target.value })}
                    className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                  >
                    {PENDENCIA_OPTIONS.map((o) => (
                      <option key={o.label} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold" htmlFor="sei-origem">
                    Unidade Origem
                  </label>
                  <input
                    id="sei-origem"
                    list="uff-unidades-list"
                    value={form.unidadeOrigem}
                    onChange={(e) => setForm({ ...form, unidadeOrigem: e.target.value })}
                    className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold" htmlFor="sei-destino">
                    Unidade Destino
                  </label>
                  <input
                    id="sei-destino"
                    list="uff-unidades-list"
                    value={form.unidadeEncaminhar}
                    onChange={(e) => setForm({ ...form, unidadeEncaminhar: e.target.value })}
                    className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                  />
                </div>
                <datalist id="uff-unidades-list">
                  {unidadesUff.map((u) => (
                    <option key={u} value={u} />
                  ))}
                </datalist>
              </div>

              <div className="flex flex-wrap gap-5 pt-1">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.cienciaChefia}
                    onChange={(e) => setForm({ ...form, cienciaChefia: e.target.checked })}
                    className="h-4 w-4 accent-[var(--brand)]"
                  />
                  Ciência Chefia (C)
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.cienciaInteressado}
                    onChange={(e) => setForm({ ...form, cienciaInteressado: e.target.checked })}
                    className="h-4 w-4 accent-[var(--brand)]"
                  />
                  Ciência Interessado (I)
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.vistoSSN}
                    onChange={(e) => setForm({ ...form, vistoSSN: e.target.checked })}
                    className="h-4 w-4 accent-[var(--brand)]"
                  />
                  Visto SSN (S)
                </label>
                <label className="inline-flex items-center gap-2 font-semibold text-[var(--brand)]">
                  <input
                    type="checkbox"
                    checked={form.encaminhado}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        encaminhado: e.target.checked,
                        dataEncaminhamento: e.target.checked ? form.dataEncaminhamento || hojeISO() : '',
                      })
                    }
                    className="h-4 w-4 accent-[var(--brand)]"
                  />
                  Já encaminhado
                </label>
              </div>

              <div>
                <label className="mb-1 block font-semibold" htmlFor="sei-obs">
                  Observações
                </label>
                <textarea
                  id="sei-obs"
                  rows={2}
                  value={form.observacoes}
                  onChange={(e) => setForm({ ...form, observacoes: e.target.value })}
                  className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                />
              </div>

              {onAutoSyncScdpFromSei && (
                <label className="flex items-start gap-2 rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] p-2.5 text-[11px] text-[var(--ink-1)]">
                  <input
                    type="checkbox"
                    checked={autoSyncScdpOnForm}
                    onChange={(e) => setAutoSyncScdpOnForm(e.target.checked)}
                    className="mt-0.5 h-3.5 w-3.5 accent-[var(--brand)]"
                  />
                  <span>
                    Criar ou sincronizar automaticamente o registro correspondente no Controle SCDP caso este processo trate de afastamento, prorrogação ou férias.
                  </span>
                </label>
              )}

              <div className="flex justify-end gap-2 border-t border-[var(--line-1)] pt-3">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-lg border border-[var(--line-2)] px-4 py-2"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[var(--brand)] px-4 py-2 font-semibold text-white"
                >
                  Salvar Processo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Detalhes, Inteligência Evolutiva & Andamento 4 Colunas */}
      {detailProc && (() => {
        const recomendacao = recomendarEncaminhamentoSEI(detailProc, consolidados, scdpList);
        const parsedInline = detailAndamentoTexto.trim()
          ? parsearApenasMovimentos(detailAndamentoTexto)
          : [];
        const interessadoDetectado =
          extrairInteressadoDoTexto(
            `${detailAndamentoTexto} ${detailProc.descricao} ${detailProc.historico.map((h) => h.desc).join(' ')}`,
            docentes
          ) || '';
        const scdpVinculado = scdpBySeiId.get(detailProc.id);
        const syncScdp = sugerirSyncScdpPorAndamentoSEI(
          detailProc,
          scdpList,
          `${detailAndamentoTexto} ${detailProc.descricao}`
        );
        const previewScdpNovo = !scdpVinculado
          ? extrairDadosScdpDeSei(detailProc, docentes, detailAndamentoTexto)
          : null;

        return (
          <div className="gd-modal-backdrop no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
            <div className="gd-modal-panel max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)]">
              <div className="flex items-center justify-between border-b border-[var(--line-1)] px-5 py-4">
                <div>
                  <div className="font-mono-code text-sm font-bold text-[var(--brand)]">
                    {detailProc.numero}
                  </div>
                  <div className="text-xs text-[var(--ink-2)]">{detailProc.assunto}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailProcId(null)}
                  aria-label="Fechar detalhes"
                  className="rounded p-1 text-[var(--ink-3)] hover:bg-[var(--paper-2)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="divide-y divide-[var(--line-1)] p-5 text-xs">
                {/* Bloco Interessado (edição direta quando ausente ou para corrigir) */}
                <div className="pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--ink-1)]">
                      Interessado(a) no Processo
                    </span>
                    {isInteressadoAusente(detailProc) && (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--warn)]">
                        <span className="gd-status-dot bg-[var(--warn)]" />
                        Não identificado na primeira linha externa
                      </span>
                    )}
                  </div>

                  <div className="mt-2 flex flex-wrap gap-2">
                    <input
                      list="sei-docentes-list"
                      value={detailInteressadoInput}
                      onChange={(e) => setDetailInteressadoInput(e.target.value)}
                      placeholder="Digite ou selecione o(a) docente interessado(a)..."
                      aria-label="Nome do interessado no processo"
                      className="min-w-[220px] flex-1 rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-1.5 text-[var(--ink-0)]"
                    />
                    {interessadoDetectado && (
                      <button
                        type="button"
                        onClick={() => setDetailInteressadoInput(interessadoDetectado)}
                        className="rounded-lg border border-[var(--brand)] bg-[var(--brand-soft)] px-2.5 py-1.5 font-semibold text-[var(--brand-text)]"
                      >
                        Usar detectado: {nomeVisivel(interessadoDetectado)}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const clean = detailInteressadoInput.trim().toUpperCase();
                        if (!clean) {
                          onNotify('warn', 'Nome vazio', 'Informe o nome do interessado para salvar.');
                          return;
                        }
                        onSaveProcesso({ ...detailProc, interessado: clean }, false);
                        onNotify('success', 'Interessado vinculado', `${clean} associado a ${detailProc.numero}.`);
                      }}
                      className="rounded-lg bg-[var(--brand)] px-3 py-1.5 font-semibold text-white hover:opacity-90"
                    >
                      Salvar Interessado
                    </button>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-3 pt-2.5 sm:grid-cols-3">
                    <div>
                      <span className="text-[var(--ink-3)]">Pendência Atual</span>
                      <div className="font-semibold text-[var(--ink-0)]">
                        {detailProc.pendencia || 'Sem pendência'}
                      </div>
                    </div>
                    <div>
                      <span className="text-[var(--ink-3)]">Origem → Destino</span>
                      <div className="font-medium">
                        {detailProc.unidadeOrigem || 'SSN'} → {detailProc.unidadeEncaminhar || '—'}
                      </div>
                    </div>
                    <div>
                      <span className="text-[var(--ink-3)]">Entrada / Situação</span>
                      <div className="tabular-nums">
                        {fmtDataBR(detailProc.dataEntrada)} · {detailProc.situacao}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bloco de Inteligência Evolutiva + Correlação SCDP */}
                <div className="py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-semibold text-[var(--brand-text)]">
                      <Sparkles className="h-4 w-4 text-[var(--brand)]" />
                      Sugestão de Encaminhamento & Próximo Passo
                    </div>
                    <span className="font-mono-code inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--brand-text)] tabular-nums">
                      <span className="gd-status-dot bg-[var(--brand)]" />
                      {recomendacao.confiancaPct}% confiança · {recomendacao.totalSimilares} similar(es)
                    </span>
                  </div>

                  <div className="mt-2.5 grid grid-cols-1 gap-3 border-y border-[var(--line-1)] py-2.5 sm:grid-cols-2 sm:divide-x sm:divide-[var(--line-1)]">
                    <div>
                      <div className="text-[11px] text-[var(--ink-3)]">Destino provável</div>
                      <div className="mt-0.5 flex items-center gap-1.5 font-bold text-[var(--ink-0)]">
                        <ArrowRight className="h-3.5 w-3.5 text-[var(--brand)]" />
                        {recomendacao.unidadeSugerida}
                      </div>
                    </div>
                    <div className="sm:pl-3">
                      <div className="text-[11px] text-[var(--ink-3)]">Pendência sugerida</div>
                      <div className="mt-0.5 font-semibold text-[var(--ink-0)]">
                        {recomendacao.pendenciaSugerida || 'Pronto para encaminhar'}
                      </div>
                    </div>
                  </div>

                  <p className="mt-2.5 text-[var(--ink-1)]">{recomendacao.proximoPasso}</p>

                  {recomendacao.alertasTexto.length > 0 && (
                    <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[11px] text-[var(--ink-2)]">
                      {recomendacao.alertasTexto.map((al, i) => (
                        <li key={i}>{al}</li>
                      ))}
                    </ul>
                  )}

                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onSaveProcesso(
                          {
                            ...detailProc,
                            unidadeEncaminhar: recomendacao.unidadeSugerida,
                            pendencia: recomendacao.pendenciaSugerida || detailProc.pendencia,
                          },
                          false
                        );
                        onNotify(
                          'success',
                          'Sugestão aplicada',
                          `Destino ajustado para ${recomendacao.unidadeSugerida}.`
                        );
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand)] px-3 py-1.5 font-semibold text-white hover:opacity-90"
                    >
                      Aplicar Destino & Pendência Sugerida
                    </button>

                    {syncScdp && onSyncScdpFromSei && (
                      <button
                        type="button"
                        onClick={() =>
                          onSyncScdpFromSei(syncScdp.scdp, syncScdp.novoStatus, syncScdp.novaPendencia)
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--gold)] bg-[var(--gold-soft)] px-3 py-1.5 font-semibold text-[var(--gold-2)] hover:opacity-90"
                      >
                        <Plane className="h-3.5 w-3.5" />
                        Sincronizar SCDP ({syncScdp.scdp.pcdp || 'S/N'})
                      </button>
                    )}

                    {!scdpVinculado && onCreateScdpFromSei && (
                      <button
                        type="button"
                        onClick={() => onCreateScdpFromSei(detailProc, detailAndamentoTexto)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--line-2)] bg-[var(--paper-1)] px-3 py-1.5 font-semibold text-[var(--ink-0)] hover:border-[var(--brand)]"
                      >
                        <Plane className="h-3.5 w-3.5 text-[var(--brand)]" />
                        Criar Registro no SCDP
                        {previewScdpNovo?.pcdp ? ` (PCDP ${previewScdpNovo.pcdp})` : ''}
                      </button>
                    )}

                    {scdpVinculado && (
                      <button
                        type="button"
                        onClick={() => onAbrirScdp(scdpVinculado)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--line-1)] bg-[var(--paper-1)] px-3 py-1.5 font-medium text-[var(--ink-1)] hover:border-[var(--brand)]"
                      >
                        <Plane className="h-3.5 w-3.5 text-[var(--brand)]" />
                        Abrir no SCDP ({scdpVinculado.pcdp || scdpVinculado.tipo})
                      </button>
                    )}
                  </div>
                </div>

                {/* Colar Andamento direto dentro de Detalhes (4 colunas SEI) */}
                <div className="py-4">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-semibold text-[var(--ink-0)]">
                      Adicionar Andamentos do SEI (Data/Hora · Unidade · Usuário · Descrição)
                    </h4>
                    {parsedInline.length > 0 && (
                      <span className="font-mono-code inline-flex items-center gap-1.5 text-[10.5px] font-semibold text-[var(--ok)] tabular-nums">
                        <span className="gd-status-dot bg-[var(--ok)]" />
                        {parsedInline.length} linha(s) estruturada(s) detectada(s)
                      </span>
                    )}
                  </div>
                  <textarea
                    rows={3}
                    value={detailAndamentoTexto}
                    onChange={(e) => setDetailAndamentoTexto(e.target.value)}
                    placeholder="Cole a tabela de andamento copiada do SEI (ex: 18/11/2026 15:10	SSN	usuario	Processo recebido na unidade)..."
                    className="font-mono-code w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] p-2.5 text-[11px]"
                  />
                  {parsedInline.length > 0 && (
                    <div className="mt-2 max-h-28 overflow-auto rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] p-2 text-[10.5px]">
                      <table className="w-full text-left">
                        <thead>
                          <tr className="text-[var(--ink-3)]">
                            <th className="pr-2">Data/Hora</th>
                            <th className="pr-2">Unidade</th>
                            <th className="pr-2">Usuário</th>
                            <th>Descrição</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--line-1)]">
                          {parsedInline.map((mv, idx) => (
                            <tr key={idx}>
                              <td className="font-mono-code pr-2 whitespace-nowrap">{mv.dataHora}</td>
                              <td className="pr-2 font-semibold">{mv.unidade || '—'}</td>
                              <td className="pr-2">{mv.usuario || '—'}</td>
                              <td>{mv.descricao}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <div className="mt-2 flex justify-end">
                    <button
                      type="button"
                      disabled={!detailAndamentoTexto.trim()}
                      onClick={() => mergeAndSaveAndamento(detailProc, detailAndamentoTexto, false)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] px-3 py-1.5 font-semibold text-white disabled:opacity-45"
                    >
                      <ClipboardPaste className="h-3.5 w-3.5" />
                      Agregar Andamento ao Processo
                    </button>
                  </div>
                </div>

                {/* Histórico agregado ao processo */}
                <div className="pt-4">
                  <h4 className="mb-2 font-semibold uppercase tracking-wider text-[11px] text-[var(--ink-3)]">
                    Histórico Agregado do Processo ({detailProc.historico.length})
                  </h4>
                  <div className="divide-y divide-[var(--line-1)]">
                    {detailProc.historico.map((h, i) => (
                      <div key={i} className="py-2.5">
                        <div className="flex flex-wrap justify-between gap-2 text-[11px] text-[var(--ink-3)]">
                          <span className="font-mono-code font-medium tabular-nums">
                            {fmtDataBR(h.data)}
                            {h.hora ? ` ${h.hora}` : ''}
                            {h.unidade ? ` · ${h.unidade}` : ''}
                          </span>
                          <span>{h.autor}</span>
                        </div>
                        <div className="mt-1 text-[var(--ink-0)]">{h.desc}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL: Colar Andamento (acesso rápido na tabela) */}
      {andamentoProc && (() => {
        const parsedPreview = andamentoTexto.trim() ? parsearApenasMovimentos(andamentoTexto) : [];
        return (
          <div className="gd-modal-backdrop no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
            <div className="gd-modal-panel max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)]">
              <div className="flex items-center justify-between border-b border-[var(--line-1)] px-5 py-4">
                <h3 className="font-serif-title text-base font-bold text-[var(--ink-0)]">
                  Colar Andamento (4 Colunas SEI) — {andamentoProc.numero}
                </h3>
                <button
                  type="button"
                  onClick={() => setAndamentoProcId(null)}
                  aria-label="Fechar modal de andamento"
                  className="rounded p-1 text-[var(--ink-3)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <form onSubmit={applyAndamento} className="space-y-3 p-5 text-xs">
                <div className="flex flex-wrap gap-1.5">
                  {TEMPLATES_ANDAMENTO.map((tpl) => (
                    <button
                      key={tpl}
                      type="button"
                      onClick={() => setAndamentoTexto(tpl)}
                      className="rounded border border-[var(--line-1)] bg-[var(--paper-2)] px-2 py-1 text-[11px] hover:border-[var(--brand)]"
                    >
                      {tpl}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={5}
                  value={andamentoTexto}
                  onChange={(e) => setAndamentoTexto(e.target.value)}
                  placeholder="Cole as 4 colunas do SEI (Data/Hora | Unidade | Usuário | Descrição) ou texto livre..."
                  className="font-mono-code w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] p-3"
                  required
                />
                {parsedPreview.length > 0 && (
                  <div className="rounded-lg border border-[var(--line-1)] bg-[var(--paper-2)]/60 p-2.5 text-[11px]">
                    <div className="font-semibold text-[var(--brand-text)]">
                      {parsedPreview.length} movimentação(ões) reconhecida(s) (Data/Hora · Unidade · Usuário · Descrição)
                    </div>
                  </div>
                )}
                {onAutoSyncScdpFromSei && (
                  <label className="flex items-start gap-2 rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] p-2.5 text-[11px] text-[var(--ink-1)]">
                    <input
                      type="checkbox"
                      checked={autoSyncScdpOnAndamento}
                      onChange={(e) => setAutoSyncScdpOnAndamento(e.target.checked)}
                      className="mt-0.5 h-3.5 w-3.5 accent-[var(--brand)]"
                    />
                    <span>
                      Auto-criar ou atualizar registro no Controle SCDP se o andamento mencionar afastamento, prorrogação, férias ou PCDP.
                    </span>
                  </label>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setAndamentoProcId(null)}
                    className="rounded-lg border border-[var(--line-2)] px-3.5 py-2"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-[var(--brand)] px-4 py-2 font-semibold text-white"
                  >
                    Registrar Andamento
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* MODAL: Inserir do Controle SEI */}
      {inserirControleOpen && (
        <div className="gd-modal-backdrop no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="gd-modal-panel max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)]">
            <div className="flex items-center justify-between border-b border-[var(--line-1)] px-5 py-4">
              <h3 className="font-serif-title text-base font-bold text-[var(--ink-0)]">
                Inserir do Controle de Processos (SEI)
              </h3>
              <button
                type="button"
                onClick={() => setInserirControleOpen(false)}
                aria-label="Fechar Inserir do Controle"
                className="rounded p-1 text-[var(--ink-3)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4 p-5 text-xs">
              <p className="text-[var(--ink-2)]">
                Cole o texto copiado da caixa de Controle de Processos do SEI. O parser identifica automaticamente novos números, atualiza andamentos e reativa processos que retornaram para a SSN.
              </p>
              <textarea
                rows={6}
                value={controleTexto}
                onChange={(e) => setControleTexto(e.target.value)}
                placeholder="Ex: 23069.170999/2026-10 Pessoal: Afastamento&#10;FULANO DE TAL&#10;12/11/2026 14:20 SSN usuario Processo recebido na unidade"
                className="font-mono-code w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] p-3"
              />
              {parsedControle && (
                <div className="rounded-lg border border-[var(--line-1)] bg-[var(--paper-2)]/60 p-3">
                  <div className="font-semibold text-[var(--ink-0)]">
                    Prévia detectada: {parsedControle.itens.length} processo(s) — {parsedControle.novos} novo(s),{' '}
                    {parsedControle.atualizados} atualizado(s), {parsedControle.reativados} reativado(s)
                  </div>
                  <ul className="mt-2 space-y-1">
                    {parsedControle.itens.map((it) => (
                      <li key={it.numero} className="flex justify-between">
                        <span className="font-mono-code font-semibold">{it.numero} — {it.interessado || it.assunto}</span>
                        <span className="uppercase font-semibold text-[var(--brand)]">{it.status}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setInserirControleOpen(false)}
                  className="rounded-lg border border-[var(--line-2)] px-4 py-2"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={!parsedControle?.itens.length}
                  onClick={applyInserirControle}
                  className="rounded-lg bg-[var(--brand)] px-4 py-2 font-semibold text-white disabled:opacity-45"
                >
                  Confirmar Importação
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Comparar Caixa SEI */}
      {compararOpen && (
        <div className="gd-modal-backdrop no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="gd-modal-panel max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)]">
            <div className="flex items-center justify-between border-b border-[var(--line-1)] px-5 py-4">
              <h3 className="font-serif-title text-base font-bold text-[var(--ink-0)]">
                Comparar com Caixa Atual do SEI
              </h3>
              <button
                type="button"
                onClick={() => setCompararOpen(false)}
                aria-label="Fechar comparador SEI"
                className="rounded p-1 text-[var(--ink-3)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4 p-5 text-xs">
              <textarea
                rows={5}
                value={compararTexto}
                onChange={(e) => setCompararTexto(e.target.value)}
                placeholder="Cole a lista ou o texto bruto dos processos presentes agora na sua caixa do SEI..."
                className="font-mono-code w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] p-3"
              />
              {comparacaoCaixa && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-lg border border-[var(--line-1)] bg-[var(--ok-bg)]/60 p-3">
                    <div className="font-bold text-[var(--ok)]">
                      Permaneceram ({comparacaoCaixa.permaneceram.length})
                    </div>
                    <ul className="mt-1 space-y-0.5 font-mono-code text-[11px]">
                      {comparacaoCaixa.permaneceram.map((p) => (
                        <li key={p.id}>{p.numero}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-lg border border-[var(--line-1)] bg-[var(--warn-bg)]/60 p-3">
                    <div className="font-bold text-[var(--warn)]">
                      Saíram da caixa ({comparacaoCaixa.sairam.length})
                    </div>
                    <ul className="mt-1 space-y-0.5 font-mono-code text-[11px]">
                      {comparacaoCaixa.sairam.map((p) => (
                        <li key={p.id}>{p.numero}</li>
                      ))}
                    </ul>
                    {comparacaoCaixa.sairam.length > 0 && (
                      <button
                        type="button"
                        onClick={marcarSairamComoEncaminhados}
                        className="mt-2 w-full rounded bg-[var(--brand)] px-2 py-1 text-[11px] font-semibold text-white"
                      >
                        Dar baixa como Encaminhados
                      </button>
                    )}
                  </div>
                  <div className="rounded-lg border border-[var(--line-1)] bg-[var(--info-bg)]/60 p-3">
                    <div className="font-bold text-[var(--info)]">
                      Novos na caixa ({comparacaoCaixa.novosDeFato.length})
                    </div>
                    <ul className="mt-1 space-y-0.5 font-mono-code text-[11px]">
                      {comparacaoCaixa.novosDeFato.map((n) => (
                        <li key={n}>{n}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setCompararOpen(false)}
                  className="rounded-lg border border-[var(--line-2)] px-4 py-2"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Rascunho Semanal */}
      {rascunhoOpen && (
        <div className="gd-modal-backdrop no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="gd-modal-panel w-full max-w-xl rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)]">
            <div className="flex items-center justify-between border-b border-[var(--line-1)] px-5 py-4">
              <h3 className="font-serif-title text-base font-bold text-[var(--ink-0)]">
                Rascunho do Relatório Semanal SEI
              </h3>
              <button
                type="button"
                onClick={() => setRascunhoOpen(false)}
                aria-label="Fechar rascunho semanal"
                className="rounded p-1 text-[var(--ink-3)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-5 text-xs">
              <textarea
                readOnly
                rows={12}
                value={rascunhoText}
                aria-label="Texto do rascunho semanal SEI"
                className="font-mono-code w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] p-3"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRascunhoOpen(false)}
                  className="whitespace-nowrap shrink-0 rounded-lg border border-[var(--line-2)] px-4 py-2"
                >
                  Fechar
                </button>
                <CopyActionButton
                  text={rascunhoText}
                  label="Copiar Rascunho"
                  copiedLabel="Rascunho copiado"
                  variant="primary"
                  className="px-4 py-2 font-semibold"
                  onCopied={() =>
                    onNotify('success', 'Rascunho copiado', 'Texto pronto para colar no e-mail ou documento.')
                  }
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Alterar Pendência em Lote */}
      {bulkPendOpen && (
        <div className="gd-modal-backdrop no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="gd-modal-panel w-full max-w-sm rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-5">
            <h3 className="font-serif-title text-base font-bold text-[var(--ink-0)]">
              Alterar Pendência ({selectedIds.length})
            </h3>
            <form onSubmit={applyBulkPendencia} className="mt-3 space-y-3 text-xs">
              <select
                value={bulkPendValue}
                onChange={(e) => setBulkPendValue(e.target.value as PendenciaSEI)}
                aria-label="Nova pendência em lote"
                className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
              >
                {PENDENCIA_OPTIONS.map((o) => (
                  <option key={o.label} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setBulkPendOpen(false)} className="rounded-lg border border-[var(--line-2)] px-3 py-1.5">
                  Cancelar
                </button>
                <button type="submit" className="rounded-lg bg-[var(--brand)] px-3.5 py-1.5 font-semibold text-white">
                  Aplicar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Encaminhar em Lote */}
      {bulkEncOpen && (
        <div className="gd-modal-backdrop no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="gd-modal-panel w-full max-w-sm rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-5">
            <h3 className="font-serif-title text-base font-bold text-[var(--ink-0)]">
              Encaminhar {selectedIds.length} Processo(s)
            </h3>
            <form onSubmit={applyBulkEncaminhar} className="mt-3 space-y-3 text-xs">
              <label className="block font-semibold" htmlFor="bulk-enc-dest">
                Unidade de Destino (UFF)
              </label>
              <input
                id="bulk-enc-dest"
                list="uff-unidades-list"
                value={bulkEncUnidade}
                onChange={(e) => setBulkEncUnidade(e.target.value)}
                required
                className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setBulkEncOpen(false)} className="rounded-lg border border-[var(--line-2)] px-3 py-1.5">
                  Cancelar
                </button>
                <button type="submit" className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand)] px-3.5 py-1.5 font-semibold text-white">
                  <Send className="h-3 w-3" /> Encaminhar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Excluir processo SEI"
        description={
          deleteTarget
            ? `Deseja remover o processo ${deleteTarget.numero} (${nomeVisivel(deleteTarget.interessado)}) do acompanhamento?`
            : ''
        }
        confirmLabel="Excluir"
        onConfirm={() => {
          if (deleteTarget) onDeleteProcesso(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
