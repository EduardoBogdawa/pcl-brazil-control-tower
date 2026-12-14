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
- Collapsible section pattern: title toggles content with a directional arrow indicator; state conventions vary per block (see decisions).

## Decisions, constraints & rationale

- **Category names in Portuguese**, translated in English mode; kept as-is in both: Workshops, Prompts, PC&L Advanced, **Comex**, acronyms (PCP, CM, ECR, CPI, SPI). English document names untranslated. Search matches old category names (e.g. "Best Practice").
- All CM panels get default orientation text → always show "Conhecimento" badge.
- **Fretes simplification (user-requested)**: removed rodízio-por-placa section and diesel/ANP block. Kept and enhanced peso cubado calculator (suggests smallest vehicle fitting the load, with occupancy %) and glossary; vehicle capacity table (VUC, 3/4, Toco, Truck, Carreta); compact SP center truck-restriction status (liberado/restrito, holiday-aware).
- **Comex additions**: Local port/airport holidays (Santos, Rio, Paranaguá, Itajaí/Navegantes, Vitória, Guarulhos, Viracopos) — next holiday per port. Paralisações block with per-type impact (Receita, ANVISA/MAPA, portuários, caminhoneiros) and source links.
- **"Apoio ao Comex" (updated)**: made collapsible like other blocks (title toggles with arrow indicator), but **defaults to open every time the Comex screen loads**; collapsed state is not persisted — only lasts during the current screen session.
- **Usage tracking**: panels count every open (incl. search/ranking); each report also has its own count. Aggregates count panels only.
- Freight quotations intentionally appear in both Comex and Fretes (international freight in USD).
- **TV mode (user-requested, updated)**: team announcements were removed, then **reinstated as a dedicated slide** — no overlays on other information. Max 5 slides, no duplication of content:
  1. **Avisos do time** (only when at least one active announcement exists): large legible cards colored by type (Informativo, Atenção, Crítico), with expiration time, critical first; max 4 shown plus a discreet "+N outros" line; auto-updates as announcements are added/expire.
  2. Rotina do dia + agenda with link-down alerts.
  3. CM swap timeline.
  4. Câmbio + feriados.
  5. Mais acessados.
- Extra UI/icon packages only if explicitly requested; verify builds via compile plus preview.

## Open questions & assumptions

- User must paste the actual SharePoint Excel link into the Base de Fretes card ("Configurar link"); programmatic access would need TI/Microsoft authorization.
- Unresolved: does the ECR category description ("Fretes, comparativos e histórico de ECRs") mean its freight panels should move to Fretes?
- SP truck-restriction rules and Comex holiday/strike data are manually maintained, not live feeds — periodic updates needed.
- Visual verification pending: Fretes screen after simplification, instruction badge rendering, usage screen after counting fix, Comex holiday/strike blocks, all area accent colors from source HTML, the TV announcements slide, and the **new collapsible "Apoio ao Comex" behavior** (builds cleanly but Comex screen not visually confirmed).