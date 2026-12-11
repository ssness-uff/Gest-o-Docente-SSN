# Prompt Único — Sistema Integrado **Gestão Docente (SSN · UFF)**

Este documento funciona como **Prompt Único mestre** para construir o aplicativo **Gestão Docente** do zero (como se fosse a primeira vez) **ou** integrá-lo de forma segura e isolada dentro de um repositório/ecossistema existente sem danificar estilos, estado ou funcionalidades nem do sistema hospedeiro nem do próprio módulo.

---

## Como usar este documento

- **Modo A — Construção do zero (Repositório Novo):** Copie todo o bloco dentro da seção **"PROMPT ÚNICO PARA COPIAR E COLAR"** e envie como prompt inicial em um projeto React + TypeScript + Vite + Tailwind CSS v4.
- **Modo B — Integração Segura em Projeto Existente (Sem Danos):** Copie o mesmo bloco e informe ao agente qual é o componente raiz ou rota do projeto hospedeiro onde `<GestaoDocenteApp />` deve ser montado, mantendo intactas todas as regras de **Isolamento Modular (Seção 2)**.

---

## PROMPT ÚNICO PARA COPIAR E COLAR

```markdown
Atue como Arquiteto de Software Sênior, Especialista em UX/Design Engineering e Gestão de Banco de Dados Departamental.

Construa (ou integre como módulo totalmente isolado e completo) a plataforma **Gestão Docente** para a Secretaria do **Departamento de Serviço Social de Niterói (SSN · UFF — Universidade Federal Fluminense)**, unificando 5 controles acadêmico-administrativos antes operados em planilhas Google Sheets / Apps Script isoladas em uma única aplicação React + TypeScript integrada, interdependente, com alto rigor visual, acessibilidade e impressão oficial A4.

REGRA ABSOLUTA DE PARIDADE:
Não remova, simplifique nem omita nenhuma funcionalidade, sub-aba, parser, cálculo, máscara de privacidade (LGPD), integração cruzada, exportação ou fluxo descrito abaixo. Se estiver integrando dentro de um repositório maior, isole CSS, armazenamento local, eventos e rotas para não colidir com o sistema hospedeiro nem alterar o comportamento interno do Gestão Docente.

=====================================================================
1. STACK, DEPENDÊNCIAS E ARQUITETURA DE ARQUIVOS
=====================================================================
- Framework: React 19 + TypeScript (strict) + Vite.
- Estilização: Tailwind CSS v4 (`@import "tailwindcss";`) com CSS Custom Properties semânticas (`--paper-*`, `--ink-*`, `--line-*`, `--brand*`, `--gold*`, `--ok*`, `--warn*`, `--danger*`, `--info*`) e classes utilitárias com prefixo `gd-*`.
- Pacotes obrigatórios:
  - `lucide-react` (ícones)
  - `motion` (`motion/react` — AnimatePresence e MotionConfig)
  - Sem dependência `xlsx`: exportação multi-aba `.xlsx` gerada nativamente em TypeScript puro via `utils/xlsxWriter.ts`
- Estrutura modular recomendada (dentro de `src/` ou encapsulada em `src/modules/gestao-docente/` quando integrada a um projeto hospedeiro):
  - `types/gestao.ts` — Contratos TypeScript completos do domínio e Schema v2.
  - `data/seedData.ts` — Dados iniciais reais/estruturados (`UNIDADES_UFF`, 5 `INITIAL_PLANILHAS`, `buildInitialDocentes`, `buildInitialSCDP`, `INITIAL_SEI`, `buildInitialPlenarias`, `buildInitialEmentas`, `buildInitialFuncional`, `createSeedStore`).
  - `utils/domain.ts` — Funções puras de domínio: normalização, máscaras LGPD/SEI, data local `hojeISO`, ordenação PCDP, parsers SEI e de planejamento de ementas, motor evolutivo de encaminhamento SEI, ponte bidirecional SCDP ↔ SEI, cálculos de plenária, cruzamentos, SLA, calendário unificado e gerador de template de e-mail.
  - `utils/ecosystem.ts` — Contrato Schema v2 para acoplamento de outros aplicativos do departamento (`BroadcastChannel`, `CustomEvent`, manifesto e importação sem duplicidade).
  - `utils/security.ts` — `stripUnsafeKeys`, `parseSafeJson`, `sanitizeHttpUrl` (`http:`/`https:`), `sanitizeSpreadsheetCell`, `escapeCsvCell`, `sanitizeFilenamePart` e `sanitizeGestaoStore`.
  - `utils/xlsxWriter.ts` — Gerador OpenXML/ZIP puro em TypeScript (`buildXlsxBytes`, `downloadXlsxWorkbook`) com proteção contra injeção de fórmulas.
  - `utils/exportUtils.ts` — Exportações `.xlsx` multi-aba e `.csv` (UTF-8 com BOM) seguras.
  - `components/`:
    - `AppShell.tsx` — Layout com barra lateral fixa colapsável em desktop + drawer móvel, cabeçalho de 3 zonas com sub-abas superiores, atalho `⌘K`, alternância de tema claro/escuro e ações rápidas.
    - `CommandPaletteModal.tsx` — Paleta de comando instantânea (`⌘K` / `Ctrl+K`) para módulos, docentes, SCDP, SEI e ações rápidas.
    - `ToastStack.tsx` — Notificações estilo Sonner com `AnimatePresence` e pausa automática ao passar o mouse, focar ou ocultar a aba.
    - `ConfirmModal.tsx` — Modal de confirmação com botão **Segurar para confirmar (900ms / retorno 200ms)** quando `danger={true}`.
    - `CopyActionButton.tsx` — Botão de cópia com troca animada Copy ↔ Check.
    - `PrintPreviewModal.tsx` — Prévia A4 institucional (Retrato/Paisagem) e impressão isolada via `@media print`.
    - `VisaoIntegradaView.tsx`, `ScdpView.tsx`, `SeiView.tsx`, `PlenariaView.tsx`, `EmentasView.tsx`, `FuncionalView.tsx`, `RelatoriosView.tsx`, `PlanilhasView.tsx`.
  - `App.tsx` (ou `GestaoDocenteRoot.tsx` exportado para integração em outro app).

=====================================================================
2. CONTRATO DE ISOLAMENTO E INTEGRAÇÃO SEGURA EM OUTRO PROJETO
=====================================================================
Ao integrar este projeto em um sistema hospedeiro (ou ao criá-lo já pronto para acoplamento futuro), cumpra estritamente:
1. **Componente Raiz Autônomo (`GestaoDocenteApp`)**:
   - Aceite props opcionais para integração limpa: `initialStore?: Partial<GestaoStore>`, `storageKeyPrefix?: string` (padrão `'gestao_docente'`), `embedded?: boolean` (quando `true`, evita sobrescrever `document.title` ou usar `100vh` rígido fora do container hospedeiro), `onStoreChange?: (store: GestaoStore) => void` e `onCloseEmbedded?: () => void`.
2. **Namespace de Armazenamento**:
   - Store principal: `localStorage` chave `gestao_docente_store_v2` (com migração automática de links configurados na chave legada `gestao_docente_store_v1`).
   - Tema: `localStorage` chave `gestao_docente_theme` (`'light' | 'dark'`), aplicado em `data-theme` (no elemento raiz do módulo ou em `document.documentElement` quando standalone).
3. **Namespace de CSS e Impressão**:
   - Prefixar classes customizadas de animação/superfície com `.gd-*` (`gd-interactive-card`, `gd-modal-backdrop`, `gd-modal-panel`, `gd-drawer-panel`, `gd-toast`, `gd-view-enter`, `gd-hold-fill`, `gd-copy-swap`, `gd-pulse-dot`).
   - Envolver a raiz do app em `.app-shell-root` e isolar impressão A4 via `body.printing-from-preview`: ao imprimir pela Prévia Oficial, ocultar `.app-shell-root`, `.no-print`, `.print-preview-chrome` e renderizar apenas `.print-preview-sheet` em A4 com `@page` dinâmico (`portrait` ou `landscape`).
4. **Ponte de Ecossistema (v2)**:
   - Emitir eventos cross-tab/cross-module via `BroadcastChannel('gestao_docente_ssn_uff_v1')` e `window.dispatchEvent(new CustomEvent('gestao-docente:sync', { detail }))` sempre que houver criação/sincronização SCDP ↔ SEI ou importação de pacotes externos.
   - Suportar acoplamento de outros apps departamentais por chaves primárias compartilhadas (`siape`, `numeroSei`, `email`, `semestre`) e importação de pacotes JSON com deduplicação idempotente.

=====================================================================
3. DESIGN SYSTEM & ENGENHARIA DE INTERAÇÃO
=====================================================================
- **Identidade Visual (Editorial Acadêmica UFF / SSN)**:
  - Fontes Google Fonts no `index.html`:
    - Sans UI: `Plus Jakarta Sans` (pesos 400, 500, 600, 700, 800)
    - Títulos/Cabeçalhos: `Source Serif 4` (pesos 600, 700; classe `.font-serif-title` com `text-wrap: balance`)
    - Códigos/SIAPE/SEI/Datas: `JetBrains Mono` (pesos 400, 500, 600; classe `.font-mono-code`)
  - Paleta Modo Claro (`:root` — Botanical Moss & Academic Gold):
    - `--paper-0: #F2F5EF`, `--paper-1: #FFFFFF`, `--paper-2: #E7EDE3`, `--paper-3: #D8E2D2`
    - `--ink-0: #0C1A10`, `--ink-1: #1D2D20`, `--ink-2: #4A5B4D`, `--ink-3: #6C7D6F`
    - `--line-1: #DCE4D7`, `--line-2: #C0CCB9`
    - `--moss-bg: #0F2E12`, `--moss-surface: #183D1B`, `--tea-green: #A9C78B`, `--leaf-green: #6E9A47`
    - `--brand: #3F7A2E`, `--brand-2: #245A1F`, `--brand-3: #0F2E12`, `--brand-soft: #E5EFE0`, `--brand-text: #1E4618`
    - `--gold: #D49B1A`, `--gold-2: #8C6306`, `--gold-soft: #FBF1D4`
    - Semânticas: `--ok: #2D6A2E` (`#E5EFE0`), `--warn: #946807` (`#FBF1D4`), `--danger: #B03A3A` (`#F7E2E2`), `--info: #2D5A7A` (`#E4EEF5`)
  - Paleta Modo Escuro (`[data-theme='dark']` — Mineral-Moss):
    - `--paper-0: #111815`, `--paper-1: #18221D`, `--paper-2: #202C26`, `--paper-3: #2A3831`
    - `--ink-0: #EEF4EC`, `--ink-1: #DBE5D9`, `--ink-2: #AAB9AC`, `--ink-3: #8A998C`
    - `--brand: #6E9A47`, `--brand-2: #245A1F`, `--brand-soft: #1E3320`, `--brand-text: #B8D99D`
    - `--gold: #E0AB2D`, `--gold-2: #F0C457`, `--gold-soft: #352B12`
