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

## Decisions, constraints & rationale

- **Category naming standardized in Portuguese**, translated in English mode:
  - Boas Práticas (Best Practices), Embalagens / SPI (Packaging / SPI), Auditoria de BOM (BOM Audit), Agentes e IA (Agents & AI), Comex (Foreign Trade).
  - Kept as-is (global terms): Workshops, Prompts, PC&L Advanced, acronyms (PCP, CM, ECR, CPI, SPI).
- Document names in English (e.g. "Best practices - Brazil 2024") stay untranslated — treated as global file names.
- Search also matches old category names (e.g. "Best Practice").
- Tracking new **Fretes** category; candidate content (not yet built): SharePoint freight registration sheet as main card, extra-freight KPIs (volume/cost, reasons, affected plants), shared Comex freight quotations, diesel price (weekly ANP), carrier contacts/tracking portals (reuse Comex carrier feature), freight contracts/tables with expiry labels, how-to instructions (requesting extra freight, approvals, registration), cubed-weight calculator, SP truck rotation/holiday route restrictions.
- Freight quotations intentionally shown in both Comex and Fretes (international freight quoted in USD).
- All CM panels get a default orientation text, so they always show the "Conhecimento" badge.
- Extra UI/icon packages only if explicitly requested; verify builds via compile plus preview.

## Open questions & assumptions

- User must confirm which Fretes items to build and provide the SharePoint sheet link (reading it directly requires TI authorization for Microsoft account access).
- Unresolved: does the ECR category description ("Fretes, comparativos e histórico de ECRs") mean its freight panels should move to Fretes?
- Verify all area accent colors fully mapped from source HTML; pending visual check of instruction badge rendering.