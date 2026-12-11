# Guia de Integração Modular — **Gestão Docente (SSN · UFF)**

Documento técnico e operacional para acoplar o módulo **Gestão Docente** dentro de outro projeto (ou conectá-lo a sistemas externos do departamento) **sem alterar funcionalidades, regras de negócio, privacidade LGPD, identidade visual ou isolamento do sistema hospedeiro**.

---

## 1. Visão Geral da Arquitetura & Dependências

- **Stack do módulo:** React 19 + TypeScript + Vite + Tailwind CSS v4 (`@import "tailwindcss";`).
- **Dependências runtime exclusivas da UI:**
  - `lucide-react` (iconografia linear)
  - `motion` (`motion/react` — transições e `MotionConfig reducedMotion="user"`)
- **Zero dependência externa para planilhas:** a exportação `.xlsx` usa o gerador OpenXML puro em TypeScript (`src/utils/xlsxWriter.ts`), sem `xlsx`/SheetJS e com neutralização de fórmulas (`=`, `+`, `-`, `@`, `\t`, `\r`).

### Mapa de Arquivos do Módulo
Ao importar para um projeto maior, encapsule todos os arquivos abaixo sob um diretório dedicado (ex.: `src/modules/gestao-docente/`):

```text
src/modules/gestao-docente/
├── App.tsx                       # Orquestrador raiz (pode ser exportado como GestaoDocenteApp)
├── index.css                     # Tokens Botanical Moss & Academic Gold + classes .gd-* + @media print A4
├── types/gestao.ts               # Contratos TypeScript e Schema v2 (GestaoStore)
├── data/seedData.ts              # Dados iniciais SSN/UFF, UNIDADES_UFF e INITIAL_PLANILHAS
├── utils/
│   ├── domain.ts                 # Parsers SEI/Ementas, máscaras LGPD/SEI, motor evolutivo e cruzamentos
│   ├── ecosystem.ts              # Ponte cross-app Schema v2 (BroadcastChannel, CustomEvent, Manifesto/Pacote JSON)
│   ├── exportUtils.ts            # Exportações .xlsx multi-aba, .csv UTF-8 BOM e downloadBlob seguro
│   ├── security.ts               # stripUnsafeKeys, parseSafeJson, sanitizeHttpUrl, sanitizeGestaoStore, CSV/XLSX guard
│   ├── xlsxWriter.ts             # Gerador ZIP/OOXML puro em TypeScript para .xlsx
│   └── domain.test.ts            # Suíte unitária (node:test) com 15 testes de domínio + segurança
└── components/
    ├── AppShell.tsx              # Sidebar Deep Moss com recorte orgânico (.gd-sidebar-cutout) + Sub-abas em cápsula
    ├── CommandPaletteModal.tsx   # Paleta instantânea ⌘K / Ctrl+K
    ├── ConfirmModal.tsx          # Confirmação segura (Segurar 900ms para ações destrutivas)
    ├── CopyActionButton.tsx      # Botão de cópia com troca Copy ↔ Check
    ├── PrintPreviewModal.tsx     # Prévia e impressão A4 isolada para 9 escopos
    ├── ToastStack.tsx            # Notificações com pausa automática no hover/foco/blur
    ├── VisaoIntegradaView.tsx    # Panorama Operacional (SVG hachurado/dourado), Fila de Atenção, SLA e Calendário
    ├── ScdpView.tsx              # Controle SCDP (CPF ***.XXX.***-**, cobrança doc fora padrão, Prorrogar, Enviar ao SEI)
    ├── SeiView.tsx               # Acompanhamento SEI (4 colunas, consolidação, comparador de caixa, sync SCDP)
    ├── PlenariaView.tsx          # Presença em Plenárias (Chamada rápida, Desativar com data, Sync SCDP)
    ├── EmentasView.tsx           # Controle de Ementas (Relatório de Planejamento, irregulares >= 2026.1)
    ├── FuncionalView.tsx         # Progressão Funcional (carreira, datas MM/AAAA, ranking vencidas)
    ├── RelatoriosView.tsx        # Cruzamento SCDP × SEI, Dossiê 360º, Pendências Consolidadas, Impressão A4
    └── PlanilhasView.tsx         # Links Google Sheets, Base Unificada de Docentes, Ponte Apps Script & Ecossistema v2
```

---

## 2. Contrato de Isolamento no Projeto Hospedeiro

Para acoplar o **Gestão Docente** dentro de outra aplicação React sem colisão de CSS, estado, tema ou rotas:

### 2.1. Montagem do Componente Raiz (`GestaoDocenteApp`)
Adapte `App.tsx` exportando também um componente parametrizável (mantendo `export default` compatível com uso standalone):

