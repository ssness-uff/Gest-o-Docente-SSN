import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  Edit3,
  ExternalLink,
  FileWarning,
  GitBranchPlus,
  Mail,
  Plus,
  Printer,
  Search,
  Send,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type { DocenteBase, ProcessoSCDP, ProcessoSEI, ScdpStatus, ScdpTipo } from '../types/gestao';
import {
  aplicarMascaraSEI,
  diasRestantes,
  fmtDataBR,
  formatarCPF,
  gerarTextoCobrancaDocScdp,
  hojeISO,
  mascararCPFExibicao,
  mascararCPFInput,
  nomeVisivel,
  normNameKey,
  normText,
  ordenarPorPcdpDesc,
  reconciliarScdpSei,
} from '../utils/domain';
import { exportarScdpSeiXlsx } from '../utils/exportUtils';
import { ConfirmModal } from './ConfirmModal';
import { CopyActionButton } from './CopyActionButton';

interface ScdpViewProps {
  subTab: string;
  processos: ProcessoSCDP[];
  seiList: ProcessoSEI[];
  docentes: DocenteBase[];
  onSaveProcesso: (proc: ProcessoSCDP, isNew: boolean) => void;
  onDeleteProcesso: (id: string) => void;
  onAddDocente: (doc: DocenteBase) => void;
  onUpdateCpfDocente: (nome: string, cpf: string) => void;
  onEnviarParaSei: (scdpId: string) => void;
  onAbrirSei: (sei: ProcessoSEI) => void;
  onOpenPrintPreview?: () => void;
  onNotify: (tipo: 'success' | 'error' | 'info' | 'warn', titulo: string, msg: string) => void;
}

const EMPTY_FORM = (): Omit<ProcessoSCDP, 'id'> => ({
  siape: '',
  cpf: '',
  docenteNome: '',
  tipo: 'afastamento',
  inicio: hojeISO(),
  termino: hojeISO(new Date(Date.now() + 30 * 86400000)),
  pcdp: '',
  numero: '',
  local: '',
  instituicao: '',
  pendencia: '',
  status: 'Em análise',
  enviarDoc: false,
  usufruida: false,
  observacoes: '',
  prazo: '',
  docForaPadrao: false,
  docForaPadraoMotivo: '',
  cobrancaDocRegistradaEm: '',
});