- **Curvas, Sombras e Tactilidade**:
  - `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`
  - `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)`
  - `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)`
  - Sombras em camadas (`--shadow-card`, `--shadow-elevated`, `--shadow-modal`).
  - Feedback tátil global em botões e controles (`:active:not(:disabled)` -> `scale(0.97)`).
  - Hover em cards (`.gd-interactive-card`) condicionado a `@media (hover: hover) and (pointer: fine)` para evitar sticky hover em touch.
  - Transições `@starting-style` para `.gd-modal-backdrop`, `.gd-modal-panel`, `.gd-drawer-panel`, `.gd-toast` e `.gd-view-enter`.
  - Paleta de comandos `⌘K` abre/fecha com **zero animação** para resposta instantânea de teclado.
  - `ConfirmModal` destrutivo (`danger={true}`) exige **Segurar para confirmar** por `900ms` lineares com barra de preenchimento `.gd-hold-fill` e retorno de `200ms` ao soltar antes da conclusão.
  - `ToastStack` com até 4 toasts visíveis, timer de 5s pausado em `onMouseEnter`, `onFocusCapture` ou `document.hidden`.
  - Respeito integral a `@media (prefers-reduced-motion: reduce)` e `<MotionConfig reducedMotion="user">`.
  - Números tabulares (`tabular-nums`) em contadores, datas, dias e percentuais.

