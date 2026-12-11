import type {
  EmentaVinculo,
  FuncionalDocente,
  PlenariaAnoDados,
  ProcessoSCDP,
  ProcessoSEI,
} from '../types/gestao';
import { calcPersonStats, fmtDataBR, mascararCPFExibicao, nomeVisivel } from './domain';
import { escapeCsvCell, sanitizeFilenamePart } from './security';
import { downloadXlsxWorkbook, type XlsxSheetSpec } from './xlsxWriter';

export function exportarPlenariasXlsx(plenarias: Record<string, PlenariaAnoDados>) {
  const anos = Object.keys(plenarias).sort();
  const sheets: XlsxSheetSpec[] = [];

  anos.forEach((ano) => {
    const dados = plenarias[ano];
    if (!dados) return;
    const header = ['DOCENTE', ...dados.datas, 'PRESENÇAS', 'FALTAS', 'JUSTIFICADA', 'FREQUÊNCIA %'];
    const rows: (string | number)[][] = [header];

    [false, true].forEach((sub) => {
      const people = dados.docentes
        .filter((p) => p.substituto === sub)
        .sort((a, b) => nomeVisivel(a.nome).localeCompare(nomeVisivel(b.nome), 'pt-BR'));
      if (people.length === 0) return;
      rows.push([sub ? 'QUADRO SUBSTITUTOS/COLABORADORES' : 'QUADRO EFETIVO']);
      people.forEach((p) => {
        const s = calcPersonStats(p, dados.datas);
        const row: (string | number)[] = [nomeVisivel(p.nome)];
        dados.datas.forEach((dt) => row.push(p.presencas[dt] || ''));
        row.push(s.presencas, s.faltas, s.justificadas, s.freq === null ? '' : `${s.freq}%`);
        rows.push(row);
      });
    });

    sheets.push({
      name: ano,
      rows,
      colWidths: [36, ...dados.datas.map(() => 18), 10, 10, 12, 14],
    });
  });

  downloadXlsxWorkbook(sheets, 'Lista_de_Presencas_em_Plenaria.xlsx');
}

export function exportarFuncionalXlsx(funcional: FuncionalDocente[]) {
  const header = ['DOCENTE', 'NÍVEL ATUAL', 'PRÓXIMO NÍVEL', 'ÚLTIMA PROGR.', 'PRÓXIMA PROGR.', 'VENCIMENTO'];
  const rows: string[][] = [header];
  funcional
    .slice()
    .sort((a, b) => nomeVisivel(a.nome).localeCompare(nomeVisivel(b.nome), 'pt-BR'))
    .forEach((p) => {
      rows.push([
        nomeVisivel(p.nome),
        p.nivelAtual,
        p.proximoNivel,
        p.ultimaProgr,
        p.proximaProgr,
        p.vencimento,
      ]);
    });

  downloadXlsxWorkbook(
    [
      {
        name: 'Acompanhamento',
        rows,
        colWidths: [40, 22, 22, 14, 14, 18],
      },
    ],
    'Acompanhamento_Funcional_Docente.xlsx'
  );
}

export function exportarEmentasCsv(rows: EmentaVinculo[], semestreLabel: string) {
  let csv = 'Semestre,Turma,Docente,CodDisciplina,NomeDisciplina,EmentaEnviada,DentroModelo\n';
  rows.forEach((r) => {
    csv += `${[
      r.semestre,
      r.turma,
      nomeVisivel(r.docente),
      r.coddisc,
      r.nomedisc,
      r.enviou || '',
      r.modelo || '',
    ]
      .map(escapeCsvCell)
      .join(',')}\n`;
  });
  const safeSem = sanitizeFilenamePart(semestreLabel || 'todos', 'todos');
  downloadBlob(`\uFEFF${csv}`, `ementas_ssn_${safeSem}.csv`, 'text/csv;charset=utf-8;');
}

export function exportarScdpSeiXlsx(scdp: ProcessoSCDP[], sei: ProcessoSEI[]) {
  const scdpRows = [
    ['PCDP', 'Nº Processo SEI', 'Docente', 'CPF (mascarado)', 'Tipo', 'Início', 'Término', 'Local / Instituição', 'Status', 'Pendência'],
    ...scdp.map((p) => [
      p.pcdp || '—',
      p.numero || '—',
      p.docenteNome,
      mascararCPFExibicao(p.cpf || p.siape),
      p.tipo,
      fmtDataBR(p.inicio),
      fmtDataBR(p.termino),
      `${p.local || '—'} · ${p.instituicao || '—'}`,
      p.status,
      p.pendencia || '—',
    ]),
  ];

  const seiRows = [
    ['Nº Processo', 'Tipo', 'Interessado', 'Pendência', 'Situação', 'Unidade Destino', 'Entrada', 'Encaminhado'],
    ...sei.map((p) => [
      p.numero,
      p.assunto,
      p.interessado,
      p.pendencia || '—',
      p.situacao,
      p.unidadeEncaminhar || '—',
      fmtDataBR(p.dataEntrada),
      p.encaminhado ? `Sim (${fmtDataBR(p.dataEncaminhamento)})` : 'Não',
    ]),
  ];

  downloadXlsxWorkbook(
    [
      {
        name: 'Controle_SCDP',
        rows: scdpRows,
        colWidths: [16, 22, 32, 16, 14, 12, 12, 28, 14, 36],
      },
      {
        name: 'Acompanhamento_SEI',
        rows: seiRows,
        colWidths: [22, 36, 32, 32, 18, 16, 12, 18],
      },
    ],
    'Gestao_Docente_SCDP_SEI.xlsx'
  );
}

function downloadBlob(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = sanitizeFilenamePart(filename, 'exportacao');
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
