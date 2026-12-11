import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aplicarMascaraSEI,
  calcPersonStats,
  calcularMetricasPrazoDepartamento,
  coletarDocentesEmentasIrregulares,
  compararCaixaSEI,
  consolidarProcessosSEI,
  construirEventosCalendario,
  cruzarEmentasComAfastamentosScdp,
  detectJustifiedStatus,
  extrairDadosScdpDeSei,
  extrairInteressadoDoTexto,
  formatarNumeroSEIPadrao,
  gerarDossieDocente,
  gerarTemplateResumoPendencias,
  gerarTextoCobrancaDocScdp,
  hojeISO,
  isInteressadoAusente,
  isSeiRelacionadoScdp,
  mascararCPFExibicao,
  matchDocentePorChave,
  nomeVisivel,
  normalizarMesAno,
  normalizarSimNao,
  ordenarPorPcdpDesc,
  parsearApenasMovimentos,
  parsearRelatorioPlanejamento,
  parsearTextoSEI,
  reconciliarScdpSei,
  recomendarEncaminhamentoSEI,
  sugerirLicencasPlenariaDeScdp,
  validarNumeroSEI,
} from './domain';
import { criarManifestoEcossistema, importarPacoteEcossistema } from './ecosystem';
import {
  escapeCsvCell,
  parseSafeJson,
  sanitizeFilenamePart,
  sanitizeGestaoStore,
  sanitizeHttpUrl,
  sanitizeSpreadsheetCell,
  stripUnsafeKeys,
} from './security';
import { buildXlsxBytes } from './xlsxWriter';
import type { DocenteBase, EmentaVinculo, GestaoStore, PlenariaAnoDados, ProcessoSCDP, ProcessoSEI } from '../types/gestao';

test('nomeVisivel remove SIAPE em múltiplos formatos sem perder o nome', () => {
  assert.equal(nomeVisivel('ANA PAULA ORNELLAS MAURIEL (SIAPE 2336133)'), 'ANA PAULA ORNELLAS MAURIEL');
  assert.equal(nomeVisivel('MARIA DA SILVA [SIAPE: 1234567]'), 'MARIA DA SILVA');
  assert.equal(nomeVisivel('RODRIGO SILVA LIMA - SIAPE 998877'), 'RODRIGO SILVA LIMA');
});

test('mascararCPFExibicao exibe apenas os 3 dígitos centrais (***.XXX.***-**)', () => {
  assert.equal(mascararCPFExibicao('12345678901'), '***.456.***-**');
  assert.equal(mascararCPFExibicao('043.491.537-80'), '***.491.***-**');
  assert.equal(mascararCPFExibicao('123'), '—');
});

test('máscara e validação do número SEI', () => {
  assert.equal(aplicarMascaraSEI('23069170101202603'), '23069.170101/2026-03');
  assert.equal(validarNumeroSEI('23069.170101/2026-03'), true);
  assert.equal(validarNumeroSEI('23069.17010/2026-03'), false);
});

test('parsearTextoSEI e parsearApenasMovimentos suportam 4 colunas Data/Hora Unidade Usuário Descrição', () => {
  const texto = `
23069.170368/2025-10 Pessoal: Afastamento de Docente no País
RODRIGO SILVA LIMA
Data/Hora\tUnidade\tUsuário\tDescrição
06/08/2026 14:20\tSSN\t***739207**\tProcesso recebido na unidade
  `.trim();
  const parsed = parsearTextoSEI(texto);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].numero, '23069.170368/2025-10');
  assert.equal(parsed[0].interessado, 'RODRIGO SILVA LIMA');

  const movs = parsearApenasMovimentos(
    'Data/Hora\tUnidade\tUsuário\tDescrição\n10/11/2026 16:40\tSSN\t***123456**\tCiência registrada para RODRIGO SILVA LIMA'
  );
  assert.equal(movs.length, 1);
  assert.equal(movs[0].unidade, 'SSN');
  assert.equal(movs[0].usuario, '***123456**');
  assert.match(movs[0].descricao, /RODRIGO SILVA LIMA/);
});

