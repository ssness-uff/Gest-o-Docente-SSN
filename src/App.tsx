import { useCallback, useEffect, useMemo, useState } from 'react';
import { Mail, X } from 'lucide-react';
import { AppShell, MODULE_ICONS, type ModuleConfig } from './components/AppShell';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { ConfirmModal } from './components/ConfirmModal';
import { CopyActionButton } from './components/CopyActionButton';
import { EmentasView } from './components/EmentasView';
import { FuncionalView } from './components/FuncionalView';
import { PlanilhasView } from './components/PlanilhasView';
import { PlenariaView } from './components/PlenariaView';
import { PrintPreviewModal, type PrintPreviewConfig, type PrintScope } from './components/PrintPreviewModal';
import { RelatoriosView } from './components/RelatoriosView';
import { ScdpView } from './components/ScdpView';
import { SeiView } from './components/SeiView';
import { ToastStack } from './components/ToastStack';
import { VisaoIntegradaView } from './components/VisaoIntegradaView';
import { createSeedStore } from './data/seedData';
import type {
  DocenteBase,
  EcossistemaModuloExterno,
  EmentaVinculo,
  FuncionalDocente,
  GestaoStore,
  ModuleId,
  PlenariaAnoDados,
  ProcessoSCDP,
  ProcessoSEI,
  ScdpStatus,
  ToastMessage,
} from './types/gestao';
import {
  buildUnifiedAlerts,
  chaveProcesso,
  coletarDocentesEmentasIrregulares,
  extrairDadosScdpDeSei,
  gerarTemplateResumoPendencias,
  hojeISO,
  isSeiRelacionadoScdp,
  nomeVisivel,
  normNameKey,
  normText,
  sugerirSyncScdpPorAndamentoSEI,
} from './utils/domain';
import {
  DEFAULT_ECOSYSTEM_MODULES,
  ECOSYSTEM_SCHEMA_VERSION,
  emitirEventoEcossistema,
  type ResultadoImportEcossistema,
} from './utils/ecosystem';
import { parseSafeJson, sanitizeGestaoStore, sanitizeHttpUrl } from './utils/security';

const STORE_KEY = 'gestao_docente_store_v2';
const LEGACY_STORE_KEY = 'gestao_docente_store_v1';
const THEME_KEY = 'gestao_docente_theme';

function substituirNomeMantendoSiape(valorAtual: string, novoNomeLimpo: string): string {
  const match = valorAtual.match(/\((SIAPE\s*\d+)\)/i);
  return match ? `${novoNomeLimpo} (${match[1].toUpperCase()})` : novoNomeLimpo;
}

function loadInitialStore(): GestaoStore {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const parsed = parseSafeJson(raw);
      const sanitized = sanitizeGestaoStore(parsed);
      if (sanitized) return sanitized;
    }
  } catch {
    // Fallback para seed inicial
  }

  const fresh = createSeedStore();
  try {
    const legacyRaw = localStorage.getItem(LEGACY_STORE_KEY);
    if (legacyRaw) {
      const legacy = parseSafeJson<{ planilhas?: Array<{ id?: string; url?: string; spreadsheetId?: string; atualizacao?: string }> }>(legacyRaw);
      if (legacy && Array.isArray(legacy.planilhas)) {
        fresh.planilhas = fresh.planilhas.map((p) => {
          const old = legacy.planilhas?.find((lp) => lp?.id === p.id);
          const safeUrl = old?.url ? sanitizeHttpUrl(old.url) : '';
          return safeUrl
            ? {
                ...p,
                url: safeUrl,
                spreadsheetId: String(old?.spreadsheetId || '').slice(0, 160),
                atualizacao: String(old?.atualizacao || p.atualizacao).slice(0, 30),
              }
            : p;
        });
      }
    }
  } catch {
    // Ignora legacy inválido
  }
  return fresh;
}

