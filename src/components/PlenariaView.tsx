import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarPlus,
  CheckCircle2,
  Download,
  Plane,
  Printer,
  RotateCcw,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  DocenteBase,
  PlenariaAnoDados,
  PlenariaDocente,
  PlenariaStatusCode,
  ProcessoSCDP,
  ProcessoSEI,
} from '../types/gestao';
import {
  PLENARIA_STATUS,
  calcMeetingStats,
  calcPersonStats,
  detectJustifiedStatus,
  fmtDataPontoBR,
  hojeISO,
  nomeVisivel,
  normNameKey,
  sugerirLicencasPlenariaDeScdp,
} from '../utils/domain';
import { exportarPlenariasXlsx } from '../utils/exportUtils';
import { ConfirmModal } from './ConfirmModal';

interface PlenariaViewProps {
  subTab: string;
  plenarias: Record<string, PlenariaAnoDados>;
  docentesBase: DocenteBase[];
  scdpList: ProcessoSCDP[];
  seiList: ProcessoSEI[];
  onSaveAno: (ano: string, dados: PlenariaAnoDados) => void;
  onCreateAno: (novoAno: string, copiarDeAno: string) => void;
  onOpenPrintPreview: (opts: {
    ano: string;
    grupo: 'todos' | 'efetivos' | 'substitutos';
    includeStats: boolean;
  }) => void;
  onNotify: (tipo: 'success' | 'error' | 'info' | 'warn', titulo: string, msg: string) => void;
}

const MOTIVOS_INATIVACAO = [
  'Mudança de semestre',
  'Remoção',
  'Aposentadoria',
  'Outro',
];

