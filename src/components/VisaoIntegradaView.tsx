import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  GitCompareArrows,
  Mail,
  Plane,
} from 'lucide-react';
import type { GestaoStore, ModuleId, ProcessoSEI } from '../types/gestao';
import {
  buildUnifiedAlerts,
  calcularMetricasPrazoDepartamento,
  construirEventosCalendario,
  diasDesde,
  diasRestantes,
  fmtDataBR,
  hojeAnoMes,
  hojeISO,
  nomeVisivel,
  reconciliarScdpSei,
  type EventoCalendario,
} from '../utils/domain';

interface VisaoIntegradaViewProps {
  subTab?: string;
  store: GestaoStore;
  onNavigate: (mod: ModuleId, subTab?: string) => void;
  onEnviarScdpParaSei: (scdpId: string) => void;
  onOpenResumoPendencias?: () => void;
  onCreateScdpFromSei?: (procSei: ProcessoSEI) => void;
}

const MESES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

function shiftAnoMes(anoMes: string, delta: number): string {
  const [yStr, mStr] = anoMes.split('-');
  const y = Number(yStr) || 2026;
  const m = Number(mStr) || 1;
  const dt = new Date(y, m - 1 + delta, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

function defaultAnoMesForStore(store: GestaoStore): string {
  const todayYM = hojeAnoMes();
  if (construirEventosCalendario(store, todayYM).length > 0) return todayYM;
  if (store.scdp.some((s) => s.termino?.startsWith('2026-11'))) return '2026-11';
  const latestPlenYear = Object.keys(store.plenarias).sort().reverse()[0];
  if (latestPlenYear) return `${latestPlenYear}-11`;
  return todayYM;
}

export const VisaoIntegradaView: React.FC<VisaoIntegradaViewProps> = ({
  subTab = 'resumo',
  store,
  onNavigate,
  onEnviarScdpParaSei,
  onOpenResumoPendencias,
  onCreateScdpFromSei,
}) => {
  const [janelaDias, setJanelaDias] = useState<15 | 30 | 45>(30);
  const [anoMes, setAnoMes] = useState<string>(() => defaultAnoMesForStore(store));
  const [filtroCalendario, setFiltroCalendario] = useState<
    'todos' | 'plenaria' | 'scdp' | 'ferias' | 'funcional'
  >('todos');
  const [selectedDayISO, setSelectedDayISO] = useState<string | null>(null);

  const alerts = useMemo(() => buildUnifiedAlerts(store), [store]);
  const reconciliacao = useMemo(() => reconciliarScdpSei(store.scdp, store.sei), [store.scdp, store.sei]);
  const metricasPrazo = useMemo(
    () => calcularMetricasPrazoDepartamento(store, janelaDias),
    [store, janelaDias]
  );

  const scdpPendentes = store.scdp.filter((p) => p.status !== 'Concluído' && p.status !== 'Cancelado');
  const seiAtivos = store.sei.filter((p) => !p.encaminhado);
  const seiCriticos = seiAtivos.filter((p) => diasDesde(p.dataEntrada) > 30);

  const semestreAtual = Array.from(new Set(store.ementas.map((e) => e.semestre))).sort().reverse()[0] || '';
  const ementasSemestre = store.ementas.filter((e) => e.semestre === semestreAtual);
  const ementasEnviadas = ementasSemestre.filter((e) => e.enviou === 'Sim').length;
  const ementasPendentes = ementasSemestre.length - ementasEnviadas;
  const pctEmentas = ementasSemestre.length ? Math.round((ementasEnviadas / ementasSemestre.length) * 100) : 0;

  const funcVencidas = store.funcional.filter((f) => f.vencimento === 'VENCIDA').length;
  const anoPlenaria = Object.keys(store.plenarias).sort().reverse()[0] || '';
  const dadosPlenaria = store.plenarias[anoPlenaria];
  const reunioesPlenaria = dadosPlenaria?.datas.length || 0;

  // Dados para gráfico de panorama operacional por módulo (em dia vs. atenção)
  const panoramaChart = useMemo(() => {
    const scdpOk = Math.max(0, store.scdp.length - scdpPendentes.length);
    const seiOk = store.sei.filter((p) => p.encaminhado).length;
    const funcOk = Math.max(0, store.funcional.length - funcVencidas);
    const items = [
      { label: 'SCDP', regular: scdpOk, pendencia: scdpPendentes.length, mod: 'scdp' as ModuleId },
      { label: 'SEI', regular: seiOk, pendencia: seiAtivos.length, mod: 'sei' as ModuleId },
      { label: 'Ementas', regular: ementasEnviadas, pendencia: ementasPendentes, mod: 'ementas' as ModuleId },
      { label: 'Funcional', regular: funcOk, pendencia: funcVencidas, mod: 'funcional' as ModuleId },
    ];
    const maxVal = Math.max(1, ...items.flatMap((i) => [i.regular, i.pendencia]));
    return { items, maxVal };
  }, [
    store.scdp.length,
    scdpPendentes.length,
    store.sei,
    seiAtivos.length,
    ementasEnviadas,
    ementasPendentes,
    store.funcional.length,
    funcVencidas,
  ]);

  // Dados do Calendário Departamental Unificado
  const eventosMes = useMemo(() => construirEventosCalendario(store, anoMes), [store, anoMes]);
  const eventosFiltrados = useMemo(() => {
    return eventosMes.filter((ev) => {
      if (filtroCalendario === 'todos') return true;
      if (filtroCalendario === 'scdp') return ev.tipo === 'scdp-inicio' || ev.tipo === 'scdp-termino';
      return ev.tipo === filtroCalendario;
    });
  }, [eventosMes, filtroCalendario]);

  const calendarGrid = useMemo(() => {
    const [yStr, mStr] = anoMes.split('-');
    const year = Number(yStr) || 2026;
    const monthIdx = (Number(mStr) || 1) - 1;
    const firstDayWeek = new Date(year, monthIdx, 1).getDay();
    const totalDays = new Date(year, monthIdx + 1, 0).getDate();

    const byDay = new Map<number, EventoCalendario[]>();
    eventosFiltrados.forEach((ev) => {
      const dayNum = Number(ev.dataISO.slice(8, 10));
      if (dayNum >= 1 && dayNum <= totalDays) {
        const arr = byDay.get(dayNum) || [];
        arr.push(ev);
        byDay.set(dayNum, arr);
      }
    });

    const cells: { day: number | null; eventos: EventoCalendario[] }[] = [];
    for (let i = 0; i < firstDayWeek; i++) cells.push({ day: null, eventos: [] });
    for (let d = 1; d <= totalDays; d++) {
      cells.push({ day: d, eventos: byDay.get(d) || [] });
    }
    while (cells.length % 7 !== 0) cells.push({ day: null, eventos: [] });
    return { year, monthName: MESES_PT[monthIdx] || mStr, cells };
  }, [anoMes, eventosFiltrados]);

  const agendaEventos = useMemo(() => {
    if (!selectedDayISO || !selectedDayISO.startsWith(anoMes)) return eventosFiltrados;
    return eventosFiltrados.filter((ev) => ev.dataISO === selectedDayISO);
  }, [eventosFiltrados, selectedDayISO, anoMes]);

  const todayISO = hojeISO();

  if (subTab === 'calendario') {
    const activeDayFilter = selectedDayISO && selectedDayISO.startsWith(anoMes) ? selectedDayISO : null;

    return (
      <div className="space-y-5">
        <div className="gd-surface-card no-print flex flex-col gap-3 rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <Calendar className="h-4 w-4 text-[var(--brand)]" aria-hidden="true" />
            <h2 className="font-serif-title text-base font-bold text-[var(--ink-0)]">
              Calendário Departamental — {calendarGrid.monthName} / {calendarGrid.year}
            </h2>
            <span className="tabular-nums text-xs text-[var(--ink-3)]">
              · {eventosFiltrados.length} compromisso(s)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex overflow-hidden rounded-full border border-[var(--line-1)] bg-[var(--paper-0)] p-0.5 text-xs">
              {(
                [
                  ['todos', 'Todos'],
                  ['plenaria', 'Plenárias'],
                  ['scdp', 'SCDP'],
                  ['ferias', 'Férias'],
                  ['funcional', 'Funcional'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFiltroCalendario(id)}
                  className={`whitespace-nowrap shrink-0 rounded-full px-3 py-1 font-medium ${
                    filtroCalendario === id
                      ? 'bg-[var(--brand)] text-white'
                      : 'text-[var(--ink-2)] hover:text-[var(--ink-0)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedDayISO(null);
                  setAnoMes((cur) => shiftAnoMes(cur, -1));
                }}
                aria-label="Mês anterior"
                className="rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] p-1.5 text-[var(--ink-1)] hover:bg-[var(--paper-2)]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedDayISO(null);
                  setAnoMes(hojeAnoMes());
                }}
                className="whitespace-nowrap shrink-0 rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-1)] hover:bg-[var(--paper-2)]"
              >
                Mês Atual
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedDayISO(null);
                  setAnoMes((cur) => shiftAnoMes(cur, 1));
                }}
                aria-label="Próximo mês"
                className="rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] p-1.5 text-[var(--ink-1)] hover:bg-[var(--paper-2)]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Calendário Numérico Sereno (sem poluição de mini botões) */}
          <section className="gd-surface-card rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-5 xl:col-span-7">
            <div className="grid grid-cols-7 border-b border-[var(--line-1)] pb-2.5 text-center text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
              {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>

            <div className="mt-3 grid grid-cols-7 gap-2">
              {calendarGrid.cells.map((cell, idx) => {
                const cellISO =
                  cell.day !== null ? `${anoMes}-${String(cell.day).padStart(2, '0')}` : null;
                const isSelected = Boolean(cellISO && activeDayFilter === cellISO);
                const isToday = Boolean(cellISO && cellISO === todayISO);

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={cell.day === null}
                    onClick={() => {
                      if (!cellISO) return;
                      setSelectedDayISO((cur) => (cur === cellISO ? null : cellISO));
                    }}
                    title={
                      cell.eventos.length
                        ? cell.eventos.map((ev) => ev.titulo).join(' · ')
                        : undefined
                    }
                    className={`flex min-h-[68px] flex-col items-center justify-between rounded-xl px-1.5 py-2 text-center ${
                      cell.day === null
                        ? 'cursor-default opacity-0'
                        : isSelected
                          ? 'bg-[var(--brand-soft)] ring-1 ring-[var(--brand)]'
                          : cell.eventos.length > 0
                            ? 'bg-[var(--paper-0)]/80 hover:bg-[var(--paper-2)]'
                            : 'hover:bg-[var(--paper-0)]'
                    }`}
                  >
                    {cell.day !== null && (
                      <>
                        <span
                          className={`tabular-nums flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold ${
                            isSelected
                              ? 'bg-[var(--brand)] text-white'
                              : isToday
                                ? 'bg-[var(--gold)] text-white'
                                : cell.eventos.length > 0
                                  ? 'text-[var(--ink-0)]'
                                  : 'text-[var(--ink-2)]'
                          }`}
                        >
                          {cell.day}
                        </span>

                        <div className="flex min-h-[10px] items-center justify-center gap-1">
                          {cell.eventos.slice(0, 4).map((ev) => (
                            <span
                              key={ev.id}
                              className="h-1.5 w-1.5 rounded-full"
                              style={{
                                backgroundColor: ev.critico
                                  ? 'var(--danger)'
                                  : ev.tipo === 'plenaria'
                                    ? 'var(--brand)'
                                    : ev.tipo === 'funcional'
                                      ? 'var(--info)'
                                      : 'var(--gold)',
                              }}
                            />
                          ))}
                          {cell.eventos.length > 4 && (
                            <span className="font-mono-code text-[9px] font-bold text-[var(--ink-3)]">
                              +
                            </span>
                          )}
                        </div>
                      </>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Legenda discreta por pontos */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line-1)] pt-3 text-[11px] text-[var(--ink-2)]">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="gd-status-dot bg-[var(--brand)]" /> Plenária
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="gd-status-dot bg-[var(--gold)]" /> SCDP / Férias
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="gd-status-dot bg-[var(--info)]" /> Funcional
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="gd-status-dot bg-[var(--danger)]" /> Prazo crítico
                </span>
              </div>
              <span className="text-[var(--ink-3)]">Clique em qualquer dia para filtrar a agenda</span>
            </div>
          </section>

          <section className="gd-surface-card rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-5 xl:col-span-5">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--line-1)] pb-3">
              <h3 className="font-serif-title text-sm font-bold text-[var(--ink-0)]">
                {activeDayFilter
                  ? `Compromissos em ${fmtDataBR(activeDayFilter)} (${agendaEventos.length})`
                  : `Agenda Cronológica (${agendaEventos.length})`}
              </h3>
              {activeDayFilter && (
                <button
                  type="button"
                  onClick={() => setSelectedDayISO(null)}
                  className="whitespace-nowrap text-[11px] font-semibold text-[var(--brand)] hover:underline"
                >
                  Ver mês todo
                </button>
              )}
            </div>
            {agendaEventos.length === 0 ? (
              <p className="py-8 text-center text-xs text-[var(--ink-3)]">
                {activeDayFilter
                  ? `Nenhum marco departamental em ${fmtDataBR(activeDayFilter)}.`
                  : `Nenhum marco departamental registrado em ${calendarGrid.monthName}/${calendarGrid.year} para o filtro atual.`}
              </p>
            ) : (
              <ul className="max-h-[430px] divide-y divide-[var(--line-1)] overflow-y-auto pr-1 text-xs">
                {agendaEventos.map((ev) => (
                  <li key={ev.id} className="py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-mono-code tabular-nums text-[11px] font-semibold text-[var(--brand)]">
                        <span
                          className="gd-status-dot"
                          style={{
                            backgroundColor: ev.critico
                              ? 'var(--danger)'
                              : ev.tipo === 'plenaria'
                                ? 'var(--brand)'
                                : ev.tipo === 'funcional'
                                  ? 'var(--info)'
                                  : 'var(--gold)',
                          }}
                        />
                        {fmtDataBR(ev.dataISO)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigate(ev.modulo)}
                        className="whitespace-nowrap text-[11px] font-semibold text-[var(--brand)] hover:underline"
                      >
                        Abrir módulo →
                      </button>
                    </div>
                    <div className="mt-1 font-medium text-[var(--ink-0)]">{ev.titulo}</div>
                    <div className="text-[11px] text-[var(--ink-2)]">{ev.subtitulo}</div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Barra de Ação Executiva */}
      <div className="gd-surface-card no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] px-5 py-3.5 text-xs">
        <div className="flex flex-wrap items-center gap-3 text-[var(--ink-2)]">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="gd-status-dot"
              style={{ background: alerts.length > 0 ? 'var(--gold)' : 'var(--ok)' }}
            />
            <strong className="tabular-nums text-[var(--ink-0)]">{alerts.length}</strong> alerta(s) ativo(s)
          </span>
          <span className="text-[var(--line-2)]">·</span>
          <span>
            <strong className="tabular-nums text-[var(--ink-0)]">{reconciliacao.integrados}</strong> processo(s) SCDP integrados ao SEI
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('visao', 'calendario')}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3.5 py-2 font-medium text-[var(--ink-1)] hover:bg-[var(--paper-2)]"
          >
            <Calendar className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
            Calendário Departamental
          </button>
          {onOpenResumoPendencias && (
            <button
              type="button"
              onClick={onOpenResumoPendencias}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--gold)] px-4 py-2 font-semibold text-[#111A0E] hover:opacity-90"
            >
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              Resumo de Pendências (E-mail)
            </button>
          )}
        </div>
      </div>

      {/* Faixa de KPIs por Módulo */}
      <section aria-label="Resumo executivo dos módulos">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-5">
          <button
            type="button"
            onClick={() => onNavigate('scdp', 'geral')}
            className="gd-interactive-card group flex flex-col justify-between rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-4 text-left hover:border-[var(--brand)]"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                Controle SCDP
              </span>
              <Plane className="h-4 w-4 text-[var(--brand)] transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="tabular-nums text-2xl font-bold text-[var(--ink-0)]">
                {scdpPendentes.length}
              </span>
              <span className="text-xs text-[var(--ink-2)]">em andamento</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('sei', 'ativos')}
            className="gd-interactive-card group flex flex-col justify-between rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-4 text-left hover:border-[var(--brand)]"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                SEI Ativos
              </span>
              <FileText className="h-4 w-4 text-[var(--brand)] transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="tabular-nums text-2xl font-bold text-[var(--ink-0)]">
                {seiAtivos.length}
              </span>
              <span className="tabular-nums text-xs font-medium text-[var(--danger)]">
                {seiCriticos.length} com 30+ dias
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('ementas', 'todos')}
            className="gd-interactive-card group flex flex-col justify-between rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-4 text-left hover:border-[var(--brand)]"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                Ementas {semestreAtual}
              </span>
              <BookOpen className="h-4 w-4 text-[var(--brand)] transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="tabular-nums text-2xl font-bold text-[var(--ink-0)]">{pctEmentas}%</span>
              <span className="tabular-nums text-xs text-[var(--ink-2)]">
                {ementasEnviadas}/{ementasSemestre.length} enviadas
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('funcional', 'geral')}
            className="gd-interactive-card group flex flex-col justify-between rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-4 text-left hover:border-[var(--brand)]"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                Funcional
              </span>
              <Award className="h-4 w-4 text-[var(--brand)] transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="tabular-nums text-2xl font-bold text-[var(--danger)]">
                {funcVencidas}
              </span>
              <span className="text-xs text-[var(--ink-2)]">progressões vencidas</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('plenarias', 'quadro')}
            className="gd-interactive-card group flex flex-col justify-between rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-4 text-left hover:border-[var(--brand)]"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                Presença em Plenárias {anoPlenaria}
              </span>
              <CalendarCheck className="h-4 w-4 text-[var(--brand)] transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="tabular-nums text-2xl font-bold text-[var(--ink-0)]">
                {reunioesPlenaria}
              </span>
              <span className="text-xs text-[var(--ink-2)]">reuniões registradas</span>
            </div>
          </button>
        </div>
      </section>

      {/* Bloco Principal: Gráfico Panorama + Indicadores SLA à Esquerda | Fila de Prioridades à Direita */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {/* Gráfico SVG Panorama Operacional (barras finas Forest + Gold com hachura diagonal sutil) */}
          <section className="gd-surface-card rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line-1)] pb-3">
              <div>
                <h2 className="font-serif-title text-base font-bold text-[var(--ink-0)]">
                  Panorama Operacional do Departamento
                </h2>
                <p className="mt-0.5 text-xs text-[var(--ink-2)]">
                  Comparativo entre demandas regularizadas e itens em acompanhamento ativo por base.
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs text-[var(--ink-2)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="gd-status-dot bg-[var(--brand)]" /> Concluídos / Em dia
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="gd-status-dot bg-[var(--gold)]" /> Pendentes / Em curso
                </span>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <svg
                viewBox="0 0 640 185"
                className="h-[185px] w-full min-w-[460px]"
                role="img"
                aria-label="Panorama de registros concluídos versus pendentes por módulo"
              >
                <defs>
                  <pattern
                    id="gd-hatch-forest"
                    width="8"
                    height="8"
                    patternTransform="rotate(38)"
                    patternUnits="userSpaceOnUse"
                  >
                    <rect width="8" height="8" fill="var(--brand)" opacity="0.22" />
                    <line x1="0" y1="0" x2="0" y2="8" stroke="var(--brand)" strokeWidth="2.5" opacity="0.55" />
                  </pattern>
                </defs>

                {[0, 0.25, 0.5, 0.75, 1].map((t, i) => {
                  const y = 148 - t * 116;
                  return (
                    <line
                      key={i}
                      x1="36"
                      y1={y}
                      x2="620"
                      y2={y}
                      stroke="var(--line-1)"
                      strokeDasharray={i === 0 ? undefined : '3 3'}
                    />
                  );
                })}

                {panoramaChart.items.map((item, idx) => {
                  const xBase = 76 + idx * 138;
                  const hReg = Math.max(4, Math.round((item.regular / panoramaChart.maxVal) * 112));
                  const hPen = Math.max(4, Math.round((item.pendencia / panoramaChart.maxVal) * 112));

                  return (
                    <g
                      key={item.label}
                      className="cursor-pointer"
                      onClick={() => onNavigate(item.mod)}
                    >
                      <rect
                        x={xBase}
                        y={148 - hReg}
                        width={26}
                        height={hReg}
                        rx={8}
                        fill="url(#gd-hatch-forest)"
                        stroke="var(--brand)"
                        strokeWidth="1.2"
                      />
                      <text
                        x={xBase + 13}
                        y={142 - hReg}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="600"
                        fill="var(--ink-1)"
                      >
                        {item.regular}
                      </text>

                      <rect
                        x={xBase + 34}
                        y={148 - hPen}
                        width={26}
                        height={hPen}
                        rx={8}
                        fill="var(--gold)"
                      />
                      <text
                        x={xBase + 47}
                        y={142 - hPen}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="600"
                        fill="var(--ink-1)"
                      >
                        {item.pendencia}
                      </text>

                      <text
                        x={xBase + 30}
                        y={170}
                        textAnchor="middle"
                        fontSize="12"
                        fontWeight="600"
                        fill="var(--ink-2)"
                      >
                        {item.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </section>

          {/* Indicadores de Prazo SEI (SLA) e Janela de Retorno SCDP (sem caixas aninhadas) */}
          <section className="gd-surface-card rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line-1)] pb-3">
              <div>
                <h2 className="font-serif-title flex items-center gap-2 text-base font-bold text-[var(--ink-0)]">
                  <Clock className="h-4 w-4 text-[var(--brand)]" />
                  Indicadores de Prazo SEI (SLA) & Janela de Retorno SCDP
                </h2>
                <p className="mt-0.5 text-xs text-[var(--ink-2)]">
                  Permanência na caixa SSN, tramitação por destino e retornos próximos.
                </p>
              </div>
              <div className="inline-flex overflow-hidden rounded-full border border-[var(--line-1)] bg-[var(--paper-0)] p-0.5 text-xs">
                {([15, 30, 45] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setJanelaDias(d)}
                    className={`whitespace-nowrap rounded-full px-3 py-1 font-medium tabular-nums ${
                      janelaDias === d
                        ? 'bg-[var(--brand)] text-white'
                        : 'text-[var(--ink-2)] hover:text-[var(--ink-0)]'
                    }`}
                  >
                    Janela {d}d
                  </button>
                ))}
              </div>
            </div>

            {/* Faixa de métricas plana com divisórias 1px */}
            <div className="mt-4 grid grid-cols-3 divide-x divide-[var(--line-1)] border-b border-[var(--line-1)] pb-4 text-center">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[var(--ink-3)]">Média Ativos SEI</div>
                <div className="mt-1 tabular-nums text-xl font-bold text-[var(--ink-0)]">
                  {metricasPrazo.mediaAtivosDias}d
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[var(--ink-3)]">Média Encam.</div>
                <div className="mt-1 tabular-nums text-xl font-bold text-[var(--brand)]">
                  {metricasPrazo.mediaEncaminhamentoDias}d
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[var(--ink-3)]">
                  Retornos ≤ {janelaDias}d
                </div>
                <div className="mt-1 tabular-nums text-xl font-bold text-[var(--warn)]">
                  {metricasPrazo.retornosScdpJanela.length}
                </div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--line-1)] text-[11px] uppercase text-[var(--ink-3)]">
                      <th className="py-1.5 pr-2">Unidade Destino</th>
                      <th className="py-1.5 pr-2 text-right">Ativos</th>
                      <th className="py-1.5 pr-2 text-right">Encam.</th>
                      <th className="py-1.5 text-right">Média Caixa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line-1)]">
                    {metricasPrazo.slaPorUnidade.map((u) => (
                      <tr key={u.unidade}>
                        <td className="py-2 pr-2 font-medium text-[var(--ink-0)]">{u.unidade}</td>
                        <td className="py-2 pr-2 text-right tabular-nums text-[var(--ink-1)]">{u.ativos}</td>
                        <td className="py-2 pr-2 text-right tabular-nums text-[var(--ink-2)]">{u.encaminhados}</td>
                        <td className="py-2 text-right tabular-nums font-semibold text-[var(--brand)]">
                          {u.mediaDiasAtivos}d
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--ink-1)]">
                    Retornos SCDP ({janelaDias} dias)
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('scdp', 'pendencias')}
                    className="font-semibold text-[var(--brand)] hover:underline"
                  >
                    Abrir SCDP →
                  </button>
                </div>
                {metricasPrazo.retornosScdpJanela.length === 0 ? (
                  <p className="py-4 text-xs text-[var(--ink-3)]">
                    Nenhum afastamento com retorno previsto nesta janela de {janelaDias} dias.
                  </p>
                ) : (
                  <ul className="divide-y divide-[var(--line-1)] text-xs">
                    {metricasPrazo.retornosScdpJanela.slice(0, 5).map((p) => {
                      const d = diasRestantes(p.termino);
                      return (
                        <li key={p.id} className="flex items-center justify-between gap-2 py-2">
                          <div className="min-w-0">
                            <div className="truncate font-medium text-[var(--ink-0)]">
                              {nomeVisivel(p.docenteNome)}
                            </div>
                            <div className="font-mono-code text-[11px] text-[var(--ink-3)]">
                              PCDP {p.pcdp || 'S/N'} · {fmtDataBR(p.termino)}
                            </div>
                          </div>
                          <span
                            className="tabular-nums shrink-0 text-[11px] font-semibold"
                            style={{ color: d !== null && d < 0 ? 'var(--danger)' : 'var(--warn)' }}
                          >
                            {d !== null && d < 0 ? `${Math.abs(d)}d vencido` : `${d}d restantes`}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </section>

          {/* Ponte SCDP <-> SEI */}
          <section className="gd-surface-card rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line-1)] pb-3">
              <div>
                <h2 className="font-serif-title flex items-center gap-2 text-base font-bold text-[var(--ink-0)]">
                  <GitCompareArrows className="h-4 w-4 text-[var(--brand)]" />
                  Integração SCDP × SEI (Afastamentos e Prorrogações)
                </h2>
                <p className="mt-0.5 text-xs text-[var(--ink-2)]">
                  Processos de diárias/afastamentos do SCDP acompanhados diretamente na tramitação do SEI.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('relatorios', 'cruzamento')}
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-1.5 text-xs font-medium text-[var(--brand-text)] hover:bg-[var(--brand-soft)]"
              >
                Ver cruzamento completo
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {reconciliacao.seiAfastamentoSemScdp.length > 0 && onCreateScdpFromSei && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line-1)] bg-[var(--warn-bg)]/60 px-3 py-2.5 text-xs text-[var(--warn)]">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    <strong className="tabular-nums">{reconciliacao.seiAfastamentoSemScdp.length}</strong> processo(s) SEI de afastamento ainda sem registro no SCDP.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onCreateScdpFromSei(reconciliacao.seiAfastamentoSemScdp[0])}
                  className="whitespace-nowrap rounded-md bg-[var(--gold)] px-3 py-1 text-[11px] font-semibold text-[#111A0E]"
                >
                  Criar 1º no SCDP
                </button>
              </div>
            )}

            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--line-1)] text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                    <th className="py-2 pr-3">Docente / PCDP</th>
                    <th className="py-2 pr-3">Término</th>
                    <th className="py-2 pr-3">Situação no SEI</th>
                    <th className="py-2 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line-1)]">
                  {reconciliacao.vinculos.slice(0, 6).map(({ scdp, sei }) => {
                    const rest = diasRestantes(scdp.termino);
                    return (
                      <tr key={scdp.id} className="hover:bg-[var(--paper-0)]">
                        <td className="py-2.5 pr-3">
                          <div className="font-medium text-[var(--ink-0)]">
                            {nomeVisivel(scdp.docenteNome)}
                          </div>
                          <div className="font-mono-code text-[11px] text-[var(--ink-3)]">
                            PCDP {scdp.pcdp || '—'} · {scdp.tipo}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 tabular-nums">
                          <div className="text-[var(--ink-1)]">{fmtDataBR(scdp.termino)}</div>
                          {rest !== null && scdp.status !== 'Concluído' && (
                            <span
                              className="text-[11px] font-medium"
                              style={{
                                color: rest < 0 ? 'var(--danger)' : rest <= 15 ? 'var(--warn)' : 'var(--ok)',
                              }}
                            >
                              {rest < 0 ? `${Math.abs(rest)}d vencido` : `${rest}d restantes`}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3">
                          {sei ? (
                            <div>
                              <div className="font-mono-code text-[11px] font-medium text-[var(--brand)]">
                                {sei.numero}
                              </div>
                              <div className="text-[11px] text-[var(--ink-2)]">
                                {sei.encaminhado
                                  ? `Encaminhado (${sei.unidadeEncaminhar || '—'})`
                                  : sei.pendencia || sei.situacao}
                              </div>
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--warn)]">
                              <span className="gd-status-dot bg-[var(--warn)]" />
                              Sem registro no SEI
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 text-right">
                          {sei ? (
                            <button
                              type="button"
                              onClick={() => onNavigate('sei', sei.encaminhado ? 'encaminhados' : 'ativos')}
                              className="whitespace-nowrap rounded-md border border-[var(--line-1)] bg-[var(--paper-0)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-1)] hover:bg-[var(--paper-2)]"
                            >
                              Abrir no SEI
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onEnviarScdpParaSei(scdp.id)}
                              className="whitespace-nowrap rounded-md bg-[var(--brand)] px-2.5 py-1 text-[11px] font-medium text-white hover:opacity-90"
                            >
                              Criar no SEI
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* Coluna Direita (Rail Vertical): Fila de Atenção Departamental (sem cartões aninhados nem cápsulas) */}
        <aside className="gd-surface-card h-fit rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-5 lg:col-span-4">
          <div className="border-b border-[var(--line-1)] pb-3">
            <h2 className="font-serif-title text-base font-bold text-[var(--ink-0)]">
              Fila de Atenção Departamental
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ink-2)]">
              Pendências prioritárias consolidadas entre todas as bases.
            </p>
          </div>

          <div className="mt-2">
            {alerts.length === 0 ? (
              <p className="py-6 text-xs text-[var(--ok)]">
                Nenhuma pendência crítica aberta no departamento neste momento.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--line-1)]">
                {alerts.map((alerta) => {
                  const targetMod: ModuleId =
                    alerta.modulo === 'cruzamento' ? 'relatorios' : alerta.modulo;
                  const targetTab = alerta.modulo === 'cruzamento' ? 'cruzamento' : undefined;
                  const sevColor =
                    alerta.severidade === 'critico'
                      ? 'var(--danger)'
                      : alerta.severidade === 'atencao'
                        ? 'var(--gold)'
                        : 'var(--info)';
                  const sevLabel =
                    alerta.severidade === 'critico'
                      ? 'Crítico'
                      : alerta.severidade === 'atencao'
                        ? 'Atenção'
                        : 'Rotina';

                  return (
                    <li key={alerta.id} className="space-y-1.5 py-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--ink-0)]">
                          {alerta.titulo}
                        </span>
                        <span
                          className="inline-flex shrink-0 items-center gap-1.5 text-[11px] font-semibold"
                          style={{ color: sevColor }}
                        >
                          <span className="gd-status-dot" style={{ backgroundColor: sevColor }} />
                          {sevLabel}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-[var(--ink-2)]">{alerta.detalhe}</p>
                      <div>
                        <button
                          type="button"
                          onClick={() => onNavigate(targetMod, targetTab)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand)] hover:underline"
                        >
                          Resolver agora
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
