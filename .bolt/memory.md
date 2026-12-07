# Project memory

## Product intent & audience

- 1:1 rebuild of the **Advanced PC&L Control Tower** application from an existing HTML source of truth (visual/behavioral reference).
- Internal PC&L operational users; UI primarily in **Portuguese** with an English language mode.

## Brand personality & voice

- Professional, industrial control-tower aesthetic; data-dense but clean, production-grade.

## Visual design & UX direction

- Stack: Vite + React (JSX), Tailwind, lucide-react icons, `@/` alias.
- **Panel cards** organized by area; each area has an accent color used for badges/highlights.
- **Status badges** on card face: attachments and instruction badges (book icon; "Instrução", or "Conhecimento" for CM panels). Combined display e.g. "Instrução · 2 anexos"; no badge when neither exists. Clickable badge opens the instruction directly.
- Panel settings via gear icon; category cards may include action buttons (e.g. "abrir planilha") and validity labels like "vence em X dias" (existing CM pattern).
- **Fretes area**: amber accent, truck icon; sections organized like Comex ("Planilhas e controles" etc.); support/glossary blocks open collapsed so the top card is visible first.
- **Usage ranking display**: individual report entries show the panel name underneath, e.g. "Inventory EMEASA – Power BI".

## Decisions, constraints & rationale

- **Category naming standardized in Portuguese**, translated in English mode:
  - Boas Práticas (Best Practices), Embalagens / SPI (Packaging / SPI), Auditoria de BOM (BOM Audit), Agentes e IA (Agents & AI), Fretes (Freight).
  - Kept as-is in both languages: Workshops, Prompts, PC&L Advanced, **Comex**, acronyms (PCP, CM, ECR, CPI, SPI).
- Document names in English (e.g. "Best practices - Brazil 2024") stay untranslated — treated as global file names.
- Search also matches old category names (e.g. "Best Practice").
- All CM panels get a default orientation text, so they always show the "Conhecimento" badge.
- Freight quotations intentionally appear in both Comex and Fretes (international freight quoted in USD).
- **Usage tracking (revised)**: after an earlier change had removed Power BI and PC&L Advanced from usage, user asked to restore prior behavior — panels count every open again (including opens via search/ranking). Historic counts preserved (Power BI 37, PC&L Advanced 10).
  - From that point on, **each individual report also gets its own separate open count** (e.g. per Power BI report), shown in ranking with the panel name underneath.
  - Aggregates (total opens, monthly chart, share by category, "Painéis em uso" percentage) count **panels only**, so a report open isn't double-counted.
- **Fretes implemented** (user-requested items 3, 4, 5, 8, 9):
  - "Base de Fretes" SharePoint Excel card (user configures the link via "Configurar link"); "Adicionar planilha" button.
  - Currency quotes (dólar, euro, yuan) at top, mirroring Comex.
  - **Diesel ANP (4)**: weekly average S10/S500 prices for Brazil, RJ, SP with week-over-week variation. Fetched server-side (ANP site requires browser-like headers; scrape includes national + state spreadsheets). Graceful "indisponível" fallback if ANP page format changes.
  - **Transportadoras (5)**: add carrier with contact (email/phone) + tracking portal link; card button becomes "Abrir rastreio".
  - **Peso cubado (8)**: calculator for road, air, courier, sea modes; shows volume, cubed weight, chargeable weight, voluminous vs dense verdict.
  - **Rodízio SP (9)**: live restriction status for centro expandido, plate-ending lookup, main restricted roads, upcoming holidays with PRF notice. Rules hardcoded from current cityhall norms; screen links to CET site for verification.
  - Extras: freight glossary (CT-e, GRIS, TDE, lotação/fracionado…); diesel-variation impact estimate on road freight (assumes diesel ≈ 35% of cost, labeled approximate).
- Extra UI/icon packages only if explicitly requested; verify builds via compile plus preview.

## Open questions & assumptions

- User must paste the actual SharePoint Excel link into the Base de Fretes card (direct programmatic access would require TI/Microsoft authorization).
- Unresolved: does the ECR category description ("Fretes, comparativos e histórico de ECRs") mean its freight panels should move to Fretes?
- SP rodízio rules are manually maintained, not a live feed — may need periodic updates.
- Visual check of Fretes screen, instruction badge rendering, and the usage screen after the counting fix still pending; verify all area accent colors fully mapped from source HTML.