test('extrairInteressadoDoTexto detecta docente da base mesmo quando capa está com traço', () => {
  const docentes: DocenteBase[] = [
    { id: '1', nome: 'IVAN DUCATTI', vinculo: 'efetivo', depto: 'SSN', email: 'ivan@id.uff.br' },
    { id: '2', nome: 'ANA PAULA ORNELLAS MAURIEL', vinculo: 'efetivo', depto: 'SSN' },
  ];
  assert.equal(isInteressadoAusente({ interessado: '—', assunto: 'Progressão' }), true);
  assert.equal(
    isInteressadoAusente({
      interessado: 'Pessoal: Afastamento de Docente no País',
      assunto: 'Pessoal: Afastamento de Docente no País',
    }),
    true
  );
  const found = extrairInteressadoDoTexto(
    '10/11/2026 15:00\tSSN\t***\tSolicitação de progressão funcional de IVAN DUCATTI recebida.',
    docentes
  );
  assert.equal(found, 'IVAN DUCATTI');
});

test('consolidarProcessosSEI e recomendarEncaminhamentoSEI aprendem destino com processos semelhantes', () => {
  const base: ProcessoSEI[] = [
    {
      id: 1,
      numero: '23069.170101/2026-03',
      assunto: 'Pessoal: Progressão funcional de docente',
      interessado: 'Ivan Ducatti',
      dataEntrada: '2026-08-01',
      unidade: 'SSN',
      usuario: '***',
      descricao: 'Antigo',
      situacao: 'Em andamento',
      pendencia: '',
      unidadeEncaminhar: 'DAP/GEPE',
      unidadeOrigem: 'SSN',
      linkDocumento: '',
      vistoSSN: true,
      cienciaChefia: true,
      cienciaInteressado: true,
      encaminhado: true,
      dataEncaminhamento: '2026-08-09',
      observacoes: '',
      historico: [{ data: '2026-08-01', desc: 'Recebido', autor: 'SEI' }],
    },
    {
      id: 2,
      numero: '23069.183177/2026-91',
      assunto: 'Pessoal: Progressão funcional de docente',
      interessado: '—',
      dataEntrada: '2026-09-29',
      unidade: 'SSN',
      usuario: '***',
      descricao: 'Recebido',
      situacao: 'Em andamento',
      pendencia: '',
      unidadeEncaminhar: '',
      unidadeOrigem: 'SSN',
      linkDocumento: '',
      vistoSSN: true,
      cienciaChefia: false,
      cienciaInteressado: false,
      encaminhado: false,
      dataEncaminhamento: '',
      observacoes: '',
      historico: [{ data: '2026-09-29', desc: 'Processo importado', autor: 'SEI' }],
    },
  ];
  const cons = consolidarProcessosSEI(base);
  assert.equal(cons.length, 2);

  const novoSemDestino = cons.find((p) => p.id === 2)!;
  const rec = recomendarEncaminhamentoSEI(novoSemDestino, cons, []);
  assert.equal(rec.unidadeSugerida, 'DAP/GEPE');
  assert.equal(rec.totalSimilares, 1);
  assert.equal(rec.confiancaPct, 98);
});

