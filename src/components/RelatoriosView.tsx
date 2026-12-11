import React, { useMemo, useState } from 'react';
import {
  Download,
  ExternalLink,
  GitCompareArrows,
  Mail,
  Plane,
  Printer,
  Send,
  UserCheck,
} from 'lucide-react';
import type { DocenteBase, GestaoStore, ModuleId, ProcessoSEI } from '../types/gestao';
import {
  buildUnifiedAlerts,
  diasDesde,
  diasRestantes,
  fmtDataBR,
  gerarDossieDocente,
  nomeVisivel,
  reconciliarScdpSei,
} from '../utils/domain';
import { exportarScdpSeiXlsx } from '../utils/exportUtils';
import type { PrintPreviewConfig } from './PrintPreviewModal';

interface RelatoriosViewProps {
  subTab: string;
  store: GestaoStore;
  onNavigate: (mod: ModuleId, subTab?: string) => void;
  onEnviarScdpParaSei: (scdpId: string) => void;
  onCreateScdpFromSei?: (procSei: ProcessoSEI) => void;
  onOpenResumoPendencias?: () => void;
  onOpenPrintPreview: (cfg: PrintPreviewConfig) => void;
}

export const RelatoriosView: React.FC<RelatoriosViewProps> = ({
  subTab,
  store,
  onNavigate,
  onEnviarScdpParaSei,
  onCreateScdpFromSei,
  onOpenResumoPendencias,
  onOpenPrintPreview,
}) => {
  const docentesOrdenados = useMemo(
    () =>
      store.docentes
        .slice()
        .sort((a: DocenteBase, b: DocenteBase) => a.nome.localeCompare(b.nome, 'pt-BR')),
    [store.docentes]
  );

  const [docenteSel, setDocenteSel] = useState<string>(
    docentesOrdenados.find((d) => d.nome.includes('RODRIGO SILVA LIMA'))?.nome ||
      docentesOrdenados[0]?.nome ||
      ''
  );

  const effectiveDocenteSel = useMemo(
    () =>
      docentesOrdenados.some((d) => d.nome === docenteSel)
        ? docenteSel
        : docentesOrdenados[0]?.nome || '',
    [docentesOrdenados, docenteSel]
  );

  const dossie = useMemo(
    () => (effectiveDocenteSel ? gerarDossieDocente(effectiveDocenteSel, store) : null),
    [effectiveDocenteSel, store]
  );

  const reconciliacao = useMemo(
    () => reconciliarScdpSei(store.scdp, store.sei),
    [store.scdp, store.sei]
  );

  const alerts = useMemo(() => buildUnifiedAlerts(store), [store]);

  const seiAtivos = store.sei.filter((p) => !p.encaminhado);
  const scdpAtivos = store.scdp.filter((p) => p.status !== 'Concluído' && p.status !== 'Cancelado');
  const funcVencidas = store.funcional.filter((f) => f.vencimento === 'VENCIDA');
  const ementasPendentes = store.ementas.filter((e) => e.enviou !== 'Sim');

  return (
    <div className="space-y-5">
      {/* Cabeçalho exclusivo de Impressão Oficial A4 */}
      <div className="print-only print-header">
        <div>
          <div className="print-header-kicker">UNIVERSIDADE FEDERAL FLUMINENSE · SSN</div>
          <div className="print-header-title">Relatório Integrado — Gestão Docente</div>
        </div>
        <div className="text-right text-[10px]">
          <div>Departamento de Serviço Social de Niterói</div>
          <div>Emitido em {new Date().toLocaleDateString('pt-BR')}</div>
        </div>
      </div>

      {/* SUB-ABA: Dossiê por Docente */}
      {subTab === 'dossie' && (
        <div className="space-y-4">
          <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-4">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <label htmlFor="dossie-docente-sel" className="text-xs font-semibold text-[var(--ink-1)]">
                Selecionar Docente:
              </label>
              <select
                id="dossie-docente-sel"
                value={effectiveDocenteSel}
                onChange={(e) => setDocenteSel(e.target.value)}
                className="min-w-[260px] rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 text-xs font-semibold text-[var(--ink-0)]"
              >
                {docentesOrdenados.map((d) => (
                  <option key={d.id} value={d.nome}>
                    {d.nome} ({d.vinculo})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => onOpenPrintPreview({ scope: 'dossie', docenteNome: effectiveDocenteSel })}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--brand)] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90"
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimir Dossiê A4
            </button>
          </div>

          {dossie && (
            <div className="space-y-4">
              <section className="print-card rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--line-1)] pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <UserCheck className="h-4 w-4 text-[var(--brand)]" />
                      <h2 className="font-serif-title text-lg font-bold text-[var(--ink-0)]">
                        {dossie.nome}
                      </h2>
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--ink-2)]">
                      Dossiê consolidado entre Carreira Funcional, Plenárias, SCDP, SEI e Ementas.
                    </p>
                  </div>
                  {dossie.funcional && (
                    <div className="text-right text-xs">
                      <div className="font-semibold text-[var(--ink-0)]">{dossie.funcional.nivelAtual}</div>
                      <div className="text-[var(--ink-3)]">
                        Próx. progressão: {dossie.funcional.proximaProgr || 'Teto / N.I.'} ({dossie.funcional.vencimento})
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-4 grid grid-cols-2 divide-y divide-[var(--line-1)] border-t border-[var(--line-1)] pt-4 text-xs sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                  <div className="pb-2 sm:pb-0 sm:pr-4">
                    <div className="text-[11px] text-[var(--ink-3)]">Processos SCDP</div>
                    <div className="mt-0.5 tabular-nums text-lg font-bold text-[var(--ink-0)]">
                      {dossie.scdp.length}
                    </div>
                  </div>
                  <div className="pb-2 pl-3 sm:px-4 sm:pb-0">
                    <div className="text-[11px] text-[var(--ink-3)]">Processos SEI</div>
                    <div className="mt-0.5 tabular-nums text-lg font-bold text-[var(--ink-0)]">
                      {dossie.sei.length}
                    </div>
                  </div>
                  <div className="pt-2 sm:px-4 sm:pt-0">
                    <div className="text-[11px] text-[var(--ink-3)]">Ementas Vinculadas</div>
                    <div className="mt-0.5 tabular-nums text-lg font-bold text-[var(--ink-0)]">
                      {dossie.ementas.length}
                    </div>
                  </div>
                  <div className="pt-2 pl-3 sm:pl-4 sm:pt-0">
                    <div className="text-[11px] text-[var(--ink-3)]">
                      Plenária {dossie.plenaria?.ano || '—'}
                    </div>
                    <div className="mt-0.5 tabular-nums text-lg font-bold text-[var(--brand)]">
                      {dossie.plenaria?.freq !== null && dossie.plenaria?.freq !== undefined
                        ? `${dossie.plenaria.freq}%`
                        : '—'}
                    </div>
                  </div>
                </div>
              </section>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <section className="print-card rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-4 text-xs">
                  <h3 className="font-serif-title border-b border-[var(--line-1)] pb-2 text-sm font-bold text-[var(--ink-0)]">
                    Afastamentos & Férias (SCDP)
                  </h3>
                  {dossie.scdp.length === 0 ? (
                    <p className="py-4 text-[var(--ink-3)]">Nenhum registro no SCDP para este docente.</p>
                  ) : (
                    <ul className="mt-2 divide-y divide-[var(--line-1)]">
                      {dossie.scdp.map((p) => (
                        <li key={p.id} className="py-2">
                          <div className="flex justify-between font-semibold">
                            <span className="font-mono-code text-[var(--brand)]">
                              PCDP {p.pcdp || '—'} ({p.tipo})
                            </span>
                            <span>{p.status}</span>
                          </div>
                          <div className="mt-0.5 text-[var(--ink-2)]">
                            {fmtDataBR(p.inicio)} → {fmtDataBR(p.termino)} · {p.local || '—'}
                          </div>
                          {p.pendencia && <div className="text-[var(--warn)]">{p.pendencia}</div>}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className="print-card rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-4 text-xs">
                  <h3 className="font-serif-title border-b border-[var(--line-1)] pb-2 text-sm font-bold text-[var(--ink-0)]">
                    Processos no SEI
                  </h3>
                  {dossie.sei.length === 0 ? (
                    <p className="py-4 text-[var(--ink-3)]">Nenhum processo no SEI para este docente.</p>
                  ) : (
                    <ul className="mt-2 divide-y divide-[var(--line-1)]">
                      {dossie.sei.map((p) => (
                        <li key={p.id} className="py-2">
                          <div className="flex justify-between font-semibold">
                            <span className="font-mono-code text-[var(--brand)]">{p.numero}</span>
                            <span>{p.encaminhado ? `Encaminhado → ${p.unidadeEncaminhar}` : 'Ativo'}</span>
                          </div>
                          <div className="mt-0.5 text-[var(--ink-1)]">{p.assunto}</div>
                          <div className="text-[var(--ink-3)]">{p.pendencia || p.situacao}</div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUB-ABA: Cruzamento SCDP x SEI */}
      {subTab === 'cruzamento' && (
        <div className="space-y-4">
          <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-4 text-xs">
            <div className="flex items-center gap-2">
              <GitCompareArrows className="h-4 w-4 text-[var(--brand)]" />
              <span className="font-semibold text-[var(--ink-0)]">
                Reconciliação automática: {reconciliacao.integrados} de {store.scdp.length} registros SCDP rastreados no SEI
              </span>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => exportarScdpSeiXlsx(store.scdp, store.sei)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-1.5 font-medium"
              >
                <Download className="h-3.5 w-3.5 text-[var(--brand)]" />
                Exportar Cruzamento XLSX
              </button>
              <button
                type="button"
                onClick={() => onOpenPrintPreview({ scope: 'cruzamento' })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] px-3.5 py-1.5 font-semibold text-white"
              >
                <Printer className="h-3.5 w-3.5" />
                Imprimir
              </button>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)]">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--line-1)] bg-[var(--paper-2)]/70 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
                    <th className="px-3.5 py-3">Docente / Tipo SCDP</th>
                    <th className="px-3.5 py-3">PCDP / Término</th>
                    <th className="px-3.5 py-3">Processo SEI Vinculado</th>
                    <th className="px-3.5 py-3">Situação Cruzada</th>
                    <th className="no-print px-3.5 py-3 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line-1)]">
                  {reconciliacao.vinculos.map(({ scdp, sei, correspondencia }) => {
                    const rest = diasRestantes(scdp.termino);
                    return (
                      <tr key={scdp.id} className="hover:bg-[var(--paper-2)]/40">
                        <td className="px-3.5 py-3">
                          <div className="font-semibold text-[var(--ink-0)]">
                            {nomeVisivel(scdp.docenteNome)}
                          </div>
                          <div className="text-[11px] text-[var(--ink-3)]">
                            {scdp.tipo} · {scdp.local || '—'}
                          </div>
                        </td>
                        <td className="px-3.5 py-3 tabular-nums">
                          <div className="font-mono-code font-medium">{scdp.pcdp || '—'}</div>
                          <div className="text-[11px] text-[var(--ink-2)]">
                            {fmtDataBR(scdp.termino)} {rest !== null ? `(${rest}d)` : ''}
                          </div>
                        </td>
                        <td className="px-3.5 py-3">
                          {sei ? (
                            <>
                              <div className="font-mono-code font-semibold text-[var(--brand)]">
                                {sei.numero}
                              </div>
                              <div className="text-[11px] text-[var(--ink-2)]">{sei.assunto}</div>
                            </>
                          ) : (
                            <span className="text-[var(--warn)]">Sem processo SEI vinculado</span>
                          )}
                        </td>
                        <td className="px-3.5 py-3">
                          {sei ? (
                            <div>
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--ok)]">
                                <span className="gd-status-dot bg-[var(--ok)]" />
                                {correspondencia === 'numero-sei' ? 'Match exato Nº SEI' : 'Match Docente+Assunto'}
                              </span>
                              <div className="mt-0.5 text-[11px] text-[var(--ink-2)]">
                                {sei.encaminhado
                                  ? `Encaminhado para ${sei.unidadeEncaminhar}`
                                  : sei.pendencia || 'Em andamento na SSN'}
                              </div>
                            </div>
                          ) : scdp.status === 'Concluído' || scdp.status === 'Cancelado' || scdp.tipo === 'ferias' ? (
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--ink-2)]">
                              <span className="gd-status-dot bg-[var(--ink-3)]" />
                              {scdp.tipo === 'ferias' ? 'Férias (dispensa SEI)' : 'Encerrado no SCDP'}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--warn)]">
                              <span className="gd-status-dot bg-[var(--warn)]" />
                              Pendente de registro no SEI
                            </span>
                          )}
                        </td>
                        <td className="no-print px-3.5 py-3 text-right">
                          {sei ? (
                            <button
                              type="button"
                              onClick={() => onNavigate('sei', sei.encaminhado ? 'encaminhados' : 'ativos')}
                              className="inline-flex items-center gap-1 rounded border border-[var(--line-1)] px-2.5 py-1 text-[11px] font-medium hover:bg-[var(--paper-2)]"
                            >
                              <ExternalLink className="h-3 w-3 text-[var(--brand)]" />
                              Abrir SEI
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onEnviarScdpParaSei(scdp.id)}
                              className="inline-flex items-center gap-1 rounded bg-[var(--brand)] px-2.5 py-1 text-[11px] font-semibold text-white"
                            >
                              <Send className="h-3 w-3" />
                              Enviar ao SEI
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {reconciliacao.seiAfastamentoSemScdp.length > 0 && (
            <div className="rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-4 text-xs">
              <h3 className="font-serif-title text-sm font-bold text-[var(--ink-0)]">
                Processos de Afastamento/Capacitação no SEI sem registro equivalente no SCDP ({reconciliacao.seiAfastamentoSemScdp.length})
              </h3>
              <ul className="mt-2 divide-y divide-[var(--line-1)]">
                {reconciliacao.seiAfastamentoSemScdp.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <div>
                      <span className="font-mono-code font-semibold text-[var(--brand)]">{p.numero}</span>
                      <span className="mx-2 text-[var(--ink-3)]">·</span>
                      <span className="font-semibold">{nomeVisivel(p.interessado)}</span>
                      <span className="ml-2 text-[var(--ink-2)]">{p.assunto}</span>
                    </div>
                    <div className="no-print flex items-center gap-2">
                      {onCreateScdpFromSei && (
                        <button
                          type="button"
                          onClick={() => onCreateScdpFromSei(p)}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded bg-[var(--brand)] px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-90"
                        >
                          <Plane className="h-3 w-3" />
                          Criar no SCDP
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onNavigate('scdp', 'geral')}
                        className="text-[11px] font-semibold text-[var(--brand)] hover:underline"
                      >
                        Verificar no SCDP
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* SUB-ABA: Pendências Consolidadas */}
      {subTab === 'pendencias' && (
        <div className="space-y-4">
          <div className="no-print flex flex-wrap justify-end gap-2">
            {onOpenResumoPendencias && (
              <button
                type="button"
                onClick={onOpenResumoPendencias}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line-1)] bg-[var(--paper-1)] px-3.5 py-2 text-xs font-semibold text-[var(--brand-text)] hover:bg-[var(--brand-soft)]"
              >
                <Mail className="h-3.5 w-3.5" />
                Resumo de Pendências (E-mail)
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenPrintPreview({ scope: 'pendencias' })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] px-3.5 py-2 text-xs font-semibold text-white"
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimir Lista de Pendências
            </button>
          </div>

          <div className="gd-surface-card rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] divide-y divide-[var(--line-1)] text-xs">
            {alerts.map((a) => (
              <div key={a.id} className="print-card flex items-start gap-2.5 px-4 py-3">
                <span
                  className="gd-status-dot mt-1.5"
                  style={{
                    background:
                      a.severidade === 'critico'
                        ? 'var(--danger)'
                        : a.severidade === 'atencao'
                          ? 'var(--gold)'
                          : 'var(--info)',
                  }}
                />
                <div>
                  <div className="font-bold text-[var(--ink-0)]">{a.titulo}</div>
                  <p className="mt-0.5 text-[var(--ink-2)]">{a.detalhe}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-5 text-xs">
            <h3 className="font-serif-title text-base font-bold text-[var(--ink-0)]">
              Detalhamento de Processos SEI Ativos ({seiAtivos.length})
            </h3>
            <table className="mt-3 w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[var(--line-1)] text-[11px] uppercase text-[var(--ink-2)]">
                  <th className="py-2">Nº SEI</th>
                  <th className="py-2">Interessado</th>
                  <th className="py-2">Pendência</th>
                  <th className="py-2 text-right">Dias</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line-1)]">
                {seiAtivos.map((p) => (
                  <tr key={p.id}>
                    <td className="font-mono-code py-2 font-medium">{p.numero}</td>
                    <td className="py-2">{nomeVisivel(p.interessado)}</td>
                    <td className="py-2">{p.pendencia || 'Pronto para encaminhar'}</td>
                    <td className="py-2 text-right tabular-nums">{diasDesde(p.dataEntrada)}d</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-ABA: Impressão Oficial A4 */}
      {subTab === 'impressao' && (
        <div className="space-y-4">
          <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-4 text-xs">
            <p className="text-[var(--ink-2)]">
              Prévia estruturada no padrão institucional A4 do SSN/UFF com cabeçalho verde-floresta e linha de totais dourada.
            </p>
            <button
              type="button"
              onClick={() => onOpenPrintPreview({ scope: 'resumo' })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] px-4 py-2 font-semibold text-white"
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimir Relatório Oficial A4
            </button>
          </div>

          <div className="overflow-hidden rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-5">
            <h2 className="font-serif-title text-lg font-bold text-[var(--ink-0)]">
              Síntese Departamental — Gestão Docente SSN/UFF
            </h2>
            <table className="mt-4 w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--line-1)] bg-[var(--paper-2)] text-[11px] uppercase text-[var(--ink-2)]">
                  <th className="px-3 py-2.5">Módulo Integrado</th>
                  <th className="px-3 py-2.5 text-right">Total de Registros</th>
                  <th className="px-3 py-2.5 text-right">Pendências / Vencidos</th>
                  <th className="px-3 py-2.5">Situação Consolidada</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line-1)] tabular-nums">
                <tr>
                  <td className="px-3 py-2.5 font-semibold">Controle SCDP</td>
                  <td className="px-3 py-2.5 text-right">{store.scdp.length}</td>
                  <td className="px-3 py-2.5 text-right">{scdpAtivos.length}</td>
                  <td className="px-3 py-2.5">{reconciliacao.integrados} vinculados ao SEI</td>
                </tr>
                <tr>
                  <td className="px-3 py-2.5 font-semibold">Acompanhamento SEI</td>
                  <td className="px-3 py-2.5 text-right">{store.sei.length}</td>
                  <td className="px-3 py-2.5 text-right">{seiAtivos.length}</td>
                  <td className="px-3 py-2.5">Ativos na caixa da unidade SSN</td>
                </tr>
                <tr>
                  <td className="px-3 py-2.5 font-semibold">Controle de Ementas</td>
                  <td className="px-3 py-2.5 text-right">{store.ementas.length}</td>
                  <td className="px-3 py-2.5 text-right">{ementasPendentes.length}</td>
                  <td className="px-3 py-2.5">Vínculos semestre × disciplina</td>
                </tr>
                <tr>
                  <td className="px-3 py-2.5 font-semibold">Acompanhamento Funcional</td>
                  <td className="px-3 py-2.5 text-right">{store.funcional.length}</td>
                  <td className="px-3 py-2.5 text-right">{funcVencidas.length}</td>
                  <td className="px-3 py-2.5">Progressões vencidas prioritárias</td>
                </tr>
              </tbody>
              <tfoot>
                <tr className="total-row">
                  <td className="px-3 py-2.5">TOTAL GERAL DEPARTAMENTAL</td>
                  <td className="px-3 py-2.5 text-right">
                    {store.scdp.length + store.sei.length + store.ementas.length + store.funcional.length}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {scdpAtivos.length + seiAtivos.length + ementasPendentes.length + funcVencidas.length}
                  </td>
                  <td className="px-3 py-2.5">{store.docentes.length} docentes na base unificada</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