=====================================================================
4. MODELO DE DADOS COMPLETO (TYPESCRIPT)
=====================================================================
Implementar exatamente as interfaces abaixo em `types/gestao.ts`:

- `ModuleId`: `'visao' | 'scdp' | 'sei' | 'plenarias' | 'ementas' | 'funcional' | 'relatorios' | 'planilhas'`
- `ScdpTipo`: `'afastamento' | 'prorrogacao' | 'ferias'`
- `ScdpStatus`: `'Em análise' | 'Pendente' | 'Concluído' | 'Cancelado'`
- `DocenteBase`: `{ id, nome, siape?, cpf?, email?, vinculo: 'efetivo' | 'substituto', depto: string }`
- `ProcessoSCDP`: `{ id, siape, docenteNome, tipo: ScdpTipo, inicio, termino, pcdp, numero, local, instituicao, pendencia, status: ScdpStatus, enviarDoc: boolean, usufruida: boolean, observacoes, prazo, cpf, docForaPadrao?: boolean, docForaPadraoMotivo?: string, cobrancaDocRegistradaEm?: string }`
- `PendenciaSEI`: `'' | 'Falta Documentação e Ciência da Chefia' | 'Falta Documentação e Ciência do Interessado' | 'Falta Ciência do Interessado' | 'Falta Ciência da Chefia' | 'Falta Documentação: Relatório, Formulário ou Ata' | 'Falta Envio da Documentação Correta' | 'Para encaminhar' | 'Processo Comum em andamento'`
- `MovimentoHistoricoSEI`: `{ data, hora?, unidade?, desc, autor }`
- `ProcessoSEI`: `{ id: number, numero, assunto, interessado, dataEntrada, unidade, usuario, descricao, situacao, pendencia: PendenciaSEI | string, unidadeEncaminhar, unidadeOrigem, linkDocumento, vistoSSN: boolean, cienciaChefia: boolean, cienciaInteressado: boolean, encaminhado: boolean, dataEncaminhamento, observacoes, historico: MovimentoHistoricoSEI[], _duplicatasOcultas?: number }`
- `PlenariaStatusCode`: `'' | 'PRESENTE' | 'AUSENTE' | 'FALTA JUSTIFICADA POR EMAIL' | 'LICENÇA MÉDICA' | 'LICENÇA CAPACITAÇÃO' | 'AFASTAMENTO PÓS-DOUTORADO' | 'LICENÇA PRÊMIO'`
- `PlenariaDocente`: `{ nome, substituto: boolean, presencas: Record<string, PlenariaStatusCode>, inativoEm?: string, motivoInativacao?: string }`
- `PlenariaAnoDados`: `{ ano: string, datas: string[], docentes: PlenariaDocente[] }`
- `EmentaVinculo`: `{ semestre, turma, docente, siape, coddisc, nomedisc, enviou: 'Sim' | 'Não' | string, modelo: 'Sim' | 'Não' | string, cobrancaRegistradaEm?: string }`
- `VencimentoFuncional`: `'VENCIDA' | 'EM ANDAMENTO' | 'TETO' | 'SEM INFORMAÇÕES'`
- `FuncionalDocente`: `{ nome, nivelAtual, proximoNivel, ultimaProgr, proximaProgr, vencimento: VencimentoFuncional }`
- `PlanilhaLink`: `{ id, modulo: ModuleId, nome, tituloPlanilha, spreadsheetId, url, abas: string[], descricao, atualizacao }`
- `EcossistemaModuloExterno`: `{ id, nome, categoria: 'academico' | 'administrativo' | 'financeiro', descricao, chavePrimaria: 'siape' | 'numeroSei' | 'email' | 'semestre', url?, status: 'preparado' | 'conectado' }`
- `GestaoStore`: `{ docentes, scdp, sei, plenarias: Record<string, PlenariaAnoDados>, ementas, funcional, planilhas, unidadesUff: string[], schemaVersion?: number, ecossistemaModulos?: EcossistemaModuloExterno[] }`

