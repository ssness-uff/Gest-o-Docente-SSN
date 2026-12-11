# Security Summary

**Reviewed Files**: 21
**Issues Resolved**: 5

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Outdated Dependency with Advisories | `package.json` | 18 | The `xlsx` (`0.18.5`) dependency carried two high-severity security advisories (prototype pollution and regular-expression backtracking) during spreadsheet generation. | High | Fixed | Removed `xlsx` from `package.json` and replaced it with a zero-dependency pure TypeScript OpenXML writer (`src/utils/xlsxWriter.ts`) that writes standard `.xlsx` archives directly. |
| Unsafe External URLs in Links & Modules | `src/components/PlanilhasView.tsx`, `src/components/SeiView.tsx`, `src/utils/ecosystem.ts`, `src/App.tsx` | 153, 353, 39, 81 | User-supplied spreadsheet links, process links, and ecosystem module URLs accepted non-HTTP protocols such as `javascript:` or `data:` and were bound directly into `<a href>` attributes. | High | Fixed | Added `sanitizeHttpUrl` in `src/utils/security.ts` (parsing via `new URL()` and allowing only `http:` and `https:`) and enforced it at form submission, local storage migration, backup sanitization, and anchor rendering. |
| Prototype Pollution & Unvalidated JSON Imports | `src/App.tsx`, `src/components/PlanilhasView.tsx`, `src/utils/ecosystem.ts` | 65, 219, 248 | Backup imports, ecosystem JSON packages, and `localStorage` payloads used raw `JSON.parse()` without stripping `__proto__`, `constructor`, or `prototype` keys or validating array/field types. | Medium | Fixed | Introduced `stripUnsafeKeys`, `parseSafeJson`, and schema-validated `sanitizeGestaoStore` in `src/utils/security.ts` to strip unsafe object keys, clamp strings, and enforce valid enums before updating state. |
| Spreadsheet Formula Injection & Unsanitized CSV/XLSX Cells | `src/utils/exportUtils.ts`, `src/utils/xlsxWriter.ts` | 18, 101 | Exported CSV and `.xlsx` files wrote unescaped cell strings starting with `=`, `+`, `-`, `@`, tab, or carriage return, and CSV cells did not consistently double internal quotes or sanitize filenames. | Medium | Fixed | Created `sanitizeSpreadsheetCell`, `escapeCsvCell`, and `sanitizeFilenamePart` in `src/utils/security.ts` and applied them across CSV and `.xlsx` cell/filename outputs. |
| Premature Blob URL Revocation | `src/utils/exportUtils.ts`, `src/components/PlanilhasView.tsx` | 207, 236 | Exported JSON, CSV, and `.xlsx` downloads called `URL.revokeObjectURL` synchronously right after `link.click()`, which could cancel downloads in slower browsers. | Low | Fixed | Appended the temporary anchor cleanly, removed it after dispatch, and deferred `URL.revokeObjectURL` via `setTimeout(..., 1500)`. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Privacy / CPF Masking (LGPD) | `src/utils/domain.ts`, `src/components/ScdpView.tsx`, `src/components/PrintPreviewModal.tsx` | `mascararCPFExibicao` exposes only the 3 central digits (`***.XXX.***-**`) across UI tables, printouts, and XLSX exports. |
| Safe Rendering Without Raw HTML Injection | `src/components/*.tsx` | All tables, timelines, alerts, and modals render values exclusively through React JSX text bindings with zero `dangerouslySetInnerHTML`. |
| Prototype-Safe Storage & Import Boundaries | `src/App.tsx`, `src/components/PlanilhasView.tsx`, `src/utils/security.ts` | `localStorage` reads, legacy migrations, JSON backups, and ecosystem imports pass through `parseSafeJson` and `sanitizeGestaoStore`. |
| Dependency Supply Chain | `package.json`, `bun.lock` | Zero-advisory dependency tree verified with `bun audit` after removing `xlsx`. |

---

## PoC Verification