test('compararCaixaSEI detecta permaneceram, sairam e retorno de encaminhados', () => {
  const lista: ProcessoSEI[] = [
    {
      id: 1,
      numero: '23069.170101/2026-03',
      assunto: 'A',
      interessado: 'Doc 1',
      dataEntrada: '2026-08-01',
      unidade: 'SSN',
      usuario: '',
      descricao: '',
      situacao: 'Em andamento',
      pendencia: '',
      unidadeEncaminhar: '',
      unidadeOrigem: 'SSN',
      linkDocumento: '',
      vistoSSN: false,
      cienciaChefia: false,
      cienciaInteressado: false,
      encaminhado: false,
      dataEncaminhamento: '',
      observacoes: '',
      historico: [],
    },
    {
      id: 2,
      numero: '23069.168842/2026-16',
      assunto: 'B',
      interessado: 'Doc 2',
      dataEntrada: '2026-08-15',
      unidade: 'SSN',
      usuario: '',
      descricao: '',
      situacao: 'Concluído',
      pendencia: '',
      unidadeEncaminhar: 'DACQ/CPD',
      unidadeOrigem: 'SSN',
      linkDocumento: '',
      vistoSSN: true,
      cienciaChefia: true,
      cienciaInteressado: false,
      encaminhado: true,
      dataEncaminhamento: '2026-08-30',
      observacoes: '',
      historico: [],
    },
  ];
  const textoCaixa = '23069.168842/2026-16\n23069.999999/2026-00';
  const comp = compararCaixaSEI(textoCaixa, lista);
  assert.equal(comp.permaneceram.length, 0);
  assert.equal(comp.sairam.length, 1);
  assert.equal(comp.encaminhadosQueVoltaram.length, 1);
  assert.equal(comp.novosDeFato.length, 1);
});

test('ordenarPorPcdpDesc suporta formatos /2026-01 e /26 e cobrança SCDP gera texto com e-mail', () => {
  const procs = [
    { id: '1', pcdp: '001130/24' },
    { id: '2', pcdp: '000847/26' },
    { id: '3', pcdp: '001428/25' },
  ] as ProcessoSCDP[];
  const ord = ordenarPorPcdpDesc(procs);
  assert.deepEqual(
    ord.map((p) => p.id),
    ['2', '3', '1']
  );

  const msg = gerarTextoCobrancaDocScdp(
    {
      id: 'SCDP-1',
      siape: '',
      docenteNome: 'ANA CRISTINA OLIVEIRA DE OLIVEIRA',
      tipo: 'afastamento',
      inicio: '2025-07-01',
      termino: '2026-04-03',
      pcdp: '000825/25',
      numero: '23069.160698/2025-99',
      local: 'Lisboa',
      instituicao: 'ISCTE',
      pendencia: 'Para prestar contas',
      status: 'Pendente',
      enviarDoc: true,
      usufruida: false,
      observacoes: '',
      prazo: '360 dias',
      cpf: '',
      docForaPadrao: true,
      docForaPadraoMotivo: 'Relatório sem assinatura eletrônica e bilhete sem embarque',
    },
    { id: 'D1', nome: 'ANA CRISTINA OLIVEIRA DE OLIVEIRA', email: 'ana.cristina@id.uff.br', vinculo: 'efetivo', depto: 'SSN' }
  );
  assert.match(msg, /ana\.cristina@id\.uff\.br/);
  assert.match(msg, /Relatório sem assinatura eletrônica/);
});

test('normalizarMesAno valida MM/AAAA corretamente', () => {
  assert.equal(normalizarMesAno('3/2027'), '03/2027');
  assert.equal(normalizarMesAno('13/2027'), null);
  assert.equal(normalizarMesAno(''), '');
});