Dados seed obrigatórios:
- `UNIDADES_UFF` com ~110 siglas reais de unidades/departamentos da UFF (`SSN`, `SGS`, `CPROT/AD`, `DACQ/CPD`, `PROGEPE`, `PROGRAD`, `DAP/GEPE`, `ESS`, etc.).
- 5 planilhas em `INITIAL_PLANILHAS`:
  1. `sheet-scdp` (Controle SCDP — abas `['ATG1', 'Docentes', 'Config', 'Log']`)
  2. `sheet-sei` (Acompanhamento SEI — ID oficial pré-vinculado `1ZkVB2lGLsLEbOmERer8ip3nD2lKIKAph6663fzHErao`, abas `['Página1', 'HistóricoEncaminhamentos', 'Config', 'Backup_*']`)
  3. `sheet-plenarias` (Presença em Plenárias — abas `['2023', '2024', '2025', '2026']`)
  4. `sheet-ementas` (Controle de Ementas — abas `['Controle de Ementas', 'Docentes', 'Disciplinas']`)
  5. `sheet-funcional` (Acompanhamento Funcional — aba `['Página1 (Carreira Docente)']`, 51 docentes efetivos)
- `DEFAULT_ECOSYSTEM_MODULES` (Schema v2) já mapeados para futura integração: Coordenação de Estágio / TCE SSN (chave `siape`), Núcleo Docente Estruturante — NDE / Atas (chave `semestre`), Solicitações de Diárias, Passagens e Espaço Físico (chave `numeroSei`).

