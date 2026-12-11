import React, { useEffect, useMemo, useState } from 'react';
import { Printer, X } from 'lucide-react';
import type { GestaoStore } from '../types/gestao';
import {
  PLENARIA_STATUS,
  buildUnifiedAlerts,
  calcMeetingStats,
  calcPersonStats,
  coletarDocentesEmentasIrregulares,
  diasDesde,
  diasRestantes,
  fmtDataBR,
  gerarDossieDocente,
  mascararCPFExibicao,
  nomeVisivel,
  ordenarPorPcdpDesc,
  reconciliarScdpSei,
} from '../utils/domain';

export type PrintScope =
  | 'resumo'
  | 'scdp'
  | 'sei'
  | 'plenarias'
  | 'ementas'
  | 'funcional'
  | 'cruzamento'
  | 'pendencias'
  | 'dossie';

export interface PrintPreviewConfig {
  scope: PrintScope;
  docenteNome?: string;
  plenariaAno?: string;
  plenariaGrupo?: 'todos' | 'efetivos' | 'substitutos';
  plenariaIncludeStats?: boolean;
  semestre?: string;
}

interface PrintPreviewModalProps {
  open: boolean;
  store: GestaoStore;
  initialConfig: PrintPreviewConfig;
  onClose: () => void;
}

const SCOPE_LABELS: { id: PrintScope; label: string }[] = [
  { id: 'resumo', label: 'Síntese Departamental' },
  { id: 'scdp', label: 'Controle SCDP (Afastamentos & Férias)' },
  { id: 'sei', label: 'Acompanhamento SEI (Caixa SSN)' },
  { id: 'plenarias', label: 'Quadro de Presença em Plenárias' },
  { id: 'ementas', label: 'Controle de Ementas por Semestre' },
  { id: 'funcional', label: 'Progressão Funcional Docente' },
  { id: 'cruzamento', label: 'Cruzamento Integrado SCDP × SEI' },
  { id: 'pendencias', label: 'Pendências Consolidadas' },
  { id: 'dossie', label: 'Dossiê Individual por Docente' },
];