test('plenaria calcPersonStats, detectJustifiedStatus e sugerirLicencasPlenariaDeScdp', () => {
  assert.equal(detectJustifiedStatus('licença médica'), 'LICENÇA MÉDICA');
  assert.equal(detectJustifiedStatus('pós-doutorado'), 'AFASTAMENTO PÓS-DOUTORADO');
  const stats = calcPersonStats(
    {
      nome: 'ANA (SIAPE 123)',
      substituto: false,
      presencas: {
        '01/03/2026': 'PRESENTE',
        '01/04/2026': 'AUSENTE',
        '01/05/2026': 'LICENÇA MÉDICA',
      },
    },
    ['01/03/2026', '01/04/2026', '01/05/2026']
  );
  assert.equal(stats.presencas, 1);
  assert.equal(stats.faltas, 1);
  assert.equal(stats.justificadas, 1);
  assert.equal(stats.freq, 50);

  const anoDados: PlenariaAnoDados = {
    ano: '2026',
    datas: ['MARÇO - 11.03.2026', 'ABRIL - 08.04.2026'],
    docentes: [
      {
        nome: 'RODRIGO SILVA LIMA (SIAPE 3534321)',
        substituto: false,
        presencas: { 'MARÇO - 11.03.2026': 'PRESENTE', 'ABRIL - 08.04.2026': '' },
      },
    ],
  };
  const sug = sugerirLicencasPlenariaDeScdp(anoDados, [
    {
      id: 'SCDP-R',
      siape: '',
      docenteNome: 'RODRIGO SILVA LIMA',
      tipo: 'afastamento',
      inicio: '2026-03-01',
      termino: '2026-06-30',
      pcdp: '000847/26',
      numero: '',
      local: 'SP',
      instituicao: 'Pós-Doutorado USP',
      pendencia: '',
      status: 'Em análise',
      enviarDoc: false,
      usufruida: false,
      observacoes: '',
      prazo: '',
      cpf: '',
    },
  ]);
  // Não sobrescreve PRESENTE em março, mas sugere em abril que estava vazio
  assert.equal(sug.length, 1);
  assert.equal(sug[0].dataCol, 'ABRIL - 08.04.2026');
  assert.equal(sug[0].statusSugerido, 'AFASTAMENTO PÓS-DOUTORADO');
});

test('parsearRelatorioPlanejamento e coletarDocentesEmentasIrregulares (>= 2026.1) detectam falha parcial', () => {
  const docentes: DocenteBase[] = [
    { id: '1', nome: 'JANAINA ALBUQUERQUE DE CAMARGO', siape: '1866419', email: 'janaina@id.uff.br', vinculo: 'efetivo', depto: 'SSN' },
    { id: '2', nome: 'ANA PAULA ORNELLAS MAURIEL', siape: '2336133', email: 'ana@id.uff.br', vinculo: 'efetivo', depto: 'SSN' },
  ];

  const relatorioTexto = `
Semestre\tCod Turma\tNome Docente\tSIAPE\tCod Disciplina\tNome Disciplina
2026.2\tJ2\tJANAINA ALBUQUERQUE DE CAMARGO\t1866419\tSSN00307\tPESQUISA SOCIAL E SERVIÇO SOCIAL
2026.2\tJ2\tJANAINA ALBUQUERQUE DE CAMARGO\t1866419\tSSN00317\tSUPERVISÃO ACADÊMICA DE ESTÁGIO I-A
2026.2\tA5\tANA PAULA ORNELLAS MAURIEL\t2336133\tSSN00304\tTCC I
  `.trim();

  const parsed = parsearRelatorioPlanejamento(relatorioTexto, '2026.2', docentes, []);
  assert.equal(parsed.novos.length, 3);

  const ementas: EmentaVinculo[] = [
    { ...parsed.novos[0], enviou: 'Sim', modelo: 'Sim' }, // Janaina disciplina 1 OK
    { ...parsed.novos[1], enviou: 'Sim', modelo: 'Não' }, // Janaina disciplina 2 FORA DO PADRÃO!
    { ...parsed.novos[2], enviou: 'Sim', modelo: 'Sim' }, // Ana Paula 100% OK
    {
      semestre: '2025.2',
      turma: 'A1',
      docente: 'ANA PAULA ORNELLAS MAURIEL',
      siape: '2336133',
      coddisc: 'SSN00100',
      nomedisc: 'ANTIGA',
      enviou: 'Não',
      modelo: 'Não',
    },
  ];

  // Apenas >= 2026.1 deve entrar, e Janaina deve aparecer mesmo tendo 1 disciplina OK!
  const irregulares = coletarDocentesEmentasIrregulares(ementas, docentes, '2026.1');
  assert.equal(irregulares.length, 1);
  assert.equal(irregulares[0].docente, 'JANAINA ALBUQUERQUE DE CAMARGO');
  assert.equal(irregulares[0].email, 'janaina@id.uff.br');
  assert.equal(irregulares[0].foraModelo.length, 1);
});

