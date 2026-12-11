import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CopyPlus,
  Download,
  FileUp,
  Mail,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { DocenteBase, EmentaVinculo, ProcessoSCDP } from '../types/gestao';
import {
  coletarDocentesEmentasIrregulares,
  cruzarEmentasComAfastamentosScdp,
  fmtDataBR,
  nomeVisivel,
  normNameKey,
  normText,
  parsearRelatorioPlanejamento,
} from '../utils/domain';
import { exportarEmentasCsv } from '../utils/exportUtils';
import { ConfirmModal } from './ConfirmModal';
import { CopyActionButton } from './CopyActionButton';

interface EmentasViewProps {
  subTab: string;
  ementas: EmentaVinculo[];
  docentesBase: DocenteBase[];
  scdpList?: ProcessoSCDP[];
  onToggleCampo: (target: EmentaVinculo, campo: 'enviou' | 'modelo', valor: 'Sim' | 'Não') => void;
  onAddVinculo: (novo: EmentaVinculo) => void;
  onImportPlanejamento: (novos: EmentaVinculo[]) => void;
  onRegistrarCobranca: (apenasSemestre?: string) => void;
  onDeleteVinculo: (target: EmentaVinculo) => void;
  onReplicarSemestre: (origem: string, destino: string) => void;
  onOpenPrintPreview: (semestre: string) => void;
  onNotify: (tipo: 'success' | 'error' | 'info' | 'warn', titulo: string, msg: string) => void;
}