=====================================================================
5. REGRAS DE NEGÓCIO, PARSERS E AUTOMAÇÕES CRUZADAS
=====================================================================
Implementar integralmente em `utils/domain.ts`, `utils/ecosystem.ts` e `App.tsx`:

1. **Privacidade / LGPD (CPF e SIAPE)**:
   - `mascararCPFExibicao(cpf)`: oculta os 3 primeiros dígitos, os 3 últimos dígitos antes do hífen e os 2 dígitos verificadores, exibindo **apenas os 3 dígitos centrais** no formato `***.XXX.***-**` (retorna `—` se inválido).
   - Na Base Unificada de Docentes (`PlanilhasView`), o CPF só pode ser informado no formulário de inclusão inicial e não deve ser exposto em claro na tabela ou modal de edição.
   - `nomeVisivel(nome)`: remove sufixos como `(SIAPE 123456)`, `[SIAPE: 123456]`, `- SIAPE 123456` na exibição sem perder o vínculo interno.
   - `substituirNomeMantendoSiape`: ao editar o nome de um docente na Base Unificada com opção de propagação ativada, atualizar em cascata `docentes`, `scdp`, `sei`, `ementas`, `funcional` e todos os anos de `plenarias` preservando eventuais tags `(SIAPE XXXXXXX)`.

2. **Controle SCDP**:
   - Ordenação `ordenarPorPcdpDesc`: prioriza ano extraído de `/AAAA` ou `/AA`, depois número PCDP decrescente e data de início.
   - Fluxo de **Documentação Fora do Padrão**: campos `docForaPadrao`, `docForaPadraoMotivo`, `cobrancaDocRegistradaEm`; ao registrar cobrança de reenvio, muda status (exceto Cancelado) para `Pendente` e gera texto de e-mail personalizado (`gerarTextoCobrancaDocScdp`) com e-mail do docente, PCDP, Nº SEI e inconsistência para cópia em 1 clique.
   - Botão **Prorrogar** cria nova `prorrogacao` herdando docente, CPF/SIAPE, Nº SEI, local e instituição com início = término anterior e prazo sugerido `60 dias`.
   - Botão **Enviar ao SEI** (`handleEnviarScdpParaSei`): gera ou vincula Nº SEI no padrão `23069.XXXXXX/AAAA-DV`, cria registro no Acompanhamento SEI com histórico de origem e redireciona sem duplicar.

