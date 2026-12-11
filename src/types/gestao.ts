export type ModuleId =
  | 'visao'
  | 'scdp'
  | 'sei'
  | 'plenarias'
  | 'ementas'
  | 'funcional'
  | 'relatorios'
  | 'planilhas';

export type ScdpTipo = 'afastamento' | 'prorrogacao' | 'ferias';
export type ScdpStatus = 'Concluído' | 'Em análise' | 'Pendente' | 'Cancelado';

export interface DocenteBase {
  id: string;
  nome: string;
  siape?: string;
  cpf?: string;
  email?: string;
  vinculo: 'efetivo' | 'substituto';
  depto: string;
}

export interface ProcessoSCDP {
  id: string;
  siape: string; // CPF ou identificador usado como chave
  docenteNome: string;
  tipo: ScdpTipo;
  inicio: string; // YYYY-MM-DD
  termino: string; // YYYY-MM-DD
  pcdp: string;
  numero: string; // Nº Processo SEI
  local: string;
  instituicao: string;
  pendencia: string;
  status: ScdpStatus;
  enviarDoc: boolean;
  usufruida: boolean;
  observacoes: string;
  prazo: string;
  cpf: string;
  docForaPadrao?: boolean;
  docForaPadraoMotivo?: string;
  cobrancaDocRegistradaEm?: string;
}

export type PendenciaSEI =
  | ''
  | 'Falta Documentação e Ciência da Chefia'
  | 'Falta Documentação e Ciência do Interessado'
  | 'Falta Ciência do Interessado'
  | 'Falta Ciência da Chefia'
  | 'Falta Documentação: Relatório, Formulário ou Ata'
  | 'Falta Envio da Documentação Correta'
  | 'Para encaminhar'
  | 'Processo Comum em andamento';

export interface MovimentoHistoricoSEI {
  data: string; // YYYY-MM-DD
  desc: string;
  autor: string;
  unidade?: string;
  hora?: string;
}

export interface ProcessoSEI {
  id: number;
  numero: string;
  assunto: string;
  interessado: string;
  dataEntrada: string; // YYYY-MM-DD
  unidade: string;
  usuario: string;
  descricao: string;
  situacao: string;
  pendencia: PendenciaSEI | string;
  unidadeEncaminhar: string;
  unidadeOrigem: string;
  linkDocumento: string;
  vistoSSN: boolean;
  cienciaChefia: boolean;
  cienciaInteressado: boolean;
  encaminhado: boolean;
  dataEncaminhamento: string;
  observacoes: string;
  historico: MovimentoHistoricoSEI[];
  _duplicatasOcultas?: number;
}

export type PlenariaStatusCode =
  | ''
  | 'PRESENTE'
  | 'AUSENTE'
  | 'FALTA JUSTIFICADA POR EMAIL'
  | 'LICENÇA MÉDICA'
  | 'LICENÇA CAPACITAÇÃO'
  | 'AFASTAMENTO PÓS-DOUTORADO'
  | 'LICENÇA PRÊMIO';

export interface PlenariaDocente {
  nome: string; // Pode conter "(SIAPE 1234567)" no armazenamento
  substituto: boolean;
  presencas: Record<string, PlenariaStatusCode>;
  inativoEm?: string; // DD.MM.AAAA
  motivoInativacao?: string;
}

export interface PlenariaAnoDados {
  ano: string;
  datas: string[];
  docentes: PlenariaDocente[];
}

export interface EmentaVinculo {
  semestre: string;
  turma: string;
  docente: string;
  siape: string;
  coddisc: string;
  nomedisc: string;
  enviou: 'Sim' | 'Não' | '';
  modelo: 'Sim' | 'Não' | '';
  obs?: string;
  cobrancaRegistradaEm?: string;
}

export type VencimentoFuncional = 'VENCIDA' | 'EM ANDAMENTO' | 'TETO' | 'SEM INFORMAÇÕES';

export interface FuncionalDocente {
  nome: string;
  nivelAtual: string;
  proximoNivel: string;
  ultimaProgr: string; // MM/AAAA
  proximaProgr: string; // MM/AAAA
  vencimento: VencimentoFuncional;
}

export interface PlanilhaLink {
  id: string;
  modulo: Exclude<ModuleId, 'visao' | 'relatorios' | 'planilhas'>;
  nome: string;
  tituloPlanilha: string;
  spreadsheetId: string;
  url: string;
  abas: string[];
  descricao: string;
  atualizacao: string;
}

export interface ToastMessage {
  id: string;
  tipo: 'success' | 'error' | 'info' | 'warn';
  titulo: string;
  msg: string;
}

export interface EcossistemaModuloExterno {
  id: string;
  nome: string;
  categoria: 'academico' | 'administrativo' | 'extensao' | 'pesquisa' | 'outro';
  url?: string;
  chavePrimaria: 'siape' | 'numeroSei' | 'email' | 'semestre';
  status: 'conectado' | 'preparado';
  ultimaSincronizacao?: string;
  totalRegistros?: number;
  descricao?: string;
}

export interface GestaoStore {
  schemaVersion?: number;
  docentes: DocenteBase[];
  scdp: ProcessoSCDP[];
  sei: ProcessoSEI[];
  plenarias: Record<string, PlenariaAnoDados>;
  ementas: EmentaVinculo[];
  funcional: FuncionalDocente[];
  planilhas: PlanilhaLink[];
  unidadesUff: string[];
  ecossistemaModulos?: EcossistemaModuloExterno[];
}
