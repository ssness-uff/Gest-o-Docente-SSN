import React, { useEffect, useMemo, useState } from 'react';
import { Download, Printer, Search, Trash2, UserPlus, X } from 'lucide-react';
import type { DocenteBase, FuncionalDocente, VencimentoFuncional } from '../types/gestao';
import {
  NIVEL_OPTIONS,
  VENCIMENTO_OPTIONS,
  getCategoriaCarreira,
  nomeVisivel,
  normNameKey,
  normText,
  normalizarMesAno,
  parseMesAno,
} from '../utils/domain';
import { exportarFuncionalXlsx } from '../utils/exportUtils';
import { ConfirmModal } from './ConfirmModal';

interface FuncionalViewProps {
  subTab: string;
  funcional: FuncionalDocente[];
  docentesBase: DocenteBase[];
  onSaveDocenteFuncional: (doc: FuncionalDocente, originalNome?: string) => void;
  onDeleteDocenteFuncional: (nome: string) => void;
  onOpenPrintPreview?: () => void;
  onNotify: (tipo: 'success' | 'error' | 'info' | 'warn', titulo: string, msg: string) => void;
}

type CategoriaFiltro = 'TODAS' | 'ASSISTENTE' | 'ADJUNTO' | 'ASSOCIADO' | 'TITULAR';