3. **Acompanhamento SEI (Inteligência Evolutiva e Integração SCDP)**:
   - Máscara e validação estrita `^\d{5}\.\d{6}\/\d{4}-\d{2}$` (`aplicarMascaraSEI`, `formatarNumeroSEIPadrao`).
   - `parsearTextoSEI(texto)`: extrai múltiplos blocos da página de Controle de Processos do SEI, capturando Nº SEI, assunto, interessado e histórico.
   - `parsearApenasMovimentos(texto)`: faz parse das **4 colunas padrão do SEI** (`Data/Hora | Unidade | Usuário | Descrição`), tolerando separação por TAB, espaços múltiplos ou continuação da descrição na linha seguinte, e agrega ao histórico do processo sem duplicar entradas existentes.
   - **Detecção e correção de Interessado**: `isInteressadoAusente` detecta campos vazios, `—`, `Não informado` ou quando o campo repetiu o assunto. `extrairInteressadoDoTexto` procura rótulo `Interessado(a):` e cruza com os nomes da Base Unificada de Docentes (maior nome primeiro). Dentro dos detalhes do processo é possível editar/vincular o interessado e colar o andamento para autopreenchimento.
   - `consolidarProcessosSEI`: agrupa registros pelo Nº SEI normalizado, preserva a versão mais recente, mescla históricos únicos em ordem cronológica e contabiliza `_duplicatasOcultas`.
   - `compararCaixaSEI`: compara lista colada da caixa atual do SEI com processos ativos no painel e retorna: `permaneceram`, `sairam` (com ação em lote para baixar como encaminhados), `novosNaCaixa`, `encaminhadosQueVoltaram` (processos antes encaminhados que reapareceram) e `novosDeFato`.
   - `recomendarEncaminhamentoSEI`: aprendizado evolutivo baseado nos processos similares anteriores no painel (calcula `unidadeSugerida`, `confiancaPct` até 98% ou fallback por regras da UFF: afastamento/capacitação -> `DACQ/CPD`; regime excepcional/graduação -> `PROGRAD`; substituição/progressão/abono -> `DAP/GEPE`; demais -> `PROGEPE`), sugere `pendenciaSugerida` e `proximoPasso` analisando flags C·I·S (Chefia, Interessado, Visto SSN) e palavras-chave no texto recente (`fora do padrão`, `correspondência eletrônica`, `retornou/reabertura`).
   - **Ponte automática SEI → SCDP**:
     - `isSeiRelacionadoScdp` detecta assuntos/descrições com `afastamento`, `prorrogação`, `férias`, `capacitação`, `pós-doutorado`, `scdp`, `pcdp` ou `diárias`.
     - `extrairDadosScdpDeSei` extrai tipo, `PCDP`, datas inicial/final (`DD/MM/AAAA`), local (`Exterior` / `No País`), `docForaPadrao` e status inicial.
     - Ao importar controle ou colar/salvar andamento com opção ativada, `handleAutoSyncScdpFromSei` cria automaticamente o registro no Controle SCDP se ainda não existir ou sincroniza status/pendência/documentação fora do padrão no registro vinculado (`sugerirSyncScdpPorAndamentoSEI`), disparando evento no Ecossistema.
   - Atalho `/` foca a busca na barra SEI; ações em lote (marcar C·I·S, alterar pendência, encaminhar para unidade UFF); Rascunho Semanal pronto para copiar; gráfico de últimas 8 semanas (Entradas × Saídas).

4. **Presença em Plenárias** (nome exato da aba: **"Presença em Plenárias"**):
   - Exercícios por ano (`2023`–`2026` + botão `+ Novo Ano` copiando lista sem marcações).
   - Separação em dois blocos ordenados alfabeticamente: Quadro Efetivo e Substitutos/Colaboradores.
   - Status: `PRESENTE`, `AUSENTE`, `FALTA JUSTIFICADA POR EMAIL`, `LICENÇA MÉDICA`, `LICENÇA CAPACITAÇÃO`, `AFASTAMENTO PÓS-DOUTORADO`, `LICENÇA PRÊMIO`, `''` (em branco).
   - Cálculo de frequência (`calcPersonStats`): `base = presencas + faltas` (licenças e justificativas **não penalizam** a frequência: `freq = base > 0 ? Math.round((presencas / base) * 100) : null`).
   - **Chamada Rápida**: colar listas de presentes e justificadas (com detecção automática de licença médica, capacitação, pós-doutorado e licença prêmio), opção de marcar demais ativos como `AUSENTE` preservando licenças de longo prazo já lançadas, e relatório de nomes não encontrados.
   - **Desativação com Preservação de Histórico**: ao clicar na lixeira de um docente, abrir modal perguntando entre **Desativar** (preservando todo o histórico, pois docentes retornam como substitutos ou efetivos) ou **Excluir Permanentemente**. Na desativação, permitir escolher **Data (`dd.mm.aaaa`)** exibindo `"Inativo em: dd.mm.aaaa"` e **Motivo** (`Mudança de semestre`, `Remoção`, `Aposentadoria`, `Outro`). Permitir também **Reativar Docente** escolhendo vínculo Efetivo ou Substituto.
   - **Sincronizar Licenças SCDP → Plenárias**: cruza afastamentos/prorrogações ativos com as datas das reuniões e sugere preenchimento **apenas em células em branco ou `AUSENTE`**, nunca sobrescrevendo presenças ou justificativas manuais.