test('reconciliarScdpSei e gerarDossieDocente integram SCDP e SEI', () => {
  const scdp: ProcessoSCDP[] = [
    {
      id: 'SCDP-1',
      siape: '111',
      docenteNome: 'Rodrigo Silva Lima',
      tipo: 'afastamento',
      inicio: '2026-08-06',
      termino: '2026-12-20',
      pcdp: '0124/2026-01',
      numero: '23069.170368/2025-10',
      local: 'São Paulo',
      instituicao: 'USP',
      pendencia: '',
      status: 'Em análise',
      enviarDoc: false,
      usufruida: false,
      observacoes: '',
      prazo: '',
      cpf: '',
    },
    {
      id: 'SCDP-2',
      siape: '222',
      docenteNome: 'Ana Paula Ornellas Mauriel',
      tipo: 'afastamento',
      inicio: '2026-09-01',
      termino: '2026-09-10',
      pcdp: '0130/2026-02',
      numero: '',
      local: 'Brasília',
      instituicao: 'CAPES',
      pendencia: 'Pendente prestação de contas',
      status: 'Pendente',
      enviarDoc: true,
      usufruida: false,
      observacoes: '',
      prazo: '',
      cpf: '',
    },
  ];
  const sei: ProcessoSEI[] = [
    {
      id: 2,
      numero: '23069.170368/2025-10',
      assunto: 'Pessoal: Afastamento de Docente no País',
      interessado: 'Rodrigo Silva Lima',
      dataEntrada: '2026-08-06',
      unidade: 'SSN',
      usuario: '***',
      descricao: 'Recebido',
      situacao: 'Para encaminhar',
      pendencia: 'Para encaminhar',
      unidadeEncaminhar: 'DACQ/CPD',
      unidadeOrigem: 'SSN',
      linkDocumento: '',
      vistoSSN: true,
      cienciaChefia: false,
      cienciaInteressado: false,
      encaminhado: false,
      dataEncaminhamento: '',
      observacoes: '',
      historico: [],
    },
  ];
  const rec = reconciliarScdpSei(scdp, sei);
  assert.equal(rec.integrados, 1);
  assert.equal(rec.scdpSemSei.length, 1);
  assert.equal(rec.scdpSemSei[0].id, 'SCDP-2');

  const store: GestaoStore = {
    docentes: [],
    scdp,
    sei,
    plenarias: {},
    ementas: [],
    funcional: [
      {
        nome: 'RODRIGO SILVA LIMA (SIAPE 12345)',
        nivelAtual: 'ADJUNTO III - B3',
        proximoNivel: 'ADJUNTO IV - B4',
        ultimaProgr: '04/2024',
        proximaProgr: '04/2026',
        vencimento: 'VENCIDA',
      },
    ],
    planilhas: [],
    unidadesUff: [],
  };
  const dossie = gerarDossieDocente('Rodrigo Silva Lima', store);
  assert.equal(dossie.scdp.length, 1);
  assert.equal(dossie.sei.length, 1);
  assert.equal(dossie.funcional?.vencimento, 'VENCIDA');
});