export default function App() {
  const [store, setStore] = useState<GestaoStore>(loadInitialStore);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [activeModule, setActiveModule] = useState<ModuleId>('visao');
  const [subTabsMap, setSubTabsMap] = useState<Record<ModuleId, string>>({
    visao: 'resumo',
    scdp: 'geral',
    sei: 'ativos',
    plenarias: 'quadro',
    ementas: 'todos',
    funcional: 'geral',
    relatorios: 'cruzamento',
    planilhas: 'links',
  });

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [resetOpen, setResetOpen] = useState(false);
  const [resumoPendenciasOpen, setResumoPendenciasOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [printPreviewConfig, setPrintPreviewConfig] = useState<PrintPreviewConfig | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!resumoPendenciasOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setResumoPendenciasOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [resumoPendenciasOpen]);

  useEffect(() => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(store));
    } catch {
      // Ignora quota exceeded
    }
  }, [store]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // noop
    }
  }, [theme]);

  const notify = useCallback(
    (tipo: ToastMessage['tipo'], titulo: string, msg: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, tipo, titulo, msg }]);
    },
    []
  );

  const navigate = useCallback((mod: ModuleId, subTab?: string) => {
    setActiveModule(mod);
    if (subTab) {
      setSubTabsMap((prev) => ({ ...prev, [mod]: subTab }));
    }
  }, []);

  const alerts = useMemo(() => buildUnifiedAlerts(store), [store]);

  /**
   * Resumo de Pendências: gera template de e-mail consolidado por semestre
   * (ementas pendentes ou fora do padrão + documentação SCDP fora de padrão).
   */
  const gerarResumoPendencias = useCallback(
    (minSemestre = '2026.1') => {
      return gerarTemplateResumoPendencias(store, minSemestre);
    },
    [store]
  );

  const resumoPendencias = useMemo(
    () => gerarResumoPendencias('2026.1'),
    [gerarResumoPendencias]
  );

  const modulesConfig: ModuleConfig[] = useMemo(() => {
    const scdpPend = store.scdp.filter((p) => p.status !== 'Concluído' && p.status !== 'Cancelado').length;
    const seiAtivos = store.sei.filter((p) => !p.encaminhado).length;
    const seiEnc = store.sei.filter((p) => p.encaminhado).length;
    const ementasPend = store.ementas.filter((e) => e.enviou !== 'Sim').length;
    const funcVenc = store.funcional.filter((f) => f.vencimento === 'VENCIDA').length;

    return [
      {
        id: 'visao',
        label: 'Visão Integrada',
        shortDesc: 'Painel executivo unificado com alertas, prazos SLA e calendário departamental.',
        icon: MODULE_ICONS.visao,
        badge: alerts.length,
        subTabs: [
          { id: 'resumo', label: 'Resumo Executivo' },
          { id: 'calendario', label: 'Calendário Departamental' },
        ],
      },
      {
        id: 'scdp',
        label: 'Controle SCDP',
        shortDesc: 'Afastamentos, prorrogações, férias e prazos PCDP vinculados ao SEI.',
        icon: MODULE_ICONS.scdp,
        badge: scdpPend,
        subTabs: [
          { id: 'geral', label: 'Visão Geral', badge: store.scdp.length },
          { id: 'afastamento', label: 'Afastamentos' },
          { id: 'prorrogacao', label: 'Prorrogações' },
          { id: 'ferias', label: 'Férias' },
          { id: 'pendencias', label: 'Pendências', badge: scdpPend },
        ],
      },
      {
        id: 'sei',
        label: 'Acompanhamento SEI',
        shortDesc: 'Controle de processos na caixa SSN, ciências C·I·S, comparador e encaminhamentos.',
        icon: MODULE_ICONS.sei,
        badge: seiAtivos,
        subTabs: [
          { id: 'ativos', label: 'Ativos', badge: seiAtivos },
          { id: 'encaminhados', label: 'Encaminhados', badge: seiEnc },
          { id: 'interessado', label: 'Por Interessado' },
          { id: 'movimentacoes', label: 'Movimentações' },
          { id: 'historico', label: 'Histórico' },
        ],
      },
      {
        id: 'plenarias',
        label: 'Presença em Plenárias',
        shortDesc: 'Quadro de presenças, chamada rápida por ata e análises de frequência.',
        icon: MODULE_ICONS.plenarias,
        subTabs: [
          { id: 'quadro', label: 'Quadro de Presenças' },
          { id: 'chamada', label: 'Chamada Rápida' },
          { id: 'analises', label: 'Análises & Faltas' },
        ],
      },
      {
        id: 'ementas',
        label: 'Controle de Ementas',
        shortDesc: 'Envio de ementas por semestre/turma e conformidade com modelo padrão.',
        icon: MODULE_ICONS.ementas,
        badge: ementasPend,
        subTabs: [
          { id: 'todos', label: 'Todos os Vínculos' },
          { id: 'pendentes', label: 'Pendentes', badge: ementasPend },
          { id: 'enviadas', label: 'Enviadas' },
          { id: 'modelo', label: 'Fora do Modelo' },
        ],
      },
      {
        id: 'funcional',
        label: 'Progressão Funcional',
        shortDesc: 'Acompanhamento de carreira docente, níveis, vencimentos e prioridades.',
        icon: MODULE_ICONS.funcional,
        badge: funcVenc,
        subTabs: [
          { id: 'geral', label: 'Visão Geral' },
          { id: 'categoria', label: 'Por Categoria' },
          { id: 'quadro', label: 'Quadro Completo' },
        ],
      },
      {
        id: 'relatorios',
        label: 'Relatórios & Cruzamentos',
        shortDesc: 'Dossiê individual por docente, cruzamento SCDP × SEI e impressão oficial A4.',
        icon: MODULE_ICONS.relatorios,
        subTabs: [
          { id: 'dossie', label: 'Dossiê por Docente' },
          { id: 'cruzamento', label: 'Cruzamento SCDP × SEI' },
          { id: 'pendencias', label: 'Pendências Consolidadas' },
          { id: 'impressao', label: 'Impressão Oficial A4' },
        ],
      },
      {
        id: 'planilhas',
        label: 'Planilhas & Base',
        shortDesc: 'Links das 5 planilhas Google Sheets, base unificada de docentes e ponte Apps Script.',
        icon: MODULE_ICONS.planilhas,
        subTabs: [
          { id: 'links', label: 'Links das Planilhas' },
          { id: 'docentes', label: 'Base Unificada de Docentes' },
          { id: 'appscript', label: 'Ponte Apps Script' },
        ],
      },
    ];
  }, [store, alerts.length]);

  /* ============================================================
     HANDLERS UNIFICADOS + PONTE SCDP <-> SEI
     ============================================================ */
  const handleEnviarScdpParaSei = useCallback(
    (scdpId: string) => {
      const scdp = store.scdp.find((p) => p.id === scdpId);
      if (!scdp) return;

      const existingKeys = new Set(store.sei.map((p) => chaveProcesso(p.numero)));
      let numeroSei = scdp.numero?.trim() || '';
      if (!numeroSei) {
        const ano = new Date().getFullYear();
        let seq = 180000 + store.sei.length + 1;
        do {
          numeroSei = `23069.${String(seq).padStart(6, '0')}/${ano}-01`;
          seq++;
        } while (existingKeys.has(chaveProcesso(numeroSei)));
      }

      const existing = store.sei.find((p) => chaveProcesso(p.numero) === chaveProcesso(numeroSei));
      if (existing) {
        navigate('sei', existing.encaminhado ? 'encaminhados' : 'ativos');
        notify('info', 'Já vinculado no SEI', `O processo ${existing.numero} já está no Acompanhamento SEI.`);
        return;
      }

      const assunto =
        scdp.tipo === 'prorrogacao'
          ? 'Pessoal: Prorrogação de Afastamento de Docente'
          : scdp.tipo === 'ferias'
            ? 'Pessoal: Alteração / Controle de Férias Docente'
            : `Pessoal: Afastamento de Docente (${scdp.local || 'SCDP'})`;

      const novoSei: ProcessoSEI = {
        id: Math.max(0, ...store.sei.map((p) => p.id)) + 1,
        numero: numeroSei,
        assunto,
        interessado: scdp.docenteNome.toUpperCase(),
        dataEntrada: hojeISO(),
        unidade: 'SSN',
        usuario: 'Integração SCDP',
        descricao: `Originado do Controle SCDP (PCDP ${scdp.pcdp || 'S/N'})`,
        situacao: 'Em andamento',
        pendencia: scdp.pendencia || 'Falta Ciência da Chefia',
        unidadeEncaminhar: 'DACQ/CPD',
        unidadeOrigem: 'SSN',
        linkDocumento: '',
        vistoSSN: true,
        cienciaChefia: false,
        cienciaInteressado: false,
        encaminhado: false,
        dataEncaminhamento: '',
        observacoes: `Integrado automaticamente da PCDP ${scdp.pcdp || 'S/N'} (${scdp.instituicao || scdp.local || 'SCDP'}).`,
        historico: [
          {
            data: hojeISO(),
            desc: `Processo criado no SEI via integração direta com SCDP (PCDP ${scdp.pcdp || 'S/N'})`,
            autor: 'Gestão Docente',
          },
        ],
      };

      setStore((prev) => ({
        ...prev,
        scdp: prev.scdp.map((item) =>
          item.id === scdp.id ? { ...item, numero: numeroSei } : item
        ),
        sei: [novoSei, ...prev.sei],
      }));

      navigate('sei', 'ativos');
      notify(
        'success',
        'Processo integrado ao SEI',
        `${numeroSei} criado para ${nomeVisivel(scdp.docenteNome)} e vinculado à PCDP ${scdp.pcdp || 'S/N'}.`
      );
    },
    [store.scdp, store.sei, navigate, notify]
  );

  const handleSaveScdp = useCallback(
    (proc: ProcessoSCDP, isNew: boolean) => {
      setStore((prev) => ({
        ...prev,
        scdp: isNew
          ? [proc, ...prev.scdp]
          : prev.scdp.map((item) => (item.id === proc.id ? proc : item)),
      }));
      notify('success', isNew ? 'Processo SCDP salvo' : 'Processo SCDP atualizado', nomeVisivel(proc.docenteNome));
    },
    [notify]
  );

  const handleDeleteScdp = useCallback(
    (id: string) => {
      setStore((prev) => ({ ...prev, scdp: prev.scdp.filter((p) => p.id !== id) }));
      notify('info', 'Registro removido', 'O registro foi excluído do Controle SCDP.');
    },
    [notify]
  );

  const handleAddDocente = useCallback(
    (doc: DocenteBase) => {
      if (store.docentes.some((d) => normNameKey(d.nome) === normNameKey(doc.nome))) {
        notify('warn', 'Docente já cadastrado', `${doc.nome} já consta na base unificada.`);
        return;
      }
      setStore((prev) => ({ ...prev, docentes: [...prev.docentes, doc] }));
      notify('success', 'Docente cadastrado', `${doc.nome} adicionado à base unificada.`);
    },
    [store.docentes, notify]
  );

  const handleEditDocente = useCallback(
    (originalDoc: DocenteBase, updatedDoc: DocenteBase, propagarNome: boolean) => {
      const oldKey = normNameKey(originalDoc.nome);
      const novoNomeLimpo = updatedDoc.nome.trim().toUpperCase();
      setStore((prev) => {
        const nextDocentes = prev.docentes.map((d) =>
          d.id === originalDoc.id ? updatedDoc : d
        );
        if (!propagarNome || oldKey === normNameKey(novoNomeLimpo)) {
          return { ...prev, docentes: nextDocentes };
        }

        const nextPlenarias: Record<string, PlenariaAnoDados> = {};
        for (const [ano, dados] of Object.entries(prev.plenarias)) {
          nextPlenarias[ano] = {
            ...dados,
            docentes: dados.docentes.map((p) =>
              normNameKey(p.nome) === oldKey
                ? { ...p, nome: substituirNomeMantendoSiape(p.nome, novoNomeLimpo) }
                : p
            ),
          };
        }

        return {
          ...prev,
          docentes: nextDocentes,
          scdp: prev.scdp.map((p) =>
            normNameKey(p.docenteNome) === oldKey
              ? { ...p, docenteNome: substituirNomeMantendoSiape(p.docenteNome, novoNomeLimpo) }
              : p
          ),
          sei: prev.sei.map((p) =>
            normNameKey(p.interessado) === oldKey
              ? { ...p, interessado: novoNomeLimpo }
              : p
          ),
          ementas: prev.ementas.map((e) =>
            normNameKey(e.docente) === oldKey
              ? { ...e, docente: substituirNomeMantendoSiape(e.docente, novoNomeLimpo) }
              : e
          ),
          funcional: prev.funcional.map((f) =>
            normNameKey(f.nome) === oldKey
              ? { ...f, nome: substituirNomeMantendoSiape(f.nome, novoNomeLimpo) }
              : f
          ),
          plenarias: nextPlenarias,
        };
      });
      notify(
        'success',
        'Cadastro atualizado',
        propagarNome
          ? `Dados de ${novoNomeLimpo} atualizados e propagados nos módulos.`
          : `Dados cadastrais de ${novoNomeLimpo} atualizados.`
      );
    },
    [notify]
  );

  const handleUpdateCpf = useCallback(
    (nome: string, cpf: string) => {
      const k = normNameKey(nome);
      setStore((prev) => ({
        ...prev,
        docentes: prev.docentes.map((d) => (normNameKey(d.nome) === k ? { ...d, cpf } : d)),
        scdp: prev.scdp.map((p) =>
          normNameKey(p.docenteNome) === k ? { ...p, cpf, siape: cpf } : p
        ),
      }));
      notify('success', 'CPF atualizado', `CPF atualizado para ${nomeVisivel(nome)}.`);
    },
    [notify]
  );

  const handleSyncScdpFromSei = useCallback(
    (scdp: ProcessoSCDP, novoStatus: ScdpStatus, novaPendencia: string) => {
      setStore((prev) => ({
        ...prev,
        scdp: prev.scdp.map((item) =>
          item.id === scdp.id
            ? {
                ...item,
                status: novoStatus,
                pendencia: novaPendencia,
                docForaPadrao: novoStatus === 'Concluído' ? false : item.docForaPadrao,
              }
            : item
        ),
      }));
      notify(
        'success',
        'SCDP atualizado pelo SEI',
        `PCDP ${scdp.pcdp || scdp.id} (${nomeVisivel(scdp.docenteNome)}) → ${novoStatus}.`
      );
    },
    [notify]
  );

  const handleCreateScdpFromSei = useCallback(
    (procSei: ProcessoSEI, textoExtra = ''): ProcessoSCDP | null => {
      const kSei = chaveProcesso(procSei.numero);
      const existing = store.scdp.find((p) => p.numero && chaveProcesso(p.numero) === kSei);
      if (existing) {
        notify(
          'info',
          'Já registrado no SCDP',
          `O processo ${procSei.numero} já está vinculado ao SCDP (${existing.pcdp || existing.id}).`
        );
        return existing;
      }

      const dados = extrairDadosScdpDeSei(procSei, store.docentes, textoExtra);
      const novoScdp: ProcessoSCDP = {
        ...dados,
        id: `SCDP-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      };

      setStore((prev) => {
        if (prev.scdp.some((p) => p.numero && chaveProcesso(p.numero) === kSei)) return prev;
        return { ...prev, scdp: [novoScdp, ...prev.scdp] };
      });
      emitirEventoEcossistema('scdp:created-from-sei', {
        numeroSei: procSei.numero,
        pcdp: novoScdp.pcdp,
        docente: novoScdp.docenteNome,
      });
      notify(
        'success',
        'Registro criado no SCDP',
        `${nomeVisivel(novoScdp.docenteNome)} (${novoScdp.tipo}${novoScdp.pcdp ? ` · PCDP ${novoScdp.pcdp}` : ''}) vinculado ao SEI ${procSei.numero}.`
      );
      return novoScdp;
    },
    [store.scdp, store.docentes, notify]
  );

  const handleAutoSyncScdpFromSei = useCallback(
    (procSei: ProcessoSEI, textoExtra = '', createIfMissing = true) => {
      const kSei = chaveProcesso(procSei.numero);
      const contexto = `${textoExtra} ${procSei.descricao}`;
      const txtNorm = normText(contexto);
      const mencaoDocForaPadrao =
        txtNorm.includes('fora do padrao') || txtNorm.includes('documentacao correta');

      let actionTaken: 'created' | 'updated' | null = null;
      let createdDocente = '';

      setStore((prev) => {
        const idx = prev.scdp.findIndex((p) => p.numero && chaveProcesso(p.numero) === kSei);
        if (idx >= 0) {
          const cur = prev.scdp[idx];
          const sug = sugerirSyncScdpPorAndamentoSEI(procSei, [cur], contexto);
          const nextStatus = sug ? sug.novoStatus : cur.status;
          const nextPend = sug ? sug.novaPendencia : cur.pendencia;
          const nextFora = mencaoDocForaPadrao ? true : nextStatus === 'Concluído' ? false : cur.docForaPadrao;
          if (
            nextStatus === cur.status &&
            nextPend === cur.pendencia &&
            nextFora === cur.docForaPadrao
          ) {
            return prev;
          }
          actionTaken = 'updated';
          const updatedItem: ProcessoSCDP = {
            ...cur,
            status: nextStatus,
            pendencia: nextPend,
            docForaPadrao: nextFora,
          };
          const nextScdp = [...prev.scdp];
          nextScdp[idx] = updatedItem;
          return { ...prev, scdp: nextScdp };
        }

        if (!createIfMissing || !isSeiRelacionadoScdp(procSei, textoExtra)) {
          return prev;
        }

        const dados = extrairDadosScdpDeSei(procSei, prev.docentes, textoExtra);
        const novoScdp: ProcessoSCDP = {
          ...dados,
          id: `SCDP-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        };
        actionTaken = 'created';
        createdDocente = nomeVisivel(novoScdp.docenteNome);
        return { ...prev, scdp: [novoScdp, ...prev.scdp] };
      });

      if (actionTaken === 'created') {
        emitirEventoEcossistema('scdp:created-from-sei', {
          numeroSei: procSei.numero,
          docente: createdDocente,
        });
        notify(
          'info',
          'SCDP criado automaticamente',
          `Novo registro SCDP gerado para ${createdDocente || procSei.numero} a partir do SEI.`
        );
      } else if (actionTaken === 'updated') {
        emitirEventoEcossistema('scdp:synced-from-sei', { numeroSei: procSei.numero });
        notify(
          'info',
          'SCDP sincronizado automaticamente',
          `Status do processo vinculado ao SEI ${procSei.numero} atualizado no Controle SCDP.`
        );
      }
    },
    [notify]
  );

  const handleSaveSei = useCallback(
    (proc: ProcessoSEI, isNew: boolean) => {
      setStore((prev) => ({
        ...prev,
        sei: isNew
          ? [proc, ...prev.sei]
          : prev.sei.map((item) => (item.id === proc.id ? proc : item)),
      }));
      notify('success', isNew ? 'Processo SEI cadastrado' : 'Processo SEI atualizado', proc.numero);
    },
    [notify]
  );

  const handleDeleteSei = useCallback(
    (id: number) => {
      setStore((prev) => ({ ...prev, sei: prev.sei.filter((p) => p.id !== id) }));
      notify('info', 'Processo SEI removido', 'Registro excluído do acompanhamento.');
    },
    [notify]
  );

  const handleSavePlenariaAno = useCallback((ano: string, dados: PlenariaAnoDados) => {
    setStore((prev) => ({
      ...prev,
      plenarias: { ...prev.plenarias, [ano]: dados },
    }));
  }, []);

  const handleCreatePlenariaAno = useCallback(
    (novoAno: string, copiarDeAno: string) => {
      setStore((prev) => {
        if (prev.plenarias[novoAno]) return prev;
        const origem = prev.plenarias[copiarDeAno];
        const docentesCopiados = (origem?.docentes || []).map((d) => ({
          ...d,
          presencas: {},
        }));
        return {
          ...prev,
          plenarias: {
            ...prev.plenarias,
            [novoAno]: { ano: novoAno, datas: [], docentes: docentesCopiados },
          },
        };
      });
      notify('success', `Exercício ${novoAno} criado`, 'Lista de docentes replicada sem marcações anteriores.');
    },
    [notify]
  );

  const handleToggleEmenta = useCallback(
    (target: EmentaVinculo, campo: 'enviou' | 'modelo', valor: 'Sim' | 'Não') => {
      setStore((prev) => ({
        ...prev,
        ementas: prev.ementas.map((item) => {
          if (
            item.semestre === target.semestre &&
            item.turma === target.turma &&
            item.docente === target.docente &&
            item.coddisc === target.coddisc
          ) {
            if (campo === 'enviou' && valor === 'Não') {
              return { ...item, enviou: 'Não', modelo: 'Não' };
            }
            return { ...item, [campo]: valor };
          }
          return item;
        }),
      }));
    },
    []
  );

  const handleAddEmenta = useCallback(
    (novo: EmentaVinculo) => {
      setStore((prev) => ({ ...prev, ementas: [novo, ...prev.ementas] }));
      notify('success', 'Vínculo adicionado', `${novo.coddisc} vinculado a ${nomeVisivel(novo.docente)}.`);
    },
    [notify]
  );

  const handleDeleteEmenta = useCallback(
    (target: EmentaVinculo) => {
      setStore((prev) => ({
        ...prev,
        ementas: prev.ementas.filter(
          (item) =>
            !(
              item.semestre === target.semestre &&
              item.turma === target.turma &&
              item.docente === target.docente &&
              item.coddisc === target.coddisc
            )
        ),
      }));
      notify('info', 'Vínculo removido', `${target.coddisc} removido de ${target.semestre}.`);
    },
    [notify]
  );

  const handleImportEmentasPlanejamento = useCallback(
    (novos: EmentaVinculo[]) => {
      const existentes = new Set(
        store.ementas.map(
          (e) => `${e.semestre}|${e.turma}|${normNameKey(e.docente)}|${e.coddisc.toUpperCase()}`
        )
      );
      const filtrados = novos.filter((n) => {
        const key = `${n.semestre}|${n.turma}|${normNameKey(n.docente)}|${n.coddisc.toUpperCase()}`;
        if (existentes.has(key)) return false;
        existentes.add(key);
        return true;
      });
      if (filtrados.length === 0) {
        notify('info', 'Nenhum vínculo novo', 'Todas as turmas importadas já constam no Controle de Ementas.');
        return;
      }
      setStore((prev) => ({ ...prev, ementas: [...filtrados, ...prev.ementas] }));
      notify(
        'success',
        'Planejamento importado',
        `${filtrados.length} disciplina(s) adicionada(s) ao Controle de Ementas.`
      );
    },
    [store.ementas, notify]
  );

  const handleRegistrarCobrancaEmentas = useCallback(
    (apenasSemestre?: string) => {
      const irregulares = coletarDocentesEmentasIrregulares(
        store.ementas,
        store.docentes,
        '2026.1',
        apenasSemestre
      );
      if (irregulares.length === 0) {
        notify('info', 'Sem pendências', 'Não há docentes com ementas irregulares no recorte selecionado.');
        return;
      }
      const keys = new Set<string>();
      for (const grp of irregulares) {
        for (const v of [...grp.faltandoEnvio, ...grp.foraModelo]) {
          keys.add(`${v.semestre}|${v.turma}|${normNameKey(v.docente)}|${v.coddisc.toUpperCase()}`);
        }
      }
      const dataHoje = hojeISO();
      setStore((prev) => ({
        ...prev,
        ementas: prev.ementas.map((item) => {
          const key = `${item.semestre}|${item.turma}|${normNameKey(item.docente)}|${item.coddisc.toUpperCase()}`;
          return keys.has(key) ? { ...item, cobrancaRegistradaEm: dataHoje } : item;
        }),
      }));
      notify(
        'success',
        'Cobrança registrada',
        `Data de cobrança (${dataHoje}) registrada para ${irregulares.length} docente(s).`
      );
    },
    [store.ementas, store.docentes, notify]
  );

  const handleReplicarSemestre = useCallback(
    (origem: string, destino: string) => {
      setStore((prev) => {
        const base = prev.ementas.filter((e) => e.semestre === origem);
        const novos: EmentaVinculo[] = base.map((e) => ({
          ...e,
          semestre: destino,
          enviou: 'Não',
          modelo: 'Não',
          cobrancaRegistradaEm: undefined,
        }));
        return { ...prev, ementas: [...novos, ...prev.ementas] };
      });
      notify('success', `Semestre ${destino} criado`, `Grade replicada a partir de ${origem}.`);
    },
    [notify]
  );

  const handleSaveFuncional = useCallback((doc: FuncionalDocente, originalNome?: string) => {
    setStore((prev) => {
      if (!originalNome) {
        return { ...prev, funcional: [...prev.funcional, doc] };
      }
      return {
        ...prev,
        funcional: prev.funcional.map((f) => (f.nome === originalNome ? doc : f)),
      };
    });
  }, []);

  const handleDeleteFuncional = useCallback(
    (nome: string) => {
      setStore((prev) => ({
        ...prev,
        funcional: prev.funcional.filter((f) => f.nome !== nome),
      }));
      notify('info', 'Registro funcional removido', nomeVisivel(nome));
    },
    [notify]
  );

  const handleUpdatePlanilha = useCallback((id: string, url: string, spreadsheetId: string) => {
    setStore((prev) => ({
      ...prev,
      planilhas: prev.planilhas.map((p) =>
        p.id === id
          ? {
              ...p,
              url,
              spreadsheetId,
              atualizacao: url ? 'Vinculada manualmente pelo usuário' : 'Configurar URL da planilha',
            }
          : p
      ),
    }));
  }, []);

  const handleAddEcossistemaModulo = useCallback(
    (mod: EcossistemaModuloExterno) => {
      setStore((prev) => ({
        ...prev,
        schemaVersion: ECOSYSTEM_SCHEMA_VERSION,
        ecossistemaModulos: [...(prev.ecossistemaModulos || DEFAULT_ECOSYSTEM_MODULES), mod],
      }));
      notify('success', 'Módulo acoplado ao ecossistema', `${mod.nome} vinculado via chave "${mod.chavePrimaria}".`);
    },
    [notify]
  );

  const handleImportEcossistemaPacote = useCallback(
    (res: ResultadoImportEcossistema, origemNome: string) => {
      setStore(res.nextStore);
      const total =
        res.docentesMesclados + res.seiAdicionados + res.scdpAdicionados + res.ementasAdicionadas;
      emitirEventoEcossistema('ecosystem:package-imported', {
        origemNome,
        total,
      });
      notify(
        'success',
        `Pacote importado (${origemNome})`,
        `${total} registro(s) mesclado(s) sem duplicidade (Docentes: ${res.docentesMesclados}, SEI: ${res.seiAdicionados}, SCDP: ${res.scdpAdicionados}, Ementas: ${res.ementasAdicionadas}).`
      );
    },
    [notify]
  );

  const openDefaultPrintForModule = useCallback(
    (mod: ModuleId) => {
      if (mod === 'scdp') setPrintPreviewConfig({ scope: 'scdp' });
      else if (mod === 'sei') setPrintPreviewConfig({ scope: 'sei' });
      else if (mod === 'plenarias') setPrintPreviewConfig({ scope: 'plenarias' });
      else if (mod === 'ementas') setPrintPreviewConfig({ scope: 'ementas' });
      else if (mod === 'funcional') setPrintPreviewConfig({ scope: 'funcional' });
      else if (mod === 'relatorios') {
        const sub = subTabsMap.relatorios;
        const scope: PrintScope =
          sub === 'dossie'
            ? 'dossie'
            : sub === 'cruzamento'
              ? 'cruzamento'
              : sub === 'pendencias'
                ? 'pendencias'
                : 'resumo';
        setPrintPreviewConfig({ scope });
      } else {
        setPrintPreviewConfig({ scope: 'resumo' });
      }
    },
    [subTabsMap]
  );

  const activeSubTab = subTabsMap[activeModule];

  return (
    <>
      <AppShell
        activeModule={activeModule}
        activeSubTab={activeSubTab}
        onSelectModule={(m) => setActiveModule(m)}
        onSelectSubTab={(tab) => setSubTabsMap((prev) => ({ ...prev, [activeModule]: tab }))}
        modules={modulesConfig}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onPrint={() => openDefaultPrintForModule(activeModule)}
        onResetDemo={() => setResetOpen(true)}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        totalDocentes={store.docentes.length}
        totalAlertas={alerts.length}
      >
        {activeModule === 'visao' && (
          <VisaoIntegradaView
            subTab={activeSubTab}
            store={store}
            onNavigate={navigate}
            onEnviarScdpParaSei={handleEnviarScdpParaSei}
            onOpenResumoPendencias={() => setResumoPendenciasOpen(true)}
            onCreateScdpFromSei={(proc) => handleCreateScdpFromSei(proc)}
          />
        )}

        {activeModule === 'scdp' && (
          <ScdpView
            subTab={activeSubTab}
            processos={store.scdp}
            seiList={store.sei}
            docentes={store.docentes}
            onSaveProcesso={handleSaveScdp}
            onDeleteProcesso={handleDeleteScdp}
            onAddDocente={handleAddDocente}
            onUpdateCpfDocente={handleUpdateCpf}
            onEnviarParaSei={handleEnviarScdpParaSei}
            onAbrirSei={(sei) => navigate('sei', sei.encaminhado ? 'encaminhados' : 'ativos')}
            onOpenPrintPreview={() => setPrintPreviewConfig({ scope: 'scdp' })}
            onNotify={notify}
          />
        )}

        {activeModule === 'sei' && (
          <SeiView
            subTab={activeSubTab}
            processos={store.sei}
            scdpList={store.scdp}
            docentes={store.docentes}
            unidadesUff={store.unidadesUff}
            onReplaceAllSei={(lista) => setStore((prev) => ({ ...prev, sei: lista }))}
            onSaveProcesso={handleSaveSei}
            onDeleteProcesso={handleDeleteSei}
            onAddDocenteQuick={(nome) =>
              handleAddDocente({
                id: `DOC-${Date.now()}`,
                nome,
                vinculo: 'efetivo',
                depto: 'Serviço Social - SSN',
              })
            }
            onAbrirScdp={() => navigate('scdp', 'geral')}
            onSyncScdpFromSei={handleSyncScdpFromSei}
            onCreateScdpFromSei={handleCreateScdpFromSei}
            onAutoSyncScdpFromSei={handleAutoSyncScdpFromSei}
            onOpenPrintPreview={() => setPrintPreviewConfig({ scope: 'sei' })}
            onNotify={notify}
          />
        )}

        {activeModule === 'plenarias' && (
          <PlenariaView
            subTab={activeSubTab}
            plenarias={store.plenarias}
            docentesBase={store.docentes}
            scdpList={store.scdp}
            seiList={store.sei}
            onSaveAno={handleSavePlenariaAno}
            onCreateAno={handleCreatePlenariaAno}
            onOpenPrintPreview={(opts) =>
              setPrintPreviewConfig({
                scope: 'plenarias',
                plenariaAno: opts.ano,
                plenariaGrupo: opts.grupo,
                plenariaIncludeStats: opts.includeStats,
              })
            }
            onNotify={notify}
          />
        )}

        {activeModule === 'ementas' && (
          <EmentasView
            subTab={activeSubTab}
            ementas={store.ementas}
            docentesBase={store.docentes}
            scdpList={store.scdp}
            onToggleCampo={handleToggleEmenta}
            onAddVinculo={handleAddEmenta}
            onImportPlanejamento={handleImportEmentasPlanejamento}
            onRegistrarCobranca={handleRegistrarCobrancaEmentas}
            onDeleteVinculo={handleDeleteEmenta}
            onReplicarSemestre={handleReplicarSemestre}
            onOpenPrintPreview={(semestre) =>
              setPrintPreviewConfig({ scope: 'ementas', semestre })
            }
            onNotify={notify}
          />
        )}

        {activeModule === 'funcional' && (
          <FuncionalView
            subTab={activeSubTab}
            funcional={store.funcional}
            docentesBase={store.docentes}
            onSaveDocenteFuncional={handleSaveFuncional}
            onDeleteDocenteFuncional={handleDeleteFuncional}
            onOpenPrintPreview={() => setPrintPreviewConfig({ scope: 'funcional' })}
            onNotify={notify}
          />
        )}

        {activeModule === 'relatorios' && (
          <RelatoriosView
            subTab={activeSubTab}
            store={store}
            onNavigate={navigate}
            onEnviarScdpParaSei={handleEnviarScdpParaSei}
            onCreateScdpFromSei={(proc) => handleCreateScdpFromSei(proc)}
            onOpenResumoPendencias={() => setResumoPendenciasOpen(true)}
            onOpenPrintPreview={(cfg) => setPrintPreviewConfig(cfg)}
          />
        )}

        {activeModule === 'planilhas' && (
          <PlanilhasView
            subTab={activeSubTab}
            store={store}
            onUpdatePlanilha={handleUpdatePlanilha}
            onAddDocente={handleAddDocente}
            onEditDocente={handleEditDocente}
            onDeleteDocente={(id) =>
              setStore((prev) => ({ ...prev, docentes: prev.docentes.filter((d) => d.id !== id) }))
            }
            onImportBackup={(nextStore) => {
              setStore(nextStore);
              notify('success', 'Backup restaurado', 'Base unificada carregada com sucesso.');
            }}
            onAddEcossistemaModulo={handleAddEcossistemaModulo}
            onImportEcossistemaPacote={handleImportEcossistemaPacote}
            onNavigate={(mod) => navigate(mod)}
            onNotify={notify}
          />
        )}
      </AppShell>

      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />

      {/* MODAL: Resumo de Pendências (E-mail Consolidado por Semestre + SCDP) */}
      {resumoPendenciasOpen && (
        <div
          className="gd-modal-backdrop no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="resumo-pendencias-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setResumoPendenciasOpen(false);
          }}
        >
          <div className="gd-modal-panel max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] text-xs">
            <div className="flex items-center justify-between border-b border-[var(--line-1)] px-5 py-4">
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-[var(--brand)]" aria-hidden="true" />
                <div>
                  <h3 id="resumo-pendencias-title" className="font-serif-title text-base font-bold text-[var(--ink-0)]">
                    Resumo de Pendências — Template de E-mail Consolidado
                  </h3>
                  <p className="text-[var(--ink-2)]">
                    Ementas pendentes/fora do modelo agrupadas por semestre e documentações SCDP fora do padrão.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setResumoPendenciasOpen(false)}
                aria-label="Fechar resumo de pendências"
                className="rounded p-1 text-[var(--ink-3)] hover:bg-[var(--paper-2)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div className="grid grid-cols-2 gap-3 divide-x divide-[var(--line-1)] border-b border-[var(--line-1)] pb-4 text-center sm:grid-cols-4">
                <div>
                  <div className="text-[11px] uppercase text-[var(--ink-3)]">Semestres</div>
                  <div className="mt-0.5 tabular-nums text-base font-bold text-[var(--ink-0)]">
                    {resumoPendencias.ementasPorSemestre.length}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] uppercase text-[var(--ink-3)]">SCDP Fora Padrão</div>
                  <div className="mt-0.5 tabular-nums text-base font-bold text-[var(--danger)]">
                    {resumoPendencias.scdpIrregulares.length}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] uppercase text-[var(--ink-3)]">Docentes Únicos</div>
                  <div className="mt-0.5 tabular-nums text-base font-bold text-[var(--brand)]">
                    {resumoPendencias.totalDocentesUnicos}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] uppercase text-[var(--ink-3)]">E-mails Mapeados</div>
                  <div className="mt-0.5 tabular-nums text-base font-bold text-[var(--ok)]">
                    {resumoPendencias.destinatarios.length}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-mono-code max-w-full truncate text-[11px] text-[var(--ink-2)]">
                  CCO: {resumoPendencias.destinatariosTexto || 'Nenhum e-mail cadastrado'}
                </div>
                <div className="flex flex-wrap gap-2">
                  <CopyActionButton
                    text={resumoPendencias.destinatariosTexto}
                    label="Copiar E-mails (CCO)"
                    copiedLabel="E-mails copiados"
                    disabled={!resumoPendencias.destinatarios.length}
                    onCopied={() =>
                      notify(
                        'success',
                        'E-mails copiados',
                        `${resumoPendencias.destinatarios.length} destinatário(s) copiado(s) para CCO.`
                      )
                    }
                  />
                  <CopyActionButton
                    text={resumoPendencias.corpo}
                    label="Copiar Template Completo"
                    copiedLabel="Template copiado"
                    variant="primary"
                    className="px-3.5 font-semibold"
                    onCopied={() =>
                      notify(
                        'success',
                        'Template copiado',
                        'Resumo consolidado por semestre e SCDP pronto para colar no e-mail.'
                      )
                    }
                  />
                </div>
              </div>

              <textarea
                readOnly
                rows={14}
                value={resumoPendencias.corpo}
                aria-label="Template de e-mail do resumo de pendências"
                className="font-mono-code w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] p-3 text-[11px] leading-relaxed text-[var(--ink-0)]"
              />
            </div>
          </div>
        </div>
      )}

      <CommandPaletteModal
        open={commandPaletteOpen}
        store={store}
        theme={theme}
        onClose={() => setCommandPaletteOpen(false)}
        onNavigate={navigate}
        onOpenResumoPendencias={() => setResumoPendenciasOpen(true)}
        onPrint={() => openDefaultPrintForModule(activeModule)}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
      />

      <PrintPreviewModal
        open={Boolean(printPreviewConfig)}
        store={store}
        initialConfig={printPreviewConfig || { scope: 'resumo' }}
        onClose={() => setPrintPreviewConfig(null)}
      />

      <ConfirmModal
        open={resetOpen}
        title="Restaurar dados iniciais"
        description="Esta ação restaura os dados demonstrativos originais de todos os 5 módulos e mantém a estrutura padrão do SSN/UFF. Deseja continuar?"
        confirmLabel="Restaurar"
        danger={false}
        onConfirm={() => {
          const fresh = createSeedStore();
          setStore(fresh);
          setResetOpen(false);
          notify('info', 'Base restaurada', 'Dados iniciais restaurados com sucesso.');
        }}
        onCancel={() => setResetOpen(false)}
      />
    </>
  );
}