export const ScdpView: React.FC<ScdpViewProps> = ({
  subTab,
  processos,
  seiList,
  docentes,
  onSaveProcesso,
  onDeleteProcesso,
  onAddDocente,
  onUpdateCpfDocente,
  onEnviarParaSei,
  onAbrirSei,
  onOpenPrintPreview,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'todos' | ScdpStatus>('todos');
  const [onlyForaPadrao, setOnlyForaPadrao] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<ProcessoSCDP, 'id'>>(EMPTY_FORM);

  const [docModalOpen, setDocModalOpen] = useState(false);
  const [newDocNome, setNewDocNome] = useState('');
  const [newDocCpf, setNewDocCpf] = useState('');
  const [newDocSiape, setNewDocSiape] = useState('');
  const [newDocVinculo, setNewDocVinculo] = useState<'efetivo' | 'substituto'>('efetivo');
  const [newDocEmail, setNewDocEmail] = useState('');

  const [cpfModalOpen, setCpfModalOpen] = useState(false);
  const [cpfDocNome, setCpfDocNome] = useState('');
  const [cpfValor, setCpfValor] = useState('');

  const [cobrancaTarget, setCobrancaTarget] = useState<ProcessoSCDP | null>(null);
  const [cobrancaMotivo, setCobrancaMotivo] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<ProcessoSCDP | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFormOpen(false);
        setDocModalOpen(false);
        setCpfModalOpen(false);
        setCobrancaTarget(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const reconciliacao = useMemo(() => reconciliarScdpSei(processos, seiList), [processos, seiList]);
  const seiMapByScdp = useMemo(() => {
    const map = new Map<string, ProcessoSEI | null>();
    reconciliacao.vinculos.forEach((v) => map.set(v.scdp.id, v.sei));
    return map;
  }, [reconciliacao]);

  const sortedAll = useMemo(() => ordenarPorPcdpDesc(processos), [processos]);

  const filtered = useMemo(() => {
    const q = normText(search);
    return sortedAll.filter((p) => {
      if (subTab === 'afastamento' && p.tipo !== 'afastamento') return false;
      if (subTab === 'prorrogacao' && p.tipo !== 'prorrogacao') return false;
      if (subTab === 'ferias' && p.tipo !== 'ferias') return false;
      if (subTab === 'pendencias' && (p.status === 'Concluído' || p.status === 'Cancelado')) {
        return false;
      }
      if (statusFilter !== 'todos' && p.status !== statusFilter) return false;
      if (onlyForaPadrao && !p.docForaPadrao) return false;

      if (!q) return true;
      return (
        normText(p.docenteNome).includes(q) ||
        normText(p.pcdp).includes(q) ||
        normText(p.numero).includes(q) ||
        normText(p.local).includes(q) ||
        normText(p.instituicao).includes(q) ||
        normText(p.pendencia).includes(q) ||
        normText(p.docForaPadraoMotivo || '').includes(q)
      );
    });
  }, [sortedAll, subTab, statusFilter, onlyForaPadrao, search]);

  const counts = useMemo(() => {
    const ativos = processos.filter((p) => p.status !== 'Concluído' && p.status !== 'Cancelado');
    const criticos = ativos.filter((p) => {
      const d = diasRestantes(p.termino);
      return d !== null && d <= 5;
    });
    const comSei = Array.from(seiMapByScdp.values()).filter(Boolean).length;
    const foraPadrao = processos.filter((p) => p.docForaPadrao && p.status !== 'Cancelado').length;
    return {
      total: processos.length,
      ativos: ativos.length,
      criticos: criticos.length,
      comSei,
      foraPadrao,
    };
  }, [processos, seiMapByScdp]);

  function openNew(tipoDefault: ScdpTipo = 'afastamento') {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM(),
      tipo: tipoDefault === 'afastamento' || tipoDefault === 'prorrogacao' || tipoDefault === 'ferias'
        ? tipoDefault
        : 'afastamento',
    });
    setFormOpen(true);
  }

  function openEdit(proc: ProcessoSCDP) {
    setEditingId(proc.id);
    const { id: _ignored, ...rest } = proc;
    setForm({ ...rest });
    setFormOpen(true);
  }

  function openProrrogar(proc: ProcessoSCDP) {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM(),
      docenteNome: proc.docenteNome,
      cpf: proc.cpf,
      siape: proc.siape,
      tipo: 'prorrogacao',
      numero: proc.numero,
      local: proc.local,
      instituicao: proc.instituicao,
      inicio: proc.termino || hojeISO(),
      termino: '',
      pendencia: `Prorrogação vinculada à PCDP ${proc.pcdp || 'anterior'}`,
      status: 'Em análise',
      prazo: '60 dias',
    });
    setFormOpen(true);
  }

  function handleDocenteSelect(nomeInput: string) {
    const match = docentes.find((d) => normNameKey(d.nome) === normNameKey(nomeInput));
    setForm((prev) => ({
      ...prev,
      docenteNome: match ? match.nome : nomeInput.toUpperCase(),
      cpf: match?.cpf || prev.cpf,
      siape: match?.cpf || match?.siape || prev.siape,
    }));
  }

  function submitForm(e: React.FormEvent) {
    e.preventDefault();
    if (!form.docenteNome.trim()) {
      onNotify('warn', 'Docente obrigatório', 'Informe o nome do docente para salvar o processo.');
      return;
    }
    const id = editingId || `SCDP-${Date.now()}`;
    const docMatch = docentes.find((d) => normNameKey(d.nome) === normNameKey(form.docenteNome));
    const cpfFinal = (form.cpf || docMatch?.cpf || '').replace(/\D/g, '');
    const record: ProcessoSCDP = {
      ...form,
      id,
      docenteNome: form.docenteNome.trim().toUpperCase(),
      cpf: cpfFinal,
      siape: cpfFinal || docMatch?.siape || '',
      numero: form.numero.trim(),
      pcdp: form.pcdp.trim(),
    };
    onSaveProcesso(record, !editingId);
    setFormOpen(false);
  }

  function submitNewDocente(e: React.FormEvent) {
    e.preventDefault();
    const nome = newDocNome.trim().toUpperCase();
    if (!nome) {
      onNotify('warn', 'Nome obrigatório', 'Informe o nome completo do docente.');
      return;
    }
    const cpfClean = newDocCpf.replace(/\D/g, '');
    const doc: DocenteBase = {
      id: `${newDocVinculo === 'substituto' ? 'SUB' : 'DOC'}-${Date.now()}`,
      nome,
      cpf: cpfClean,
      siape: newDocSiape.replace(/\D/g, ''),
      email: newDocEmail.trim(),
      vinculo: newDocVinculo,
      depto: 'Serviço Social - SSN',
    };
    onAddDocente(doc);
    setForm((prev) => ({ ...prev, docenteNome: nome, cpf: cpfClean, siape: cpfClean }));
    setNewDocNome('');
    setNewDocCpf('');
    setNewDocSiape('');
    setNewDocEmail('');
    setDocModalOpen(false);
  }

  function submitCpfUpdate(e: React.FormEvent) {
    e.preventDefault();
    const digits = cpfValor.replace(/\D/g, '');
    if (digits.length !== 11) {
      onNotify('warn', 'CPF incompleto', 'Informe os 11 dígitos do CPF.');
      return;
    }
    onUpdateCpfDocente(cpfDocNome, digits);
    setCpfModalOpen(false);
    setCpfDocNome('');
    setCpfValor('');
  }

  function openCobranca(proc: ProcessoSCDP) {
    setCobrancaTarget(proc);
    setCobrancaMotivo(
      proc.docForaPadraoMotivo?.trim() ||
        proc.pendencia?.trim() ||
        'Documentação comprobatória enviada fora das especificações exigidas pelo processo.'
    );
  }

  function registrarCobrancaReenvio(marcarForaPadrao: boolean) {
    if (!cobrancaTarget) return;
    const hoje = hojeISO();
    const updated: ProcessoSCDP = {
      ...cobrancaTarget,
      docForaPadrao: marcarForaPadrao,
      docForaPadraoMotivo: cobrancaMotivo.trim(),
      cobrancaDocRegistradaEm: marcarForaPadrao ? hoje : '',
      status: marcarForaPadrao && cobrancaTarget.status !== 'Cancelado' ? 'Pendente' : cobrancaTarget.status,
    };
    onSaveProcesso(updated, false);
    setCobrancaTarget(null);
    onNotify(
      marcarForaPadrao ? 'warn' : 'info',
      marcarForaPadrao ? 'Cobrança registrada' : 'Irregularidade regularizada',
      marcarForaPadrao
        ? `Reenvio sinalizado para ${nomeVisivel(cobrancaTarget.docenteNome)} (${fmtDataBR(hoje)}).`
        : `${nomeVisivel(cobrancaTarget.docenteNome)} marcado com documentação regular.`
    );
  }

  const tipoLabel = (t: ScdpTipo) =>
    t === 'afastamento' ? 'Afastamento' : t === 'prorrogacao' ? 'Prorrogação' : 'Férias';

  return (
    <div className="space-y-5">
      {/* KPIs do SCDP */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
            Registros SCDP
          </div>
          <div className="mt-1 tabular-nums text-2xl font-bold text-[var(--ink-0)]">{counts.total}</div>
        </div>
        <div className="rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
            Em andamento
          </div>
          <div className="mt-1 tabular-nums text-2xl font-bold text-[var(--brand)]">{counts.ativos}</div>
        </div>
        <div className="rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
            Prazo crítico (≤ 5d)
          </div>
          <div className="mt-1 tabular-nums text-2xl font-bold text-[var(--danger)]">{counts.criticos}</div>
        </div>
        <div className="rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
            Vinculados ao SEI
          </div>
          <div className="mt-1 tabular-nums text-2xl font-bold text-[var(--info)]">
            {counts.comSei}/{counts.total}
          </div>
        </div>
      </div>

      {/* Barra de Ferramentas */}
      <div className="gd-surface-card no-print flex flex-col gap-3 rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative min-w-[220px] flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-3)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar docente, PCDP, Nº SEI, local ou pendência..."
              aria-label="Buscar processos SCDP"
              className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] py-2 pl-9 pr-3 text-xs text-[var(--ink-0)] placeholder:text-[var(--ink-3)]"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'todos' | ScdpStatus)}
            aria-label="Filtrar por status SCDP"
            className="rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-xs text-[var(--ink-1)]"
          >
            <option value="todos">Todos os status</option>
            <option value="Em análise">Em análise</option>
            <option value="Pendente">Pendente</option>
            <option value="Concluído">Concluído</option>
            <option value="Cancelado">Cancelado</option>
          </select>

          <button
            type="button"
            onClick={() => setOnlyForaPadrao((v) => !v)}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
              onlyForaPadrao
                ? 'border-[var(--warn)] bg-[var(--warn-bg)] text-[var(--warn)]'
                : 'border-[var(--line-1)] bg-[var(--paper-0)] text-[var(--ink-1)] hover:bg-[var(--paper-2)]'
            }`}
          >
            <FileWarning className="h-3.5 w-3.5" />
            Doc. fora do padrão ({counts.foraPadrao})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setDocModalOpen(true)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-xs font-medium text-[var(--ink-1)] hover:bg-[var(--paper-2)]"
          >
            <UserPlus className="h-3.5 w-3.5 text-[var(--brand)]" />
            Novo Docente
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
            onClick={() => exportarScdpSeiXlsx(processos, seiList)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-xs font-medium text-[var(--ink-1)] hover:bg-[var(--paper-2)]"
          >
            <Download className="h-3.5 w-3.5 text-[var(--brand)]" />
            Exportar XLSX
          </button>

          <button
            type="button"
            onClick={() =>
              openNew(
                subTab === 'prorrogacao' || subTab === 'ferias' ? subTab : 'afastamento'
              )
            }
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--brand)] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" />
            Novo Processo SCDP
          </button>
        </div>
      </div>

      {/* Tabela Principal Ordenada por PCDP Decrescente */}
      <div className="gd-surface-card overflow-hidden rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)]">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--line-1)] bg-[var(--paper-2)]/70 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
                <th className="px-3.5 py-3">PCDP / Tipo</th>
                <th className="px-3.5 py-3">Docente / CPF</th>
                <th className="px-3.5 py-3">Período / Prazo</th>
                <th className="px-3.5 py-3">Destino / Pendência</th>
                <th className="px-3.5 py-3">Vínculo SEI</th>
                <th className="px-3.5 py-3">Status</th>
                <th className="no-print px-3.5 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line-1)]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-xs text-[var(--ink-3)]">
                    Nenhum registro encontrado para os filtros atuais.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const rest = diasRestantes(p.termino);
                  const linkedSei = seiMapByScdp.get(p.id) || null;
                  const cpfMask = mascararCPFExibicao(p.cpf || p.siape);

                  const prazoBadge = (() => {
                    if (p.status === 'Concluído' || p.status === 'Cancelado') {
                      return { label: 'Encerrado', bg: 'var(--paper-2)', color: 'var(--ink-3)' };
                    }
                    if (rest === null) return null;
                    if (rest < 0) {
                      return { label: `Vencido há ${Math.abs(rest)}d`, bg: 'var(--danger-bg)', color: 'var(--danger)' };
                    }
                    if (rest <= 5) {
                      return { label: `Crítico: ${rest}d`, bg: 'var(--danger-bg)', color: 'var(--danger)' };
                    }
                    if (rest <= 15) {
                      return { label: `Atenção: ${rest}d`, bg: 'var(--warn-bg)', color: 'var(--warn)' };
                    }
                    return { label: `${rest}d restantes`, bg: 'var(--ok-bg)', color: 'var(--ok)' };
                  })();

                  const statusStyle =
                    p.status === 'Concluído'
                      ? { bg: 'var(--ok-bg)', color: 'var(--ok)' }
                      : p.status === 'Pendente'
                        ? { bg: 'var(--warn-bg)', color: 'var(--warn)' }
                        : p.status === 'Cancelado'
                          ? { bg: 'var(--paper-2)', color: 'var(--ink-3)' }
                          : { bg: 'var(--info-bg)', color: 'var(--info)' };

                  return (
                    <tr key={p.id} className="hover:bg-[var(--paper-2)]/40">
                      <td className="px-3.5 py-3 align-top">
                        <div className="font-mono-code font-semibold text-[var(--ink-0)]">
                          {p.pcdp || 'Sem PCDP'}
                        </div>
                        <div className="mt-0.5 text-[11px] font-medium text-[var(--ink-2)]">
                          {tipoLabel(p.tipo)}
                        </div>
                      </td>

                      <td className="px-3.5 py-3 align-top">
                        <div className="font-semibold text-[var(--ink-0)]">
                          {nomeVisivel(p.docenteNome)}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 font-mono-code text-[11px] text-[var(--ink-3)]">
                          <span>CPF {cpfMask}</span>
                          {cpfMask === '—' && (
                            <button
                              type="button"
                              onClick={() => {
                                setCpfDocNome(p.docenteNome);
                                setCpfValor('');
                                setCpfModalOpen(true);
                              }}
                              className="text-[11px] font-sans font-semibold text-[var(--brand)] hover:underline"
                            >
                              Informar CPF
                            </button>
                          )}
                        </div>
                      </td>

                      <td className="px-3.5 py-3 align-top tabular-nums">
                        <div className="text-[var(--ink-1)]">
                          {fmtDataBR(p.inicio)} → {fmtDataBR(p.termino)}
                        </div>
                        {prazoBadge && (
                          <div
                            className="mt-1 inline-flex items-center gap-1.5 text-[11px] font-semibold"
                            style={{ color: prazoBadge.color }}
                          >
                            <span
                              className="gd-status-dot"
                              style={{ backgroundColor: prazoBadge.color }}
                            />
                            {prazoBadge.label}
                          </div>
                        )}
                      </td>

                      <td className="px-3.5 py-3 align-top max-w-xs">
                        <div className="font-medium text-[var(--ink-1)]">
                          {p.local || '—'} {p.instituicao ? `· ${p.instituicao}` : ''}
                        </div>
                        {p.pendencia && (
                          <div className="mt-0.5 text-[11px] text-[var(--ink-2)]">{p.pendencia}</div>
                        )}
                        {p.docForaPadrao && (
                          <div className="mt-1.5 border-t border-[var(--danger)]/25 pt-1.5 text-[11px]">
                            <div className="flex items-center justify-between gap-2 font-semibold text-[var(--danger)]">
                              <span className="inline-flex items-center gap-1">
                                <FileWarning className="h-3 w-3 shrink-0" />
                                Doc. fora do padrão
                              </span>
                              <button
                                type="button"
                                onClick={() => openCobranca(p)}
                                className="no-print whitespace-nowrap font-semibold text-[var(--danger)] underline-offset-2 hover:underline"
                              >
                                Cobrar Reenvio
                              </button>
                            </div>
                            {p.docForaPadraoMotivo && (
                              <div className="mt-0.5 text-[var(--ink-1)]">{p.docForaPadraoMotivo}</div>
                            )}
                            {p.cobrancaDocRegistradaEm && (
                              <div className="mt-0.5 text-[10px] text-[var(--ink-3)]">
                                Cobrado em {fmtDataBR(p.cobrancaDocRegistradaEm)}
                              </div>
                            )}
                          </div>
                        )}
                        {p.tipo === 'ferias' && p.usufruida && (
                          <div className="mt-0.5 text-[11px] font-medium text-[var(--ok)]">
                            Férias usufruídas
                          </div>
                        )}
                      </td>

                      <td className="px-3.5 py-3 align-top">
                        {linkedSei ? (
                          <div className="space-y-1">
                            <div className="font-mono-code text-[11px] font-semibold text-[var(--brand)]">
                              {linkedSei.numero}
                            </div>
                            <button
                              type="button"
                              onClick={() => onAbrirSei(linkedSei)}
                              className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-[var(--line-1)] bg-[var(--paper-0)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-1)] hover:bg-[var(--paper-2)]"
                            >
                              <ExternalLink className="h-3 w-3 text-[var(--brand)]" />
                              Abrir no SEI
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-1">
                            {p.numero && (
                              <div className="font-mono-code text-[11px] text-[var(--ink-2)]">
                                {p.numero}
                              </div>
                            )}
                            <button
                              type="button"
                              onClick={() => onEnviarParaSei(p.id)}
                              className="inline-flex items-center gap-1 whitespace-nowrap rounded bg-[var(--brand-soft)] px-2 py-1 text-[11px] font-semibold text-[var(--brand-text)] hover:opacity-85"
                            >
                              <Send className="h-3 w-3" />
                              Enviar ao SEI
                            </button>
                          </div>
                        )}
                      </td>

                      <td className="px-3.5 py-3 align-top">
                        <span
                          className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold"
                          style={{ color: statusStyle.color }}
                        >
                          <span
                            className="gd-status-dot"
                            style={{ backgroundColor: statusStyle.color }}
                          />
                          {p.status}
                        </span>
                      </td>

                      <td className="no-print px-3.5 py-3 align-top text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openCobranca(p)}
                            title="Cobrar reenvio de documentação fora do padrão"
                            aria-label={`Cobrar documentação de ${nomeVisivel(p.docenteNome)}`}
                            className={`rounded-md p-1.5 ${
                              p.docForaPadrao
                                ? 'bg-[var(--danger-bg)] text-[var(--danger)]'
                                : 'text-[var(--warn)] hover:bg-[var(--warn-bg)]'
                            }`}
                          >
                            <Mail className="h-3.5 w-3.5" />
                          </button>
                          {p.tipo === 'afastamento' && (
                            <button
                              type="button"
                              onClick={() => openProrrogar(p)}
                              title="Criar prorrogação a partir deste afastamento"
                              aria-label={`Prorrogar afastamento de ${nomeVisivel(p.docenteNome)}`}
                              className="rounded-md p-1.5 text-[var(--brand)] hover:bg-[var(--brand-soft)]"
                            >
                              <GitBranchPlus className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            aria-label={`Editar processo de ${nomeVisivel(p.docenteNome)}`}
                            className="rounded-md p-1.5 text-[var(--ink-2)] hover:bg-[var(--paper-2)] hover:text-[var(--ink-0)]"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(p)}
                            aria-label={`Excluir processo de ${nomeVisivel(p.docenteNome)}`}
                            className="rounded-md p-1.5 text-[var(--danger)] hover:bg-[var(--danger-bg)]"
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

      {/* Modal Cadastrar/Editar Processo SCDP */}
      {formOpen && (
        <div
          className="gd-modal-backdrop no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="scdp-modal-title"
        >
          <div className="gd-modal-panel max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)]">
            <div className="flex items-center justify-between border-b border-[var(--line-1)] px-5 py-4">
              <h3 id="scdp-modal-title" className="font-serif-title text-base font-bold text-[var(--ink-0)]">
                {editingId ? 'Editar Processo SCDP' : 'Novo Processo SCDP'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                aria-label="Fechar modal SCDP"
                className="rounded-md p-1 text-[var(--ink-3)] hover:bg-[var(--paper-2)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={submitForm} className="space-y-4 p-5 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-semibold text-[var(--ink-1)]" htmlFor="scdp-docente">
                    Docente *
                  </label>
                  <input
                    id="scdp-docente"
                    list="scdp-docentes-list"
                    value={form.docenteNome}
                    onChange={(e) => handleDocenteSelect(e.target.value)}
                    placeholder="Selecione ou digite o nome completo"
                    className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-[var(--ink-0)]"
                    required
                  />
                  <datalist id="scdp-docentes-list">
                    {docentes.map((d) => (
                      <option key={d.id} value={d.nome} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-[var(--ink-1)]" htmlFor="scdp-tipo">
                    Tipo de Solicitação
                  </label>
                  <select
                    id="scdp-tipo"
                    value={form.tipo}
                    onChange={(e) => setForm({ ...form, tipo: e.target.value as ScdpTipo })}
                    className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-[var(--ink-0)]"
                  >
                    <option value="afastamento">Afastamento</option>
                    <option value="prorrogacao">Prorrogação</option>
                    <option value="ferias">Férias</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-semibold text-[var(--ink-1)]" htmlFor="scdp-pcdp">
                    Nº PCDP
                  </label>
                  <input
                    id="scdp-pcdp"
                    value={form.pcdp}
                    onChange={(e) => setForm({ ...form, pcdp: e.target.value })}
                    placeholder="0184/2026-01"
                    className="font-mono-code w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-[var(--ink-0)]"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-[var(--ink-1)]" htmlFor="scdp-sei">
                    Nº Processo SEI
                  </label>
                  <input
                    id="scdp-sei"
                    value={form.numero}
                    onChange={(e) => setForm({ ...form, numero: aplicarMascaraSEI(e.target.value) })}
                    placeholder="23069.000000/2026-00"
                    className="font-mono-code w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-[var(--ink-0)]"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-[var(--ink-1)]" htmlFor="scdp-cpf">
                    CPF (opcional)
                  </label>
                  <input
                    id="scdp-cpf"
                    value={formatarCPF(form.cpf) || mascararCPFInput(form.cpf)}
                    onChange={(e) =>
                      setForm({ ...form, cpf: e.target.value.replace(/\D/g, '').slice(0, 11) })
                    }
                    placeholder="000.000.000-00"
                    className="font-mono-code w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-[var(--ink-0)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block font-semibold text-[var(--ink-1)]" htmlFor="scdp-inicio">
                    Início
                  </label>
                  <input
                    id="scdp-inicio"
                    type="date"
                    value={form.inicio}
                    onChange={(e) => setForm({ ...form, inicio: e.target.value })}
                    className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-[var(--ink-0)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[var(--ink-1)]" htmlFor="scdp-termino">
                    Término
                  </label>
                  <input
                    id="scdp-termino"
                    type="date"
                    value={form.termino}
                    onChange={(e) => setForm({ ...form, termino: e.target.value })}
                    className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-[var(--ink-0)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[var(--ink-1)]" htmlFor="scdp-status">
                    Status
                  </label>
                  <select
                    id="scdp-status"
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as ScdpStatus })}
                    className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-[var(--ink-0)]"
                  >
                    <option value="Em análise">Em análise</option>
                    <option value="Pendente">Pendente</option>
                    <option value="Concluído">Concluído</option>
                    <option value="Cancelado">Cancelado</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[var(--ink-1)]" htmlFor="scdp-prazo">
                    Prazo / Duração
                  </label>
                  <input
                    id="scdp-prazo"
                    value={form.prazo}
                    onChange={(e) => setForm({ ...form, prazo: e.target.value })}
                    placeholder="Ex: 90 dias"
                    className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-[var(--ink-0)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-[var(--ink-1)]" htmlFor="scdp-local">
                    Local / Cidade
                  </label>
                  <input
                    id="scdp-local"
                    value={form.local}
                    onChange={(e) => setForm({ ...form, local: e.target.value })}
                    placeholder="São Paulo / SP"
                    className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-[var(--ink-0)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[var(--ink-1)]" htmlFor="scdp-inst">
                    Instituição
                  </label>
                  <input
                    id="scdp-inst"
                    value={form.instituicao}
                    onChange={(e) => setForm({ ...form, instituicao: e.target.value })}
                    placeholder="USP · Pós-Doutorado"
                    className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-[var(--ink-0)]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-[var(--ink-1)]" htmlFor="scdp-pendencia">
                  Pendência / Ação necessária
                </label>
                <input
                  id="scdp-pendencia"
                  value={form.pendencia}
                  onChange={(e) => setForm({ ...form, pendencia: e.target.value })}
                  placeholder="Aguardando relatório final, ciência da chefia..."
                  className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-[var(--ink-0)]"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-[var(--ink-1)]" htmlFor="scdp-obs">
                  Observações
                </label>
                <textarea
                  id="scdp-obs"
                  rows={2}
                  value={form.observacoes}
                  onChange={(e) => setForm({ ...form, observacoes: e.target.value })}
                  className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-[var(--ink-0)]"
                />
              </div>

              <div className="space-y-2.5 rounded-lg border border-[var(--line-1)] bg-[var(--paper-2)]/40 p-3">
                <div className="flex flex-wrap items-center gap-5">
                  <label className="inline-flex items-center gap-2 text-[var(--ink-1)]">
                    <input
                      type="checkbox"
                      checked={form.enviarDoc}
                      onChange={(e) => setForm({ ...form, enviarDoc: e.target.checked })}
                      className="h-4 w-4 rounded border-[var(--line-2)] accent-[var(--brand)]"
                    />
                    Enviar documento comprobatório
                  </label>
                  <label className="inline-flex items-center gap-2 font-semibold text-[var(--danger)]">
                    <input
                      type="checkbox"
                      checked={Boolean(form.docForaPadrao)}
                      onChange={(e) => setForm({ ...form, docForaPadrao: e.target.checked })}
                      className="h-4 w-4 rounded border-[var(--line-2)] accent-[var(--danger)]"
                    />
                    Documentação enviada fora dos padrões (requer reenvio)
                  </label>
                  {form.tipo === 'ferias' && (
                    <label className="inline-flex items-center gap-2 text-[var(--ink-1)]">
                      <input
                        type="checkbox"
                        checked={form.usufruida}
                        onChange={(e) => setForm({ ...form, usufruida: e.target.checked })}
                        className="h-4 w-4 rounded border-[var(--line-2)] accent-[var(--brand)]"
                      />
                      Férias usufruídas
                    </label>
                  )}
                </div>

                {form.docForaPadrao && (
                  <div>
                    <label className="mb-1 block font-semibold text-[var(--ink-1)]" htmlFor="scdp-motivo-doc">
                      Especificação do que precisa ser reenviado
                    </label>
                    <input
                      id="scdp-motivo-doc"
                      value={form.docForaPadraoMotivo || ''}
                      onChange={(e) => setForm({ ...form, docForaPadraoMotivo: e.target.value })}
                      placeholder="Ex: Relatório sem assinatura da chefia ou comprovante ilegível"
                      className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-[var(--ink-0)]"
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[var(--line-1)] pt-4">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-lg border border-[var(--line-2)] bg-[var(--paper-0)] px-4 py-2 font-medium text-[var(--ink-1)] hover:bg-[var(--paper-2)]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[var(--brand)] px-4 py-2 font-semibold text-white hover:opacity-90"
                >
                  Salvar Processo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Cadastrar Novo Docente */}
      {docModalOpen && (
        <div
          className="gd-modal-backdrop no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="scdp-doc-title"
        >
          <div className="gd-modal-panel w-full max-w-md rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)]">
            <div className="flex items-center justify-between border-b border-[var(--line-1)] px-5 py-4">
              <h3 id="scdp-doc-title" className="font-serif-title text-base font-bold text-[var(--ink-0)]">
                Cadastrar Docente na Base Unificada
              </h3>
              <button
                type="button"
                onClick={() => setDocModalOpen(false)}
                aria-label="Fechar modal de docente"
                className="rounded-md p-1 text-[var(--ink-3)] hover:bg-[var(--paper-2)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={submitNewDocente} className="space-y-3 p-5 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-[var(--ink-1)]" htmlFor="new-doc-nome">
                  Nome Completo *
                </label>
                <input
                  id="new-doc-nome"
                  value={newDocNome}
                  onChange={(e) => setNewDocNome(e.target.value)}
                  required
                  className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-[var(--ink-0)]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-[var(--ink-1)]" htmlFor="new-doc-cpf">
                    CPF
                  </label>
                  <input
                    id="new-doc-cpf"
                    value={newDocCpf}
                    onChange={(e) => setNewDocCpf(mascararCPFInput(e.target.value))}
                    placeholder="000.000.000-00"
                    className="font-mono-code w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-[var(--ink-0)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[var(--ink-1)]" htmlFor="new-doc-siape">
                    SIAPE
                  </label>
                  <input
                    id="new-doc-siape"
                    value={newDocSiape}
                    onChange={(e) => setNewDocSiape(e.target.value)}
                    placeholder="2100000"
                    className="font-mono-code w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-[var(--ink-0)]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-[var(--ink-1)]" htmlFor="new-doc-vinculo">
                    Vínculo
                  </label>
                  <select
                    id="new-doc-vinculo"
                    value={newDocVinculo}
                    onChange={(e) => setNewDocVinculo(e.target.value as 'efetivo' | 'substituto')}
                    className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-[var(--ink-0)]"
                  >
                    <option value="efetivo">Efetivo</option>
                    <option value="substituto">Substituto</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[var(--ink-1)]" htmlFor="new-doc-email">
                    E-mail
                  </label>
                  <input
                    id="new-doc-email"
                    type="email"
                    value={newDocEmail}
                    onChange={(e) => setNewDocEmail(e.target.value)}
                    placeholder="docente@id.uff.br"
                    className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-[var(--ink-0)]"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 border-t border-[var(--line-1)] pt-3">
                <button
                  type="button"
                  onClick={() => setDocModalOpen(false)}
                  className="rounded-lg border border-[var(--line-2)] bg-[var(--paper-0)] px-3.5 py-2 font-medium text-[var(--ink-1)]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[var(--brand)] px-4 py-2 font-semibold text-white"
                >
                  Cadastrar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Atualizar CPF */}
      {cpfModalOpen && (
        <div
          className="gd-modal-backdrop no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="gd-modal-panel w-full max-w-sm rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-5">
            <h3 className="font-serif-title text-base font-bold text-[var(--ink-0)]">
              Atualizar CPF de {nomeVisivel(cpfDocNome)}
            </h3>
            <form onSubmit={submitCpfUpdate} className="mt-3 space-y-3 text-xs">
              <input
                value={cpfValor}
                onChange={(e) => setCpfValor(mascararCPFInput(e.target.value))}
                placeholder="000.000.000-00"
                aria-label="CPF do docente"
                className="font-mono-code w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-[var(--ink-0)]"
                required
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCpfModalOpen(false)}
                  className="rounded-lg border border-[var(--line-2)] px-3 py-1.5"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[var(--brand)] px-3.5 py-1.5 font-semibold text-white"
                >
                  Salvar CPF
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Cobrança de Documentação Fora dos Padrões */}
      {cobrancaTarget && (() => {
        const docInfo =
          docentes.find((d) => normNameKey(d.nome) === normNameKey(cobrancaTarget.docenteNome)) || null;
        const mensagem = gerarTextoCobrancaDocScdp(
          { ...cobrancaTarget, docForaPadraoMotivo: cobrancaMotivo },
          docInfo
        );
        return (
          <div
            className="gd-modal-backdrop no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="scdp-cobranca-title"
          >
            <div className="gd-modal-panel max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)]">
              <div className="flex items-center justify-between border-b border-[var(--line-1)] px-5 py-4">
                <div>
                  <h3 id="scdp-cobranca-title" className="font-serif-title text-base font-bold text-[var(--ink-0)]">
                    Cobrança de Reenvio — PCDP {cobrancaTarget.pcdp || 'S/N'}
                  </h3>
                  <p className="text-xs text-[var(--ink-2)]">
                    {nomeVisivel(cobrancaTarget.docenteNome)} · {docInfo?.email || 'E-mail não cadastrado na base'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCobrancaTarget(null)}
                  aria-label="Fechar modal de cobrança"
                  className="rounded p-1 text-[var(--ink-3)] hover:bg-[var(--paper-2)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-3 p-5 text-xs">
                <div>
                  <label className="mb-1 block font-semibold text-[var(--ink-1)]" htmlFor="cobranca-motivo">
                    Motivo / Especificação exigida para o reenvio
                  </label>
                  <input
                    id="cobranca-motivo"
                    value={cobrancaMotivo}
                    onChange={(e) => setCobrancaMotivo(e.target.value)}
                    className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-[var(--ink-0)]"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <span className="font-semibold text-[var(--ink-1)]">Texto pronto para e-mail de cobrança</span>
                    {docInfo?.email && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(docInfo.email || '');
                          onNotify('info', 'E-mail copiado', docInfo.email || '');
                        }}
                        className="font-semibold text-[var(--brand)] hover:underline"
                      >
                        Copiar apenas e-mail
                      </button>
                    )}
                  </div>
                  <textarea
                    readOnly
                    rows={10}
                    value={mensagem}
                    aria-label="Mensagem formal de cobrança SCDP"
                    className="font-mono-code w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] p-3 text-[11px] leading-relaxed text-[var(--ink-0)]"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line-1)] pt-3">
                  {cobrancaTarget.docForaPadrao ? (
                    <button
                      type="button"
                      onClick={() => registrarCobrancaReenvio(false)}
                      className="whitespace-nowrap shrink-0 rounded-lg border border-[var(--ok)] px-3 py-2 font-semibold text-[var(--ok)] hover:bg-[var(--ok-bg)]"
                    >
                      Marcar como Regularizado
                    </button>
                  ) : (
                    <span className="text-[11px] text-[var(--ink-3)]">
                      Sinalize e registre o envio da cobrança para rastreabilidade.
                    </span>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <CopyActionButton
                      text={mensagem}
                      label="Copiar Mensagem"
                      copiedLabel="Mensagem copiada"
                      className="border-[var(--line-2)] py-2"
                      onCopied={() =>
                        onNotify('success', 'Texto copiado', 'E-mail e mensagem copiados para a área de transferência.')
                      }
                    />
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(mensagem);
                        registrarCobrancaReenvio(true);
                      }}
                      className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--brand)] px-3.5 py-2 font-semibold text-white hover:opacity-90"
                    >
                      <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                      Copiar e Registrar Cobrança
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Excluir registro SCDP"
        description={
          deleteTarget
            ? `Confirma a exclusão do processo ${deleteTarget.pcdp || deleteTarget.id} de ${nomeVisivel(deleteTarget.docenteNome)}?`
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