export const FuncionalView: React.FC<FuncionalViewProps> = ({
  subTab,
  funcional,
  docentesBase,
  onSaveDocenteFuncional,
  onDeleteDocenteFuncional,
  onOpenPrintPreview,
  onNotify,
}) => {
  const [catFiltro, setCatFiltro] = useState<CategoriaFiltro>('TODAS');
  const [vencFiltro, setVencFiltro] = useState<string>('TODOS');
  const [search, setSearch] = useState('');

  const [addOpen, setAddOpen] = useState(false);
  const [novoNome, setNovoNome] = useState('');
  const [novoNivelAtual, setNovoNivelAtual] = useState(NIVEL_OPTIONS[1]);
  const [novoProxNivel, setNovoProxNivel] = useState(NIVEL_OPTIONS[2]);
  const [novaUltima, setNovaUltima] = useState('');
  const [novaProxima, setNovaProxima] = useState('');
  const [novoVenc, setNovoVenc] = useState<VencimentoFuncional>('EM ANDAMENTO');

  const [deleteTarget, setDeleteTarget] = useState<FuncionalDocente | null>(null);

  useEffect(() => {
    if (!addOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAddOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [addOpen]);

  const filtrados = useMemo(() => {
    const q = normText(search);
    return funcional
      .filter((f) => {
        if (catFiltro !== 'TODAS' && getCategoriaCarreira(f.nivelAtual) !== catFiltro) return false;
        if (vencFiltro !== 'TODOS' && f.vencimento !== vencFiltro) return false;
        if (q && !normText(f.nome).includes(q) && !normText(f.nivelAtual).includes(q)) return false;
        return true;
      })
      .sort((a, b) => nomeVisivel(a.nome).localeCompare(nomeVisivel(b.nome), 'pt-BR'));
  }, [funcional, catFiltro, vencFiltro, search]);

  const stats = useMemo(() => {
    const total = filtrados.length;
    const vencidas = filtrados.filter((f) => f.vencimento === 'VENCIDA').length;
    const andamento = filtrados.filter((f) => f.vencimento === 'EM ANDAMENTO').length;
    const teto = filtrados.filter((f) => f.vencimento === 'TETO').length;
    const semInfo = filtrados.filter((f) => f.vencimento === 'SEM INFORMAÇÕES').length;
    return { total, vencidas, andamento, teto, semInfo };
  }, [filtrados]);

  const rankingVencidas = useMemo(() => {
    return filtrados
      .filter((f) => f.vencimento === 'VENCIDA')
      .sort((a, b) => (parseMesAno(a.proximaProgr) || 999999) - (parseMesAno(b.proximaProgr) || 999999));
  }, [filtrados]);

  const porCategoria = useMemo(() => {
    const cats: ('ASSISTENTE' | 'ADJUNTO' | 'ASSOCIADO' | 'TITULAR')[] = [
      'ASSISTENTE',
      'ADJUNTO',
      'ASSOCIADO',
      'TITULAR',
    ];
    return cats.map((cat) => {
      const lista = funcional.filter((f) => getCategoriaCarreira(f.nivelAtual) === cat);
      return {
        cat,
        total: lista.length,
        vencidas: lista.filter((f) => f.vencimento === 'VENCIDA').length,
        andamento: lista.filter((f) => f.vencimento === 'EM ANDAMENTO').length,
        teto: lista.filter((f) => f.vencimento === 'TETO').length,
      };
    });
  }, [funcional]);

  function handleDateEdit(doc: FuncionalDocente, field: 'ultimaProgr' | 'proximaProgr', raw: string) {
    const norm = normalizarMesAno(raw);
    if (norm === null) {
      onNotify('warn', 'Formato inválido', 'Informe mês e ano no formato MM/AAAA (ex: 07/2026).');
      return;
    }
    onSaveDocenteFuncional({ ...doc, [field]: norm }, doc.nome);
  }

  function submitAdd(e: React.FormEvent) {
    e.preventDefault();
    const nomeRaw = novoNome.trim().toUpperCase();
    if (!nomeRaw) return;
    const match = docentesBase.find((d) => normNameKey(d.nome) === normNameKey(nomeRaw));
    const storedName = match?.siape ? `${nomeRaw} (SIAPE ${match.siape})` : nomeRaw;

    const u = normalizarMesAno(novaUltima);
    const p = normalizarMesAno(novaProxima);
    if (u === null || p === null) {
      onNotify('warn', 'Data inválida', 'Use o formato MM/AAAA para as progressões.');
      return;
    }

    onSaveDocenteFuncional({
      nome: storedName,
      nivelAtual: novoNivelAtual,
      proximoNivel: novoProxNivel,
      ultimaProgr: u,
      proximaProgr: p,
      vencimento: novoVenc,
    });
    setAddOpen(false);
    setNovoNome('');
    setNovaUltima('');
    setNovaProxima('');
  }

  return (
    <div className="space-y-5">
      {/* Filtro de Categoria de Carreira */}
      <div className="gd-surface-card no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-3.5">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-full border border-[var(--line-1)] bg-[var(--paper-0)] p-1">
          {(['TODAS', 'ASSISTENTE', 'ADJUNTO', 'ASSOCIADO', 'TITULAR'] as CategoriaFiltro[]).map((cat) => {
            const active = catFiltro === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCatFiltro(cat)}
                className={`whitespace-nowrap shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[var(--brand)] text-white shadow-xs'
                    : 'text-[var(--ink-2)] hover:text-[var(--ink-0)]'
                }`}
              >
                {cat === 'TODAS' ? 'Todas as categorias' : cat}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenPrintPreview && (
            <button
              type="button"
              onClick={onOpenPrintPreview}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-1.5 text-xs font-medium text-[var(--ink-1)] hover:bg-[var(--paper-2)]"
            >
              <Printer className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
              Imprimir A4
            </button>
          )}
          <button
            type="button"
            onClick={() => exportarFuncionalXlsx(funcional)}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-1.5 text-xs font-medium text-[var(--ink-1)] hover:bg-[var(--paper-2)]"
          >
            <Download className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
            Exportar XLSX
          </button>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--brand)] px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-90"
          >
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
            Adicionar Docente
          </button>
        </div>
      </div>

      {/* SUB-ABA: Visão Geral */}
      {subTab === 'geral' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                Docentes no Quadro
              </div>
              <div className="mt-1 tabular-nums text-2xl font-bold text-[var(--ink-0)]">{stats.total}</div>
            </div>
            <div className="rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                Vencidas
              </div>
              <div className="mt-1 tabular-nums text-2xl font-bold text-[var(--danger)]">{stats.vencidas}</div>
            </div>
            <div className="rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                Em Andamento
              </div>
              <div className="mt-1 tabular-nums text-2xl font-bold text-[var(--ok)]">{stats.andamento}</div>
            </div>
            <div className="rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                Teto / Titular
              </div>
              <div className="mt-1 tabular-nums text-2xl font-bold text-[var(--gold-2)]">{stats.teto}</div>
            </div>
          </div>

          {/* Barra de Distribuição de Status */}
          <div className="rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <h3 className="font-serif-title text-base font-bold text-[var(--ink-0)]">
                Distribuição das Progressões
              </h3>
              <div className="flex flex-wrap gap-4 text-[11px]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[var(--danger)]" /> Vencidas ({stats.vencidas})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[var(--ok)]" /> Em andamento ({stats.andamento})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[var(--gold)]" /> Teto ({stats.teto})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[var(--line-2)]" /> Sem info ({stats.semInfo})
                </span>
              </div>
            </div>
            <div className="mt-3 flex h-4 w-full overflow-hidden rounded-full bg-[var(--paper-2)]">
              {stats.total > 0 && (
                <>
                  <div className="transition-[width] duration-300 ease-[var(--ease-out)]" style={{ width: `${(stats.vencidas / stats.total) * 100}%`, background: 'var(--danger)' }} />
                  <div className="transition-[width] duration-300 ease-[var(--ease-out)]" style={{ width: `${(stats.andamento / stats.total) * 100}%`, background: 'var(--ok)' }} />
                  <div className="transition-[width] duration-300 ease-[var(--ease-out)]" style={{ width: `${(stats.teto / stats.total) * 100}%`, background: 'var(--gold)' }} />
                  <div className="transition-[width] duration-300 ease-[var(--ease-out)]" style={{ width: `${(stats.semInfo / stats.total) * 100}%`, background: 'var(--line-2)' }} />
                </>
              )}
            </div>
          </div>

          {/* Fila Prioritária de Vencidas */}
          <div className="rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-5">
            <h3 className="font-serif-title text-base font-bold text-[var(--ink-0)]">
              Progressões Vencidas — Ordem Cronológica de Prioridade
            </h3>
            <div className="mt-3 divide-y divide-[var(--line-1)] text-xs">
              {rankingVencidas.length === 0 ? (
                <p className="py-4 text-[var(--ink-3)]">Nenhuma progressão vencida nesta categoria.</p>
              ) : (
                rankingVencidas.map((f) => (
                  <div key={f.nome} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div>
                      <div className="font-semibold text-[var(--ink-0)]">{nomeVisivel(f.nome)}</div>
                      <div className="text-[11px] text-[var(--ink-2)]">
                        {f.nivelAtual} → {f.proximoNivel}
                      </div>
                    </div>
                    <div className="text-right tabular-nums">
                      <span className="inline-flex items-center gap-1.5 font-mono-code text-xs font-semibold text-[var(--danger)]">
                        <span className="gd-status-dot bg-[var(--danger)]" />
                        Prevista: {f.proximaProgr || 'A definir'}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUB-ABA: Por Categoria */}
      {subTab === 'categoria' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {porCategoria.map((c) => (
            <div
              key={c.cat}
              className="rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-4 text-xs"
            >
              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--brand)]">
                {c.cat}
              </div>
              <div className="mt-1 tabular-nums text-2xl font-bold text-[var(--ink-0)]">
                {c.total} docentes
              </div>
              <div className="mt-3 space-y-1.5 border-t border-[var(--line-1)] pt-2.5 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-[var(--ink-2)]">Vencidas</span>
                  <strong className="text-[var(--danger)]">{c.vencidas}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ink-2)]">Em andamento</span>
                  <strong className="text-[var(--ok)]">{c.andamento}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ink-2)]">Teto</span>
                  <strong className="text-[var(--gold-2)]">{c.teto}</strong>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* SUB-ABA: Quadro Completo Editável */}
      {subTab === 'quadro' && (
        <div className="space-y-3">
          <div className="no-print flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-3)]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar docente ou nível..."
                aria-label="Buscar no quadro funcional"
                className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-1)] py-2 pl-9 pr-3 text-xs"
              />
            </div>

            <select
              value={vencFiltro}
              onChange={(e) => setVencFiltro(e.target.value)}
              aria-label="Filtrar por situação de vencimento"
              className="rounded-lg border border-[var(--line-1)] bg-[var(--paper-1)] px-3 py-2 text-xs"
            >
              <option value="TODOS">Todas as situações</option>
              {VENCIMENTO_OPTIONS.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-hidden rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)]">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--line-1)] bg-[var(--paper-2)]/70 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
                    <th className="px-3.5 py-3">Docente</th>
                    <th className="px-3 py-3">Nível Atual</th>
                    <th className="px-3 py-3">Próximo Nível</th>
                    <th className="px-3 py-3">Última Progr.</th>
                    <th className="px-3 py-3">Próxima Progr.</th>
                    <th className="px-3 py-3">Vencimento</th>
                    <th className="no-print px-3 py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line-1)]">
                  {filtrados.map((f) => {
                    const tone =
                      f.vencimento === 'VENCIDA'
                        ? { bg: 'var(--danger-bg)', color: 'var(--danger)' }
                        : f.vencimento === 'EM ANDAMENTO'
                          ? { bg: 'var(--ok-bg)', color: 'var(--ok)' }
                          : f.vencimento === 'TETO'
                            ? { bg: 'var(--gold-soft)', color: 'var(--gold-2)' }
                            : { bg: 'var(--paper-2)', color: 'var(--ink-2)' };
                    return (
                      <tr key={f.nome} className="hover:bg-[var(--paper-2)]/35">
                        <td className="px-3.5 py-2.5 font-semibold text-[var(--ink-0)]">
                          {nomeVisivel(f.nome)}
                        </td>
                        <td className="px-3 py-2">
                          <select
                            aria-label={`Nível atual de ${nomeVisivel(f.nome)}`}
                            value={f.nivelAtual}
                            onChange={(e) =>
                              onSaveDocenteFuncional({ ...f, nivelAtual: e.target.value }, f.nome)
                            }
                            className="rounded border border-[var(--line-1)] bg-[var(--paper-0)] px-2 py-1 text-[11px]"
                          >
                            {NIVEL_OPTIONS.map((n) => (
                              <option key={n} value={n}>
                                {n}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2">
                          <select
                            aria-label={`Próximo nível de ${nomeVisivel(f.nome)}`}
                            value={f.proximoNivel}
                            onChange={(e) =>
                              onSaveDocenteFuncional({ ...f, proximoNivel: e.target.value }, f.nome)
                            }
                            className="rounded border border-[var(--line-1)] bg-[var(--paper-0)] px-2 py-1 text-[11px]"
                          >
                            {NIVEL_OPTIONS.map((n) => (
                              <option key={n} value={n}>
                                {n}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2">
                          <input
                            key={`ult-${f.nome}-${f.ultimaProgr}`}
                            defaultValue={f.ultimaProgr}
                            placeholder="MM/AAAA"
                            aria-label={`Última progressão de ${nomeVisivel(f.nome)}`}
                            onBlur={(e) => {
                              if (e.target.value !== f.ultimaProgr) {
                                handleDateEdit(f, 'ultimaProgr', e.target.value);
                              }
                            }}
                            className="font-mono-code w-24 rounded border border-[var(--line-1)] bg-[var(--paper-0)] px-2 py-1 text-[11px]"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            key={`prox-${f.nome}-${f.proximaProgr}`}
                            defaultValue={f.proximaProgr}
                            placeholder="MM/AAAA"
                            aria-label={`Próxima progressão de ${nomeVisivel(f.nome)}`}
                            onBlur={(e) => {
                              if (e.target.value !== f.proximaProgr) {
                                handleDateEdit(f, 'proximaProgr', e.target.value);
                              }
                            }}
                            className="font-mono-code w-24 rounded border border-[var(--line-1)] bg-[var(--paper-0)] px-2 py-1 text-[11px]"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <select
                            aria-label={`Vencimento de ${nomeVisivel(f.nome)}`}
                            value={f.vencimento}
                            onChange={(e) =>
                              onSaveDocenteFuncional(
                                { ...f, vencimento: e.target.value as VencimentoFuncional },
                                f.nome
                              )
                            }
                            className="rounded border border-[var(--line-1)] px-2 py-1 text-[11px] font-semibold"
                            style={{ background: tone.bg, color: tone.color }}
                          >
                            {VENCIMENTO_OPTIONS.map((v) => (
                              <option key={v} value={v}>
                                {v}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="no-print px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(f)}
                            aria-label={`Remover ${nomeVisivel(f.nome)}`}
                            className="rounded p-1 text-[var(--danger)] hover:bg-[var(--danger-bg)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modal Adicionar Docente Funcional */}
      {addOpen && (
        <div className="gd-modal-backdrop no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="gd-modal-panel w-full max-w-md rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)]">
            <div className="flex items-center justify-between border-b border-[var(--line-1)] px-5 py-4">
              <h3 className="font-serif-title text-base font-bold text-[var(--ink-0)]">
                Incluir Docente no Acompanhamento Funcional
              </h3>
              <button type="button" onClick={() => setAddOpen(false)} aria-label="Fechar modal" className="rounded p-1 text-[var(--ink-3)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={submitAdd} className="space-y-3 p-5 text-xs">
              <div>
                <label className="mb-1 block font-semibold" htmlFor="fn-nome">
                  Docente *
                </label>
                <input
                  id="fn-nome"
                  list="fn-doc-list"
                  value={novoNome}
                  onChange={(e) => setNovoNome(e.target.value)}
                  required
                  className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                />
                <datalist id="fn-doc-list">
                  {docentesBase.map((d) => (
                    <option key={d.id} value={d.nome} />
                  ))}
                </datalist>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold" htmlFor="fn-atual">
                    Nível Atual
                  </label>
                  <select
                    id="fn-atual"
                    value={novoNivelAtual}
                    onChange={(e) => setNovoNivelAtual(e.target.value)}
                    className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                  >
                    {NIVEL_OPTIONS.map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold" htmlFor="fn-prox">
                    Próximo Nível
                  </label>
                  <select
                    id="fn-prox"
                    value={novoProxNivel}
                    onChange={(e) => setNovoProxNivel(e.target.value)}
                    className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                  >
                    {NIVEL_OPTIONS.map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block font-semibold" htmlFor="fn-ult">
                    Última (MM/AAAA)
                  </label>
                  <input
                    id="fn-ult"
                    value={novaUltima}
                    onChange={(e) => setNovaUltima(e.target.value)}
                    placeholder="05/2025"
                    className="font-mono-code w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold" htmlFor="fn-prx">
                    Próxima (MM/AAAA)
                  </label>
                  <input
                    id="fn-prx"
                    value={novaProxima}
                    onChange={(e) => setNovaProxima(e.target.value)}
                    placeholder="05/2027"
                    className="font-mono-code w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold" htmlFor="fn-venc">
                    Situação
                  </label>
                  <select
                    id="fn-venc"
                    value={novoVenc}
                    onChange={(e) => setNovoVenc(e.target.value as VencimentoFuncional)}
                    className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                  >
                    {VENCIMENTO_OPTIONS.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAddOpen(false)} className="rounded-lg border border-[var(--line-2)] px-4 py-2">
                  Cancelar
                </button>
                <button type="submit" className="rounded-lg bg-[var(--brand)] px-4 py-2 font-semibold text-white">
                  Salvar Docente
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Remover docente do controle funcional"
        description={
          deleteTarget
            ? `Confirma a remoção de ${nomeVisivel(deleteTarget.nome)} da tabela de progressão funcional?`
            : ''
        }
        confirmLabel="Remover"
        onConfirm={() => {
          if (deleteTarget) onDeleteDocenteFuncional(deleteTarget.nome);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
