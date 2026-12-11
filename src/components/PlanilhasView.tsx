import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Code2,
  Download,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  Layers,
  Link2,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  DocenteBase,
  EcossistemaModuloExterno,
  GestaoStore,
  ModuleId,
  PlanilhaLink,
} from '../types/gestao';
import { hojeISO, mascararCPFInput, normNameKey, normText } from '../utils/domain';
import { parseSafeJson, sanitizeGestaoStore, sanitizeHttpUrl } from '../utils/security';
import {
  DEFAULT_ECOSYSTEM_MODULES,
  criarManifestoEcossistema,
  importarPacoteEcossistema,
  type EcossistemaPacoteImport,
  type ResultadoImportEcossistema,
} from '../utils/ecosystem';
import { ConfirmModal } from './ConfirmModal';
import { CopyActionButton } from './CopyActionButton';

interface PlanilhasViewProps {
  subTab: string;
  store: GestaoStore;
  onUpdatePlanilha: (id: string, url: string, spreadsheetId: string) => void;
  onAddDocente: (doc: DocenteBase) => void;
  onEditDocente: (originalDoc: DocenteBase, updatedDoc: DocenteBase, propagarNome: boolean) => void;
  onDeleteDocente: (id: string) => void;
  onImportBackup: (nextStore: GestaoStore) => void;
  onAddEcossistemaModulo?: (mod: EcossistemaModuloExterno) => void;
  onImportEcossistemaPacote?: (res: ResultadoImportEcossistema, origemNome: string) => void;
  onNavigate: (mod: ModuleId) => void;
  onNotify: (tipo: 'success' | 'error' | 'info' | 'warn', titulo: string, msg: string) => void;
}

function extractSheetId(input: string): string {
  const s = input.trim();
  const match = s.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match) return match[1];
  return s;
}

const UNIFIED_CODE_GS = `/**
 * Ponte Unificada & Roteador do Ecossistema — Gestão Docente (SSN · UFF)
 * Integra as 5 planilhas principais e permite acoplar apps externos via ?modulo=...
 */
function doGet(e) {
  const modulo = (e && e.parameter && e.parameter.modulo) || 'manifesto';
  const props = PropertiesService.getScriptProperties();
  const ids = {
    scdp: props.getProperty('SHEET_SCDP_ID') || '',
    sei: '1ZkVB2lGLsLEbOmERer8ip3nD2lKIKAph6663fzHErao',
    plenarias: props.getProperty('SHEET_PLENARIAS_ID') || '',
    ementas: props.getProperty('SHEET_EMENTAS_ID') || '',
    funcional: props.getProperty('SHEET_FUNCIONAL_ID') || '',
    ecossistema: props.getProperty('ECOSSISTEMA_EXTERNOS_JSON') || '[]'
  };
  return ContentService
    .createTextOutput(JSON.stringify({ ok: true, schemaVersion: 2, modulo, ids }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  return ContentService
    .createTextOutput(JSON.stringify({ ok: true, recebido: body.origemApp || 'externo', ts: new Date().toISOString() }))
    .setMimeType(ContentService.MimeType.JSON);
}`;