test('padronização (SIAPE, Nº SEI texto, Sim/Não) e extração automática SCDP a partir do SEI', () => {
  const docentes: DocenteBase[] = [
    { id: 'D1', nome: 'ELIANE MARTINS DE SOUZA', siape: '1945001', vinculo: 'efetivo', depto: 'SSN', email: 'eliane@id.uff.br' },
  ];
  assert.equal(matchDocentePorChave(docentes, 'ELIANE ALTERADO', '1945001')?.id, 'D1');
  assert.equal(formatarNumeroSEIPadrao('23069170999202611'), '23069.170999/2026-11');
  assert.equal(normalizarSimNao('sim'), 'Sim');
  assert.equal(normalizarSimNao('NÃO'), 'Não');

  const procSei: ProcessoSEI = {
    id: 99,
    numero: '23069.170999/2026-11',
    assunto: 'Pessoal: Prorrogação de Afastamento no Exterior',
    interessado: 'ELIANE MARTINS DE SOUZA',
    dataEntrada: '2026-11-01',
    unidade: 'SSN',
    usuario: 'Secretaria',
    descricao: 'PCDP 001999/26 para período 01/03/2027 a 30/08/2027 com documentação fora do padrão.',
    situacao: 'Em andamento',
    pendencia: 'Falta Envio da Documentação Correta',
    unidadeEncaminhar: 'PROGEPE',
    unidadeOrigem: 'SSN',
    linkDocumento: '',
    vistoSSN: true,
    cienciaChefia: false,
    cienciaInteressado: false,
    encaminhado: false,
    dataEncaminhamento: '',
    observacoes: '',
    historico: [],
  };

  assert.equal(isSeiRelacionadoScdp(procSei), true);
  const scdpAuto = extrairDadosScdpDeSei(procSei, docentes);
  assert.equal(scdpAuto.tipo, 'prorrogacao');
  assert.equal(scdpAuto.pcdp, '001999/26');
  assert.equal(scdpAuto.inicio, '2027-03-01');
  assert.equal(scdpAuto.termino, '2027-08-30');
  assert.equal(scdpAuto.docForaPadrao, true);
  assert.equal(scdpAuto.local, 'Exterior');
});

test('cruzamento Ementas x SCDP, SLA, Calendário Unificado, Resumo de Pendências e Ecossistema', () => {
  const store: GestaoStore = {
    docentes: [
      { id: '1', nome: 'RODRIGO SILVA LIMA', siape: '3534321', email: 'rodrigo@id.uff.br', vinculo: 'efetivo', depto: 'SSN' },
      { id: '2', nome: 'JANAINA ALBUQUERQUE DE CAMARGO', siape: '1866419', email: 'janaina@id.uff.br', vinculo: 'efetivo', depto: 'SSN' },
    ],
    scdp: [
      {
        id: 'S1',
        siape: '3534321',
        docenteNome: 'RODRIGO SILVA LIMA',
        tipo: 'afastamento',
        inicio: '2026-08-01',
        termino: '2026-11-25',
        pcdp: '000847/26',
        numero: '23069.170368/2025-10',
        local: 'SP',
        instituicao: 'USP',
        pendencia: 'Relatório fora das especificações',
        status: 'Pendente',
        enviarDoc: true,
        usufruida: false,
        observacoes: '',
        prazo: '',
        cpf: '',
        docForaPadrao: true,
        docForaPadraoMotivo: 'Falta assinatura no relatório de viagem',
      },
    ],
    sei: [
      {
        id: 10,
        numero: '23069.170368/2025-10',
        assunto: 'Pessoal: Afastamento',
        interessado: 'RODRIGO SILVA LIMA',
        dataEntrada: '2026-11-01',
        unidade: 'SSN',
        usuario: 'Sec',
        descricao: 'Em caixa',
        situacao: 'Em andamento',
        pendencia: 'Para encaminhar',
        unidadeEncaminhar: 'DACQ/CPD',
        unidadeOrigem: 'SSN',
        linkDocumento: '',
        vistoSSN: true,
        cienciaChefia: true,
        cienciaInteressado: false,
        encaminhado: false,
        dataEncaminhamento: '',
        observacoes: '',
        historico: [],
      },
    ],
    plenarias: {
      '2026': { ano: '2026', datas: ['NOVEMBRO - 18.11.2026'], docentes: [] },
    },
    ementas: [
      {
        semestre: '2026.2',
        turma: 'A1',
        docente: 'RODRIGO SILVA LIMA',
        siape: '3534321',
        coddisc: 'SSN00304',
        nomedisc: 'POLÍTICA SOCIAL',
        enviou: 'Não',
        modelo: 'Não',
      },
      {
        semestre: '2026.1',
        turma: 'J2',
        docente: 'JANAINA ALBUQUERQUE DE CAMARGO',
        siape: '1866419',
        coddisc: 'SSN00307',
        nomedisc: 'PESQUISA SOCIAL',
        enviou: 'Sim',
        modelo: 'Não',
      },
    ],
    funcional: [
      {
        nome: 'RODRIGO SILVA LIMA',
        nivelAtual: 'ADJ III',
        proximoNivel: 'ADJ IV',
        ultimaProgr: '11/2024',
        proximaProgr: '11/2026',
        vencimento: 'VENCIDA',
      },
    ],
    planilhas: [],
    unidadesUff: ['DACQ/CPD'],
  };

  // Cruzamento Ementas x SCDP
  const conflitos = cruzarEmentasComAfastamentosScdp(store.ementas, store.scdp, store.docentes);
  assert.equal(conflitos.length, 1);
  assert.equal(conflitos[0].scdp.pcdp, '000847/26');

  // SLA e retorno SCDP
  const metricas = calcularMetricasPrazoDepartamento(store, 30, new Date('2026-11-18T12:00:00'));
  assert.equal(metricas.mediaAtivosDias, 17);
  assert.equal(metricas.retornosScdpJanela.length, 1);

  // Calendário
  const eventos = construirEventosCalendario(store, '2026-11');
  assert.equal(eventos.some((e) => e.tipo === 'plenaria'), true);
  assert.equal(eventos.some((e) => e.tipo === 'scdp-termino'), true);
  assert.equal(eventos.some((e) => e.tipo === 'funcional'), true);

  // Resumo de Pendências consolidado por semestre + SCDP
  const resumo = gerarTemplateResumoPendencias(store, '2026.1');
  assert.equal(resumo.ementasPorSemestre.length, 2);
  assert.equal(resumo.scdpIrregulares.length, 1);
  assert.equal(resumo.destinatarios.length, 2);
  assert.match(resumo.corpo, /Semestre 2026\.2/);
  assert.match(resumo.corpo, /Semestre 2026\.1/);
  assert.match(resumo.corpo, /Falta assinatura no relatório de viagem/);

  // Ecossistema manifesto e importação sem duplicidade
  const manifesto = criarManifestoEcossistema(store);
  assert.equal(manifesto.schemaVersion, 2);
  const resEco = importarPacoteEcossistema(store, {
    origemAppId: 'eco-estagio-ssn',
    origemNome: 'Estágio SSN',
    schemaVersion: 2,
    docentes: [
      { id: 'D-NEW', nome: 'NOVO DOCENTE EXTERNO', siape: '9998887', vinculo: 'efetivo', depto: 'SSN' },
      { id: 'D-DUP', nome: 'RODRIGO SILVA LIMA', siape: '3534321', vinculo: 'efetivo', depto: 'SSN' },
    ],
  });
  assert.equal(resEco.nextStore.docentes.length, 3);
  assert.equal(resEco.docentesMesclados, 2);
});