5. **Controle de Ementas**:
   - Vínculos por `semestre`, `turma`, `docente`, `siape`, `coddisc`, `nomedisc`, `enviou` (`Sim`/`Não`), `modelo` (`Sim`/`Não`), `cobrancaRegistradaEm`.
   - Ao marcar `enviou = 'Não'`, força automaticamente `modelo = 'Não'`. Botão `Modelo` fica desabilitado enquanto `enviou !== 'Sim'`.
   - **Receber Relatório de Planejamento**: modal que aceita colar TSV/CSV ou subir arquivo `.csv`/`.tsv`/`.txt` (com ou sem coluna Semestre e com ou sem coluna SIAPE), resolve docente por SIAPE ou nome na Base Unificada, previne duplicidades e alerta na prévia se algum docente importado possui afastamento SCDP sobreposto ao semestre (`cruzarEmentasComAfastamentosScdp`).
   - **Detecção de Irregulares (`>= 2026.1`)**: `coletarDocentesEmentasIrregulares` identifica qualquer docente que tenha **pelo menos 1 disciplina** não enviada **ou** enviada fora do modelo padrão (mesmo quando outras disciplinas do mesmo docente estejam corretas), permitindo copiar a lista de e-mails separados por `; `, copiar texto pronto de cobrança ou registrar a data da cobrança nos vínculos afetados.
   - **Replicar Semestre**: copia grade de um semestre origem resetando `enviou = 'Não'`, `modelo = 'Não'` e limpando cobrança.

6. **Progressão Funcional**:
   - Níveis oficiais de `ASSISTENTE I - A1` a `TITULAR - D1` (`NIVEL_OPTIONS`) e situações `VENCIDA`, `EM ANDAMENTO`, `TETO`, `SEM INFORMAÇÕES`.
   - Edição inline de níveis, datas `MM/AAAA` (validadas por `normalizarMesAno`) e situação de vencimento, filtro por categoria de carreira (`ASSISTENTE`, `ADJUNTO`, `ASSOCIADO`, `TITULAR`), filtro por vencimento e ranking prioritário de progressões vencidas ordenadas da mais antiga para a mais recente.

7. **Visão Integrada, Relatórios & Cruzamentos e Resumo de Pendências**:
   - **Visão Integrada**:
     - `Resumo Executivo`: KPIs unificados, alertas automáticos (`buildUnifiedAlerts`: SCDP doc fora do padrão [crítico], SCDP sem SEI [atenção], Progressões vencidas [crítico], SEI sem interessado [atenção], SEI parados > 45 dias [crítico], SCDP vencendo em <= 15 dias [atenção], Ementas irregulares >= 2026.1 [info], Conflito Ementas × SCDP [atenção]), métricas de SLA médio no SEI por unidade e janela de retornos SCDP (30 dias).
     - `Calendário Departamental`: grade mensal navegável interativa reunindo Plenárias, Início/Término SCDP, Férias e Progressões Funcionais previstas; clicar em um dia filtra a lista cronológica do mês para aquele dia.
   - **Relatórios & Cruzamentos**:
     - `Cruzamento SCDP × SEI`: reconciliação por Nº SEI exato ou Docente+Assunto, listando SCDP sem SEI (com botão para criar/vincular) e SEI de afastamento sem SCDP (com botão para criar SCDP automático).
     - `Dossiê por Docente`: visão 360º do docente (carreira funcional, frequência em plenárias, processos SCDP, processos SEI e ementas).
     - `Pendências Consolidadas`: resumo operacional departamental + botão global **Resumo de Pendências** no cabeçalho/relatórios que abre o template de e-mail consolidado por semestre (`gerarTemplateResumoPendencias` — reunindo ementas pendentes/fora do padrão `>= 2026.1` por semestre + documentos SCDP fora de padrão, lista de e-mails única e cópia rápida).
     - `Impressão Oficial A4`: seletor para todos os 9 escopos (`resumo`, `scdp`, `sei`, `plenarias`, `ementas`, `funcional`, `cruzamento`, `pendencias`, `dossie`) abrindo o `PrintPreviewModal` com cabeçalho institucional UFF/SSN, alternância Retrato/Paisagem, filtro "Somente pendências" e cabeçalhos em Deep Moss `#0F2E12` / `#245A1F`.