export const PrintPreviewModal: React.FC<PrintPreviewModalProps> = ({
  open,
  store,
  initialConfig,
  onClose,
}) => {
  const [scope, setScope] = useState<PrintScope>(initialConfig.scope);
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>(
    initialConfig.scope === 'plenarias' ? 'landscape' : 'portrait'
  );
  const [apenasPendencias, setApenasPendencias] = useState(false);

  const anosPlenaria = useMemo(
    () => Object.keys(store.plenarias).sort().reverse(),
    [store.plenarias]
  );
  const [plenariaAno, setPlenariaAno] = useState(
    initialConfig.plenariaAno || anosPlenaria[0] || '2026'
  );
  const [plenariaGrupo, setPlenariaGrupo] = useState<'todos' | 'efetivos' | 'substitutos'>(
    initialConfig.plenariaGrupo || 'todos'
  );
  const [plenariaIncludeStats, setPlenariaIncludeStats] = useState(
    initialConfig.plenariaIncludeStats ?? true
  );

  const semestres = useMemo(
    () => Array.from(new Set(store.ementas.map((e) => e.semestre))).sort().reverse(),
    [store.ementas]
  );
  const [semestre, setSemestre] = useState(initialConfig.semestre || semestres[0] || '2026.2');

  const docentesOrdenados = useMemo(
    () => store.docentes.slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    [store.docentes]
  );
  const [docenteNome, setDocenteNome] = useState(
    initialConfig.docenteNome || docentesOrdenados[0]?.nome || ''
  );

  useEffect(() => {
    if (!open) return;
    setScope(initialConfig.scope);
    setOrientation(initialConfig.scope === 'plenarias' ? 'landscape' : 'portrait');
    if (initialConfig.plenariaAno) setPlenariaAno(initialConfig.plenariaAno);
    if (initialConfig.plenariaGrupo) setPlenariaGrupo(initialConfig.plenariaGrupo);
    if (initialConfig.plenariaIncludeStats !== undefined) {
      setPlenariaIncludeStats(initialConfig.plenariaIncludeStats);
    }
    if (initialConfig.semestre) setSemestre(initialConfig.semestre);
    if (initialConfig.docenteNome) setDocenteNome(initialConfig.docenteNome);
  }, [open, initialConfig]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    const cleanup = () => {
      document.body.classList.remove('printing-from-preview');
      const existingStyle = document.getElementById('print-page-orientation');
      if (existingStyle) existingStyle.remove();
    };
    window.addEventListener('afterprint', cleanup);
    return () => {
      window.removeEventListener('afterprint', cleanup);
      cleanup();
    };
  }, []);

  if (!open) return null;

  function triggerPrint() {
    const existing = document.getElementById('print-page-orientation');
    if (existing) existing.remove();
    const style = document.createElement('style');
    style.id = 'print-page-orientation';
    style.textContent = `@page { size: A4 ${orientation}; margin: 12mm; }`;
    document.head.appendChild(style);

    document.body.classList.add('printing-from-preview');
    setTimeout(() => {
      window.print();
    }, 60);
  }

  const reconciliacao = reconciliarScdpSei(store.scdp, store.sei);
  const alerts = buildUnifiedAlerts(store);

  const scdpRows = ordenarPorPcdpDesc(store.scdp).filter((p) =>
    apenasPendencias ? p.status !== 'Concluído' && p.status !== 'Cancelado' : true
  );
  const seiRows = store.sei.filter((p) => (apenasPendencias ? !p.encaminhado : true));
  const effectivePlenariaAno = store.plenarias[plenariaAno]
    ? plenariaAno
    : anosPlenaria[0] || '2026';
  const effectiveSemestre = semestres.includes(semestre)
    ? semestre
    : semestres[0] || '2026.2';
  const effectiveDocenteNome = docentesOrdenados.some((d) => d.nome === docenteNome)
    ? docenteNome
    : docentesOrdenados[0]?.nome || '';

  const ementaRows = store.ementas.filter(
    (e) => e.semestre === effectiveSemestre && (apenasPendencias ? e.enviou !== 'Sim' || e.modelo !== 'Sim' : true)
  );
  const ementaIrregulares = coletarDocentesEmentasIrregulares(
    store.ementas,
    store.docentes,
    '2026.1',
    effectiveSemestre
  );
  const funcRows = store.funcional
    .slice()
    .filter((f) => (apenasPendencias ? f.vencimento === 'VENCIDA' : true))
    .sort((a, b) => nomeVisivel(a.nome).localeCompare(nomeVisivel(b.nome), 'pt-BR'));

  const dadosPlenaria = store.plenarias[effectivePlenariaAno] || store.plenarias[anosPlenaria[0]];
  const plenariaDocentes = (dadosPlenaria?.docentes || [])
    .filter((d) => {
      if (plenariaGrupo === 'efetivos') return !d.substituto;
      if (plenariaGrupo === 'substitutos') return d.substituto;
      return true;
    })
    .sort((a, b) => {
      if (a.substituto !== b.substituto) return a.substituto ? 1 : -1;
      return nomeVisivel(a.nome).localeCompare(nomeVisivel(b.nome), 'pt-BR');
    });

  const dossie = effectiveDocenteNome ? gerarDossieDocente(effectiveDocenteNome, store) : null;
  const titleLabel = SCOPE_LABELS.find((s) => s.id === scope)?.label || 'Relatório Oficial';

  return (
    <div
      className="gd-modal-backdrop print-preview-backdrop fixed inset-0 z-50 flex flex-col bg-black/65"
      role="dialog"
      aria-modal="true"
      aria-labelledby="print-preview-title"
    >
      {/* Barra de controles (oculta ao imprimir) */}
      <div className="print-preview-chrome flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line-1)] bg-[var(--paper-1)] px-4 py-3 text-xs shadow-md">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 id="print-preview-title" className="font-serif-title text-sm font-bold text-[var(--ink-0)]">
            Visualização A4 de Impressão
          </h2>

          <select
            value={scope}
            onChange={(e) => {
              const next = e.target.value as PrintScope;
              setScope(next);
              setOrientation(next === 'plenarias' ? 'landscape' : 'portrait');
            }}
            aria-label="Selecionar relatório para impressão"
            className="rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-1.5 font-semibold text-[var(--ink-0)]"
          >
            {SCOPE_LABELS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          <div className="inline-flex overflow-hidden rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)]">
            <button
              type="button"
              onClick={() => setOrientation('portrait')}
              className={`px-2.5 py-1.5 font-medium ${
                orientation === 'portrait'
                  ? 'bg-[var(--brand)] text-white'
                  : 'text-[var(--ink-2)] hover:bg-[var(--paper-2)]'
              }`}
            >
              Retrato
            </button>
            <button
              type="button"
              onClick={() => setOrientation('landscape')}
              className={`px-2.5 py-1.5 font-medium ${
                orientation === 'landscape'
                  ? 'bg-[var(--brand)] text-white'
                  : 'text-[var(--ink-2)] hover:bg-[var(--paper-2)]'
              }`}
            >
              Paisagem
            </button>
          </div>

          {(scope === 'scdp' || scope === 'sei' || scope === 'ementas' || scope === 'funcional') && (
            <label className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-1)]">
              <input
                type="checkbox"
                checked={apenasPendencias}
                onChange={(e) => setApenasPendencias(e.target.checked)}
                className="h-3.5 w-3.5 accent-[var(--brand)]"
              />
              Somente pendências / em aberto
            </label>
          )}

          {scope === 'ementas' && (
            <select
              value={effectiveSemestre}
              onChange={(e) => setSemestre(e.target.value)}
              aria-label="Semestre das ementas"
              className="rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-2.5 py-1.5 font-semibold"
            >
              {semestres.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          )}

          {scope === 'plenarias' && (
            <>
              <select
                value={effectivePlenariaAno}
                onChange={(e) => setPlenariaAno(e.target.value)}
                aria-label="Ano da plenária"
                className="rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-2.5 py-1.5 font-semibold"
              >
                {anosPlenaria.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
              <select
                value={plenariaGrupo}
                onChange={(e) => setPlenariaGrupo(e.target.value as 'todos' | 'efetivos' | 'substitutos')}
                aria-label="Grupo da plenária"
                className="rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-2.5 py-1.5"
              >
                <option value="todos">Efetivos e Substitutos</option>
                <option value="efetivos">Apenas Efetivos</option>
                <option value="substitutos">Apenas Substitutos</option>
              </select>
              <label className="inline-flex items-center gap-1.5 font-medium">
                <input
                  type="checkbox"
                  checked={plenariaIncludeStats}
                  onChange={(e) => setPlenariaIncludeStats(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[var(--brand)]"
                />
                Totais (P/F/J/%)
              </label>
            </>
          )}

          {scope === 'dossie' && (
            <select
              value={effectiveDocenteNome}
              onChange={(e) => setDocenteNome(e.target.value)}
              aria-label="Docente do dossiê"
              className="max-w-[260px] rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-2.5 py-1.5 font-semibold"
            >
              {docentesOrdenados.map((d) => (
                <option key={d.id} value={d.nome}>
                  {d.nome}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={triggerPrint}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--brand)] px-4 py-1.5 font-semibold text-white hover:opacity-90"
          >
            <Printer className="h-3.5 w-3.5" />
            Imprimir / Salvar PDF
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar prévia de impressão"
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--line-2)] bg-[var(--paper-0)] px-3 py-1.5 font-medium text-[var(--ink-1)] hover:bg-[var(--paper-2)]"
          >
            <X className="h-3.5 w-3.5" />
            Fechar
          </button>
        </div>
      </div>

      {/* Área da Folha A4 Simulada */}
      <div className="flex-1 overflow-auto p-4 sm:p-6">
        <div
          className={`print-preview-sheet mx-auto rounded-lg border border-[#DCE4D7] bg-white p-6 text-[#0C1A10] shadow-2xl sm:p-8 ${
            orientation === 'landscape' ? 'max-w-[1120px]' : 'max-w-[820px]'
          }`}
        >
          {/* Cabeçalho Institucional Sempre Visível na Prévia e na Impressão */}
          <div className="mb-5 flex items-end justify-between border-b-[3px] border-[#0F2E12] pb-3">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#245A1F]">
                UNIVERSIDADE FEDERAL FLUMINENSE · SSN
              </div>
              <h3 className="font-serif-title text-lg font-bold text-[#0C1A10]">{titleLabel}</h3>
            </div>
            <div className="text-right text-[11px] text-[#46584A]">
              <div>Departamento de Serviço Social de Niterói</div>
              <div className="tabular-nums">
                Emitido em {new Date().toLocaleDateString('pt-BR')} ·{' '}
                {orientation === 'landscape' ? 'A4 Paisagem' : 'A4 Retrato'}
              </div>
            </div>
          </div>

          {/* 1. RESUMO DEPARTAMENTAL */}
          {scope === 'resumo' && (
            <table className="w-full border-collapse text-left text-[11px]">
              <thead>
                <tr className="bg-[#0F2E12] text-white">
                  <th className="border border-[#0F2E12] px-3 py-2">Módulo Integrado</th>
                  <th className="border border-[#0F2E12] px-3 py-2 text-right">Registros</th>
                  <th className="border border-[#0F2E12] px-3 py-2 text-right">Em Aberto / Críticos</th>
                  <th className="border border-[#0F2E12] px-3 py-2">Observação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE4D7] tabular-nums">
                <tr>
                  <td className="px-3 py-2 font-semibold">Controle SCDP</td>
                  <td className="px-3 py-2 text-right">{store.scdp.length}</td>
                  <td className="px-3 py-2 text-right">
                    {store.scdp.filter((p) => p.status !== 'Concluído' && p.status !== 'Cancelado').length}
                  </td>
                  <td className="px-3 py-2">{reconciliacao.integrados} rastreados no SEI</td>
                </tr>
                <tr className="bg-[#F7FAF5]">
                  <td className="px-3 py-2 font-semibold">Acompanhamento SEI</td>
                  <td className="px-3 py-2 text-right">{store.sei.length}</td>
                  <td className="px-3 py-2 text-right">
                    {store.sei.filter((p) => !p.encaminhado).length}
                  </td>
                  <td className="px-3 py-2">Ativos na caixa da unidade SSN</td>
                </tr>
                <tr>
                  <td className="px-3 py-2 font-semibold">Controle de Ementas ({effectiveSemestre})</td>
                  <td className="px-3 py-2 text-right">
                    {store.ementas.filter((e) => e.semestre === effectiveSemestre).length}
                  </td>
                  <td className="px-3 py-2 text-right">{ementaIrregulares.length} docentes irregulares</td>
                  <td className="px-3 py-2">Inclui envios pendentes ou fora do modelo</td>
                </tr>
                <tr className="bg-[#F7FAF5]">
                  <td className="px-3 py-2 font-semibold">Acompanhamento Funcional</td>
                  <td className="px-3 py-2 text-right">{store.funcional.length}</td>
                  <td className="px-3 py-2 text-right">
                    {store.funcional.filter((f) => f.vencimento === 'VENCIDA').length} vencidas
                  </td>
                  <td className="px-3 py-2">Progressões prioritárias do quadro efetivo</td>
                </tr>
              </tbody>
              <tfoot>
                <tr className="total-row">
                  <td className="px-3 py-2">BASE UNIFICADA SSN/UFF</td>
                  <td className="px-3 py-2 text-right">{store.docentes.length} docentes</td>
                  <td className="px-3 py-2 text-right">{alerts.length} alertas</td>
                  <td className="px-3 py-2">Dados integrados em tempo real</td>
                </tr>
              </tfoot>
            </table>
          )}

          {/* 2. SCDP */}
          {scope === 'scdp' && (
            <table className="w-full border-collapse text-left text-[10.5px]">
              <thead>
                <tr className="bg-[#0F2E12] text-white">
                  <th className="border border-[#0F2E12] px-2.5 py-2">PCDP</th>
                  <th className="border border-[#0F2E12] px-2.5 py-2">Docente (CPF central)</th>
                  <th className="border border-[#0F2E12] px-2.5 py-2">Tipo / Período</th>
                  <th className="border border-[#0F2E12] px-2.5 py-2">Local / Nº SEI</th>
                  <th className="border border-[#0F2E12] px-2.5 py-2">Status / Pendência</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE4D7]">
                {scdpRows.map((p, idx) => (
                  <tr key={p.id} className={idx % 2 === 1 ? 'bg-[#F7FAF5]' : ''}>
                    <td className="font-mono-code px-2.5 py-1.5 font-semibold">{p.pcdp || 'S/N'}</td>
                    <td className="px-2.5 py-1.5">
                      <div className="font-semibold">{nomeVisivel(p.docenteNome)}</div>
                      <div className="font-mono-code text-[9.5px] text-[#46584A]">
                        {mascararCPFExibicao(p.cpf || p.siape)}
                      </div>
                    </td>
                    <td className="px-2.5 py-1.5 tabular-nums">
                      <div className="capitalize">{p.tipo}</div>
                      <div className="text-[10px] text-[#46584A]">
                        {fmtDataBR(p.inicio)} – {fmtDataBR(p.termino)}
                      </div>
                    </td>
                    <td className="px-2.5 py-1.5">
                      <div>{p.local || '—'}</div>
                      <div className="font-mono-code text-[9.5px] text-[#245A1F]">{p.numero || 'Sem SEI'}</div>
                    </td>
                    <td className="px-2.5 py-1.5">
                      <div className="font-semibold">{p.status}</div>
                      {(p.docForaPadrao || p.pendencia) && (
                        <div className="text-[10px] text-[#8A6508]">
                          {p.docForaPadrao ? 'Doc. fora do padrão · ' : ''}
                          {p.pendencia}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="total-row">
                  <td colSpan={3} className="px-2.5 py-2">
                    TOTAL LISTADO: {scdpRows.length} processo(s) SCDP
                  </td>
                  <td colSpan={2} className="px-2.5 py-2 text-right">
                    Com doc. fora do padrão: {scdpRows.filter((p) => p.docForaPadrao).length}
                  </td>
                </tr>
              </tfoot>
            </table>
          )}

          {/* 3. SEI */}
          {scope === 'sei' && (
            <table className="w-full border-collapse text-left text-[10.5px]">
              <thead>
                <tr className="bg-[#0F2E12] text-white">
                  <th className="border border-[#0F2E12] px-2.5 py-2">Nº SEI</th>
                  <th className="border border-[#0F2E12] px-2.5 py-2">Interessado / Assunto</th>
                  <th className="border border-[#0F2E12] px-2.5 py-2 text-center">C·I·S</th>
                  <th className="border border-[#0F2E12] px-2.5 py-2">Pendência / Destino</th>
                  <th className="border border-[#0F2E12] px-2.5 py-2 text-right">Entrada</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE4D7]">
                {seiRows.map((p, idx) => (
                  <tr key={p.id} className={idx % 2 === 1 ? 'bg-[#F7FAF5]' : ''}>
                    <td className="font-mono-code px-2.5 py-1.5 font-semibold">{p.numero}</td>
                    <td className="px-2.5 py-1.5">
                      <div className="font-semibold">{nomeVisivel(p.interessado) || '—'}</div>
                      <div className="text-[10px] text-[#46584A]">{p.assunto}</div>
                    </td>
                    <td className="font-mono-code px-2.5 py-1.5 text-center">
                      {p.cienciaChefia ? 'C' : '·'} {p.cienciaInteressado ? 'I' : '·'} {p.vistoSSN ? 'S' : '·'}
                    </td>
                    <td className="px-2.5 py-1.5">
                      {p.encaminhado
                        ? `Encaminhado → ${p.unidadeEncaminhar}`
                        : `${p.pendencia || 'Pronto'} (${p.unidadeEncaminhar || '—'})`}
                    </td>
                    <td className="px-2.5 py-1.5 text-right tabular-nums">
                      {fmtDataBR(p.dataEntrada)} ({diasDesde(p.dataEntrada)}d)
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="total-row">
                  <td colSpan={3} className="px-2.5 py-2">
                    PROCESSOS LISTADOS: {seiRows.length}
                  </td>
                  <td colSpan={2} className="px-2.5 py-2 text-right">
                    Ativos: {seiRows.filter((p) => !p.encaminhado).length} · Encaminhados:{' '}
                    {seiRows.filter((p) => p.encaminhado).length}
                  </td>
                </tr>
              </tfoot>
            </table>
          )}

          {/* 4. PLENÁRIAS */}
          {scope === 'plenarias' && dadosPlenaria && (
            <table className="w-full border-collapse text-left text-[9.5px]">
              <thead>
                <tr className="bg-[#0F2E12] text-white">
                  <th className="border border-[#0F2E12] px-2 py-1.5">Docente</th>
                  {dadosPlenaria.datas.map((dt) => (
                    <th key={dt} className="border border-[#0F2E12] px-1.5 py-1.5 text-center">
                      {dt}
                    </th>
                  ))}
                  {plenariaIncludeStats && (
                    <>
                      <th className="border border-[#0F2E12] px-1.5 py-1.5 text-center">P</th>
                      <th className="border border-[#0F2E12] px-1.5 py-1.5 text-center">F</th>
                      <th className="border border-[#0F2E12] px-1.5 py-1.5 text-center">J</th>
                      <th className="border border-[#0F2E12] px-1.5 py-1.5 text-center">Freq</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE4D7]">
                {plenariaDocentes.map((p, idx) => {
                  const st = calcPersonStats(p, dadosPlenaria.datas);
                  return (
                    <tr key={p.nome} className={idx % 2 === 1 ? 'bg-[#F7FAF5]' : ''}>
                      <td className="px-2 py-1 font-medium">
                        {nomeVisivel(p.nome)}
                        {p.inativoEm && (
                          <span className="ml-1.5 text-[8.5px] text-[#8A6508]">
                            (Inativo em: {p.inativoEm})
                          </span>
                        )}
                      </td>
                      {dadosPlenaria.datas.map((dt) => {
                        const code = p.presencas[dt] || '';
                        const meta = PLENARIA_STATUS.find((s) => s.code === code);
                        return (
                          <td key={dt} className="px-1 py-1 text-center">
                            {meta ? meta.short : '—'}
                          </td>
                        );
                      })}
                      {plenariaIncludeStats && (
                        <>
                          <td className="px-1.5 py-1 text-center tabular-nums">{st.presencas}</td>
                          <td className="px-1.5 py-1 text-center tabular-nums">{st.faltas}</td>
                          <td className="px-1.5 py-1 text-center tabular-nums">{st.justificadas}</td>
                          <td className="px-1.5 py-1 text-center tabular-nums font-bold">
                            {st.freq === null ? '—' : `${st.freq}%`}
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="total-row">
                  <td className="px-2 py-1.5">TOTAIS ({plenariaDocentes.length})</td>
                  {dadosPlenaria.datas.map((dt) => {
                    const m = calcMeetingStats(dt, plenariaDocentes);
                    return (
                      <td key={dt} className="px-1 py-1.5 text-center tabular-nums">
                        {m.presentes}P/{m.ausentes}F/{m.justificadas}J
                      </td>
                    );
                  })}
                  {plenariaIncludeStats && (
                    <td colSpan={4} className="px-2 py-1.5 text-center">
                      Plenárias {dadosPlenaria.ano}
                    </td>
                  )}
                </tr>
              </tfoot>
            </table>
          )}

          {/* 5. EMENTAS */}
          {scope === 'ementas' && (
            <table className="w-full border-collapse text-left text-[10.5px]">
              <thead>
                <tr className="bg-[#0F2E12] text-white">
                  <th className="border border-[#0F2E12] px-2.5 py-2">Turma</th>
                  <th className="border border-[#0F2E12] px-2.5 py-2">Docente</th>
                  <th className="border border-[#0F2E12] px-2.5 py-2">Disciplina</th>
                  <th className="border border-[#0F2E12] px-2.5 py-2 text-center">Enviou</th>
                  <th className="border border-[#0F2E12] px-2.5 py-2 text-center">Modelo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE4D7]">
                {ementaRows.map((e, idx) => (
                  <tr key={`${e.coddisc}-${e.turma}-${e.docente}-${idx}`} className={idx % 2 === 1 ? 'bg-[#F7FAF5]' : ''}>
                    <td className="font-mono-code px-2.5 py-1.5 font-semibold">{e.turma}</td>
                    <td className="px-2.5 py-1.5 font-medium">{nomeVisivel(e.docente)}</td>
                    <td className="px-2.5 py-1.5">
                      <span className="font-mono-code text-[#245A1F]">{e.coddisc}</span> — {e.nomedisc}
                    </td>
                    <td className="px-2.5 py-1.5 text-center font-semibold">{e.enviou || 'Não'}</td>
                    <td className="px-2.5 py-1.5 text-center">{e.modelo || 'Não'}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="total-row">
                  <td colSpan={3} className="px-2.5 py-2">
                    SEMESTRE {effectiveSemestre}: {ementaRows.length} vínculo(s) listado(s)
                  </td>
                  <td colSpan={2} className="px-2.5 py-2 text-right">
                    Enviadas no modelo:{' '}
                    {ementaRows.filter((e) => e.enviou === 'Sim' && e.modelo === 'Sim').length}
                  </td>
                </tr>
              </tfoot>
            </table>
          )}

          {/* 6. FUNCIONAL */}
          {scope === 'funcional' && (
            <table className="w-full border-collapse text-left text-[10.5px]">
              <thead>
                <tr className="bg-[#0F2E12] text-white">
                  <th className="border border-[#0F2E12] px-2.5 py-2">Docente</th>
                  <th className="border border-[#0F2E12] px-2.5 py-2">Nível Atual</th>
                  <th className="border border-[#0F2E12] px-2.5 py-2">Próximo Nível</th>
                  <th className="border border-[#0F2E12] px-2.5 py-2 text-center">Última</th>
                  <th className="border border-[#0F2E12] px-2.5 py-2 text-center">Próxima</th>
                  <th className="border border-[#0F2E12] px-2.5 py-2">Situação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE4D7]">
                {funcRows.map((f, idx) => (
                  <tr key={f.nome} className={idx % 2 === 1 ? 'bg-[#F7FAF5]' : ''}>
                    <td className="px-2.5 py-1.5 font-semibold">{nomeVisivel(f.nome)}</td>
                    <td className="px-2.5 py-1.5">{f.nivelAtual}</td>
                    <td className="px-2.5 py-1.5">{f.proximoNivel}</td>
                    <td className="font-mono-code px-2.5 py-1.5 text-center">{f.ultimaProgr || '—'}</td>
                    <td className="font-mono-code px-2.5 py-1.5 text-center">{f.proximaProgr || '—'}</td>
                    <td className="px-2.5 py-1.5 font-semibold">{f.vencimento}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="total-row">
                  <td colSpan={4} className="px-2.5 py-2">
                    TOTAL QUADRO FUNCIONAL: {funcRows.length} docente(s)
                  </td>
                  <td colSpan={2} className="px-2.5 py-2 text-right">
                    Vencidas: {funcRows.filter((f) => f.vencimento === 'VENCIDA').length}
                  </td>
                </tr>
              </tfoot>
            </table>
          )}

          {/* 7. CRUZAMENTO SCDP x SEI */}
          {scope === 'cruzamento' && (
            <table className="w-full border-collapse text-left text-[10.5px]">
              <thead>
                <tr className="bg-[#0F2E12] text-white">
                  <th className="border border-[#0F2E12] px-2.5 py-2">Docente / SCDP</th>
                  <th className="border border-[#0F2E12] px-2.5 py-2">PCDP / Término</th>
                  <th className="border border-[#0F2E12] px-2.5 py-2">Processo SEI</th>
                  <th className="border border-[#0F2E12] px-2.5 py-2">Correlação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE4D7]">
                {reconciliacao.vinculos.map(({ scdp, sei, correspondencia }, idx) => {
                  const rest = diasRestantes(scdp.termino);
                  return (
                    <tr key={scdp.id} className={idx % 2 === 1 ? 'bg-[#F7FAF5]' : ''}>
                      <td className="px-2.5 py-1.5">
                        <div className="font-semibold">{nomeVisivel(scdp.docenteNome)}</div>
                        <div className="text-[10px] text-[#46584A]">{scdp.tipo}</div>
                      </td>
                      <td className="px-2.5 py-1.5 tabular-nums">
                        <div className="font-mono-code">{scdp.pcdp || 'S/N'}</div>
                        <div className="text-[10px]">
                          {fmtDataBR(scdp.termino)} {rest !== null ? `(${rest}d)` : ''}
                        </div>
                      </td>
                      <td className="px-2.5 py-1.5">
                        {sei ? (
                          <>
                            <div className="font-mono-code font-semibold">{sei.numero}</div>
                            <div className="text-[10px]">{sei.assunto}</div>
                          </>
                        ) : (
                          'Sem vínculo SEI'
                        )}
                      </td>
                      <td className="px-2.5 py-1.5">
                        {sei
                          ? correspondencia === 'numero-sei'
                            ? 'Nº SEI exato'
                            : 'Docente + Assunto'
                          : scdp.status}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="total-row">
                  <td colSpan={2} className="px-2.5 py-2">
                    TOTAL SCDP: {reconciliacao.vinculos.length}
                  </td>
                  <td colSpan={2} className="px-2.5 py-2 text-right">
                    Rastreados no SEI: {reconciliacao.integrados}
                  </td>
                </tr>
              </tfoot>
            </table>
          )}

          {/* 8. PENDÊNCIAS CONSOLIDADAS */}
          {scope === 'pendencias' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {alerts.map((a) => (
                  <div key={a.id} className="rounded border border-[#DCE4D7] bg-[#F7FAF5] p-2.5 text-[11px]">
                    <div className="font-bold text-[#0C1A10]">{a.titulo}</div>
                    <div className="mt-0.5 text-[#46584A]">{a.detalhe}</div>
                  </div>
                ))}
              </div>
              <table className="w-full border-collapse text-left text-[10.5px]">
                <thead>
                  <tr className="bg-[#0F2E12] text-white">
                    <th className="border border-[#0F2E12] px-2.5 py-2">Nº SEI</th>
                    <th className="border border-[#0F2E12] px-2.5 py-2">Interessado</th>
                    <th className="border border-[#0F2E12] px-2.5 py-2">Pendência</th>
                    <th className="border border-[#0F2E12] px-2.5 py-2 text-right">Dias</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE4D7]">
                  {store.sei
                    .filter((p) => !p.encaminhado)
                    .map((p, idx) => (
                      <tr key={p.id} className={idx % 2 === 1 ? 'bg-[#F7FAF5]' : ''}>
                        <td className="font-mono-code px-2.5 py-1.5">{p.numero}</td>
                        <td className="px-2.5 py-1.5 font-medium">{nomeVisivel(p.interessado)}</td>
                        <td className="px-2.5 py-1.5">{p.pendencia || 'Pronto para encaminhar'}</td>
                        <td className="px-2.5 py-1.5 text-right tabular-nums">{diasDesde(p.dataEntrada)}d</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}

          {/* 9. DOSSIÊ INDIVIDUAL */}
          {scope === 'dossie' && dossie && (
            <div className="space-y-4 text-[11px]">
              <div className="rounded border border-[#DCE4D7] bg-[#F7FAF5] p-3">
                <div className="text-sm font-bold text-[#0C1A10]">{dossie.nome}</div>
                {dossie.funcional && (
                  <div className="mt-1 text-[#46584A]">
                    Nível atual: <strong>{dossie.funcional.nivelAtual}</strong> · Próx. progressão:{' '}
                    {dossie.funcional.proximaProgr || 'Teto'} ({dossie.funcional.vencimento})
                  </div>
                )}
                {dossie.plenaria && (
                  <div className="mt-1 text-[#46584A]">
                    Plenária {dossie.plenaria.ano}: {dossie.plenaria.presencas} presenças ·{' '}
                    {dossie.plenaria.faltas} faltas · {dossie.plenaria.justificadas} justificadas (
                    {dossie.plenaria.freq ?? '—'}%)
                  </div>
                )}
              </div>

              <div>
                <h4 className="mb-1.5 font-bold uppercase text-[10px] tracking-wider text-[#245A1F]">
                  Processos SCDP ({dossie.scdp.length})
                </h4>
                {dossie.scdp.length === 0 ? (
                  <p className="text-[#46584A]">Nenhum afastamento ou férias registrados.</p>
                ) : (
                  <ul className="divide-y divide-[#DCE4D7] border border-[#DCE4D7]">
                    {dossie.scdp.map((p) => (
                      <li key={p.id} className="px-3 py-1.5">
                        <strong>PCDP {p.pcdp || 'S/N'}</strong> ({p.tipo}) — {fmtDataBR(p.inicio)} a{' '}
                        {fmtDataBR(p.termino)} · {p.status}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h4 className="mb-1.5 font-bold uppercase text-[10px] tracking-wider text-[#245A1F]">
                  Processos SEI ({dossie.sei.length})
                </h4>
                {dossie.sei.length === 0 ? (
                  <p className="text-[#46584A]">Nenhum processo SEI vinculado.</p>
                ) : (
                  <ul className="divide-y divide-[#DCE4D7] border border-[#DCE4D7]">
                    {dossie.sei.map((p) => (
                      <li key={p.id} className="px-3 py-1.5">
                        <strong className="font-mono-code">{p.numero}</strong> — {p.assunto} (
                        {p.encaminhado ? `Encaminhado → ${p.unidadeEncaminhar}` : p.pendencia || 'Ativo'})
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h4 className="mb-1.5 font-bold uppercase text-[10px] tracking-wider text-[#245A1F]">
                  Ementas Vinculadas ({dossie.ementas.length})
                </h4>
                {dossie.ementas.length === 0 ? (
                  <p className="text-[#46584A]">Nenhum vínculo de disciplina registrado.</p>
                ) : (
                  <ul className="divide-y divide-[#DCE4D7] border border-[#DCE4D7]">
                    {dossie.ementas.map((e, i) => (
                      <li key={i} className="px-3 py-1.5">
                        <strong>{e.semestre}</strong> · Turma {e.turma} · {e.coddisc} — {e.nomedisc} (Enviou:{' '}
                        {e.enviou || 'Não'} / Modelo: {e.modelo || 'Não'})
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