test('segurança: prototype stripping, validação de URL http/https, CSV/XLSX formula guard e sanitizeGestaoStore', () => {
  // 1. JSON.parse seguro contra __proto__ / constructor
  const parsed = parseSafeJson<Record<string, unknown>>(
    '{"nome":"DOCENTE","__proto__":{"admin":true},"constructor":{"bad":1},"nested":{"prototype":"x","ok":42}}'
  );
  assert.ok(parsed);
  assert.equal(Object.prototype.hasOwnProperty.call(parsed, '__proto__'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(parsed, 'constructor'), false);
  assert.equal((parsed.nested as Record<string, unknown>).ok, 42);
  assert.equal(Object.prototype.hasOwnProperty.call(parsed.nested as object, 'prototype'), false);
  assert.equal(({} as Record<string, unknown>).admin, undefined);

  const stripped = stripUnsafeKeys({ safe: 'ok', __proto__: { polluted: true } } as Record<string, unknown>);
  assert.equal(stripped.safe, 'ok');

  // 2. Sanitize URL apenas http/https
  assert.equal(sanitizeHttpUrl('https://docs.google.com/spreadsheets/d/abc/edit'), 'https://docs.google.com/spreadsheets/d/abc/edit');
  assert.equal(sanitizeHttpUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeHttpUrl('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(sanitizeHttpUrl('ftp://example.com/file'), '');

  // 3. Neutralização de fórmulas em CSV e XLSX + sanitizeFilenamePart
  assert.equal(sanitizeSpreadsheetCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(sanitizeSpreadsheetCell('+1+1'), "'+1+1");
  assert.equal(sanitizeSpreadsheetCell('@CMD'), "'@CMD");
  assert.equal(escapeCsvCell('=1+1; "teste"'), '"\'=1+1; ""teste"""');
  assert.equal(sanitizeFilenamePart('../../segredo/arquivo?.xlsx'), 'segredo_arquivo_.xlsx');

  // 4. sanitizeGestaoStore preserva tipos/enum reais do GestaoStore e descarta URLs inseguras
  const storeClean = sanitizeGestaoStore({
    docentes: [{ id: 'D1', nome: 'ANA', vinculo: 'efetivo', depto: 'SSN' }],
    scdp: [
      {
        id: 'S1',
        siape: '123',
        docenteNome: 'ANA',
        tipo: 'afastamento',
        inicio: '2026-08-01',
        termino: '2026-08-10',
        pcdp: '0001/26',
        numero: '23069.170101/2026-03',
        local: 'RJ',
        instituicao: 'UFF',
        pendencia: '',
        status: 'Em análise',
        enviarDoc: false,
        usufruida: false,
        observacoes: 'Obs preservada',
        prazo: '10 dias',
        cpf: '',
      },
    ],
    sei: [
      {
        id: 1,
        numero: '23069.170101/2026-03',
        assunto: 'Afastamento',
        interessado: 'ANA',
        dataEntrada: '2026-08-01',
        unidade: 'SSN',
        usuario: 'Sec',
        descricao: 'Desc',
        situacao: 'Em andamento',
        pendencia: '',
        unidadeEncaminhar: 'PROGEPE',
        unidadeOrigem: 'SSN',
        linkDocumento: 'javascript:alert(1)',
        vistoSSN: true,
        cienciaChefia: false,
        cienciaInteressado: false,
        encaminhado: false,
        dataEncaminhamento: '',
        observacoes: '',
        historico: [],
      },
    ],
    ementas: [
      {
        semestre: '2026.2',
        turma: 'A1',
        docente: 'ANA',
        siape: '123',
        coddisc: 'SSN001',
        nomedisc: 'SERVIÇO SOCIAL',
        enviou: 'Sim',
        modelo: 'Não',
      },
    ],
  });
  assert.ok(storeClean);
  assert.equal(storeClean.scdp[0].status, 'Em análise');
  assert.equal(storeClean.scdp[0].observacoes, 'Obs preservada');
  assert.equal(storeClean.sei[0].linkDocumento, '');
  assert.equal(storeClean.ementas[0].enviou, 'Sim');
  assert.equal(storeClean.ementas[0].modelo, 'Não');

  // 5. buildXlsxBytes gera ZIP válido (assinatura PK 0x50 0x4B 0x03 0x04) e neutraliza fórmulas
  const xlsxBytes = buildXlsxBytes([
    {
      name: 'Relatorio_Muito_Longo_Com/Caracteres:Invalidos_123456',
      rows: [
        ['Docente', 'Valor'],
        ['ANA', '=HYPERLINK("http://evil")'],
      ],
    },
  ]);
  assert.equal(xlsxBytes[0], 0x50);
  assert.equal(xlsxBytes[1], 0x4b);
  assert.equal(xlsxBytes[2], 0x03);
  assert.equal(xlsxBytes[3], 0x04);
  const xlsxAscii = new TextDecoder().decode(xlsxBytes);
  assert.match(xlsxAscii, /&apos;=HYPERLINK/);
  assert.match(xlsxAscii, /name="Relatorio_Muito_Longo_Com_Carac"/);

  // 6. hojeISO usa data local sem deslocamento UTC tardio
  const lateLocal = new Date(2026, 10, 18, 22, 45, 0);
  assert.equal(hojeISO(lateLocal), '2026-11-18');
});
