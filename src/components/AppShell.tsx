import React, { useEffect, useState } from 'react';
import {
  Award,
  BookOpen,
  CalendarCheck,
  FileSpreadsheet,
  FileText,
  GitCompareArrows,
  LayoutDashboard,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plane,
  Printer,
  RotateCcw,
  Search,
  Sun,
  X,
} from 'lucide-react';
import type { ModuleId } from '../types/gestao';

export interface SubTabItem {
  id: string;
  label: string;
  badge?: number;
}

export interface ModuleConfig {
  id: ModuleId;
  label: string;
  shortDesc: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  subTabs: SubTabItem[];
}

interface AppShellProps {
  activeModule: ModuleId;
  activeSubTab: string;
  onSelectModule: (mod: ModuleId) => void;
  onSelectSubTab: (subTab: string) => void;
  modules: ModuleConfig[];
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onPrint: () => void;
  onResetDemo: () => void;
  onOpenCommandPalette: () => void;
  totalDocentes: number;
  totalAlertas: number;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activeModule,
  activeSubTab,
  onSelectModule,
  onSelectSubTab,
  modules,
  theme,
  onToggleTheme,
  onPrint,
  onResetDemo,
  onOpenCommandPalette,
  totalDocentes,
  totalAlertas,
  children,
}) => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileMenuOpen]);

  const currentMod = modules.find((m) => m.id === activeModule) || modules[0];

  const renderNavItems = (compact: boolean, cutout: boolean, onAfterSelect?: () => void) => (
    <nav
      aria-label="Módulos do sistema"
      className={`flex flex-col gap-1.5 ${compact ? 'px-2 py-3' : cutout ? 'py-3 pl-3 pr-0' : 'p-3'}`}
    >
      {modules.map((mod) => {
        const Icon = mod.icon;
        const active = mod.id === activeModule;
        const useCutout = active && !compact && cutout;

        return (
          <button
            key={mod.id}
            type="button"
            onClick={() => {
              onSelectModule(mod.id);
              onAfterSelect?.();
            }}
            title={compact ? mod.label : undefined}
            aria-current={active ? 'page' : undefined}
            className={`group flex items-center gap-3 px-3.5 py-2.5 text-left text-[13px] ${
              useCutout
                ? 'gd-sidebar-cutout font-semibold'
                : active
                  ? 'rounded-xl bg-[var(--paper-0)] font-semibold text-[var(--ink-0)]'
                  : 'rounded-xl font-medium text-[#DDE9D4]/85 hover:bg-[var(--moss-surface)] hover:text-white'
            }`}
          >
            <Icon
              className={`h-4 w-4 shrink-0 ${
                active
                  ? 'text-[var(--brand)]'
                  : 'text-[var(--tea-green)] group-hover:text-[var(--gold)]'
              }`}
              aria-hidden="true"
            />
            {!compact && (
              <>
                <span className="min-w-0 flex-1 truncate">{mod.label}</span>
                {typeof mod.badge === 'number' && mod.badge > 0 && (
                  <span
                    className={`font-mono-code tabular-nums mr-2 text-[11px] font-semibold ${
                      active ? 'text-[var(--gold-2)]' : 'text-[var(--gold)]'
                    }`}
                  >
                    {mod.badge}
                  </span>
                )}
              </>
            )}
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="app-shell-root flex min-h-screen flex-col bg-[var(--paper-0)] text-[var(--ink-1)]">
      {/* Cabeçalho Institucional (SSN · UFF) */}
      <header className="no-print sticky top-0 z-30 border-b border-[var(--line-1)] bg-[var(--paper-1)]/95 backdrop-blur-sm">
        <div className="flex h-14 items-center justify-between gap-4 px-4 lg:px-6">
          {/* Zona 1: Marca Institucional */}
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir navegação dos módulos"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--line-1)] bg-[var(--paper-2)] text-[var(--ink-1)] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setSidebarCollapsed((v) => !v)}
              aria-label={sidebarCollapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
              className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] text-[var(--ink-2)] hover:bg-[var(--paper-2)] lg:inline-flex"
            >
              {sidebarCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>

            <div className="flex min-w-0 items-center gap-2.5">
              <div
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-serif-title text-xs font-bold text-white"
                style={{ background: 'linear-gradient(135deg, var(--moss-bg), var(--brand))' }}
              >
                GD
              </div>
              <div className="flex min-w-0 items-baseline gap-2">
                <span className="font-serif-title truncate whitespace-nowrap text-base font-bold text-[var(--ink-0)]">
                  Gestão Docente
                </span>
                <span className="hidden font-mono-code whitespace-nowrap text-[11px] font-medium text-[var(--ink-3)] sm:inline">
                  SSN · UFF
                </span>
              </div>
            </div>
          </div>

          {/* Zona 2: Indicadores limpos + Busca Rápida */}
          <div className="flex items-center gap-4">
            <div className="hidden items-center gap-3 text-xs text-[var(--ink-2)] xl:flex">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="gd-status-dot bg-[var(--brand)]" aria-hidden="true" />
                <strong className="tabular-nums font-semibold text-[var(--ink-0)]">{totalDocentes}</strong> docentes
              </span>
              <span aria-hidden="true" className="text-[var(--line-2)]">·</span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span
                  className="gd-status-dot"
                  style={{ background: totalAlertas > 0 ? 'var(--gold)' : 'var(--ok)' }}
                  aria-hidden="true"
                />
                <strong className="tabular-nums font-semibold text-[var(--ink-0)]">{totalAlertas}</strong> pendências
              </span>
            </div>

            <button
              type="button"
              onClick={onOpenCommandPalette}
              aria-label="Abrir busca global rápida (Atalho Ctrl+K ou Command+K)"
              className="gd-no-press inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-[var(--line-1)] bg-[var(--paper-0)] px-3.5 py-1.5 text-xs text-[var(--ink-2)] hover:border-[var(--line-2)] hover:bg-[var(--paper-2)] hover:text-[var(--ink-0)]"
            >
              <Search className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
              <span className="hidden sm:inline">Busca rápida</span>
              <kbd className="hidden rounded bg-[var(--paper-1)] px-1.5 py-0.5 font-mono-code text-[10px] font-medium text-[var(--ink-3)] md:inline">
                ⌘K
              </kbd>
            </button>
          </div>

          {/* Zona 3: Ações do Sistema */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onPrint}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--line-1)] bg-[var(--paper-1)] px-3 py-1.5 text-xs font-medium text-[var(--ink-1)] hover:bg-[var(--paper-2)]"
            >
              <Printer className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
              <span className="hidden sm:inline">Imprimir</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Alternar para modo claro' : 'Alternar para modo escuro'}
              title={theme === 'dark' ? 'Modo claro' : 'Modo escuro'}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--line-1)] bg-[var(--paper-1)] text-[var(--ink-2)] hover:bg-[var(--paper-2)]"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-[var(--gold)]" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={onResetDemo}
              title="Restaurar dados iniciais de demonstração"
              aria-label="Restaurar dados iniciais"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--line-1)] bg-[var(--paper-1)] text-[var(--ink-3)] hover:bg-[var(--paper-2)] hover:text-[var(--ink-0)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Drawer Mobile Deep Moss */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="gd-modal-backdrop fixed inset-0 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside
            className="gd-drawer-panel relative z-10 flex w-72 max-w-[85vw] flex-col text-white"
            style={{ backgroundColor: 'var(--moss-bg)' }}
          >
            <div
              className="flex items-center justify-between px-4 py-3.5"
              style={{ borderBottom: '1px solid var(--moss-line)' }}
            >
              <div>
                <div className="font-mono-code text-[10px] uppercase tracking-widest text-[var(--tea-green)]">
                  SSN · UFF
                </div>
                <span className="font-serif-title text-sm font-bold text-white">
                  Módulos Integrados
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fechar menu"
                className="rounded-md p-1 text-[var(--tea-green)] hover:bg-[var(--moss-surface)] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              {renderNavItems(false, false, () => setMobileMenuOpen(false))}
            </div>
          </aside>
        </div>
      )}

      {/* Layout Principal: Barra Lateral Deep Moss com Recorte Ativo + Área Clara */}
      <div className="flex flex-1">
        <aside
          className={`no-print hidden shrink-0 flex-col transition-[width] duration-200 ease-[var(--ease-out)] lg:flex ${
            sidebarCollapsed ? 'w-[68px]' : 'w-[264px]'
          }`}
          style={{ backgroundColor: 'var(--moss-bg)' }}
        >
          {!sidebarCollapsed && (
            <div
              className="px-5 pt-4 pb-3"
              style={{ borderBottom: '1px solid var(--moss-line)' }}
            >
              <div className="font-mono-code text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--tea-green)]">
                Departamento · Niterói
              </div>
              <div className="mt-0.5 text-xs font-medium text-white/85">
                Serviço Social (SSN)
              </div>
            </div>
          )}

          <div className="flex-1 overflow-y-auto pt-1">
            {renderNavItems(sidebarCollapsed, true)}
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Cabeçalho do Módulo + Barra Segmentada de Sub-Abas */}
          <div className="no-print border-b border-[var(--line-1)] bg-[var(--paper-0)] px-4 pt-4 pb-3 lg:px-6">
            <div className="mx-auto flex max-w-[1440px] flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h1 className="font-serif-title text-xl font-bold text-[var(--ink-0)]">
                  {currentMod.label}
                </h1>
                <p className="text-xs text-[var(--ink-2)]">{currentMod.shortDesc}</p>
              </div>

              <div
                role="tablist"
                aria-label={`Sub-abas de ${currentMod.label}`}
                className="inline-flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto rounded-full border border-[var(--line-1)] bg-[var(--paper-1)] p-1"
                style={{ boxShadow: 'var(--shadow-card)' }}
              >
                {currentMod.subTabs.map((tab) => {
                  const isActive = tab.id === activeSubTab;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => onSelectSubTab(tab.id)}
                      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium ${
                        isActive
                          ? 'bg-[var(--brand)] font-semibold text-white'
                          : 'text-[var(--ink-2)] hover:bg-[var(--paper-2)] hover:text-[var(--ink-0)]'
                      }`}
                    >
                      <span>{tab.label}</span>
                      {typeof tab.badge === 'number' && tab.badge > 0 && (
                        <span
                          className={`font-mono-code tabular-nums text-[10px] font-semibold ${
                            isActive ? 'text-[#FBF1D4]' : 'text-[var(--ink-3)]'
                          }`}
                        >
                          {tab.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <main className="flex-1 p-4 lg:p-6">
            <div key={`${activeModule}-${activeSubTab}`} className="gd-view-enter mx-auto max-w-[1440px]">
              {children}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
};

export const MODULE_ICONS = {
  visao: LayoutDashboard,
  scdp: Plane,
  sei: FileText,
  plenarias: CalendarCheck,
  ementas: BookOpen,
  funcional: Award,
  relatorios: GitCompareArrows,
  planilhas: FileSpreadsheet,
};