export const EmentasView: React.FC<EmentasViewProps> = ({
  subTab,
  ementas,
  docentesBase,
  scdpList = [],
  onToggleCampo,
  onAddVinculo,
  onImportPlanejamento,
  onRegistrarCobranca,
  onDeleteVinculo,
  onReplicarSemestre,
  onOpenPrintPreview,
  onNotify,
}) => {
  const semestres = useMemo(
    () => Array.from(new Set(ementas.map((e) => e.semestre))).sort().reverse(),
    [ementas]
  );
  const [semestreSel, setSemestreSel] = useState<string>(semestres[0] || '2026.2');
  const [search, setSearch] = useState('');

  const [addOpen, setAddOpen] = useState(false);
  const [novoSemestre, setNovoSemestre] = useState(semestreSel);
  const [novaTurma, setNovaTurma] = useState('A1');
  const [novoDocente, setNovoDocente] = useState('');
  const [novoSiape, setNovoSiape] = useState('');
  const [novoCodDisc, setNovoCodDisc] = useState('');
  const [novoNomeDisc, setNovoNomeDisc] = useState('');

  const [repOpen, setRepOpen] = useState(false);
  const [repOrigem, setRepOrigem] = useState(semestres[0] || '2026.2');
  const [repDestino, setRepDestino] = useState('2027.1');

  const [planOpen, setPlanOpen] = useState(false);
  const [planSemestre, setPlanSemestre] = useState(semestres[0] || '2026.2');
  const [planTexto, setPlanTexto] = useState('');
  const planFileRef = useRef<HTMLInputElement>(null);

  const [cobrancaOpen, setCobrancaOpen] = useState(false);
  const [cobrancaScope, setCobrancaScope] = useState<'semestre' | 'todos2026'>('semestre');

  const [deleteTarget, setDeleteTarget] = useState<EmentaVinculo | null>(null);

  const activeSem = semestres.includes(semestreSel) ? semestreSel : semestres[0] || '';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAddOpen(false);
        setRepOpen(false);
        setPlanOpen(false);
        setCobrancaOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const baseSemestre = useMemo(
    () => ementas.filter((e) => e.semestre === activeSem),
    [ementas, activeSem]
  );

  const kpis = useMemo(() => {
    const total = baseSemestre.length;
    const enviadas = baseSemestre.filter((e) => e.enviou === 'Sim').length;
    const pendentes = total - enviadas;
    const noModelo = baseSemestre.filter((e) => e.enviou === 'Sim' && e.modelo === 'Sim').length;
    return {
      total,
      enviadas,
      pendentes,
      noModelo,
      pctEnv: total ? Math.round((enviadas / total) * 100) : 0,
      pctMod: enviadas ? Math.round((noModelo / enviadas) * 100) : 0,
    };
  }, [baseSemestre]);

  const filtrados = useMemo(() => {
    const q = normText(search);
    return baseSemestre.filter((e) => {
      if (subTab === 'pendentes' && e.enviou === 'Sim') return false;
      if (subTab === 'enviadas' && e.enviou !== 'Sim') return false;
      if (subTab === 'modelo' && !(e.enviou === 'Sim' && e.modelo !== 'Sim')) return false;
      if (!q) return true;
      return (
        normText(e.docente).includes(q) ||
        normText(e.turma).includes(q) ||
        normText(e.coddisc).includes(q) ||
        normText(e.nomedisc).includes(q)
      );
    });
  }, [baseSemestre, subTab, search]);

  const grupos = useMemo(() => {
    const map = new Map<string, { docente: string; turma: string; itens: EmentaVinculo[] }>();
    filtrados.forEach((e) => {
      const key = `${e.docente}|||${e.turma}`;
      const g = map.get(key) || { docente: e.docente, turma: e.turma, itens: [] };
      g.itens.push(e);
      map.set(key, g);
    });
    return Array.from(map.values()).sort((a, b) =>
      nomeVisivel(a.docente).localeCompare(nomeVisivel(b.docente), 'pt-BR')
    );
  }, [filtrados]);

  const disciplinasConhecidas = useMemo(() => {
    const m = new Map<string, string>();
    ementas.forEach((e) => {
      if (e.coddisc && e.nomedisc) m.set(e.coddisc, e.nomedisc);
    });
    return Array.from(m.entries());
  }, [ementas]);

  const irregularesModal = useMemo(
    () =>
      coletarDocentesEmentasIrregulares(
        ementas,
        docentesBase,
        '2026.1',
        cobrancaScope === 'semestre' ? activeSem : undefined
      ),
    [ementas, docentesBase, cobrancaScope, activeSem]
  );

  const irregularesBadgeCount = useMemo(
    () => coletarDocentesEmentasIrregulares(ementas, docentesBase, '2026.1', activeSem).length,
    [ementas, docentesBase, activeSem]
  );

  const parsedPlanPreview = useMemo(() => {
    if (!planTexto.trim()) return null;
    return parsearRelatorioPlanejamento(
      planTexto,
      planSemestre.trim() || activeSem,
      docentesBase,
      ementas
    );
  }, [planTexto, planSemestre, activeSem, docentesBase, ementas]);

  const conflitosSemestre = useMemo(
    () => cruzarEmentasComAfastamentosScdp(baseSemestre, scdpList, docentesBase),
    [baseSemestre, scdpList, docentesBase]
  );

  const conflitoPorChave = useMemo(() => {
    const m = new Map<string, ProcessoSCDP>();
    conflitosSemestre.forEach((c) => {
      m.set(`${normNameKey(c.vinculo.docente)}|${c.vinculo.turma}|${c.vinculo.coddisc}`, c.scdp);
    });
    return m;
  }, [conflitosSemestre]);

  const conflitosPreview = useMemo(() => {
    if (!parsedPlanPreview?.novos.length) return [];
    return cruzarEmentasComAfastamentosScdp(parsedPlanPreview.novos, scdpList, docentesBase);
  }, [parsedPlanPreview, scdpList, docentesBase]);

  function handleDocenteChange(val: string) {
    setNovoDocente(val);
    const match = docentesBase.find((d) => normNameKey(d.nome) === normNameKey(val));
    if (match?.siape) setNovoSiape(match.siape);
  }

  function handleCodDiscChange(val: string) {
    const upper = val.toUpperCase();
    setNovoCodDisc(upper);
    const found = disciplinasConhecidas.find(([cod]) => cod === upper);
    if (found) setNovoNomeDisc(found[1]);
  }

  function submitAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!novoDocente.trim() || !novoCodDisc.trim() || !novoNomeDisc.trim()) {
      onNotify('warn', 'Campos obrigatórios', 'Informe docente, código e nome da disciplina.');
      return;
    }
    onAddVinculo({
      semestre: novoSemestre.trim() || activeSem,
      turma: novaTurma.trim().toUpperCase() || 'A1',
      docente: novoDocente.trim().toUpperCase(),
      siape: novoSiape.trim(),
      coddisc: novoCodDisc.trim().toUpperCase(),
      nomedisc: novoNomeDisc.trim().toUpperCase(),
      enviou: 'Não',
      modelo: 'Não',
    });
    setAddOpen(false);
    setNovoDocente('');
    setNovoSiape('');
    setNovoCodDisc('');
    setNovoNomeDisc('');
  }

  function handleUploadPlanCsv(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setPlanTexto(String(reader.result || ''));
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  }

  function handleConfirmPlanImport() {
    if (!parsedPlanPreview || parsedPlanPreview.novos.length === 0) return;
    onImportPlanejamento(parsedPlanPreview.novos);
    setSemestreSel(planSemestre.trim() || activeSem);
    setPlanTexto('');
    setPlanOpen(false);
  }

  return (
    <div className="space-y-5">
      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
            Disciplinas ({activeSem})
          </div>
          <div className="mt-1 tabular-nums text-2xl font-bold text-[var(--ink-0)]">{kpis.total}</div>
        </div>
        <div className="rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
            Enviadas
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="tabular-nums text-2xl font-bold text-[var(--ok)]">{kpis.enviadas}</span>
            <span className="tabular-nums text-xs text-[var(--ink-2)]">({kpis.pctEnv}%)</span>
          </div>
        </div>
        <div className="rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
            Pendentes
          </div>
          <div className="mt-1 tabular-nums text-2xl font-bold text-[var(--danger)]">{kpis.pendentes}</div>
        </div>
        <div className="rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
            No Modelo Padrão
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="tabular-nums text-2xl font-bold text-[var(--brand)]">{kpis.noModelo}</span>
            <span className="tabular-nums text-xs text-[var(--ink-2)]">({kpis.pctMod}%)</span>
          </div>
        </div>
      </div>

      {/* Barra de Controle */}
      <div className="gd-surface-card no-print flex flex-col gap-3 rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <select
            value={activeSem}
            onChange={(e) => setSemestreSel(e.target.value)}
            aria-label="Selecionar semestre letivo"
            className="rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-xs font-semibold text-[var(--ink-0)]"
          >
            {semestres.map((s) => (
              <option key={s} value={s}>
                Semestre {s}
              </option>
            ))}
          </select>

          <div className="relative min-w-[210px] flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-3)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar docente, turma ou disciplina..."
              aria-label="Buscar vínculos de ementas"
              className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] py-2 pl-9 pr-3 text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setPlanSemestre(activeSem);
              setPlanOpen(true);
            }}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-xs font-medium text-[var(--ink-1)] hover:bg-[var(--paper-2)]"
          >
            <FileUp className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
            Receber Planejamento
          </button>
          <button
            type="button"
            onClick={() => setCobrancaOpen(true)}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--warn)]/60 bg-[var(--warn-bg)] px-3 py-2 text-xs font-semibold text-[var(--warn)] hover:opacity-90"
          >
            <Mail className="h-3.5 w-3.5" aria-hidden="true" />
            Cobrança de Ementas ({irregularesBadgeCount})
          </button>
          <button
            type="button"
            onClick={() => setRepOpen(true)}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-xs font-medium text-[var(--ink-1)] hover:bg-[var(--paper-2)]"
          >
            <CopyPlus className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
            Novo Semestre
          </button>
          <button
            type="button"
            onClick={() => exportarEmentasCsv(filtrados, activeSem)}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-xs font-medium text-[var(--ink-1)] hover:bg-[var(--paper-2)]"
          >
            <Download className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
            Exportar CSV
          </button>
          <button
            type="button"
            onClick={() => onOpenPrintPreview(activeSem)}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-xs font-medium text-[var(--ink-1)] hover:bg-[var(--paper-2)]"
          >
            <Printer className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
            Imprimir
          </button>
          <button
            type="button"
            onClick={() => {
              setNovoSemestre(activeSem);
              setAddOpen(true);
            }}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--brand)] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Adicionar Vínculo
          </button>
        </div>
      </div>

      {/* Alerta de Cruzamento Ementas x Afastamentos SCDP */}
      {conflitosSemestre.length > 0 && (
        <div className="no-print flex flex-wrap items-start gap-2.5 rounded-xl border border-[var(--warn)]/45 bg-[var(--warn-bg)] px-4 py-3 text-xs text-[var(--warn)]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <div className="font-semibold">
              Cruzamento SCDP × Ementas: {conflitosSemestre.length} disciplina(s) de {activeSem} com docente em período de afastamento no SCDP
            </div>
            <div className="mt-1 text-[11px] text-[var(--ink-1)]">
              {conflitosSemestre
                .slice(0, 4)
                .map(
                  (c) =>
                    `${c.docenteNome} (${c.vinculo.coddisc} · PCDP ${c.scdp.pcdp || 'S/N'} até ${fmtDataBR(c.scdp.termino)})`
                )
                .join(' · ')}
            </div>
          </div>
        </div>
      )}

      {/* Cards Agrupados por Docente + Turma */}
      {grupos.length === 0 ? (
        <div className="rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-8 text-center text-xs text-[var(--ink-3)]">
          Nenhum vínculo encontrado para o filtro selecionado.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {grupos.map((g) => {
            const envCount = g.itens.filter((i) => i.enviou === 'Sim').length;
            const pct = Math.round((envCount / g.itens.length) * 100);
            return (
              <section
                key={`${g.docente}-${g.turma}`}
                className="print-card rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-4"
              >
                <div className="flex items-start justify-between gap-2 border-b border-[var(--line-1)] pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-[var(--ink-0)]">{nomeVisivel(g.docente)}</h3>
                    <div className="mt-0.5 text-xs text-[var(--ink-2)]">
                      Turma <strong className="font-mono-code text-[var(--brand)]">{g.turma}</strong> · Semestre {activeSem}
                    </div>
                  </div>
                  <div className="text-right tabular-nums text-xs">
                    <div className="font-bold text-[var(--brand)]">
                      {envCount}/{g.itens.length}
                    </div>
                    <div className="text-[11px] text-[var(--ink-3)]">{pct}% enviadas</div>
                  </div>
                </div>

                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--paper-2)]">
                  <div
                    className="h-full transition-[width,background-color] duration-300 ease-[var(--ease-out)]"
                    style={{ width: `${pct}%`, background: pct === 100 ? 'var(--ok)' : 'var(--gold)' }}
                  />
                </div>

                <div className="mt-3 divide-y divide-[var(--line-1)]">
                  {g.itens.map((item) => {
                    const envSim = item.enviou === 'Sim';
                    const modSim = item.modelo === 'Sim';
                    const conflitoScdp = conflitoPorChave.get(
                      `${normNameKey(item.docente)}|${item.turma}|${item.coddisc}`
                    );
                    return (
                      <div
                        key={`${item.coddisc}-${item.turma}-${item.docente}`}
                        className="flex flex-col gap-2 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <div className="font-mono-code text-[11px] font-semibold text-[var(--brand)]">
                            {item.coddisc}
                          </div>
                          <div className="font-medium text-[var(--ink-0)]">{item.nomedisc}</div>
                          {conflitoScdp && (
                            <div className="mt-0.5 text-[11px] font-medium text-[var(--warn)]">
                              Afastamento SCDP: PCDP {conflitoScdp.pcdp || 'S/N'} ({fmtDataBR(conflitoScdp.inicio)} a {fmtDataBR(conflitoScdp.termino)})
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <div className="flex items-center gap-1">
                            <span className="text-[11px] text-[var(--ink-3)]">Enviada:</span>
                            <button
                              type="button"
                              onClick={() => onToggleCampo(item, 'enviou', envSim ? 'Não' : 'Sim')}
                              className={`rounded px-2.5 py-1 text-[11px] font-semibold ${
                                envSim
                                  ? 'bg-[var(--ok-bg)] text-[var(--ok)]'
                                  : 'bg-[var(--danger-bg)] text-[var(--danger)]'
                              }`}
                            >
                              {envSim ? 'Sim' : 'Não'}
                            </button>
                          </div>

                          <div className="flex items-center gap-1">
                            <span className="text-[11px] text-[var(--ink-3)]">Modelo:</span>
                            <button
                              type="button"
                              disabled={!envSim}
                              onClick={() => onToggleCampo(item, 'modelo', modSim ? 'Não' : 'Sim')}
                              className={`rounded px-2.5 py-1 text-[11px] font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${
                                modSim
                                  ? 'bg-[var(--brand-soft)] text-[var(--brand-text)]'
                                  : 'bg-[var(--warn-bg)] text-[var(--warn)]'
                              }`}
                            >
                              {modSim ? 'Sim' : 'Não'}
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            aria-label={`Remover vínculo ${item.coddisc} de ${nomeVisivel(item.docente)}`}
                            className="no-print rounded p-1 text-[var(--danger)] hover:bg-[var(--danger-bg)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Modal Adicionar Vínculo */}
      {addOpen && (
        <div className="gd-modal-backdrop no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="gd-modal-panel w-full max-w-lg rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)]">
            <div className="flex items-center justify-between border-b border-[var(--line-1)] px-5 py-4">
              <h3 className="font-serif-title text-base font-bold text-[var(--ink-0)]">
                Adicionar Vínculo Docente × Disciplina
              </h3>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                aria-label="Fechar modal de vínculo"
                className="rounded p-1 text-[var(--ink-3)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={submitAdd} className="space-y-3 p-5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold" htmlFor="em-sem">
                    Semestre
                  </label>
                  <input
                    id="em-sem"
                    value={novoSemestre}
                    onChange={(e) => setNovoSemestre(e.target.value)}
                    className="font-mono-code w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold" htmlFor="em-turma">
                    Turma
                  </label>
                  <input
                    id="em-turma"
                    value={novaTurma}
                    onChange={(e) => setNovaTurma(e.target.value)}
                    className="font-mono-code w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="mb-1 block font-semibold" htmlFor="em-docente">
                    Docente *
                  </label>
                  <input
                    id="em-docente"
                    list="em-doc-list"
                    value={novoDocente}
                    onChange={(e) => handleDocenteChange(e.target.value)}
                    className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                    required
                  />
                  <datalist id="em-doc-list">
                    {docentesBase.map((d) => (
                      <option key={d.id} value={d.nome} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="mb-1 block font-semibold" htmlFor="em-siape">
                    SIAPE
                  </label>
                  <input
                    id="em-siape"
                    value={novoSiape}
                    onChange={(e) => setNovoSiape(e.target.value)}
                    className="font-mono-code w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block font-semibold" htmlFor="em-cod">
                    Cód. Disciplina *
                  </label>
                  <input
                    id="em-cod"
                    list="em-disc-list"
                    value={novoCodDisc}
                    onChange={(e) => handleCodDiscChange(e.target.value)}
                    placeholder="SSN00304"
                    className="font-mono-code w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                    required
                  />
                  <datalist id="em-disc-list">
                    {disciplinasConhecidas.map(([cod]) => (
                      <option key={cod} value={cod} />
                    ))}
                  </datalist>
                </div>
                <div className="col-span-2">
                  <label className="mb-1 block font-semibold" htmlFor="em-nomedisc">
                    Nome da Disciplina *
                  </label>
                  <input
                    id="em-nomedisc"
                    value={novoNomeDisc}
                    onChange={(e) => setNovoNomeDisc(e.target.value)}
                    className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                    required
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAddOpen(false)} className="rounded-lg border border-[var(--line-2)] px-4 py-2">
                  Cancelar
                </button>
                <button type="submit" className="rounded-lg bg-[var(--brand)] px-4 py-2 font-semibold text-white">
                  Salvar Vínculo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Replicar Semestre */}
      {repOpen && (
        <div className="gd-modal-backdrop no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="gd-modal-panel w-full max-w-sm rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-5 text-xs">
            <h3 className="font-serif-title text-base font-bold text-[var(--ink-0)]">
              Replicar Grade para Novo Semestre
            </h3>
            <div className="mt-3 space-y-3">
              <div>
                <label className="mb-1 block font-semibold" htmlFor="rep-origem">
                  Copiar vínculos de:
                </label>
                <select
                  id="rep-origem"
                  value={repOrigem}
                  onChange={(e) => setRepOrigem(e.target.value)}
                  className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                >
                  {semestres.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold" htmlFor="rep-destino">
                  Novo semestre (AAAA.S):
                </label>
                <input
                  id="rep-destino"
                  value={repDestino}
                  onChange={(e) => setRepDestino(e.target.value)}
                  className="font-mono-code w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setRepOpen(false)} className="rounded-lg border border-[var(--line-2)] px-3 py-1.5">
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!repDestino.trim()) return;
                    onReplicarSemestre(repOrigem, repDestino.trim());
                    setSemestreSel(repDestino.trim());
                    setRepOpen(false);
                  }}
                  className="rounded-lg bg-[var(--brand)] px-3.5 py-1.5 font-semibold text-white"
                >
                  Criar Semestre
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Receber Relatório de Planejamento */}
      {planOpen && (
        <div className="gd-modal-backdrop no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="gd-modal-panel max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] text-xs">
            <div className="flex items-center justify-between border-b border-[var(--line-1)] px-5 py-4">
              <div>
                <h3 className="font-serif-title text-base font-bold text-[var(--ink-0)]">
                  Receber Relatório de Planejamento
                </h3>
                <p className="text-[var(--ink-2)]">
                  Cole a grade de planejamento (TSV/CSV) ou importe arquivo .csv para gerar automaticamente os vínculos por docente e disciplina.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPlanOpen(false)}
                aria-label="Fechar relatório de planejamento"
                className="rounded p-1 text-[var(--ink-3)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 p-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <label className="mb-1 block font-semibold" htmlFor="plan-semestre">
                    Semestre padrão (quando ausente na linha)
                  </label>
                  <input
                    id="plan-semestre"
                    value={planSemestre}
                    onChange={(e) => setPlanSemestre(e.target.value)}
                    placeholder="2026.2"
                    className="font-mono-code w-32 rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-1.5"
                  />
                </div>

                <div>
                  <input
                    ref={planFileRef}
                    type="file"
                    accept=".csv,.tsv,.txt"
                    onChange={handleUploadPlanCsv}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => planFileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-1.5 font-medium text-[var(--ink-1)] hover:bg-[var(--paper-2)]"
                  >
                    <FileUp className="h-3.5 w-3.5 text-[var(--brand)]" />
                    Carregar Arquivo CSV/TSV
                  </button>
                </div>
              </div>

              <textarea
                rows={6}
                value={planTexto}
                onChange={(e) => setPlanTexto(e.target.value)}
                placeholder={'Colunas aceitas: Semestre | Cod Turma | Nome Docente | SIAPE | Cod Disciplina | Nome Disciplina\nEx: 2026.2\tA1\tELIANE MARTINS DE SOUZA\t1945001\tSSN00304\tPESQUISA EM SERVIÇO SOCIAL I'}
                className="font-mono-code w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] p-3 text-[11px]"
              />

              {parsedPlanPreview && (
                <div className="space-y-2 border-t border-[var(--line-1)] pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-[var(--ink-0)]">
                    <span>
                      Prévia do processamento: {parsedPlanPreview.novos.length} novo(s) vínculo(s)
                    </span>
                    <span className="text-[11px] font-normal text-[var(--ink-2)]">
                      {parsedPlanPreview.duplicados} já existente(s) · {parsedPlanPreview.ignorados} linha(s) ignorada(s)
                    </span>
                  </div>

                  {conflitosPreview.length > 0 && (
                    <div className="border-t border-[var(--warn)]/35 pt-2 text-[11px] text-[var(--warn)]">
                      <span className="font-semibold">
                        Atenção: {conflitosPreview.length} docente(s) nesta importação possuem afastamento no SCDP durante o semestre:
                      </span>{' '}
                      {conflitosPreview
                        .map((c) => `${c.docenteNome} (${c.vinculo.coddisc} · PCDP ${c.scdp.pcdp || 'S/N'})`)
                        .join('; ')}
                    </div>
                  )}

                  {parsedPlanPreview.novos.length > 0 && (
                    <div className="max-h-40 overflow-auto border border-[var(--line-1)] rounded-lg">
                      <table className="w-full text-left text-[11px]">
                        <thead className="bg-[var(--paper-2)] text-[var(--ink-2)]">
                          <tr>
                            <th className="px-2.5 py-1.5">Sem. / Turma</th>
                            <th className="px-2.5 py-1.5">Docente</th>
                            <th className="px-2.5 py-1.5">Disciplina</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--line-1)]">
                          {parsedPlanPreview.novos.slice(0, 15).map((item, i) => (
                            <tr key={i}>
                              <td className="font-mono-code px-2.5 py-1.5">
                                {item.semestre} · {item.turma}
                              </td>
                              <td className="px-2.5 py-1.5 font-medium">{nomeVisivel(item.docente)}</td>
                              <td className="px-2.5 py-1.5">
                                {item.coddisc} — {item.nomedisc}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPlanOpen(false)}
                  className="rounded-lg border border-[var(--line-2)] px-3.5 py-2"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={!parsedPlanPreview || parsedPlanPreview.novos.length === 0}
                  onClick={handleConfirmPlanImport}
                  className="rounded-lg bg-[var(--brand)] px-4 py-2 font-semibold text-white disabled:opacity-45"
                >
                  Importar {parsedPlanPreview?.novos.length || 0} Vínculo(s)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Cobrança de Ementas (>= 2026.1) */}
      {cobrancaOpen && (() => {
        const emailsUnicos = Array.from(
          new Set(irregularesModal.map((d) => d.email).filter(Boolean))
        );
        const emailsTexto = emailsUnicos.join('; ');
        const resumoCorpo = [
          `Assunto: Pendência de envio/padronização de Ementas — ${cobrancaScope === 'semestre' ? activeSem : 'Semestres >= 2026.1'} (SSN/UFF)`,
          '',
          'Prezados(as) Docentes,',
          '',
          'Identificamos pendências no envio de ementas ou necessidade de adequação ao modelo padrão departamental nas disciplinas abaixo listadas:',
          '',
          ...irregularesModal.map((d) => {
            const pends = [
              ...d.faltandoEnvio.map((x) => `${x.semestre} ${x.turma} ${x.coddisc} (não enviada)`),
              ...d.foraModelo.map((x) => `${x.semestre} ${x.turma} ${x.coddisc} (fora do modelo)`),
            ].join('; ');
            return `• ${d.docente}: ${pends}`;
          }),
          '',
          'Solicitamos o encaminhamento no modelo oficial do SSN/UFF para consolidação acadêmica.',
          '',
          'Atenciosamente,',
          'Secretaria do Departamento de Serviço Social de Niterói (SSN · UFF)',
        ].join('\n');

        return (
          <div className="gd-modal-backdrop no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
            <div className="gd-modal-panel max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] text-xs">
              <div className="flex items-center justify-between border-b border-[var(--line-1)] px-5 py-4">
                <div>
                  <h3 className="font-serif-title text-base font-bold text-[var(--ink-0)]">
                    Cobrança de Ementas Pendentes / Fora do Padrão (≥ 2026.1)
                  </h3>
                  <p className="text-[var(--ink-2)]">
                    Inclui docentes que deixaram ao menos uma disciplina sem envio ou fora do modelo, mesmo com outras regularizadas.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCobrancaOpen(false)}
                  aria-label="Fechar modal de cobrança de ementas"
                  className="rounded p-1 text-[var(--ink-3)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-4 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex overflow-hidden rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)]">
                    <button
                      type="button"
                      onClick={() => setCobrancaScope('semestre')}
                      className={`whitespace-nowrap shrink-0 px-3 py-1.5 font-medium ${
                        cobrancaScope === 'semestre'
                          ? 'bg-[var(--brand)] text-white'
                          : 'text-[var(--ink-2)]'
                      }`}
                    >
                      Semestre {activeSem}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCobrancaScope('todos2026')}
                      className={`whitespace-nowrap shrink-0 px-3 py-1.5 font-medium ${
                        cobrancaScope === 'todos2026'
                          ? 'bg-[var(--brand)] text-white'
                          : 'text-[var(--ink-2)]'
                      }`}
                    >
                      Todos ≥ 2026.1
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <CopyActionButton
                      text={emailsTexto}
                      label={`Copiar ${emailsUnicos.length} E-mail(s)`}
                      copiedLabel="E-mails copiados"
                      variant="primary"
                      className="font-semibold"
                      disabled={!emailsUnicos.length}
                      onCopied={() =>
                        onNotify(
                          'success',
                          'E-mails copiados',
                          `${emailsUnicos.length} endereço(s) copiado(s) para o campo CCO/Para.`
                        )
                      }
                    />
                    <CopyActionButton
                      text={resumoCorpo}
                      label="Copiar Mensagem"
                      copiedLabel="Mensagem copiada"
                      className="border-[var(--line-2)]"
                      disabled={!irregularesModal.length}
                      onCopied={() =>
                        onNotify('success', 'Texto copiado', 'Mensagem coletiva de cobrança copiada.')
                      }
                    />
                  </div>
                </div>

                {emailsUnicos.length > 0 && (
                  <div className="rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] p-2.5">
                    <div className="mb-1 text-[11px] font-semibold text-[var(--ink-2)]">
                      Destinatários prontos para copiar:
                    </div>
                    <div className="font-mono-code break-all text-[11px] text-[var(--brand-text)]">
                      {emailsTexto}
                    </div>
                  </div>
                )}

                <div className="max-h-64 divide-y divide-[var(--line-1)] overflow-y-auto border-y border-[var(--line-1)]">
                  {irregularesModal.length === 0 ? (
                    <div className="p-5 text-center font-semibold text-[var(--ok)]">
                      Todos os docentes estão em dia e dentro do modelo padrão neste recorte!
                    </div>
                  ) : (
                    irregularesModal.map((d) => {
                      const regData =
                        d.faltandoEnvio.find((x) => x.cobrancaRegistradaEm)?.cobrancaRegistradaEm ||
                        d.foraModelo.find((x) => x.cobrancaRegistradaEm)?.cobrancaRegistradaEm;
                      return (
                        <div key={d.docente} className="py-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="font-bold text-[var(--ink-0)]">{d.docente}</span>
                              <span className="ml-2 text-[11px] text-[var(--ink-3)]">
                                {d.email || 'E-mail não cadastrado na base'}
                              </span>
                            </div>
                            <span className="tabular-nums text-[11px] font-semibold text-[var(--warn)]">
                              {d.faltandoEnvio.length} não enviada(s) · {d.foraModelo.length} fora do modelo
                            </span>
                          </div>
                          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
                            {d.faltandoEnvio.map((x, idx) => (
                              <span
                                key={`f-${idx}`}
                                className="inline-flex items-center gap-1.5 font-medium text-[var(--danger)]"
                              >
                                <span className="gd-status-dot bg-[var(--danger)]" />
                                {x.semestre} {x.turma} {x.coddisc} (não enviada)
                              </span>
                            ))}
                            {d.foraModelo.map((x, idx) => (
                              <span
                                key={`m-${idx}`}
                                className="inline-flex items-center gap-1.5 font-medium text-[var(--warn)]"
                              >
                                <span className="gd-status-dot bg-[var(--warn)]" />
                                {x.semestre} {x.turma} {x.coddisc} (fora do modelo)
                              </span>
                            ))}
                          </div>
                          {regData && (
                            <div className="mt-1 text-[10px] text-[var(--ink-3)]">
                              Última cobrança registrada em {fmtDataBR(regData)}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line-1)] pt-3">
                  <button
                    type="button"
                    disabled={!irregularesModal.length}
                    onClick={() => {
                      onRegistrarCobranca(cobrancaScope === 'semestre' ? activeSem : undefined);
                    }}
                    className="rounded-lg border border-[var(--brand)] bg-[var(--brand-soft)] px-3.5 py-2 font-semibold text-[var(--brand-text)] disabled:opacity-45"
                  >
                    Registrar Cobrança Enviada (Hoje)
                  </button>
                  <button
                    type="button"
                    onClick={() => setCobrancaOpen(false)}
                    className="rounded-lg border border-[var(--line-2)] px-4 py-2"
                  >
                    Fechar
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Remover vínculo de ementa"
        description={
          deleteTarget
            ? `Confirma a remoção de ${deleteTarget.coddisc} — ${deleteTarget.nomedisc} (${nomeVisivel(deleteTarget.docente)}) do semestre ${deleteTarget.semestre}?`
            : ''
        }
        confirmLabel="Remover"
        onConfirm={() => {
          if (deleteTarget) onDeleteVinculo(deleteTarget);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
