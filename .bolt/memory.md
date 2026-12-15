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
- **Fretes area**: amber accent, truck icon; support/glossary blocks; peso cubado calculator suggesting smallest vehicle with occupancy %; vehicle capacity table (VUC, 3/4, Toco, Truck, Carreta); compact SP center truck-restriction status (liberado/restrito, holiday-aware). Rodízio-por-placa and diesel/ANP blocks removed (user-requested).
- Collapsible thin-bar pattern: "cotação do dia" (Comex & Fretes) collapsed by default in a slim bar with summarized values.
- Collapsible section pattern with directional arrow; "Apoio ao Comex" defaults to open per screen load, collapsed state not persisted.
- Error states on calendar/agenda/ranking show message with "Tentar novamente" button.
- Modals trap focus and return focus to the trigger button; calendar supports keyboard navigation (arrows, Enter to create event).

## Decisions, constraints & rationale

- **Category naming**: Portuguese names translated in English mode. "PC&L Avançado" (PT) / "PC&L Advanced" (EN), DB key unchanged. Untranslated: Workshops, Prompts, **Comex**, acronyms (PCP, CM, ECR, CPI, SPI). Search matches old category names.
- All CM panels always show "Conhecimento" badge.
- **Comex additions**: Local port/airport holidays (Santos, Rio, Paranaguá, Itajaí/Navegantes, Vitória, Guarulhos, Viracopos) incl. Corpus Christi and year rollover, with "datas revisadas em dez/2026" note. Paralisações block with per-type impact and source links. Fretes SP restriction rules + vehicle table carry same revision note.
- **Usage tracking**: panels count every open (incl. search/ranking); each report also has its own count. Aggregates count panels only.
- Freight quotations appear in both Comex and Fretes (international freight in USD).
- **Edit-conflict check**: DB helper stamps edit time; on save conflict, app warns, loads latest version, asks user to redo. Failed saves roll back UI state with clear warning.
- Read notifications stay read; per-user settings and read state (per-user separation).
- Monthly events on days 29–31 clamp to last day of shorter months; 29/02 → 28/02 non-leap.
- Esc closes only topmost modal; event form asks before discarding input.
- Weekly agenda deletion asks confirmation; BOM audit logs sorted newest first with standard delete confirmation.
- Currency quotes degrade per-currency ("indisponível") without blocking others.
- Link checking: incremental persistence of results, new panels checked promptly, stale links purged, banner if checker is down, and **blocks internal network addresses** (from P1-5).
- Trash loads incrementally (no full download), shows 200 most recent.
- Annual calendar performance optimized; navigation avoids repeated calculations.
- China calendar: 2027 added with estimated dates until official; Qingming no longer missing.
- Unused diesel function removed (P1-6).
- **TV mode**: max 5 slides, no duplication: 1) Avisos do time (only when active; cards colored by type Informativo/Atenção/Crítico, critical first, max 4 + "+N outros", auto-refresh), 2) Rotina do dia + agenda, 3) CM swap timeline, 4) Câmbio + feriados, 5) Mais acessados.
- Extra UI/icon packages only if explicitly requested; verify builds via compile plus preview.

## Open questions & assumptions

- Pending user decision: rename panel "Tools PC&L Advanced" and weekly task "Prioridades semanal - PC&L Advanced"?
- User must paste the actual SharePoint Excel link into the Base de Fretes card; programmatic access needs TI/Microsoft authorization.
- Unresolved: does the ECR category description mean its freight panels should move to Fretes?
- SP truck-restriction rules and Comex holiday/strike data are manually maintained, not live feeds.
- **Incomplete**: removed attachments remain stored and old links keep working — true file deletion requires DB-level security (P1 items 1–4, not yet approved; needs TI for Microsoft login on the database).
- **Authentication**: DB-level login (P1 1–4) pending; keep references to secure storage for any credentials.
- Visual verification pending in real use: Fretes screen after simplification, badge rendering, usage counting, Comex holiday/strike blocks, area accent colors from source HTML, TV announcements slide, "Apoio ao Comex" collapse behavior, modal focus handling.
- User asked for implementation/change suggestions; outstanding proposals: undo button, per-panel change history, scheduled team announcements, broken-link alert to panel owner, health dashboard (broken links, unused 90d, no instruction), per-user favorites, per-area TV mode (e.g. Comex/Fretes only).