### Unsafe Protocol Injection in Spreadsheet & Ecosystem Links

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unvalidated URL Protocol Binding |
| Impact | High |
| Affected File | `src/components/PlanilhasView.tsx:153, 408` |
| Test Scenario | `javascript:alert(document.domain)` submitted as a planilha link or ecosystem Web App URL |

#### How It Was Fixed
Added `sanitizeHttpUrl` (`src/utils/security.ts:52`), which parses inputs with `new URL()` and returns an empty string for any protocol other than `http:` or `https:`. Applied before saving links, loading `localStorage`, and rendering `<a href>`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Input `javascript:alert(document.domain)` arrives in `savePlanilha` or `submitNovoModuloEcossistema` | Input enters handler |
| 2 | `sanitizeHttpUrl(raw)` inspects `parsed.protocol` (`javascript:`) at `src/utils/security.ts:56-60` | Rejected (`""` returned) |
| 3 | Save aborts with warning toast; if present in persisted JSON, `sanitizeGestaoStore` clears `url` to `""` and anchor does not render | **Handled Safely** |

#### Conclusion
**Fix Verified** - Non-HTTP URLs can no longer be saved or rendered into interactive `<a>` elements.

---

### Prototype Key Injection via Imported JSON Backup

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsanitized JSON Object Parsing |
| Impact | Medium |
| Affected File | `src/components/PlanilhasView.tsx:219`, `src/App.tsx:65` |
| Test Scenario | Backup JSON containing `{"docentes":[],"scdp":[],"sei":[],"__proto__":{"admin":true},"constructor":{"bad":1}}` |