```tsx
export interface GestaoDocenteMountProps {
  initialStore?: Partial<GestaoStore>;
  storageKeyPrefix?: string; // padrão: 'gestao_docente'
  embedded?: boolean;        // quando true, não sobrescreve document.title e adapta altura ao container pai
  onStoreChange?: (store: GestaoStore) => void;
  onCloseEmbedded?: () => void;
}
```

### 2.2. Namespace de CSS e Tema
- **Fontes:** inclua `Plus Jakarta Sans`, `Source Serif 4` e `JetBrains Mono` no `index.html` do projeto hospedeiro.
- **Tema:** controlado via atributo `data-theme="light" | "dark"` no `:root` (standalone) ou no container `.gd-module-root` (quando embarcado), usando tokens semânticos (`--paper-*`, `--ink-*`, `--line-*`, `--moss-bg`, `--brand*`, `--gold*`, `--ok*`, `--warn*`, `--danger*`, `--info*`).
- **Classes dedicadas:** todas as classes customizadas possuem prefixo `.gd-*` (`gd-sidebar-cutout`, `gd-status-dot`, `gd-surface-card`, `gd-interactive-card`, `gd-modal-backdrop`, `gd-modal-panel`, `gd-drawer-panel`, `gd-toast`, `gd-view-enter`, `gd-hold-fill`, `gd-copy-swap`).
- **Impressão A4 isolada:** envolva o shell no wrapper `.app-shell-root` e o preview em `.print-preview-backdrop` / `.print-preview-sheet`; `body.printing-from-preview` oculta o restante da interface durante `window.print()`.

### 2.3. Armazenamento Local e Migração Segura
- **Chaves padrão:**
  - Dados: `${prefix}_store_v2` (fallback/migração automática da chave legada `gestao_docente_store_v1` apenas para links validados).
  - Tema: `${prefix}_theme` (`'light' | 'dark'`).
- **Higienização obrigatória na leitura/importação:** toda desserialização passa por `parseSafeJson()` + `sanitizeGestaoStore()`, removendo `__proto__`, `constructor` e `prototype`, validando enums/tipos e filtrando URLs exclusivamente para `http:` / `https:`.

---

## 3. Protocolo de Integração Entre Aplicativos (Ecossistema Schema v2)

Outros módulos do departamento (ex.: Estágio/TCE, Monitoria & TCC, Extensão & Pesquisa, Diárias/Espaço Físico) conectam-se ao **Gestão Docente** por meio de quatro **chaves estrangeiras compartilhadas**:

| Chave | Formato Padrão | Utilização na Reconciliação |
|---|---|---|
| `siape` | Dígitos puros (`"1866419"`) | Identificador primário do docente entre Ementas, SCDP, Funcional, Plenárias e apps externos |
| `numeroSei` | Texto `"23069.XXXXXX/AAAA-DV"` | Rastreio bidirecional entre processos administrativos no SEI e PCDPs/solicitações |
| `email` | `"nome@id.uff.br"` | Consolidação de destinatários e cobranças em lote |
| `semestre` | `"AAAA.1"` ou `"AAAA.2"` | Agrupamento de disciplinas, carga docente e notificações por período letivo |

### 3.1. Eventos em Tempo Real (Mesma Origem / Abas / Micro-frontends)
O módulo emite eventos sempre que ocorre sincronização SCDP ↔ SEI ou importação de pacotes externos (`src/utils/ecosystem.ts`):
- **`window` CustomEvent:** `'gestao-docente:sync'` com `detail: { tipo, payload }`.
- **`BroadcastChannel`:** `'gestao_docente_ssn_uff_v1'` com `{ tipo, payload, at }`.

Exemplo de consumidor no projeto hospedeiro:

```ts
window.addEventListener('gestao-docente:sync', (e: Event) => {
  const { tipo, payload } = (e as CustomEvent).detail;
  // Atualizar widgets ou cache do sistema hospedeiro
});

const channel = new BroadcastChannel('gestao_docente_ssn_uff_v1');
channel.onmessage = ({ data }) => {
  // Sincronização entre abas abertas do departamento
};
```

### 3.2. Troca de Dados via JSON (Manifesto e Pacote v2)
- **Exportar Manifesto (`criarManifestoEcossistema(store)`):** gera contrato v2 com totais, módulos acoplados e tabela de referência de docentes (`id`, `nome`, `siape`, `email`, `vinculo`).
- **Importar Pacote (`importarPacoteEcossistema(store, pacote)`):** mescla de forma idempotente `docentes`, `sei`, `scdp` e `ementas` vindos de outro app usando `siape`, `numeroSei` e `semestre|turma|docente|coddisc` sem duplicar registros e atualizando o status do módulo para `'conectado'`.