=====================================================================
6. MÓDULOS E SUB-ABAS EXATAS DA NAVEGAÇÃO
=====================================================================
Sidebar lateral -> Botões de sub-abas superiores:
1. `visao` — **Visão Integrada**: `Resumo Executivo` (`resumo`) | `Calendário Departamental` (`calendario`)
2. `scdp` — **Controle SCDP**: `Visão Geral` (`geral`) | `Afastamentos` (`afastamento`) | `Prorrogações` (`prorrogacao`) | `Férias` (`ferias`) | `Pendências` (`pendencias`)
3. `sei` — **Acompanhamento SEI**: `Ativos` (`ativos`) | `Encaminhados` (`encaminhados`) | `Por Interessado` (`interessado`) | `Movimentações` (`movimentacoes`) | `Histórico` (`historico`)
4. `plenarias` — **Presença em Plenárias**: `Quadro de Presenças` (`quadro`) | `Chamada Rápida` (`chamada`) | `Análises & Faltas` (`analises`)
5. `ementas` — **Controle de Ementas**: `Todos os Vínculos` (`todos`) | `Pendentes` (`pendentes`) | `Enviadas` (`enviadas`) | `Fora do Modelo` (`modelo`)
6. `funcional` — **Progressão Funcional**: `Visão Geral` (`geral`) | `Por Categoria` (`categoria`) | `Quadro Completo` (`quadro`)
7. `relatorios` — **Relatórios & Cruzamentos**: `Dossiê por Docente` (`dossie`) | `Cruzamento SCDP × SEI` (`cruzamento`) | `Pendências Consolidadas` (`pendencias`) | `Impressão Oficial A4` (`impressao`)
8. `planilhas` — **Planilhas & Base**: `Links das Planilhas` (`links`) | `Base Unificada de Docentes` (`docentes`) | `Ponte Apps Script` (`appscript` — inclui Ponte `Code.gs`, Backup/Restore `.json` e Ecossistema Departamental Schema v2 com Manifesto e Importação de Pacote JSON)

=====================================================================
7. CRITÉRIOS DE ACEITAÇÃO E VERIFICAÇÃO
=====================================================================
Ao finalizar a geração ou integração:
1. Atualizar `<title>` e `metadata.json` (se projeto standalone) para **Gestão Docente — SSN · UFF**.
2. Garantir zero erros em `tsc --noEmit` e `npm run build` (`vite build`).
3. Escrever e executar testes unitários (`node:test`) cobrindo: `nomeVisivel`, máscara LGPD de CPF (`***.XXX.***-**`), máscara/validação SEI, `parsearTextoSEI`, `parsearApenasMovimentos` (4 colunas), `extrairInteressadoDoTexto`, `consolidarProcessosSEI`, `recomendarEncaminhamentoSEI`, `compararCaixaSEI`, `ordenarPorPcdpDesc`, `gerarTextoCobrancaDocScdp`, `normalizarMesAno`, `calcPersonStats`, `sugerirLicencasPlenariaDeScdp`, `parsearRelatorioPlanejamento`, `coletarDocentesEmentasIrregulares` (incluindo falha parcial em docente com 1 disciplina OK e 1 fora do modelo), `reconciliarScdpSei`, `gerarDossieDocente`, `extrairDadosScdpDeSei`, `cruzarEmentasComAfastamentosScdp`, `calcularMetricasPrazoDepartamento`, `construirEventosCalendario`, `gerarTemplateResumoPendencias` e `importarPacoteEcossistema`.
```