#### How It Was Fixed
Implemented recursive `stripUnsafeKeys` and `parseSafeJson` plus typed normalization in `sanitizeGestaoStore` (`src/utils/security.ts:23-37, 332-377`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Crafted JSON enters `handleImportFile` or `loadInitialStore` | Passes string to `parseSafeJson` |
| 2 | `stripUnsafeKeys` allocates a null-prototype accumulator and skips `__proto__`, `constructor`, `prototype` recursively (`src/utils/security.ts:30-35`) | Dangerous keys removed |
| 3 | `sanitizeGestaoStore` validates each entity array (`docentes`, `scdp`, `sei`, `plenarias`, `ementas`, `funcional`, `planilhas`) | **Handled Safely** |

#### Conclusion
**Fix Verified** - Prototype pollution keys are stripped at parse time and validated against domain schemas before entering React state.

---

### Spreadsheet Formula Injection & Filename Traversal in Exports

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unescaped Spreadsheet Formula & Filename Handling |
| Impact | Medium |
| Affected File | `src/utils/exportUtils.ts:18`, `src/utils/xlsxWriter.ts:101` |
| Test Scenario | Cell value `=HYPERLINK("http://exemplo.invalid","Clique")` and filename `../../segredo/arquivo?.xlsx` |

#### How It Was Fixed
Added `sanitizeSpreadsheetCell`, `escapeCsvCell`, and `sanitizeFilenamePart` (`src/utils/security.ts:69-92`) and integrated them into both `exportUtils.ts` and `xlsxWriter.ts`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Payload enters `exportarEmentasCsv` or `buildXlsxBytes` | Enters cell serialization |
| 2 | `sanitizeSpreadsheetCell` detects leading `=` and prefixes `'` (`'=HYPERLINK(...)`); `sanitizeFilenamePart` strips `..`, `/`, `?` | Neutralized before Blob creation |
| 3 | Output CSV/XLSX opens in Excel/Calc as literal plain text with safe filename | **Handled Safely** |

#### Conclusion
**Fix Verified** - Formula expressions in exported cells are neutralized and filenames are strictly restricted to safe characters.

---

## Auditoria de Código, Bugs Lógicos e Design (9 Passes — Gestão Docente SSN/UFF)

### 1. Bugs Lógicos Corrigidos
- **React Hook Order em `PlenariaView.tsx`**: Movida a verificação `if (!dadosAno) return null` para depois de todos os `useMemo` (`efetivos`, `substitutos`, `sugestoesLicencas`, `rankingFaltas`), evitando quebra de ordem de hooks.
- **Lista de Inativação em `PlenariaView.tsx`**: Mantida a remoção de `'Término de contrato'` de `MOTIVOS_INATIVACAO` (`['Mudança de semestre', 'Remoção', 'Aposentadoria', 'Outro']`), preservando apenas `Inativo em: DD.MM.AAAA` com o motivo selecionado.
- **Rota quebrada em `CommandPaletteModal.tsx`**: Corrigida navegação ao selecionar docente de `'base'` para `'docentes'`.
- **Datas em fuso BRT (`domain.ts`, `ScdpView.tsx`, `VisaoIntegradaView.tsx`, `SeiView.tsx`)**: `hojeISO()` e `hojeAnoMes()` passaram a usar o calendário local em vez de `toISOString()`, evitando avanço indevido de data após 21h.
- **Data de Entrada em `SeiView.tsx` (`applyInserirControle`)**: Corrigida leitura da data inicial do histórico para `hist[0]?.data` (mais antiga) em vez de `hist[hist.length - 1]?.data` (mais recente), além de âncora dinâmica das últimas 8 semanas em `chartSemanas`.
- **Número SEI sem `Math.random()` (`App.tsx`)**: `handleEnviarScdpParaSei` agora gera sequência determinística com verificação de colisão contra `store.sei`.
- **Fallback de seleções (`RelatoriosView.tsx` e `PrintPreviewModal.tsx`)**: Seleção de docente, ano de plenária e semestre agora possuem fallback seguro caso registros sejam removidos ou importados.

### 2. Auditoria Anti-AI-Slop e Direção Visual (Paleta Botânica SSN · UFF)
Aplicados os 9 passes de refinamento inspirados nas 5 referências visuais anexadas:
1. **Cor e Superfícies**: Adotada a paleta botânica **Botanical Moss + Academic Gold** (`#0F2E12` Deep Moss na navegação lateral, `#A9C78B` Tea Green, `#6E9A47` Leaf Green, `#3F7A2E` Forest Green, `#245A1F` Hunter Green, `#D49B1A` Academic Gold) sobre canvas `#F2F5EF`, mais modo escuro mineral (`#111815` / `#18221D`).
2. **Sidebar Orgânica & Sub-abas**: Barra lateral Deep Moss com recorte contínuo `.gd-sidebar-cutout` fluindo para o fundo principal e sub-abas superiores em cápsula segmentada discreta.
3. **Desencapsulamento (Zero Caixas/Pílulas Estáticas)**: Removidas dezenas de pílulas coloridas estáticas em tabelas e cards (`ScdpView`, `SeiView`, `PlenariaView`, `EmentasView`, `FuncionalView`, `RelatoriosView`, `PlanilhasView`), substituídas por indicadores tipográficos limpos com ponto editorial `.gd-status-dot` (6px).
4. **Nivelamento Hierárquico**: Eliminados cards aninhados e caixinhas dentro de modais/resumos (`App.tsx`, `VisaoIntegradaView.tsx`, `RelatoriosView.tsx`, `PlanilhasView.tsx`, `SeiView.tsx`), trocando por divisórias finas (`divide-x` / `divide-y`).
5. **Visualizações e Calendário**: Gráfico de Panorama Operacional (Visão Integrada) e Fluxo Semanal SEI com padrão hachurado diagonal Forest Green (`<pattern>`) combinado a barras finas em Academic Gold; calendário mensal sereno integrado à agenda cronológica lateral e Fila de Atenção Departamental.
6. **Física de Movimento e Impressão A4**: Curvas `cubic-bezier(0.23, 1, 0.32, 1)`, `@starting-style` para entrada suave de modais/toasts, `prefers-reduced-motion`, e folhas A4 sincronizadas com `#0F2E12` / `#245A1F`.