### 3.3. Ponte Unificada Google Apps Script (`Code.gs`)
A sub-aba **Planilhas & Base → Ponte Apps Script** já disponibiliza o roteador `doGet(e)` / `doPost(e)` (`schemaVersion: 2`) pronto para ler `PropertiesService` com os IDs das 5 planilhas base e uma lista `ECOSSISTEMA_EXTERNOS_JSON` para apps departamentais externos.

---

## 4. Diretrizes de Identidade Visual & Segurança para o Projeto Hospedeiro

Ao integrar ou replicar o módulo, mantenha estas regras intactas:

1. **Paleta Botanical Moss & Academic Gold:**
   - **Claro:** canvas `#F2F5EF`, cards `#FFFFFF`, sidebar `#0F2E12` (Deep Moss) com recorte `.gd-sidebar-cutout`, acento `#3F7A2E` (Forest Green) / `#245A1F` (Hunter Green), destaque `#D49B1A` (Academic Gold), Tea Green `#A9C78B`, Leaf Green `#6E9A47`.
   - **Escuro (`[data-theme="dark"]`):** `#111815` / `#18221D`, `#6E9A47`, `#E0AB2D`.
2. **Design Limpo:** sem caixas aninhadas nem pílulas coloridas estáticas em tabelas; utilizar ponto editorial `.gd-status-dot` (6px) + texto com `tabular-nums`, e botões com `whitespace-nowrap shrink-0`.
3. **LGPD & Segurança:**
   - CPF exibido exclusivamente pelos 3 dígitos centrais (`***.XXX.***-**` via `mascararCPFExibicao`).
   - URLs filtradas por `sanitizeHttpUrl` (`http:` / `https:` apenas).
   - Exportações `.csv` e `.xlsx` protegidas por `sanitizeSpreadsheetCell`, `escapeCsvCell` e `sanitizeFilenamePart`.
   - Em **Presença em Plenárias**, manter exatamente os motivos de inativação `['Mudança de semestre', 'Remoção', 'Aposentadoria', 'Outro']` com registro de data `"Inativo em: dd.mm.aaaa"`.

---

## 5. Checklist de Verificação Pós-Integração

Execute os comandos abaixo na raiz do projeto após acoplar o módulo:

```bash
# 1. Verificação de tipos TypeScript
npm run lint

# 2. Build de produção Vite
npm run build

# 3. Auditoria de dependências (deve retornar 0 vulnerabilidades)
bun audit

# 4. Suíte de testes de domínio e segurança (15 testes)
npx tsx --test src/utils/domain.test.ts
```

---

## 6. Prompt Pronto para Copiar e Colar ao Integrar em Outro Repositório

```markdown
Integre o módulo **Gestão Docente (SSN · UFF)** dentro deste projeto seguindo estritamente o contrato de isolamento e paridade descrito abaixo:

1. Encapsule todos os arquivos do módulo em `src/modules/gestao-docente/` (`types/gestao.ts`, `data/seedData.ts`, `utils/domain.ts`, `utils/ecosystem.ts`, `utils/exportUtils.ts`, `utils/security.ts`, `utils/xlsxWriter.ts`, `components/*` e `index.css`).
2. Instale apenas as dependências necessárias no projeto hospedeiro (`lucide-react` e `motion`) sem adicionar `xlsx` (a geração `.xlsx` é feita pelo `utils/xlsxWriter.ts` puro em TypeScript).
3. Exponha `<GestaoDocenteApp embedded storageKeyPrefix="gestao_docente" onStoreChange={...} />` no roteamento ou aba desejada do projeto hospedeiro sem sobrescrever `document.title` nem colidir com CSS global (mantenha o prefixo `.gd-*`, `.app-shell-root`, `body.printing-from-preview` e os tokens Botanical Moss `#0F2E12` / `#3F7A2E` / `#D49B1A` / `#F2F5EF`).
4. Preserve integralmente todas as funcionalidades dos 8 módulos (`visao`, `scdp`, `sei`, `plenarias` ["Presença em Plenárias" com motivos `Mudança de semestre`, `Remoção`, `Aposentadoria`, `Outro`], `ementas`, `funcional`, `relatorios`, `planilhas`), a máscara LGPD de CPF (`***.XXX.***-**`), os parsers SEI de 4 colunas, a ponte bidirecional SCDP ↔ SEI, o Resumo de Pendências por semestre, a Impressão Oficial A4 e os eventos de ecossistema (`gestao-docente:sync` + `BroadcastChannel('gestao_docente_ssn_uff_v1')`).
5. Valide ao final com `tsc --noEmit`, `npm run build` e `npx tsx --test src/modules/gestao-docente/utils/domain.test.ts`.
```