export const PlanilhasView: React.FC<PlanilhasViewProps> = ({
  subTab,
  store,
  onUpdatePlanilha,
  onAddDocente,
  onEditDocente,
  onDeleteDocente,
  onImportBackup,
  onAddEcossistemaModulo,
  onImportEcossistemaPacote,
  onNavigate,
  onNotify,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [urlInput, setUrlInput] = useState('');

  const [docSearch, setDocSearch] = useState('');
  const [novoNome, setNovoNome] = useState('');
  const [novoVinculo, setNovoVinculo] = useState<'efetivo' | 'substituto'>('efetivo');
  const [novoSiape, setNovoSiape] = useState('');
  const [novoCpf, setNovoCpf] = useState('');
  const [novoEmail, setNovoEmail] = useState('');

  const [editDocTarget, setEditDocTarget] = useState<DocenteBase | null>(null);
  const [editNome, setEditNome] = useState('');
  const [editVinculo, setEditVinculo] = useState<'efetivo' | 'substituto'>('efetivo');
  const [editSiape, setEditSiape] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPropagarNome, setEditPropagarNome] = useState(true);

  const [deleteDocTarget, setDeleteDocTarget] = useState<DocenteBase | null>(null);

  const [ecoNome, setEcoNome] = useState('');
  const [ecoDesc, setEcoDesc] = useState('');
  const [ecoChave, setEcoChave] = useState<EcossistemaModuloExterno['chavePrimaria']>('siape');
  const [ecoUrl, setEcoUrl] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const ecoFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editDocTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEditDocTarget(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editDocTarget]);

  const docentesFiltrados = useMemo(() => {
    const q = normText(docSearch);
    return store.docentes
      .filter((d) => !q || normText(d.nome).includes(q) || normText(d.siape || '').includes(q))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }, [store.docentes, docSearch]);

  function startEditPlanilha(p: PlanilhaLink) {
    setEditingId(p.id);
    setUrlInput(p.url || p.spreadsheetId || '');
  }

  function savePlanilha(p: PlanilhaLink) {
    const raw = urlInput.trim();
    if (!raw) {
      onUpdatePlanilha(p.id, '', '');
      setEditingId(null);
      return;
    }
    const id = extractSheetId(raw);
    const fullUrl = raw.startsWith('http')
      ? sanitizeHttpUrl(raw)
      : /^[a-zA-Z0-9_-]{8,}$/.test(id)
        ? `https://docs.google.com/spreadsheets/d/${id}/edit`
        : '';
    if (!fullUrl) {
      onNotify('warn', 'URL ou ID inválido', 'Informe uma URL http(s):// válida ou o ID da planilha Google.');
      return;
    }
    onUpdatePlanilha(p.id, fullUrl, id);
    setEditingId(null);
    onNotify('success', 'Link salvo', `Planilha "${p.nome}" vinculada com sucesso.`);
  }

  function submitDocente(e: React.FormEvent) {
    e.preventDefault();
    if (!novoNome.trim()) return;
    const cpfLimpo = novoCpf.replace(/\D/g, '').slice(0, 11);
    onAddDocente({
      id: `${novoVinculo === 'substituto' ? 'SUB' : 'DOC'}-${Date.now()}`,
      nome: novoNome.trim().toUpperCase(),
      siape: novoSiape.replace(/\D/g, ''),
      cpf: cpfLimpo || undefined,
      vinculo: novoVinculo,
      email: novoEmail.trim(),
      depto: 'Serviço Social - SSN',
    });
    setNovoNome('');
    setNovoSiape('');
    setNovoCpf('');
    setNovoEmail('');
  }

  function openEditDocente(d: DocenteBase) {
    setEditDocTarget(d);
    setEditNome(d.nome);
    setEditVinculo(d.vinculo);
    setEditSiape(d.siape || '');
    setEditEmail(d.email || '');
    setEditPropagarNome(true);
  }

  function submitEditDocente(e: React.FormEvent) {
    e.preventDefault();
    if (!editDocTarget || !editNome.trim()) return;
    const updated: DocenteBase = {
      ...editDocTarget,
      nome: editNome.trim().toUpperCase(),
      vinculo: editVinculo,
      siape: editSiape.replace(/\D/g, ''),
      email: editEmail.trim(),
    };
    const mudouNome = normNameKey(editDocTarget.nome) !== normNameKey(updated.nome);
    onEditDocente(editDocTarget, updated, editPropagarNome && mudouNome);
    setEditDocTarget(null);
  }

  function exportJsonBackup() {
    const blob = new Blob([JSON.stringify(store, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gestao_docente_backup_${hojeISO()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    onNotify('success', 'Backup exportado', 'Arquivo JSON da base unificada baixado.');
  }

  function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsedRaw = parseSafeJson(String(reader.result || ''));
        const sanitized = sanitizeGestaoStore(parsedRaw);
        if (!sanitized) {
          throw new Error('Estrutura inválida');
        }
        onImportBackup(sanitized);
      } catch {
        onNotify('error', 'Arquivo inválido', 'O JSON selecionado não corresponde a um backup do Gestão Docente.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  function exportManifestoEcossistema() {
    const manifesto = criarManifestoEcossistema(store);
    const blob = new Blob([JSON.stringify(manifesto, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ecossistema_ssn_manifesto_${hojeISO()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    onNotify('success', 'Manifesto exportado', 'Contrato JSON v2 de chaves compartilhadas baixado.');
  }

  function handleImportEcossistemaFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const raw = parseSafeJson<Partial<EcossistemaPacoteImport>>(String(reader.result || ''));
        if (!raw || typeof raw !== 'object' || (!raw.docentes && !raw.sei && !raw.scdp && !raw.ementas)) {
          throw new Error('Pacote incompatível');
        }
        const pacote: EcossistemaPacoteImport = {
          origemAppId: typeof raw.origemAppId === 'string' && raw.origemAppId.trim() ? raw.origemAppId.slice(0, 80) : `eco-${Date.now()}`,
          origemNome: typeof raw.origemNome === 'string' && raw.origemNome.trim() ? raw.origemNome.slice(0, 140) : 'Aplicativo Externo SSN',
          schemaVersion: Number(raw.schemaVersion || 2),
          exportadoEm: typeof raw.exportadoEm === 'string' ? raw.exportadoEm.slice(0, 40) : undefined,
          docentes: Array.isArray(raw.docentes) ? raw.docentes : [],
          scdp: Array.isArray(raw.scdp) ? raw.scdp : [],
          sei: Array.isArray(raw.sei) ? raw.sei : [],
          ementas: Array.isArray(raw.ementas) ? raw.ementas : [],
        };
        const res = importarPacoteEcossistema(store, pacote);
        onImportEcossistemaPacote?.(res, pacote.origemNome);
      } catch {
        onNotify(
          'error',
          'Pacote de ecossistema inválido',
          'O JSON deve conter docentes, sei, scdp ou ementas compatíveis com o contrato do SSN.'
        );
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  function submitNovoModuloEcossistema(e: React.FormEvent) {
    e.preventDefault();
    if (!ecoNome.trim() || !onAddEcossistemaModulo) return;
    const rawUrl = ecoUrl.trim();
    const safeUrl = rawUrl ? sanitizeHttpUrl(rawUrl) : '';
    if (rawUrl && !safeUrl) {
      onNotify('warn', 'URL inválida', 'Informe uma URL http:// ou https:// válida para o aplicativo externo.');
      return;
    }
    onAddEcossistemaModulo({
      id: `eco-${Date.now()}`,
      nome: ecoNome.trim(),
      categoria: 'academico',
      descricao: ecoDesc.trim() || 'Aplicativo departamental integrado via chave única.',
      chavePrimaria: ecoChave,
      url: safeUrl || undefined,
      status: safeUrl ? 'conectado' : 'preparado',
    });
    setEcoNome('');
    setEcoDesc('');
    setEcoUrl('');
  }

  const modulosEcossistema = store.ecossistemaModulos?.length
    ? store.ecossistemaModulos
    : DEFAULT_ECOSYSTEM_MODULES;

  return (
    <div className="space-y-5">
      {/* SUB-ABA: Links das 5 Planilhas Base */}
      {subTab === 'links' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-4 text-xs text-[var(--ink-2)]">
            <p>
              Todos os 5 projetos Apps Script originais utilizam planilhas Google Sheets como referência. Esta aba mantém apenas links rápidos de consulta (somente leitura) para abrir as planilhas originais; a planilha de{' '}
              <strong className="text-[var(--ink-0)]">Acompanhamento SEI</strong> já possui o ID oficial vinculado.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {store.planilhas.map((p) => {
              const isEditing = editingId === p.id;
              const safeUrl = sanitizeHttpUrl(p.url);
              return (
                <section
                  key={p.id}
                  className="gd-surface-card flex flex-col justify-between rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-5 text-xs"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <FileSpreadsheet className="h-4 w-4 text-[var(--brand)]" />
                        <h3 className="font-serif-title text-base font-bold text-[var(--ink-0)]">
                          {p.nome}
                        </h3>
                      </div>
                      <span
                        className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider"
                        style={{
                          color: safeUrl ? 'var(--ok)' : 'var(--warn)',
                        }}
                      >
                        <span
                          className="gd-status-dot"
                          style={{ background: safeUrl ? 'var(--ok)' : 'var(--warn)' }}
                        />
                        {safeUrl ? 'Vinculada' : 'Configurar URL'}
                      </span>
                    </div>

                    <div className="mt-1 font-medium text-[var(--ink-1)]">{p.tituloPlanilha}</div>
                    <p className="mt-1 text-[var(--ink-2)]">{p.descricao}</p>

                    <div className="mt-3 font-mono-code text-[11px] text-[var(--ink-3)]">
                      Abas: <span className="text-[var(--ink-1)]">{p.abas.join(' · ')}</span>
                    </div>

                    {p.spreadsheetId && !isEditing && (
                      <div className="mt-2 font-mono-code text-[11px] text-[var(--ink-3)] break-all">
                        ID: {p.spreadsheetId}
                      </div>
                    )}

                    {isEditing && (
                      <div className="mt-3 flex gap-2">
                        <input
                          value={urlInput}
                          onChange={(e) => setUrlInput(e.target.value)}
                          placeholder="Cole a URL do Google Sheets ou apenas o ID..."
                          aria-label={`URL ou ID da planilha ${p.nome}`}
                          className="font-mono-code flex-1 rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-1.5"
                        />
                        <button
                          type="button"
                          onClick={() => savePlanilha(p)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand)] px-3 py-1.5 font-semibold text-white"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Salvar
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line-1)] pt-3">
                    <button
                      type="button"
                      onClick={() => onNavigate(p.modulo)}
                      className="font-semibold text-[var(--brand)] hover:underline"
                    >
                      Abrir módulo no painel
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => (isEditing ? setEditingId(null) : startEditPlanilha(p))}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-2.5 py-1.5 font-medium text-[var(--ink-1)] hover:bg-[var(--paper-2)]"
                      >
                        <Link2 className="h-3 w-3" />
                        {isEditing ? 'Cancelar' : safeUrl ? 'Editar link' : 'Vincular link'}
                      </button>

                      {safeUrl && (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand)] px-3 py-1.5 font-semibold text-white hover:opacity-90"
                        >
                          Abrir Planilha
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>
                </section>
              );
            })}
          </div>

          {/* Guia de Padronização das Planilhas (3 Regras Estruturais) */}
          <section className="gd-surface-card rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-5 text-xs">
            <div className="flex items-center gap-2 border-b border-[var(--line-1)] pb-3">
              <ShieldCheck className="h-4 w-4 text-[var(--brand)]" />
              <h3 className="font-serif-title text-base font-bold text-[var(--ink-0)]">
                Guia de Padronização das Planilhas (Chaves Integradas)
              </h3>
            </div>
            <div className="mt-4 grid grid-cols-1 divide-y divide-[var(--line-1)] md:grid-cols-3 md:divide-x md:divide-y-0">
              <div className="pb-3 md:pb-0 md:pr-5">
                <div className="font-semibold text-[var(--ink-0)]">1. Chave Primária por SIAPE</div>
                <p className="mt-1 leading-relaxed text-[var(--ink-2)]">
                  Adote o número <strong className="font-mono-code">SIAPE</strong> como identificador único em Ementas, SCDP, Funcional e Plenárias para impedir falhas por mudança de sobrenome ou abreviações.
                </p>
              </div>
              <div className="py-3 md:px-5 md:py-0">
                <div className="font-semibold text-[var(--ink-0)]">2. Nº SEI Formatado como Texto</div>
                <p className="mt-1 leading-relaxed text-[var(--ink-2)]">
                  Mantenha a coluna <strong className="font-mono-code">Nº SEI</strong> formatada como Texto puro (<span className="font-mono-code">23069.XXXXXX/AAAA-DV</span>) para evitar conversão científica nas planilhas.
                </p>
              </div>
              <div className="pt-3 md:pl-5 md:pt-0">
                <div className="font-semibold text-[var(--ink-0)]">3. Vocabulário Único de Status</div>
                <p className="mt-1 leading-relaxed text-[var(--ink-2)]">
                  Padronize colunas booleanas em Ementas (<strong className="font-mono-code">Sim</strong> / <strong className="font-mono-code">Não</strong>) e estados do SCDP (<strong className="font-mono-code">Em análise · Pendente · Concluído · Cancelado</strong>).
                </p>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* SUB-ABA: Base Unificada de Docentes */}
      {subTab === 'docentes' && (
        <div className="space-y-4">
          <form
            onSubmit={submitDocente}
            className="space-y-3 rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-4 text-xs"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-4">
                <label className="mb-1 block font-semibold" htmlFor="base-doc-nome">
                  Novo Docente na Base Unificada *
                </label>
                <input
                  id="base-doc-nome"
                  value={novoNome}
                  onChange={(e) => setNovoNome(e.target.value)}
                  placeholder="NOME COMPLETO"
                  className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block font-semibold" htmlFor="base-doc-siape">
                  SIAPE
                </label>
                <input
                  id="base-doc-siape"
                  value={novoSiape}
                  onChange={(e) => setNovoSiape(e.target.value)}
                  placeholder="2100000"
                  className="font-mono-code w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block font-semibold" htmlFor="base-doc-cpf">
                  CPF (apenas inclusão)
                </label>
                <input
                  id="base-doc-cpf"
                  value={novoCpf}
                  onChange={(e) => setNovoCpf(mascararCPFInput(e.target.value))}
                  placeholder="000.000.000-00"
                  className="font-mono-code w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block font-semibold" htmlFor="base-doc-vinc">
                  Vínculo
                </label>
                <select
                  id="base-doc-vinc"
                  value={novoVinculo}
                  onChange={(e) => setNovoVinculo(e.target.value as 'efetivo' | 'substituto')}
                  className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                >
                  <option value="efetivo">Efetivo</option>
                  <option value="substituto">Substituto</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block font-semibold" htmlFor="base-doc-email">
                  E-mail UFF
                </label>
                <input
                  id="base-doc-email"
                  type="email"
                  value={novoEmail}
                  onChange={(e) => setNovoEmail(e.target.value)}
                  placeholder="nome@id.uff.br"
                  className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line-1)] pt-2.5">
              <p className="text-[11px] text-[var(--ink-3)]">
                Por privacidade (LGPD), o CPF é aceito apenas no momento da inclusão inicial e não é exibido na tabela da Base Unificada.
              </p>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--brand)] px-4 py-2 font-semibold text-white hover:opacity-90"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Incluir Docente
              </button>
            </div>
          </form>

          <div className="rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-3)]" />
                <input
                  type="search"
                  value={docSearch}
                  onChange={(e) => setDocSearch(e.target.value)}
                  placeholder="Filtrar docentes..."
                  aria-label="Filtrar base de docentes"
                  className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] py-2 pl-9 pr-3 text-xs"
                />
              </div>
              <span className="text-xs text-[var(--ink-2)]">
                Total exibido: <strong className="tabular-nums">{docentesFiltrados.length}</strong>
              </span>
            </div>

            <div className="max-h-[55vh] overflow-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--line-1)] text-[11px] uppercase text-[var(--ink-2)]">
                    <th className="py-2 pr-3">Nome</th>
                    <th className="py-2 pr-3">Vínculo</th>
                    <th className="py-2 pr-3">E-mail UFF</th>
                    <th className="py-2 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line-1)]">
                  {docentesFiltrados.map((d) => (
                    <tr key={d.id} className="hover:bg-[var(--paper-2)]/35">
                      <td className="py-2 pr-3 font-semibold text-[var(--ink-0)]">{d.nome}</td>
                      <td className="py-2 pr-3 capitalize text-[var(--ink-2)]">{d.vinculo}</td>
                      <td className="py-2 pr-3 text-[var(--ink-2)]">{d.email || '—'}</td>
                      <td className="py-2 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditDocente(d)}
                            aria-label={`Editar ${d.nome}`}
                            title="Editar nome, vínculo, SIAPE ou e-mail"
                            className="rounded p-1 text-[var(--ink-2)] hover:bg-[var(--paper-2)] hover:text-[var(--brand)]"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteDocTarget(d)}
                            aria-label={`Excluir ${d.nome}`}
                            className="rounded p-1 text-[var(--danger)] hover:bg-[var(--danger-bg)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUB-ABA: Ponte Apps Script & Backup JSON */}
      {subTab === 'appscript' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <section className="rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-5 text-xs lg:col-span-7">
            <div className="flex items-center justify-between border-b border-[var(--line-1)] pb-3">
              <div className="flex items-center gap-2">
                <Code2 className="h-4 w-4 text-[var(--brand)]" />
                <h3 className="font-serif-title text-base font-bold text-[var(--ink-0)]">
                  Ponte Code.gs Unificada (Google Apps Script)
                </h3>
              </div>
              <CopyActionButton
                text={UNIFIED_CODE_GS}
                label="Copiar"
                copiedLabel="Copiado"
                onCopied={() =>
                  onNotify('success', 'Código copiado', 'Snippet Code.gs copiado para a área de transferência.')
                }
              />
            </div>
            <pre className="font-mono-code mt-3 overflow-x-auto rounded-lg bg-[var(--paper-2)] p-3.5 text-[11px] leading-relaxed text-[var(--ink-0)]">
              {UNIFIED_CODE_GS}
            </pre>
          </section>

          <section className="space-y-4 rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-5 text-xs lg:col-span-5">
            <h3 className="font-serif-title text-base font-bold text-[var(--ink-0)]">
              Portabilidade & Backup Completo
            </h3>
            <p className="text-[var(--ink-2)]">
              Exporte ou restaure todos os dados locais da plataforma (SCDP, SEI, Plenárias, Ementas, Funcional, Docentes e Links das Planilhas) em um único arquivo JSON.
            </p>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={exportJsonBackup}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--brand)] px-4 py-2.5 font-semibold text-white hover:opacity-90"
              >
                <Download className="h-4 w-4" />
                Exportar Backup Completo (.json)
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                onChange={handleImportFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-[var(--line-2)] bg-[var(--paper-0)] px-4 py-2.5 font-medium text-[var(--ink-0)] hover:bg-[var(--paper-2)]"
              >
                <Upload className="h-4 w-4 text-[var(--brand)]" />
                Importar Backup (.json)
              </button>
            </div>
          </section>

          {/* Ecossistema Departamental — Preparação para Integração de Outros Aplicativos */}
          <section className="space-y-4 rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-5 text-xs lg:col-span-12">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line-1)] pb-3">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-[var(--brand)]" />
                <div>
                  <h3 className="font-serif-title text-base font-bold text-[var(--ink-0)]">
                    Ecossistema Departamental — Integração com Outros Aplicativos
                  </h3>
                  <p className="text-[var(--ink-2)]">
                    Arquitetura preparada (Schema v{store.schemaVersion || 2}) para conectar novos sistemas do departamento usando chaves estrangeiras compartilhadas (<span className="font-mono-code">siape · numeroSei · email · semestre</span>).
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={exportManifestoEcossistema}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-1.5 font-medium text-[var(--ink-1)] hover:bg-[var(--paper-2)]"
                >
                  <Download className="h-3.5 w-3.5 text-[var(--brand)]" />
                  Exportar Manifesto (.json)
                </button>
                <input
                  ref={ecoFileInputRef}
                  type="file"
                  accept="application/json"
                  onChange={handleImportEcossistemaFile}
                  className="hidden"
                />
                {onImportEcossistemaPacote && (
                  <button
                    type="button"
                    onClick={() => ecoFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--brand)] px-3 py-1.5 font-semibold text-white hover:opacity-90"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Importar Pacote de Outro App (.json)
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 divide-y divide-[var(--line-1)] md:grid-cols-3 md:divide-x md:divide-y-0">
              {modulosEcossistema.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-col justify-between py-3 md:px-4 md:py-1 first:md:pl-0 last:md:pr-0"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--ink-0)]">{m.nome}</span>
                      <span
                        className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider"
                        style={{
                          color: m.status === 'conectado' ? 'var(--ok)' : 'var(--info)',
                        }}
                      >
                        <span
                          className="gd-status-dot"
                          style={{ background: m.status === 'conectado' ? 'var(--ok)' : 'var(--info)' }}
                        />
                        {m.status === 'conectado' ? 'Conectado' : 'Mapeado'}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-[var(--ink-2)]">{m.descricao}</p>
                  </div>
                  <div className="mt-2.5 font-mono-code text-[11px] text-[var(--ink-3)]">
                    Chave: <strong className="text-[var(--brand)]">{m.chavePrimaria}</strong>
                    {m.url ? ` · ${m.url}` : ''}
                  </div>
                </div>
              ))}
            </div>

            {onAddEcossistemaModulo && (
              <form
                onSubmit={submitNovoModuloEcossistema}
                className="grid grid-cols-1 gap-2.5 border-t border-[var(--line-1)] pt-4 sm:grid-cols-12"
              >
                <input
                  value={ecoNome}
                  onChange={(e) => setEcoNome(e.target.value)}
                  placeholder="Nome do outro app (ex.: Coordenação de Estágio)"
                  aria-label="Nome do módulo do ecossistema"
                  className="rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-1.5 sm:col-span-3"
                  required
                />
                <input
                  value={ecoDesc}
                  onChange={(e) => setEcoDesc(e.target.value)}
                  placeholder="Finalidade / dados integrados"
                  aria-label="Descrição do módulo do ecossistema"
                  className="rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-1.5 sm:col-span-4"
                />
                <select
                  value={ecoChave}
                  onChange={(e) =>
                    setEcoChave(e.target.value as EcossistemaModuloExterno['chavePrimaria'])
                  }
                  aria-label="Chave primária compartilhada"
                  className="rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-1.5 sm:col-span-2"
                >
                  <option value="siape">Chave: siape</option>
                  <option value="numeroSei">Chave: numeroSei</option>
                  <option value="email">Chave: email</option>
                  <option value="semestre">Chave: semestre</option>
                </select>
                <input
                  value={ecoUrl}
                  onChange={(e) => setEcoUrl(e.target.value)}
                  placeholder="URL Web App (opcional)"
                  aria-label="Endpoint do aplicativo externo"
                  className="rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-1.5 sm:col-span-2"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-lg bg-[var(--brand)] px-3 py-1.5 font-semibold text-white sm:col-span-1"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Acoplar
                </button>
              </form>
            )}
          </section>
        </div>
      )}

      {/* Modal Editar Dados do Docente */}
      {editDocTarget && (
        <div
          className="gd-modal-backdrop no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-doc-title"
        >
          <div className="gd-modal-panel w-full max-w-md rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)]">
            <div className="flex items-center justify-between border-b border-[var(--line-1)] px-5 py-4">
              <h3 id="edit-doc-title" className="font-serif-title text-base font-bold text-[var(--ink-0)]">
                Editar Dados do Docente
              </h3>
              <button
                type="button"
                onClick={() => setEditDocTarget(null)}
                aria-label="Fechar edição de docente"
                className="rounded p-1 text-[var(--ink-3)] hover:bg-[var(--paper-2)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={submitEditDocente} className="space-y-3 p-5 text-xs">
              <div>
                <label className="mb-1 block font-semibold" htmlFor="edit-doc-nome">
                  Nome Completo *
                </label>
                <input
                  id="edit-doc-nome"
                  value={editNome}
                  onChange={(e) => setEditNome(e.target.value)}
                  required
                  className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold" htmlFor="edit-doc-vinc">
                    Vínculo
                  </label>
                  <select
                    id="edit-doc-vinc"
                    value={editVinculo}
                    onChange={(e) => setEditVinculo(e.target.value as 'efetivo' | 'substituto')}
                    className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                  >
                    <option value="efetivo">Efetivo</option>
                    <option value="substituto">Substituto</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold" htmlFor="edit-doc-siape">
                    SIAPE
                  </label>
                  <input
                    id="edit-doc-siape"
                    value={editSiape}
                    onChange={(e) => setEditSiape(e.target.value)}
                    placeholder="2100000"
                    className="font-mono-code w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-semibold" htmlFor="edit-doc-email">
                  E-mail UFF
                </label>
                <input
                  id="edit-doc-email"
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  placeholder="nome@id.uff.br"
                  className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                />
              </div>

              <label className="flex items-start gap-2 rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] p-2.5 text-[11px] text-[var(--ink-1)]">
                <input
                  type="checkbox"
                  checked={editPropagarNome}
                  onChange={(e) => setEditPropagarNome(e.target.checked)}
                  className="mt-0.5 h-3.5 w-3.5 accent-[var(--brand)]"
                />
                <span>
                  Atualizar nome nos módulos vinculados (SCDP, SEI, Plenárias, Ementas e Funcional) em caso de alteração cadastral (ex.: casamento).
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditDocTarget(null)}
                  className="rounded-lg border border-[var(--line-2)] px-4 py-2"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[var(--brand)] px-4 py-2 font-semibold text-white"
                >
                  Salvar Alterações
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteDocTarget)}
        title="Remover docente da base unificada"
        description={
          deleteDocTarget
            ? `Confirma a remoção de ${deleteDocTarget.nome} da lista unificada de docentes?`
            : ''
        }
        confirmLabel="Remover"
        onConfirm={() => {
          if (deleteDocTarget) onDeleteDocente(deleteDocTarget.id);
          setDeleteDocTarget(null);
        }}
        onCancel={() => setDeleteDocTarget(null)}
      />
    </div>
  );
};
