import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  FileText,
  Mail,
  Moon,
  Plane,
  Printer,
  Search,
  Sun,
  User,
  X,
} from 'lucide-react';
import type { GestaoStore, ModuleId } from '../types/gestao';
import { nomeVisivel, normText } from '../utils/domain';

interface CommandItem {
  id: string;
  grupo: 'Módulos' | 'Ações Rápidas' | 'Docentes' | 'Processos SEI' | 'Processos SCDP';
  titulo: string;
  subtitulo: string;
  icon: React.ComponentType<{ className?: string }>;
  onRun: () => void;
}

interface CommandPaletteModalProps {
  open: boolean;
  store: GestaoStore;
  theme: 'light' | 'dark';
  onClose: () => void;
  onNavigate: (mod: ModuleId, subTab?: string) => void;
  onOpenResumoPendencias: () => void;
  onPrint: () => void;
  onToggleTheme: () => void;
}

/**
 * Busca Global Rápida (Cmd+K / Ctrl+K).
 * Segue a regra de latência zero para ações de teclado de alta frequência:
 * abre e fecha instantaneamente, sem animação de entrada/saída.
 */
export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  open,
  store,
  theme,
  onClose,
  onNavigate,
  onOpenResumoPendencias,
  onPrint,
  onToggleTheme,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelectedIndex(0);
    inputRef.current?.focus();
  }, [open]);

  const allItems = useMemo<CommandItem[]>(() => {
    const items: CommandItem[] = [
      {
        id: 'mod-visao',
        grupo: 'Módulos',
        titulo: 'Visão Integrada — Resumo Executivo',
        subtitulo: 'Alertas unificados, indicadores SLA e ponte SCDP × SEI',
        icon: ArrowRight,
        onRun: () => onNavigate('visao', 'resumo'),
      },
      {
        id: 'mod-calendario',
        grupo: 'Módulos',
        titulo: 'Calendário Departamental Unificado',
        subtitulo: 'Agenda de plenárias, afastamentos SCDP, férias e funcional',
        icon: Calendar,
        onRun: () => onNavigate('visao', 'calendario'),
      },
      {
        id: 'mod-scdp',
        grupo: 'Módulos',
        titulo: 'Controle SCDP — Afastamentos e Férias',
        subtitulo: `${store.scdp.length} processo(s) registrado(s)`,
        icon: Plane,
        onRun: () => onNavigate('scdp', 'geral'),
      },
      {
        id: 'mod-sei',
        grupo: 'Módulos',
        titulo: 'Acompanhamento SEI — Caixa SSN',
        subtitulo: `${store.sei.filter((p) => !p.encaminhado).length} processo(s) ativo(s)`,
        icon: FileText,
        onRun: () => onNavigate('sei', 'ativos'),
      },
      {
        id: 'mod-ementas',
        grupo: 'Módulos',
        titulo: 'Controle de Ementas',
        subtitulo: 'Envios por semestre, planejamento e cobrança',
        icon: BookOpen,
        onRun: () => onNavigate('ementas', 'todos'),
      },
      {
        id: 'mod-funcional',
        grupo: 'Módulos',
        titulo: 'Progressão Funcional',
        subtitulo: `${store.funcional.filter((f) => f.vencimento === 'VENCIDA').length} progressão(ões) vencida(s)`,
        icon: Award,
        onRun: () => onNavigate('funcional', 'geral'),
      },
      {
        id: 'act-resumo',
        grupo: 'Ações Rápidas',
        titulo: 'Abrir Resumo de Pendências (E-mail)',
        subtitulo: 'Consolidar ementas pendentes e SCDP fora do padrão para cobrança',
        icon: Mail,
        onRun: () => onOpenResumoPendencias(),
      },
      {
        id: 'act-print',
        grupo: 'Ações Rápidas',
        titulo: 'Abrir Impressão Oficial A4',
        subtitulo: 'Visualizar relatório do módulo atual em folha A4',
        icon: Printer,
        onRun: () => onPrint(),
      },
      {
        id: 'act-theme',
        grupo: 'Ações Rápidas',
        titulo: theme === 'dark' ? 'Alternar para modo claro' : 'Alternar para modo escuro',
        subtitulo: 'Mudar contraste da interface',
        icon: theme === 'dark' ? Sun : Moon,
        onRun: () => onToggleTheme(),
      },
    ];

    for (const d of store.docentes) {
      items.push({
        id: `doc-${d.id}`,
        grupo: 'Docentes',
        titulo: d.nome,
        subtitulo: `${d.vinculo === 'substituto' ? 'Substituto' : 'Efetivo'}${d.siape ? ` · SIAPE ${d.siape}` : ''}${d.email ? ` · ${d.email}` : ''}`,
        icon: User,
        onRun: () => onNavigate('planilhas', 'docentes'),
      });
    }

    for (const s of store.sei) {
      items.push({
        id: `sei-${s.id}`,
        grupo: 'Processos SEI',
        titulo: `${s.numero} · ${nomeVisivel(s.interessado) || 'Sem interessado'}`,
        subtitulo: `${s.assunto} · ${s.encaminhado ? `Encaminhado (${s.unidadeEncaminhar || '—'})` : s.pendencia || 'Ativo na caixa'}`,
        icon: FileText,
        onRun: () => onNavigate('sei', s.encaminhado ? 'encaminhados' : 'ativos'),
      });
    }

    for (const p of store.scdp) {
      items.push({
        id: `scdp-${p.id}`,
        grupo: 'Processos SCDP',
        titulo: `PCDP ${p.pcdp || 'S/N'} · ${nomeVisivel(p.docenteNome)}`,
        subtitulo: `${p.tipo} · ${p.local || 'Sem destino'} · ${p.status}`,
        icon: Plane,
        onRun: () => onNavigate('scdp', p.status === 'Pendente' ? 'pendencias' : 'geral'),
      });
    }

    return items;
  }, [store, theme, onNavigate, onOpenResumoPendencias, onPrint, onToggleTheme]);

  const filtered = useMemo(() => {
    const q = normText(query.trim());
    if (!q) return allItems.slice(0, 10);
    const matches = allItems.filter(
      (item) => normText(item.titulo).includes(q) || normText(item.subtitulo).includes(q)
    );
    return matches.slice(0, 14);
  }, [allItems, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!open) return null;

  function runItem(item: CommandItem) {
    onClose();
    item.onRun();
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((idx) => (filtered.length ? (idx + 1) % filtered.length : 0));
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((idx) => (filtered.length ? (idx - 1 + filtered.length) % filtered.length : 0));
      return;
    }
    if (e.key === 'Enter' && filtered[selectedIndex]) {
      e.preventDefault();
      runItem(filtered[selectedIndex]);
    }
  }

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-start justify-center bg-black/45 px-4 pt-[12vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Busca global rápida"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)]"
        style={{ boxShadow: 'var(--shadow-modal)' }}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-2.5 border-b border-[var(--line-1)] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-[var(--brand)]" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ir para módulo, docente, SIAPE, PCDP ou nº SEI..."
            aria-label="Buscar módulo, docente ou processo"
            className="w-full bg-transparent text-sm text-[var(--ink-0)] placeholder:text-[var(--ink-3)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar busca rápida"
            className="gd-no-press rounded p-1 text-[var(--ink-3)] hover:bg-[var(--paper-2)] hover:text-[var(--ink-0)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-[var(--ink-3)]">
              Nenhum resultado encontrado para "{query}".
            </div>
          ) : (
            <ul role="listbox" className="space-y-0.5">
              {filtered.map((item, idx) => {
                const Icon = item.icon;
                const active = idx === selectedIndex;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={active}
                      onMouseEnter={() => setSelectedIndex(idx)}
                      onClick={() => runItem(item)}
                      className={`gd-no-press flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-xs ${
                        active
                          ? 'bg-[var(--brand-soft)] text-[var(--brand-text)]'
                          : 'text-[var(--ink-1)] hover:bg-[var(--paper-2)]/60'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0 text-[var(--brand)]" aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-semibold text-[var(--ink-0)]">{item.titulo}</div>
                        <div className="truncate text-[11px] text-[var(--ink-2)]">{item.subtitulo}</div>
                      </div>
                      <span className="shrink-0 text-[10px] font-medium text-[var(--ink-3)]">
                        {item.grupo}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--line-1)] bg-[var(--paper-0)] px-4 py-2 text-[11px] text-[var(--ink-3)]">
          <span>↑↓ navegar · Enter abrir · Esc fechar</span>
          <span className="font-mono-code">⌘K / Ctrl+K</span>
        </div>
      </div>
    </div>
  );
};