export const PlenariaView: React.FC<PlenariaViewProps> = ({
  subTab,
  plenarias,
  docentesBase,
  scdpList,
  seiList,
  onSaveAno,
  onCreateAno,
  onOpenPrintPreview,
  onNotify,
}) => {
  const anosDisponiveis = useMemo(() => Object.keys(plenarias).sort().reverse(), [plenarias]);
  const [anoSelecionado, setAnoSelecionado] = useState<string>(anosDisponiveis[0] || '2026');

  const dadosAno = plenarias[anoSelecionado] || plenarias[anosDisponiveis[0]];

  // Chamada Rápida states
  const [reuniaoChamada, setReuniaoChamada] = useState<string>(dadosAno?.datas[0] || '');
  const [textoPresentes, setTextoPresentes] = useState('');
  const [textoJustificadas, setTextoJustificadas] = useState('');
  const [marcarRestanteAusente, setMarcarRestanteAusente] = useState(true);
  const [incluirSubstitutos, setIncluirSubstitutos] = useState(true);
  const [naoEncontrados, setNaoEncontrados] = useState<string[]>([]);

  // Modais
  const [newYearOpen, setNewYearOpen] = useState(false);
  const [novoAnoInput, setNovoAnoInput] = useState(String(Number(anosDisponiveis[0] || 2026) + 1));
  const [copiarDe, setCopiarDe] = useState(anosDisponiveis[0] || '2026');

  const [newMeetingOpen, setNewMeetingOpen] = useState(false);
  const [novaDataInput, setNovaDataInput] = useState('');

  const [newPersonOpen, setNewPersonOpen] = useState(false);
  const [novaPessoaNome, setNovaPessoaNome] = useState('');
  const [novaPessoaSub, setNovaPessoaSub] = useState(false);

  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [printGrupo, setPrintGrupo] = useState<'todos' | 'efetivos' | 'substitutos'>('todos');
  const [printIncludeStats, setPrintIncludeStats] = useState(true);

  const [syncScdpOpen, setSyncScdpOpen] = useState(false);
  const [removeMeetingKey, setRemoveMeetingKey] = useState<string | null>(null);

  const [deactivateTarget, setDeactivateTarget] = useState<PlenariaDocente | null>(null);
  const [inativoDataISO, setInativoDataISO] = useState<string>(hojeISO());
  const [inativoMotivo, setInativoMotivo] = useState<string>(MOTIVOS_INATIVACAO[0]);

  const [reactivateTarget, setReactivateTarget] = useState<PlenariaDocente | null>(null);
  const [reactivateSubstituto, setReactivateSubstituto] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNewYearOpen(false);
        setNewMeetingOpen(false);
        setNewPersonOpen(false);
        setPrintModalOpen(false);
        setSyncScdpOpen(false);
        setDeactivateTarget(null);
        setReactivateTarget(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const effectiveMeeting = dadosAno?.datas.includes(reuniaoChamada)
    ? reuniaoChamada
    : dadosAno?.datas[0] || '';

  const efetivos = useMemo(
    () =>
      (dadosAno?.docentes || [])
        .filter((d) => !d.substituto)
        .sort((a, b) => nomeVisivel(a.nome).localeCompare(nomeVisivel(b.nome), 'pt-BR')),
    [dadosAno]
  );

  const substitutos = useMemo(
    () =>
      (dadosAno?.docentes || [])
        .filter((d) => d.substituto)
        .sort((a, b) => nomeVisivel(a.nome).localeCompare(nomeVisivel(b.nome), 'pt-BR')),
    [dadosAno]
  );

  const sugestoesLicencas = useMemo(
    () => (dadosAno ? sugerirLicencasPlenariaDeScdp(dadosAno, scdpList, seiList) : []),
    [dadosAno, scdpList, seiList]
  );

  const rankingFaltas = useMemo(() => {
    if (!dadosAno) return [];
    return dadosAno.docentes
      .map((p) => ({ nome: nomeVisivel(p.nome), substituto: p.substituto, ...calcPersonStats(p, dadosAno.datas) }))
      .filter((r) => r.faltas > 0)
      .sort((a, b) => b.faltas - a.faltas || a.nome.localeCompare(b.nome))
      .slice(0, 12);
  }, [dadosAno]);

  if (!dadosAno) {
    return (
      <div className="rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-8 text-center text-xs text-[var(--ink-2)]">
        Nenhum ano letivo configurado nas plenárias.
      </div>
    );
  }

  function updateCell(docenteNome: string, dataCol: string, code: PlenariaStatusCode) {
    const nextDocentes = dadosAno.docentes.map((p) =>
      p.nome === docenteNome ? { ...p, presencas: { ...p.presencas, [dataCol]: code } } : p
    );
    onSaveAno(dadosAno.ano, { ...dadosAno, docentes: nextDocentes });
  }

  function handleAddMeeting(e: React.FormEvent) {
    e.preventDefault();
    const label = novaDataInput.trim().toUpperCase();
    if (!label) return;
    if (dadosAno.datas.includes(label)) {
      onNotify('warn', 'Reunião já existente', `A coluna "${label}" já existe em ${dadosAno.ano}.`);
      return;
    }
    onSaveAno(dadosAno.ano, { ...dadosAno, datas: [...dadosAno.datas, label] });
    setReuniaoChamada(label);
    setNovaDataInput('');
    setNewMeetingOpen(false);
    onNotify('success', 'Reunião adicionada', `Coluna "${label}" criada em ${dadosAno.ano}.`);
  }

  function handleAddPerson(e: React.FormEvent) {
    e.preventDefault();
    const nome = novaPessoaNome.trim().toUpperCase();
    if (!nome) return;
    const baseMatch = docentesBase.find((d) => normNameKey(d.nome) === normNameKey(nome));
    const storedName = baseMatch?.siape ? `${nome} (SIAPE ${baseMatch.siape})` : nome;
    if (dadosAno.docentes.some((d) => normNameKey(d.nome) === normNameKey(storedName))) {
      onNotify('warn', 'Docente já cadastrado', `${nomeVisivel(storedName)} já consta nesta lista.`);
      return;
    }
    const novaPessoa: PlenariaDocente = {
      nome: storedName,
      substituto: novaPessoaSub,
      presencas: {},
    };
    onSaveAno(dadosAno.ano, { ...dadosAno, docentes: [...dadosAno.docentes, novaPessoa] });
    setNovaPessoaNome('');
    setNewPersonOpen(false);
    onNotify('success', 'Docente adicionado', `${nomeVisivel(storedName)} incluído em ${dadosAno.ano}.`);
  }

  function applyChamadaRapida(e: React.FormEvent) {
    e.preventDefault();
    if (!effectiveMeeting) {
      onNotify('warn', 'Selecione uma reunião', 'Adicione ou selecione uma reunião antes de lançar a chamada.');
      return;
    }

    const linesPresentes = textoPresentes
      .split(/\r?\n|[,;]/)
      .map((s) => s.trim())
      .filter(Boolean);

    const linesJust = textoJustificadas
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);

    const unmatched: string[] = [];
    const matchedMap = new Map<string, PlenariaStatusCode>();

    const findPerson = (rawName: string) => {
      const k = normNameKey(rawName);
      if (!k) return null;
      return (
        dadosAno.docentes.find((d) => {
          if (!incluirSubstitutos && d.substituto) return false;
          const dk = normNameKey(d.nome);
          return dk === k || dk.includes(k) || k.includes(dk);
        }) || null
      );
    };

    linesPresentes.forEach((raw) => {
      const p = findPerson(raw);
      if (p) matchedMap.set(p.nome, 'PRESENTE');
      else unmatched.push(raw);
    });

    linesJust.forEach((raw) => {
      const [nomePart, motivoPart = ''] = raw.split(/[-:–—|]/, 2);
      const p = findPerson(nomePart);
      if (p) matchedMap.set(p.nome, detectJustifiedStatus(motivoPart || raw));
      else unmatched.push(raw);
    });

    const nextDocentes = dadosAno.docentes.map((p) => {
      if (p.inativoEm) return p;
      if (!incluirSubstitutos && p.substituto) return p;
      const explicit = matchedMap.get(p.nome);
      if (explicit) {
        return { ...p, presencas: { ...p.presencas, [effectiveMeeting]: explicit } };
      }
      if (marcarRestanteAusente) {
        const cur = p.presencas[effectiveMeeting] || '';
        const isKeep =
          cur === 'LICENÇA MÉDICA' ||
          cur === 'LICENÇA CAPACITAÇÃO' ||
          cur === 'AFASTAMENTO PÓS-DOUTORADO' ||
          cur === 'LICENÇA PRÊMIO';
        if (!isKeep) {
          return { ...p, presencas: { ...p.presencas, [effectiveMeeting]: 'AUSENTE' as PlenariaStatusCode } };
        }
      }
      return p;
    });

    setNaoEncontrados(unmatched);
    onSaveAno(dadosAno.ano, { ...dadosAno, docentes: nextDocentes });
    onNotify(
      'success',
      'Chamada registrada',
      `${matchedMap.size} presença(s)/justificativa(s) lançada(s) em ${effectiveMeeting}.`
    );
  }

  function clearReuniaoChamada() {
    if (!effectiveMeeting) return;
    const nextDocentes = dadosAno.docentes.map((p) => {
      const nextP = { ...p.presencas };
      delete nextP[effectiveMeeting];
      return { ...p, presencas: nextP };
    });
    onSaveAno(dadosAno.ano, { ...dadosAno, docentes: nextDocentes });
    setNaoEncontrados([]);
    onNotify('info', 'Reunião limpa', `Marcações de "${effectiveMeeting}" foram limpas.`);
  }

  function applySugestoesLicencas() {
    if (!sugestoesLicencas.length) return;
    const byPerson = new Map<string, { dataCol: string; status: PlenariaStatusCode }[]>();
    sugestoesLicencas.forEach((s) => {
      const arr = byPerson.get(s.docenteNome) || [];
      arr.push({ dataCol: s.dataCol, status: s.statusSugerido });
      byPerson.set(s.docenteNome, arr);
    });

    const nextDocentes = dadosAno.docentes.map((p) => {
      const updates = byPerson.get(p.nome);
      if (!updates) return p;
      const nextPresencas = { ...p.presencas };
      updates.forEach((u) => {
        nextPresencas[u.dataCol] = u.status;
      });
      return { ...p, presencas: nextPresencas };
    });

    onSaveAno(dadosAno.ano, { ...dadosAno, docentes: nextDocentes });
    setSyncScdpOpen(false);
    onNotify(
      'success',
      'Licenças sincronizadas',
      `${sugestoesLicencas.length} marcação(ões) preenchida(s) a partir do SCDP sem sobrescrever registros manuais.`
    );
  }

  function handleDesativarDocente() {
    if (!deactivateTarget) return;
    const dataBR = fmtDataPontoBR(inativoDataISO);
    const nextDocentes = dadosAno.docentes.map((d) =>
      d.nome === deactivateTarget.nome
        ? { ...d, inativoEm: dataBR, motivoInativacao: inativoMotivo }
        : d
    );
    onSaveAno(dadosAno.ano, { ...dadosAno, docentes: nextDocentes });
    onNotify(
      'info',
      'Docente desativado',
      `${nomeVisivel(deactivateTarget.nome)} — Inativo em: ${dataBR} (histórico preservado).`
    );
    setDeactivateTarget(null);
  }

  function handleExcluirDocentePermanente() {
    if (!deactivateTarget) return;
    onSaveAno(dadosAno.ano, {
      ...dadosAno,
      docentes: dadosAno.docentes.filter((d) => d.nome !== deactivateTarget.nome),
    });
    onNotify(
      'info',
      'Docente removido',
      `${nomeVisivel(deactivateTarget.nome)} excluído de ${dadosAno.ano}.`
    );
    setDeactivateTarget(null);
  }

  function handleReativarDocente() {
    if (!reactivateTarget) return;
    const nextDocentes = dadosAno.docentes.map((d) =>
      d.nome === reactivateTarget.nome
        ? {
            ...d,
            substituto: reactivateSubstituto,
            inativoEm: undefined,
            motivoInativacao: undefined,
          }
        : d
    );
    onSaveAno(dadosAno.ano, { ...dadosAno, docentes: nextDocentes });
    onNotify(
      'success',
      'Docente reativado',
      `${nomeVisivel(reactivateTarget.nome)} reativado no quadro ${reactivateSubstituto ? 'Substituto' : 'Efetivo'}.`
    );
    setReactivateTarget(null);
  }

  const statusTone = (code: PlenariaStatusCode) => {
    const meta = PLENARIA_STATUS.find((s) => s.code === code);
    if (!meta || meta.cat === 'neutro') return { bg: 'var(--paper-0)', color: 'var(--ink-2)' };
    if (meta.cat === 'presente') return { bg: 'var(--ok-bg)', color: 'var(--ok)' };
    if (meta.cat === 'falta') return { bg: 'var(--danger-bg)', color: 'var(--danger)' };
    return { bg: 'var(--warn-bg)', color: 'var(--warn)' };
  };

  const renderGrupoTabela = (titulo: string, lista: PlenariaDocente[]) => {
    if (!lista.length) return null;
    return (
      <>
        <tr>
          <td
            colSpan={dadosAno.datas.length + (printIncludeStats ? 6 : 2)}
            className="bg-[var(--paper-2)] px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider text-[var(--brand-text)]"
          >
            {titulo} ({lista.length})
          </td>
        </tr>
        {lista.map((p) => {
          const stats = calcPersonStats(p, dadosAno.datas);
          const inativo = Boolean(p.inativoEm);
          return (
            <tr
              key={p.nome}
              className={`hover:bg-[var(--paper-2)]/35 ${inativo ? 'opacity-65' : ''}`}
            >
              <td className="sticky left-0 z-10 border-r border-[var(--line-1)] bg-[var(--paper-1)] px-3.5 py-2 font-medium text-[var(--ink-0)]">
                <div>{nomeVisivel(p.nome)}</div>
                {p.inativoEm && (
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                    <span className="font-mono-code font-semibold text-[var(--ink-2)]">
                      Inativo em: {p.inativoEm}
                    </span>
                    {p.motivoInativacao && (
                      <span className="text-[var(--ink-3)]">· {p.motivoInativacao}</span>
                    )}
                  </div>
                )}
              </td>
              {dadosAno.datas.map((dt) => {
                const val = p.presencas[dt] || '';
                const tone = statusTone(val);
                return (
                  <td key={dt} className="px-2 py-1.5">
                    <select
                      aria-label={`Presença de ${nomeVisivel(p.nome)} em ${dt}`}
                      value={val}
                      onChange={(e) => updateCell(p.nome, dt, e.target.value as PlenariaStatusCode)}
                      className="w-full min-w-[100px] rounded border border-[var(--line-1)] px-1.5 py-1 text-[11px] font-medium"
                      style={{ background: tone.bg, color: tone.color }}
                    >
                      {PLENARIA_STATUS.map((s) => (
                        <option key={s.code || 'blank'} value={s.code}>
                          {s.short}
                        </option>
                      ))}
                    </select>
                  </td>
                );
              })}
              {printIncludeStats && (
                <>
                  <td className="px-2.5 py-2 text-center tabular-nums font-semibold text-[var(--ok)]">
                    {stats.presencas}
                  </td>
                  <td className="px-2.5 py-2 text-center tabular-nums font-semibold text-[var(--danger)]">
                    {stats.faltas}
                  </td>
                  <td className="px-2.5 py-2 text-center tabular-nums font-semibold text-[var(--warn)]">
                    {stats.justificadas}
                  </td>
                  <td className="min-w-[58px] whitespace-nowrap px-2.5 py-2 text-center tabular-nums font-bold text-[var(--ink-0)]">
                    {stats.freq === null ? '—' : `${stats.freq}%`}
                  </td>
                </>
              )}
              <td className="no-print px-2 py-2 text-center">
                <div className="inline-flex items-center gap-1">
                  {inativo && (
                    <button
                      type="button"
                      onClick={() => {
                        setReactivateTarget(p);
                        setReactivateSubstituto(p.substituto);
                      }}
                      title="Reativar docente mantendo o histórico"
                      aria-label={`Reativar ${nomeVisivel(p.nome)}`}
                      className="rounded p-1 text-[var(--ok)] hover:bg-[var(--ok-bg)]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setDeactivateTarget(p);
                      setInativoDataISO(hojeISO());
                      setInativoMotivo(MOTIVOS_INATIVACAO[0]);
                    }}
                    title="Desativar ou excluir docente da plenária"
                    aria-label={`Desativar ou remover ${nomeVisivel(p.nome)} da plenária`}
                    className="rounded p-1 text-[var(--danger)] hover:bg-[var(--danger-bg)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </td>
            </tr>
          );
        })}
      </>
    );
  };

  return (
    <div className="space-y-4">
      {/* Barra Superior de Ano e Ações */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="plenaria-ano-select" className="text-xs font-semibold text-[var(--ink-2)]">
            Exercício:
          </label>
          <select
            id="plenaria-ano-select"
            value={dadosAno.ano}
            onChange={(e) => setAnoSelecionado(e.target.value)}
            className="rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-0)]"
          >
            {anosDisponiveis.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setNewYearOpen(true)}
            className="rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-1.5 text-xs font-medium text-[var(--ink-1)] hover:bg-[var(--paper-2)]"
          >
            + Novo Ano
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSyncScdpOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-1.5 text-xs font-medium text-[var(--ink-1)] hover:bg-[var(--paper-2)]"
          >
            <Plane className="h-3.5 w-3.5 text-[var(--brand)]" />
            Sincronizar Licenças SCDP ({sugestoesLicencas.length})
          </button>
          <button
            type="button"
            onClick={() => setNewMeetingOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-1.5 text-xs font-medium text-[var(--ink-1)] hover:bg-[var(--paper-2)]"
          >
            <CalendarPlus className="h-3.5 w-3.5 text-[var(--brand)]" />
            Adicionar Reunião
          </button>
          <button
            type="button"
            onClick={() => setNewPersonOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-1.5 text-xs font-medium text-[var(--ink-1)] hover:bg-[var(--paper-2)]"
          >
            <UserPlus className="h-3.5 w-3.5 text-[var(--brand)]" />
            Adicionar Docente
          </button>
          <button
            type="button"
            onClick={() => setPrintModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-1.5 text-xs font-medium text-[var(--ink-1)] hover:bg-[var(--paper-2)]"
          >
            <Printer className="h-3.5 w-3.5 text-[var(--brand)]" />
            Configurar Impressão
          </button>
          <button
            type="button"
            onClick={() => exportarPlenariasXlsx(plenarias)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-90"
          >
            <Download className="h-3.5 w-3.5" />
            Exportar XLSX
          </button>
        </div>
      </div>

      {/* SUB-ABA: Quadro de Presenças */}
      {subTab === 'quadro' && (
        <div className="overflow-hidden rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)]">
          <div className="print-scroll-reset max-h-[68vh] overflow-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--line-1)] bg-[var(--paper-2)] text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
                  <th className="sticky left-0 top-0 z-20 border-r border-[var(--line-1)] bg-[var(--paper-2)] px-3 py-3 min-w-[200px]">
                    Docente
                  </th>
                  {dadosAno.datas.map((dt) => (
                    <th key={dt} className="sticky top-0 z-10 bg-[var(--paper-2)] px-1.5 py-2.5 min-w-[108px]">
                      <div className="flex items-center justify-between gap-1">
                        <span className="leading-tight">{dt}</span>
                        <button
                          type="button"
                          onClick={() => setRemoveMeetingKey(dt)}
                          title={`Remover reunião ${dt}`}
                          aria-label={`Remover reunião ${dt}`}
                          className="no-print shrink-0 rounded p-0.5 text-[var(--ink-3)] hover:text-[var(--danger)]"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    </th>
                  ))}
                  {printIncludeStats && (
                    <>
                      <th className="sticky top-0 z-10 bg-[var(--paper-2)] px-1.5 py-3 text-center">P</th>
                      <th className="sticky top-0 z-10 bg-[var(--paper-2)] px-1.5 py-3 text-center">F</th>
                      <th className="sticky top-0 z-10 bg-[var(--paper-2)] px-1.5 py-3 text-center">J</th>
                      <th className="sticky top-0 z-10 min-w-[56px] whitespace-nowrap bg-[var(--paper-2)] px-2 py-3 text-center">Freq %</th>
                    </>
                  )}
                  <th className="no-print sticky top-0 z-10 bg-[var(--paper-2)] px-2 py-3 text-center">
                    Ações
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line-1)]">
                {printGrupo !== 'substitutos' && renderGrupoTabela('Quadro Efetivo', efetivos)}
                {printGrupo !== 'efetivos' && renderGrupoTabela('Quadro Substitutos / Colaboradores', substitutos)}
              </tbody>
              <tfoot>
                <tr className="total-row">
                  <td className="px-3.5 py-2.5">TOTAIS POR REUNIÃO ({dadosAno.docentes.length} docentes)</td>
                  {dadosAno.datas.map((dt) => {
                    const st = calcMeetingStats(dt, dadosAno.docentes);
                    return (
                      <td key={dt} className="px-2 py-2.5 text-[11px] tabular-nums">
                        {st.presentes}P · {st.ausentes}F · {st.justificadas}J
                      </td>
                    );
                  })}
                  {printIncludeStats && <td colSpan={4} className="px-2.5 py-2.5 text-center">Resumo {dadosAno.ano}</td>}
                  <td className="no-print" />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* SUB-ABA: Chamada Rápida */}
      {subTab === 'chamada' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <form
            onSubmit={applyChamadaRapida}
            className="space-y-4 rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-5 text-xs lg:col-span-8"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line-1)] pb-3">
              <div>
                <h2 className="font-serif-title text-base font-bold text-[var(--ink-0)]">
                  Chamada Rápida por Lista de Presença
                </h2>
                <p className="text-[var(--ink-2)]">
                  Cole os nomes da ata ou lista de assinatura para lançar presenças e justificativas de uma só vez.
                </p>
              </div>
              <select
                value={effectiveMeeting}
                onChange={(e) => setReuniaoChamada(e.target.value)}
                aria-label="Reunião da chamada rápida"
                className="rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2 font-semibold text-[var(--ink-0)]"
              >
                {dadosAno.datas.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold text-[var(--ink-1)]" htmlFor="chamada-presentes">
                  Docentes Presentes (um por linha ou separados por vírgula)
                </label>
                <textarea
                  id="chamada-presentes"
                  rows={8}
                  value={textoPresentes}
                  onChange={(e) => setTextoPresentes(e.target.value)}
                  placeholder={'ADRIANA RAMOS\nIVAN DUCATTI\nANA PAULA ORNELLAS MAURIEL'}
                  className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] p-3"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-[var(--ink-1)]" htmlFor="chamada-just">
                  Faltas Justificadas / Licenças (Nome - Motivo)
                </label>
                <textarea
                  id="chamada-just"
                  rows={8}
                  value={textoJustificadas}
                  onChange={(e) => setTextoJustificadas(e.target.value)}
                  placeholder={'JAVIER BLANK - Licença médica\nRODRIGO SILVA LIMA - Afastamento pós-doutorado\nELIANE MARTINS - Capacitação'}
                  className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] p-3"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-5">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={marcarRestanteAusente}
                  onChange={(e) => setMarcarRestanteAusente(e.target.checked)}
                  className="h-4 w-4 accent-[var(--brand)]"
                />
                Marcar restante do quadro como AUSENTE (preservando licenças)
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={incluirSubstitutos}
                  onChange={(e) => setIncluirSubstitutos(e.target.checked)}
                  className="h-4 w-4 accent-[var(--brand)]"
                />
                Incluir docentes substitutos
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line-1)] pt-3">
              <button
                type="button"
                onClick={clearReuniaoChamada}
                className="rounded-lg border border-[var(--danger)]/40 px-3.5 py-2 font-medium text-[var(--danger)] hover:bg-[var(--danger-bg)]"
              >
                Limpar marcações desta reunião
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] px-4 py-2 font-semibold text-white hover:opacity-90"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Aplicar Chamada
              </button>
            </div>
          </form>

          <div className="space-y-4 rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-5 text-xs lg:col-span-4">
            <h3 className="font-serif-title flex items-center gap-2 text-base font-bold text-[var(--ink-0)]">
              <Users className="h-4 w-4 text-[var(--brand)]" />
              Resumo da Reunião Selecionada
            </h3>
            {effectiveMeeting && (
              <div className="space-y-2 rounded-lg bg-[var(--paper-2)]/60 p-3.5 tabular-nums">
                {(() => {
                  const st = calcMeetingStats(effectiveMeeting, dadosAno.docentes);
                  return (
                    <>
                      <div className="flex justify-between">
                        <span>Presentes</span>
                        <strong className="text-[var(--ok)]">{st.presentes}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span>Ausentes</span>
                        <strong className="text-[var(--danger)]">{st.ausentes}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span>Justificadas / Licenças</span>
                        <strong className="text-[var(--warn)]">{st.justificadas}</strong>
                      </div>
                    </>
                  );
                })()}
              </div>
            )}

            {naoEncontrados.length > 0 && (
              <div className="rounded-lg border border-[var(--gold)] bg-[var(--warn-bg)] p-3">
                <div className="font-semibold text-[var(--warn)]">
                  Nomes não localizados ({naoEncontrados.length}):
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {naoEncontrados.map((n) => (
                    <span
                      key={n}
                      className="rounded bg-[var(--paper-1)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-0)]"
                    >
                      {n}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-ABA: Análises & Ranking de Faltas */}
      {subTab === 'analises' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-5 lg:col-span-7">
            <h3 className="font-serif-title text-base font-bold text-[var(--ink-0)]">
              Comparecimento por Reunião ({dadosAno.ano})
            </h3>
            <div className="mt-4 space-y-3">
              {dadosAno.datas.map((dt) => {
                const st = calcMeetingStats(dt, dadosAno.docentes);
                const total = Math.max(1, st.presentes + st.ausentes + st.justificadas);
                const pctP = Math.round((st.presentes / total) * 100);
                const pctJ = Math.round((st.justificadas / total) * 100);
                const pctF = Math.max(0, 100 - pctP - pctJ);
                return (
                  <div key={dt} className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="font-medium text-[var(--ink-0)]">{dt}</span>
                      <span className="tabular-nums text-[var(--ink-2)]">
                        {st.presentes}P · {st.justificadas}J · {st.ausentes}F ({pctP}% presença)
                      </span>
                    </div>
                    <div className="flex h-3 w-full overflow-hidden rounded-full bg-[var(--paper-2)]">
                      <div className="transition-[width] duration-300 ease-[var(--ease-out)]" style={{ width: `${pctP}%`, background: 'var(--ok)' }} />
                      <div className="transition-[width] duration-300 ease-[var(--ease-out)]" style={{ width: `${pctJ}%`, background: 'var(--gold)' }} />
                      <div className="transition-[width] duration-300 ease-[var(--ease-out)]" style={{ width: `${pctF}%`, background: 'var(--danger)' }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-5 lg:col-span-5">
            <h3 className="font-serif-title text-base font-bold text-[var(--ink-0)]">
              Maiores Índices de Ausências ({dadosAno.ano})
            </h3>
            <div className="mt-4 divide-y divide-[var(--line-1)] text-xs">
              {rankingFaltas.length === 0 ? (
                <p className="py-4 text-[var(--ink-3)]">Nenhuma falta não justificada registrada.</p>
              ) : (
                rankingFaltas.map((r) => (
                  <div key={r.nome} className="flex items-center justify-between py-2">
                    <div>
                      <div className="font-medium text-[var(--ink-0)]">{r.nome}</div>
                      <div className="text-[11px] text-[var(--ink-3)]">
                        {r.presencas} presenças · {r.justificadas} justificadas
                      </div>
                    </div>
                    <span className="tabular-nums rounded bg-[var(--danger-bg)] px-2 py-0.5 font-bold text-[var(--danger)]">
                      {r.faltas} falta(s)
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Criar Novo Ano */}
      {newYearOpen && (
        <div className="gd-modal-backdrop no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="gd-modal-panel w-full max-w-sm rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-5 text-xs">
            <h3 className="font-serif-title text-base font-bold text-[var(--ink-0)]">Criar Novo Exercício</h3>
            <div className="mt-3 space-y-3">
              <div>
                <label className="mb-1 block font-semibold" htmlFor="pl-novo-ano">
                  Ano (AAAA)
                </label>
                <input
                  id="pl-novo-ano"
                  value={novoAnoInput}
                  onChange={(e) => setNovoAnoInput(e.target.value)}
                  className="font-mono-code w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold" htmlFor="pl-copiar-de">
                  Copiar lista de docentes de:
                </label>
                <select
                  id="pl-copiar-de"
                  value={copiarDe}
                  onChange={(e) => setCopiarDe(e.target.value)}
                  className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                >
                  {anosDisponiveis.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setNewYearOpen(false)} className="rounded-lg border border-[var(--line-2)] px-3 py-1.5">
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const ano = novoAnoInput.trim();
                    if (!/^\d{4}$/.test(ano)) return;
                    onCreateAno(ano, copiarDe);
                    setAnoSelecionado(ano);
                    setNewYearOpen(false);
                  }}
                  className="rounded-lg bg-[var(--brand)] px-3.5 py-1.5 font-semibold text-white"
                >
                  Criar Ano
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Adicionar Reunião */}
      {newMeetingOpen && (
        <div className="gd-modal-backdrop no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="gd-modal-panel w-full max-w-sm rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-5 text-xs">
            <h3 className="font-serif-title text-base font-bold text-[var(--ink-0)]">Nova Reunião Plenária</h3>
            <form onSubmit={handleAddMeeting} className="mt-3 space-y-3">
              <input
                value={novaDataInput}
                onChange={(e) => setNovaDataInput(e.target.value)}
                placeholder="Ex: OUTUBRO — 14.10.2026"
                aria-label="Nome ou data da reunião"
                className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                required
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setNewMeetingOpen(false)} className="rounded-lg border border-[var(--line-2)] px-3 py-1.5">
                  Cancelar
                </button>
                <button type="submit" className="rounded-lg bg-[var(--brand)] px-3.5 py-1.5 font-semibold text-white">
                  Adicionar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Adicionar Pessoa */}
      {newPersonOpen && (
        <div className="gd-modal-backdrop no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="gd-modal-panel w-full max-w-sm rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-5 text-xs">
            <h3 className="font-serif-title text-base font-bold text-[var(--ink-0)]">Adicionar Docente à Plenária</h3>
            <form onSubmit={handleAddPerson} className="mt-3 space-y-3">
              <input
                list="pl-docentes-base"
                value={novaPessoaNome}
                onChange={(e) => setNovaPessoaNome(e.target.value)}
                placeholder="Nome completo do docente"
                aria-label="Nome do docente"
                className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                required
              />
              <datalist id="pl-docentes-base">
                {docentesBase.map((d) => (
                  <option key={d.id} value={d.nome} />
                ))}
              </datalist>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={novaPessoaSub}
                  onChange={(e) => setNovaPessoaSub(e.target.checked)}
                  className="h-4 w-4 accent-[var(--brand)]"
                />
                Docente Substituto / Colaborador
              </label>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setNewPersonOpen(false)} className="rounded-lg border border-[var(--line-2)] px-3 py-1.5">
                  Cancelar
                </button>
                <button type="submit" className="rounded-lg bg-[var(--brand)] px-3.5 py-1.5 font-semibold text-white">
                  Adicionar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Desativar (preservando histórico) ou Excluir Docente */}
      {deactivateTarget && (
        <div className="gd-modal-backdrop no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="gd-modal-panel w-full max-w-md rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] text-xs">
            <div className="flex items-center justify-between border-b border-[var(--line-1)] px-5 py-4">
              <div className="flex items-center gap-2">
                <UserMinus className="h-4 w-4 text-[var(--warn)]" />
                <h3 className="font-serif-title text-base font-bold text-[var(--ink-0)]">
                  Desativar ou Excluir Docente
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDeactivateTarget(null)}
                aria-label="Fechar modal de inativação"
                className="rounded p-1 text-[var(--ink-3)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div className="rounded-lg bg-[var(--paper-2)]/60 p-3">
                <div className="font-bold text-[var(--ink-0)]">{nomeVisivel(deactivateTarget.nome)}</div>
                <p className="mt-1 text-[var(--ink-2)]">
                  Alguns docentes retornam posteriormente como substitutos ou efetivos. Desativar preserva todo o histórico de presenças; excluir remove o registro deste ano.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold" htmlFor="pl-inativo-data">
                    Data de inativação
                  </label>
                  <input
                    id="pl-inativo-data"
                    type="date"
                    value={inativoDataISO}
                    onChange={(e) => setInativoDataISO(e.target.value)}
                    className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                  />
                  <div className="font-mono-code mt-1 text-[10px] text-[var(--ink-3)]">
                    Exibição: Inativo em: {fmtDataPontoBR(inativoDataISO)}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block font-semibold" htmlFor="pl-inativo-motivo">
                    Motivo
                  </label>
                  <select
                    id="pl-inativo-motivo"
                    value={inativoMotivo}
                    onChange={(e) => setInativoMotivo(e.target.value)}
                    className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                  >
                    {MOTIVOS_INATIVACAO.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line-1)] pt-3">
                <button
                  type="button"
                  onClick={handleExcluirDocentePermanente}
                  className="rounded-lg border border-[var(--danger)]/40 px-3 py-2 font-semibold text-[var(--danger)] hover:bg-[var(--danger-bg)]"
                >
                  Excluir Permanentemente
                </button>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setDeactivateTarget(null)}
                    className="rounded-lg border border-[var(--line-2)] px-3 py-2"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleDesativarDocente}
                    className="rounded-lg bg-[var(--brand)] px-4 py-2 font-semibold text-white hover:opacity-90"
                  >
                    Desativar (Inativo em: {fmtDataPontoBR(inativoDataISO)})
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Reativar Docente */}
      {reactivateTarget && (
        <div className="gd-modal-backdrop no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="gd-modal-panel w-full max-w-sm rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-5 text-xs">
            <h3 className="font-serif-title text-base font-bold text-[var(--ink-0)]">
              Reativar Docente em {dadosAno.ano}
            </h3>
            <p className="mt-1 text-[var(--ink-2)]">
              {nomeVisivel(reactivateTarget.nome)} (Inativo em: {reactivateTarget.inativoEm})
            </p>
            <div className="mt-3 space-y-2">
              <label className="block font-semibold" htmlFor="pl-reativar-vinc">
                Vínculo de retorno
              </label>
              <select
                id="pl-reativar-vinc"
                value={reactivateSubstituto ? 'substituto' : 'efetivo'}
                onChange={(e) => setReactivateSubstituto(e.target.value === 'substituto')}
                className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
              >
                <option value="efetivo">Quadro Efetivo</option>
                <option value="substituto">Quadro Substituto / Colaborador</option>
              </select>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReactivateTarget(null)}
                className="rounded-lg border border-[var(--line-2)] px-3 py-1.5"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleReativarDocente}
                className="rounded-lg bg-[var(--brand)] px-3.5 py-1.5 font-semibold text-white"
              >
                Confirmar Retorno
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Sincronizar Licenças SCDP */}
      {syncScdpOpen && (
        <div className="gd-modal-backdrop no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="gd-modal-panel max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] text-xs">
            <div className="flex items-center justify-between border-b border-[var(--line-1)] px-5 py-4">
              <h3 className="font-serif-title text-base font-bold text-[var(--ink-0)]">
                Sincronizar Afastamentos & Licenças do SCDP → Plenárias ({dadosAno.ano})
              </h3>
              <button
                type="button"
                onClick={() => setSyncScdpOpen(false)}
                aria-label="Fechar sincronização SCDP"
                className="rounded p-1 text-[var(--ink-3)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-5">
              <p className="text-[var(--ink-2)]">
                O sistema verifica períodos de afastamento/prorrogação cadastrados no SCDP e sugere o preenchimento apenas em reuniões em branco ou marcadas como AUSENTE, preservando presenças e justificativas lançadas manualmente.
              </p>

              {sugestoesLicencas.length === 0 ? (
                <div className="rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] p-4 text-center text-[var(--ink-3)]">
                  Nenhuma nova célula compatível com afastamentos SCDP pendente de marcação em {dadosAno.ano}.
                </div>
              ) : (
                <div className="max-h-60 overflow-auto rounded-lg border border-[var(--line-1)]">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-[var(--paper-2)] text-[var(--ink-2)]">
                      <tr>
                        <th className="px-3 py-2">Docente</th>
                        <th className="px-3 py-2">Reunião</th>
                        <th className="px-3 py-2">Status Sugerido</th>
                        <th className="px-3 py-2">Origem SCDP</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--line-1)]">
                      {sugestoesLicencas.map((s, idx) => (
                        <tr key={idx}>
                          <td className="px-3 py-2 font-semibold">{nomeVisivel(s.docenteNome)}</td>
                          <td className="px-3 py-2">{s.dataCol}</td>
                          <td className="px-3 py-2 font-semibold text-[var(--warn)]">{s.statusSugerido}</td>
                          <td className="px-3 py-2 text-[var(--ink-2)]">{s.motivo}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSyncScdpOpen(false)}
                  className="rounded-lg border border-[var(--line-2)] px-3.5 py-2"
                >
                  Fechar
                </button>
                <button
                  type="button"
                  disabled={!sugestoesLicencas.length}
                  onClick={applySugestoesLicencas}
                  className="rounded-lg bg-[var(--brand)] px-4 py-2 font-semibold text-white disabled:opacity-45"
                >
                  Aplicar {sugestoesLicencas.length} Sugestão(ões)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Configurar Impressão */}
      {printModalOpen && (
        <div className="gd-modal-backdrop no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="gd-modal-panel w-full max-w-sm rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)] p-5 text-xs">
            <h3 className="font-serif-title text-base font-bold text-[var(--ink-0)]">Configurar Impressão A4</h3>
            <div className="mt-3 space-y-3">
              <div>
                <label className="mb-1 block font-semibold" htmlFor="pl-print-grupo">
                  Quadro a imprimir
                </label>
                <select
                  id="pl-print-grupo"
                  value={printGrupo}
                  onChange={(e) => setPrintGrupo(e.target.value as 'todos' | 'efetivos' | 'substitutos')}
                  className="w-full rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] px-3 py-2"
                >
                  <option value="todos">Efetivos e Substitutos</option>
                  <option value="efetivos">Apenas Efetivos</option>
                  <option value="substitutos">Apenas Substitutos</option>
                </select>
              </div>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={printIncludeStats}
                  onChange={(e) => setPrintIncludeStats(e.target.checked)}
                  className="h-4 w-4 accent-[var(--brand)]"
                />
                Incluir colunas de totais (P, F, J e Freq %)
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPrintModalOpen(false)} className="rounded-lg border border-[var(--line-2)] px-3 py-1.5">
                  Fechar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPrintModalOpen(false);
                    onOpenPrintPreview({
                      ano: dadosAno.ano,
                      grupo: printGrupo,
                      includeStats: printIncludeStats,
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] px-3.5 py-1.5 font-semibold text-white"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Visualizar & Imprimir A4
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(removeMeetingKey)}
        title="Remover coluna de reunião"
        description={
          removeMeetingKey
            ? `Confirma a remoção da reunião "${removeMeetingKey}" do exercício ${dadosAno.ano}?`
            : ''
        }
        confirmLabel="Remover"
        onConfirm={() => {
          if (!removeMeetingKey) return;
          onSaveAno(dadosAno.ano, {
            ...dadosAno,
            datas: dadosAno.datas.filter((d) => d !== removeMeetingKey),
          });
          setRemoveMeetingKey(null);
        }}
        onCancel={() => setRemoveMeetingKey(null)}
      />
    </div>
  );
};
