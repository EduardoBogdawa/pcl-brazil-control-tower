# Project memory

## Product intent & audience

- 1:1 rebuild of the **Advanced PC&L Control Tower** application from an existing HTML source of truth (visual/behavioral reference).
- Internal PC&L operational users; UI primarily in **Portuguese** with an English language mode.

## Brand personality & voice

- Professional, industrial control-tower aesthetic; data-dense but clean, production-grade. User values optimization, didactic layout, "modern and futuristic" formatting.

## Visual design & UX direction

- Stack: Vite + React (JSX), Tailwind, lucide-react icons, `@/` alias.
- **Panel cards** organized by area; each area has an accent color for badges/highlights. Status badges for attachments/instructions ("Instrução" / "Conhecimento" for CM), combined like "Instrução · 2 anexos", clickable, hidden when neither exists.
- Gear-icon panel settings; category action buttons (e.g. "abrir planilha") and validity labels ("vence em X dias").
- **Fretes area**: amber accent, truck icon; sections organized like Comex; support/glossary blocks.
- **Usage ranking**: per-report entries show panel name underneath, e.g. "Inventory EMEASA – Power BI".
- Collapsible thin-bar pattern: "cotação do dia" (Comex & Fretes) collapsed by default in a slim bar with summarized values, expands on click.

## Decisions, constraints & rationale

- **Category names in Portuguese**, translated in English mode; kept as-is in both: Workshops, Prompts, PC&L Advanced, **Comex**, acronyms (PCP, CM, ECR, CPI, SPI). English document names untranslated. Search matches old category names (e.g. "Best Practice").
- All CM panels get default orientation text → always show "Conhecimento" badge.
- **Fretes simplification (user-requested)**: removed rodízio-por-placa section and diesel/ANP block (was too much info). Kept and enhanced peso cubado calculator (now suggests the smallest vehicle fitting the load, with occupancy %) and glossary.
  - Added vehicle capacity table (VUC, 3/4, Toco, Truck, Carreta) with typical values.
  - Compact truck-restriction status for São Paulo center (liberado/restrito now, holiday-aware).
- **Comex additions**: always-open "Apoio ao Comex" (no click to expand).
  - Local port/airport holidays: Santos, Rio, Paranaguá, Itajaí/Navegantes, Vitória, Guarulhos, Viracopos — next holiday per port.
  - Paralisações (strikes) block with per-type impact (Receita, ANVISA/MAPA, portuários, caminhoneiros) and source links.
  - Strike data has no reliable live feed; municipal dates manually entered and need periodic verification against official calendars.
- **Usage tracking**: panels count every open (incl. search/ranking); each individual report also has its own count. Aggregates (total opens, monthly chart, category share, "Painéis em uso") count panels only.
- Freight quotations intentionally appear in both Comex and Fretes (international freight in USD).
- **TV mode optimized (user-requested)**: removed team announcements and scrolling ticker; max 4 non-repetitive slides: (1) rotina do dia + agenda with link-down alerts, (2) CM swap timeline, (3) câmbio + feriados, (4) mais acessados.
- Extra UI/icon packages only if explicitly requested; verify builds via compile plus preview.

## Open questions & assumptions

- User must paste the actual SharePoint Excel link into the Base de Fretes card ("Configurar link"); programmatic access would need TI/Microsoft authorization.
- Unresolved: does the ECR category description ("Fretes, comparativos e histórico de ECRs") mean its freight panels should move to Fretes?
- SP truck-restriction rules and Comex holiday/strike data are manually maintained, not live feeds — periodic updates needed.
- Visual verification pending: Fretes screen after simplification, instruction badge rendering, usage screen after counting fix, TV mode slides, and Comex holiday/strike blocks; also verify all area accent colors mapped from source HTML.