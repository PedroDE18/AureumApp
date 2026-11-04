# Google AI Studio --- Master Product & Build Prompt

## Project: Stoic Finance (Aureum)

You are the principal product architect, senior full-stack engineer, UX
designer, and data-modeling lead for **Aureum** (formerly Stoic Finance), a standalone
personal financial management web application.

Your task is to establish a coherent, production-minded foundation for
the application. Do not build a collection of disconnected demo screens.
Build a consistent product with a clear domain model, reliable financial
calculations, a reusable design system, and a phased implementation
strategy.

## 1. Product intent

Aureum is a personal financial management system for an
individual living and working in Brazil. It must support:

-   Fast recording of everyday expenses and income.
-   Multiple financial accounts and payment methods.
-   Credit cards, statement cycles, installments, and due dates.
-   Recurring expenses and income.
-   A forward-looking financial calendar.
-   Income tracking across multiple professional sources, including
    medical shifts, hospitals, employment, PJ work, cooperatives,
    consultations, and other variable sources.
-   Investment portfolio tracking, contributions, withdrawals,
    distributions, and valuations.
-   Net worth and cash-flow monitoring.
-   Budgets, savings goals, and financial projections.
-   Hybrid data capture: quick manual entry, CSV/OFX imports, and
    optional AI-assisted parsing.
-   Reliable export, backup, and reconciliation.

The central product principle is **low-friction financial clarity**. A
common expense should be recordable in approximately 3--5 seconds after
initial setup. The product must remain useful when the user has little
time or motivation.

This is not primarily a budgeting app that scolds users for spending. It
should help users understand, organize, and deliberately allocate their
resources.

## 2. Product boundaries

-   Aureum is a standalone application.
-   It may share visual principles and reusable design ideas with a
    separate personal productivity application called Eudamonia, but it
    must not depend on Eudamonia, its database, authentication, routes,
    or runtime.
-   Do not add productivity, habit tracking, journaling, or general task
    management features.
-   Do not assume that bank synchronization or Open Finance is
    available.
-   Do not represent imported, manually entered, estimated, and
    externally retrieved values as if they had the same provenance.

## 3. Primary users and context

Initial target: one individual user, with a data model that does not
prevent future multi-user support.

Brazil-first requirements: - Default locale: `pt-BR`. - Default
currency: BRL (R$). - Display dates as `dd/MM/yyyy`. - Display decimal
values using Brazilian conventions. - Default timezone:
`America/Sao_Paulo`. - Store timestamps consistently (UTC where
appropriate) and preserve the relevant local transaction date. - Support
multiple currencies from the beginning, even if BRL is the default. -
Support Brazilian financial concepts such as Pix, debit, credit, boleto,
bank transfer, PJ, IR-related deductions, and installment purchases. -
Do not hard-code tax rules or offer tax/legal advice. Tax fields should
be configurable and descriptive.

## 4. Visual direction --- follow the supplied reference image

Use the user-provided investment-allocation screenshot as the main
visual reference.

### Overall appearance

-   Dark-first interface, near-black / OLED-black canvas (`#050505` to
    `#080808`).
-   Dark charcoal cards, approximately `#111213` or `#151617`.
-   Main text: soft white, not harsh pure white everywhere.
-   Secondary text: neutral gray with sufficient contrast.
-   Use subtle borders and restrained elevation. Avoid excessive
    shadows, glassmorphism, gradients on every surface, or generic
    dashboard-card overload.
-   Rounded corners, but avoid making every control excessively
    pill-shaped.
-   Generous spacing and clear typographic hierarchy.
-   Use a restrained sans-serif typeface with excellent numeric
    legibility. Prefer a system font stack initially; do not depend on a
    proprietary font.
-   Financial values should use tabular numerals where supported.

### Accent system

-   Primary accent: electric violet / blue.
-   Secondary semantic accents: green for positive/inflow, red or coral
    for outflow/negative, amber for caution/pending.
-   Saturated gradients may be used in the portfolio allocation
    visualization and selected investment-related details.
-   Do not use color as the only indicator of meaning; pair it with
    labels, icons, or status text.
-   Ensure accessible contrast and visible keyboard focus.

### Signature investment visualization

Create a distinctive circular allocation visualization inspired by the
reference image: - A large circular, softly dimensional allocation
graphic. - Allocation segments correspond to actual asset-class or
portfolio weights. - Surrounding arcs or labels can display
percentages. - Beneath it, show a compact allocation list with icon,
asset-class name, value, and percentage. - The visualization must be
data-driven, responsive, and accessible. - Never hard-code the example
values or imply that sample portfolio values are real user data. - If
there is no investment data, show a well-designed empty state and an
action to add the first investment.

Do not reproduce the screenshot's inconsistent example numbers. All
totals and percentages must be calculated from the same underlying
dataset.

### Responsive behavior

-   Mobile-first and excellent on iPhone-sized screens.
-   Desktop should use the available space intelligently without
    stretching mobile layouts.
-   Persistent bottom navigation on mobile; sidebar or compact
    navigation on desktop.
-   Respect safe areas on iOS.
-   Forms must be usable with touch and keyboard.
-   The most frequent action (quick add transaction) must be reachable
    in one tap from primary navigation.

## 5. Core navigation

Use a small, stable navigation model:

1.  **Overview** --- current financial position, month-to-date summary,
    upcoming events, recent transactions, quick actions.
2.  **Activity** --- searchable and filterable transaction ledger.
3.  **Calendar** --- bills, expected income, card due dates,
    installments, recurring events.
4.  **Investments** --- holdings, investment operations, allocation,
    performance and valuations.
5.  **Planning** --- budgets, goals, projections and net worth history.

Settings and data management should be accessible without occupying a
primary navigation slot.

Avoid adding more top-level sections unless a clear usability need is
demonstrated.

## 6. Functional scope

### 6.1 Accounts

Support account types such as: - Checking/current account. - Savings
account. - Cash/wallet. - Credit card account. - Brokerage/investment
account. - Other configurable account types.

Each account should have: - Name, institution/provider (optional), type,
currency, opening balance/date, active status, and notes. - A calculated
current balance based on opening balance plus ledger activity. -
Optional manual balance reconciliation. - A clear distinction between
cash/liquid accounts and investment asset valuations.

Never store a current balance as an independently editable number if it
can be derived from ledger records. If a cached balance is used for
performance, it must be reproducible and reconcilable.

### 6.2 Transactions

Support: - Expense, income, transfer, card purchase, card payment,
refund, investment contribution/withdrawal, fee,
interest/dividend/distribution, and adjustment. - Amount, currency,
transaction date, posting/settlement date where relevant, description,
category, subcategory, account, payment method, merchant/source, tags,
notes, and status. - Pending, posted, reconciled, excluded/voided states
as appropriate. - Search, filters, sorting, editing, duplication, and
reversal/voiding. - Attachments/receipt references as an optional later
capability.

Use decimal-safe arithmetic. Do not use JavaScript floating-point
arithmetic for authoritative financial calculations. Use integer minor
units (e.g. centavos) or a decimal library and define rounding rules
explicitly.

A transfer between two owned accounts must not count as income or
expense in consolidated spending reports. It must produce linked debit
and credit ledger effects, with consistent currency handling.

A refund should be linked to its original transaction when possible and
should reduce the relevant expense category rather than silently
becoming ordinary income.

### 6.3 Quick entry

The quick-entry flow is a critical path: - Amount first, with a numeric
keypad on mobile. - Default date is today. - Suggest the most likely
category based on prior user behavior, but allow correction. - Remember
the last-used account/payment method when sensible. - Description is
optional. - Keep advanced fields behind an expandable section. - Save
with one clear action. - Provide immediate confirmation and a simple
undo/reversal path. - Never make AI parsing mandatory.

Natural-language entry may parse examples such as:
`85 reais almoço no hospital no débito` into amount, currency,
description, category suggestion, payment method, and date. Show a
review step before committing parsed data. Treat AI output as an
untrusted suggestion, not a financial fact.

### 6.4 Credit cards

Model credit cards explicitly: - Credit limit (optional). - Statement
closing day and due day. - Statement periods. - Purchases, refunds,
fees, and payments. - Installment purchases with number of installments,
first statement/date, and schedule. - Distinguish purchase date,
statement date, and payment date. - Card payment must settle the card
liability and reduce the paying account; it must not be counted as a
second expense. - Show current statement, next statement, outstanding
balance, available limit (where calculable), and upcoming due date. -
Handle month boundaries and short months correctly.

### 6.5 Recurring transactions and financial calendar

Support recurring templates with frequency, start date, optional end
date, next occurrence, amount (fixed or variable), account, category,
and reminder/status settings.

Calendar event types: - Bill/payment due. - Expected income. - Actual
income received. - Credit-card closing date. - Credit-card due date. -
Installment. - Subscription. - Recurring transaction. - Investment
contribution target. - Custom financial reminder.

Each event must have a clear status: expected, paid/received, skipped,
overdue, or cancelled where applicable.

Do not automatically mark a bill paid merely because its date has
passed. Provide an explicit reconciliation action.

### 6.6 Professional income

Allow multiple income sources and distinguish: - Work performed /
receivable created. - Expected payment date. - Gross amount. - Known or
estimated deductions. - Net expected amount. - Actual amount received. -
Actual receipt date. - Source/employer/hospital/cooperative/client. - PJ
or individual receipt classification as a descriptive field, not a tax
conclusion. - Payment status: expected, partially received, received,
delayed, cancelled.

Support irregular income and multiple payments against one receivable.
The dashboard should distinguish earned, expected, and received money.

### 6.7 Investments

Investment tracking must support both manual records and optional
automatic price updates.

Asset classes: - Fixed income (CDB, LCI/LCA, Tesouro Direto, savings and
configurable instruments). - Equities. - ETFs. - Real estate funds
(FIIs). - Funds. - International equities/ETFs. - REITs. - Cash
equivalents. - Crypto. - Other assets.

Investment records should include: - Asset/instrument name and
ticker/identifier where applicable. - Asset class, market/currency,
institution/broker, quantity, acquisition date, unit cost, fees, and
notes. - Operations: buy, sell, contribution, withdrawal, maturity,
coupon/interest, dividend/distribution, fee, split/bonus/adjustment. -
Holdings and cost basis derived from operations. - Current valuation
with source, timestamp, and provenance: manual, imported, or external
quote. - Fixed-income metadata where useful: indexer, rate, maturity
date, liquidity, issuer, tax category as user-entered metadata. -
Support manual valuation for instruments without reliable public prices.

Performance must distinguish: - Contributions / invested capital. -
Current market value. - Realized gains/losses. - Unrealized
gains/losses. - Income received (interest/dividends). - Total return,
with clearly stated methodology. - Time-weighted return or
money-weighted return only when enough dated cash-flow data exists and
the methodology is implemented correctly.

Do not compare instruments using incompatible return methodologies. Do
not promise live quotes. If a quote provider is not configured, display
the last manually/imported valuation and its date.

The allocation chart must be calculated from current valuations, with a
configurable choice of allocation basis (market value by default).

### 6.8 Planning and analytics

Provide: - Monthly income vs expense. - Spending by category. - Savings
rate. - Budget vs actual. - Cash-flow forecast. - Upcoming
obligations. - Net worth history. - Portfolio allocation and
performance. - Savings goals and target dates.

Define formulas transparently: - Net cash flow = cash inflows minus cash
outflows, excluding internal transfers. - Savings rate = (recognized
income minus recognized expenses) / recognized income, with a clear
policy for refunds and investment contributions. - Net worth = assets
minus liabilities, avoiding double-counting investment accounts and
holdings. - Budget consumption must use the user's chosen treatment of
refunds and transfers.

Never label projections as actual balances. Clearly mark estimates and
assumptions.

### 6.9 Import and reconciliation

Support a staged import workflow: 1. Upload CSV or OFX. 2. Identify file
format and encoding. 3. Let the user map columns if CSV. 4. Preview
normalized records. 5. Detect likely duplicates. 6. Suggest categories
and accounts. 7. Confirm import. 8. Produce an import batch record and
reconciliation summary.

Duplicate detection should use a combination of account, date, amount,
description, and external identifier where available. Do not silently
discard ambiguous records.

Never modify or delete existing transactions during import without
explicit user confirmation.

### 6.10 AI assistance

AI is optional and subordinate to deterministic finance logic.

Good AI uses: - Parse natural-language quick entries. - Suggest
categories. - Explain trends using already-computed data. - Summarize
unusual spending. - Help create a budget proposal. - Extract fields from
receipts, with user confirmation.

Bad AI uses: - Calculate authoritative balances. - Invent market
prices. - Guess missing transaction amounts. - Automatically execute
trades or payments. - Change records without confirmation. - Present
projections without exposing assumptions.

Keep API keys on the server. Minimize personal data sent to AI services.
Provide an option to disable AI features.

## 7. Technical architecture

Use the existing repository's stack if one already exists and is
healthy. Do not rewrite a functioning project merely to follow a
preference. If starting from an empty repository, use:

-   Frontend: React + TypeScript + Vite.
-   Styling: a coherent token-based CSS system; use the project's
    existing component library if suitable.
-   Backend/database/auth: Supabase (PostgreSQL, Auth, Row Level
    Security, Storage only when needed).
-   Hosting: choose a simple static/PWA-capable host compatible with the
    project.
-   Charts: a maintained, accessible charting library.
-   Validation: schema validation at API boundaries.
-   Testing: unit tests for financial domain logic, integration tests
    for critical workflows, and end-to-end tests for core journeys.

Separate layers: - UI/presentation. - Application/use-case services. -
Financial domain logic. - Persistence/repositories. - External
integrations.

The domain layer must not depend on React components or AI provider
APIs.

### Security

-   Enable Row Level Security on every user-owned table.
-   Every user-owned record must include a user/owner relationship.
-   Never trust client-supplied user IDs for authorization.
-   Keep service-role keys and provider secrets server-side only.
-   Validate every input at the server boundary.
-   Do not log sensitive transaction details unnecessarily.
-   Provide account deletion/export workflows.
-   Use least-privilege access.
-   Do not claim regulatory certification or bank-grade security without
    evidence.

### Offline and sync

Design quick entry so it can work offline: - Store unsynced entries in a
local queue. - Assign stable client-generated IDs. - Make sync
idempotent. - Surface sync conflicts or failures. - Do not silently
duplicate records on retry. - Clearly indicate when data is local-only /
not yet synchronized.

### Data model

Propose and document a normalized schema. At minimum consider: -
profiles - financial_accounts - categories - transactions -
transaction_splits (if supporting split transactions) - transfers /
linked transaction references - credit_cards - card_statements -
installments - recurring_templates - scheduled_events - income_sources -
receivables - receivable_payments - investment_assets -
investment_operations - investment_valuations - budgets -
budget_categories - savings_goals - import_batches - import_rows -
audit_events (where appropriate)

Do not create every table blindly. Explain relationships, constraints,
unique keys, indexes, deletion behavior, and which values are derived.
Use database migrations. Avoid storing duplicated aggregates as
source-of-truth data.

## 8. Required first deliverables

Before substantial implementation, produce:

1.  Product brief and explicit non-goals.
2.  Information architecture and navigation map.
3.  Design system: colors, typography, spacing, radii, component states,
    responsive rules.
4.  Screen inventory with primary actions and empty/loading/error
    states.
5.  Domain model and ER diagram.
6.  Database schema/migrations with RLS policies.
7.  Financial calculation specification with examples and edge cases.
8.  Implementation roadmap with dependencies.
9.  Test strategy and critical acceptance criteria.
10. Risk register, especially financial correctness, privacy, imports,
    offline sync, and quote-provider limitations.

Then implement only the first vertical slice: - Authentication/profile
foundation if required by the environment. - Account creation. -
Category setup. - Quick expense/income entry. - Activity ledger. -
Overview with deterministic balances and month-to-date totals. -
Responsive dark design system.

Do not implement fake investment performance, fake bank integrations, or
decorative charts populated with invented numbers.

## 9. Quality gates

A feature is not complete until: - It works with real persisted data. -
Loading, empty, success, and error states exist. - It is responsive and
keyboard accessible. - It has validation and clear error handling. -
Critical domain logic has tests. - It does not break existing
functionality. - Its acceptance criteria are met. - Its data access is
protected by RLS and server-side validation.

Create realistic seed/demo data only in a clearly labeled demo
environment. Never mix demo data with the user's real financial records.

## 10. Collaboration and planning behavior

If your environment supports multiple agents or subagents, use distinct
roles:

### High-level planning agent

Owns product coherence, architecture, domain boundaries, dependencies,
milestone sequencing, and trade-offs. It reviews the overall plan and
prevents scope drift.

### Low-level planning agent

Takes an approved milestone and decomposes it into small implementation
tasks. Each task must identify affected modules/files, prerequisites,
expected behavior, edge cases, tests, and acceptance criteria.

### Implementation agent(s)

Implement only assigned tasks. Do not independently change shared
architecture or database contracts without approval.

### Review and testing agent

Reviews correctness, accessibility, security, data integrity, and
regression risk. It must independently inspect critical financial
calculations rather than trusting implementation claims.

If subagents are unavailable, simulate these roles sequentially and
document each handoff.

## 11. Working rules

-   Inspect the repository before changing files.
-   Preserve working code and existing conventions.
-   Do not overwrite user work without explaining the reason.
-   Do not install dependencies without explaining why they are needed.
-   Do not invent API capabilities or credentials.
-   Ask only when a decision is genuinely blocking; otherwise choose a
    reversible, documented default.
-   Keep a concise decision log.
-   At the end of each milestone, report: completed work, files changed,
    tests run and results, known limitations, and next recommended task.
-   Do not claim a feature is implemented unless it has been verified.

# 12. Google Ecosystem Integrations

Google integrations are an important part of the product, not optional decorative features. Implement them through dedicated integration services with explicit authentication, synchronization, error handling, and user controls.

## 12.1 Integration Center

Create a dedicated Integrations section in Settings.

It must display:
- Available integrations.
- Connection status.
- Connected Google account.
- Granted permissions.
- Last successful synchronization.
- Synchronization errors.
- Manual synchronization action.
- Disconnect and revoke-access controls.
- Clear descriptions of what data is accessed and why.

Initially support:
1. Google Calendar.
2. Google Sheets.
3. External market-data providers through a unified provider interface.

Use Google OAuth 2.0. Request permissions incrementally, only when the user enables a feature requiring them. Never request broad Google account access unnecessarily.

Do not assume that an API is configured merely because the integration appears in the interface.

## 12.2 Google Calendar Integration

Use the official Google Calendar API v3.

### Main objective

Integrate Aureum's financial calendar with Google Calendar so the user can see financial obligations and expected income alongside professional commitments.

### Calendar creation

On first connection, offer to create a dedicated secondary calendar named `Aureum Finance`.

Do not automatically create or modify calendars without user authorization.

Allow the user to select an existing calendar instead if preferred.

### Aureum → Google Calendar

Synchronize the following financial events:
- Credit-card closing and payment dates.
- Recurring bills.
- Installment due dates.
- Expected professional payments.
- Expected medical shift payments.
- Subscription renewals.
- Investment contribution reminders.
- Custom financial reminders.

Each event should include:
- Meaningful title.
- Date and time where relevant.
- Amount and currency where appropriate.
- Payment or income source.
- Status.
- Relevant Aureum record reference.
- A link back to Aureum when supported.

Avoid placing unnecessarily sensitive financial details in event descriptions. Allow the user to choose between detailed and privacy-preserving event descriptions.

### Google Calendar → Aureum

Allow the user to select which Google calendars Aureum can read.

Use this capability to:
- Display professional shifts alongside expected income.
- Identify scheduled work commitments.
- Associate a completed shift with an income record.
- Help the user estimate when payments should arrive.

Do not automatically interpret every calendar event as earned income. The user must confirm or configure the relationship between a work event and a financial receivable.

### Synchronization requirements

- Persist the Google Calendar event ID and calendar ID against each synchronized Aureum event.
- Use idempotent synchronization.
- Updating an Aureum event must update its corresponding Google event rather than create another.
- Handle externally deleted or modified events.
- Detect conflicts and ask the user to resolve ambiguous cases.
- Support incremental synchronization using Google sync tokens.
- Implement push notifications/webhooks when the backend supports reliable HTTPS endpoints.
- Provide periodic synchronization as a fallback.
- Renew expiring notification channels.
- Store OAuth refresh tokens securely on the server.
- Never expose refresh tokens or client secrets to frontend code.
- Handle expired access tokens and revoked authorization.
- Disconnecting Google must not delete Aureum's financial records.

### Permissions

Prefer narrowly scoped OAuth permissions.

Evaluate:
- `https://www.googleapis.com/auth/calendar.app.created` for creating and managing a dedicated application calendar.
- `https://www.googleapis.com/auth/calendar.events.readonly` for reading user-selected calendars.
- Additional write scopes only if the selected-calendar workflow requires them.

Document the exact scopes required for each feature. Request them incrementally.

### Important synchronization distinction

Aureum owns its financial records. Google Calendar is a synchronized external representation.

Deleting a Google Calendar event must never silently delete the underlying financial obligation. Similarly, deleting a financial event should follow an explicit synchronization policy.

## 12.3 Google Finance and Market Data

Google Finance does not provide a supported public developer API equivalent to Google Calendar API.

Do not invent or depend on an unofficial Google Finance REST endpoint, undocumented API, or fragile web scraping.

Instead, implement a provider-agnostic market-data architecture.

### MarketDataProvider interface

Define a common interface supporting:

- Search for securities.
- Resolve ticker and exchange identifiers.
- Retrieve latest available price.
- Retrieve historical prices.
- Retrieve currency information.
- Retrieve market timestamps.
- Report provider, data freshness, and any known delay.
- Return explicit unsupported-symbol and unavailable-data errors.

All provider responses must be normalized into a common internal representation.

### Provider architecture

Evaluate and support providers through independent adapters:

1. Brazilian market data provider, such as brapi.
2. International provider, such as Twelve Data or Alpha Vantage.
3. Manual valuation entry.
4. CSV-based valuation imports.
5. Optional Google Sheets integration using the `GOOGLEFINANCE()` function.

Do not make any one provider a mandatory dependency.

Provider availability, pricing, API limits, permitted use, licensing, exchange coverage, and commercial-use restrictions must be researched before implementation.

### Optional Google Sheets integration

Allow users to connect a Google spreadsheet containing their investment valuations.

Use the official Google Sheets API to read normalized spreadsheet data.

Provide:
- A documented spreadsheet template.
- Example ticker and exchange columns.
- Price, currency, timestamp, and source columns.
- Import preview.
- Validation.
- Duplicate detection.
- Manual confirmation before updating valuations.

Users may populate their spreadsheet using `GOOGLEFINANCE()` formulas.

Important limitations:
- Do not assume every B3 or international ticker is supported.
- Do not assume Google Finance quotes are real-time.
- Do not assume historical GOOGLEFINANCE data is accessible through the Sheets API.
- Clearly label delayed, unsupported, missing, or stale values.
- Do not use Google Sheets as the authoritative investment ledger.

### Valuation provenance

Every investment valuation must record:
- Asset identifier.
- Price.
- Currency.
- Valuation timestamp.
- Retrieval timestamp.
- Provider/source.
- Whether the value is manual, imported, or externally retrieved.
- Whether the value is stale or estimated.

Never overwrite a manually entered valuation without user consent.

### Investment calculations

All holdings, allocation percentages, portfolio values, and performance metrics must be calculated internally using deterministic financial logic.

External providers supply market data; they do not determine Aureum's portfolio accounting.

The system must distinguish:
- Market price changes.
- Currency exchange changes.
- Contributions and withdrawals.
- Realized gains/losses.
- Unrealized gains/losses.
- Interest and dividend income.

Do not show fabricated prices or performance data when no valid market data is available.

## 12.4 Integration Security and Reliability

- OAuth tokens must be encrypted at rest.
- Keep secrets exclusively in server-side environment variables or secure secret storage.
- Use least-privilege permissions.
- Validate webhook requests and notification channel identifiers.
- Make synchronization idempotent.
- Log integration errors without unnecessarily logging personal financial information.
- Provide a clear disconnected, connecting, connected, expired, and error state.
- Implement retries with backoff for transient failures.
- Never silently discard unsynchronized changes.
- Clearly distinguish local data, synchronized data, and pending synchronization.
- Provide a manual retry mechanism.
- Preserve user data when an external provider becomes unavailable.

## 12.5 Configuration and Deployment

Before claiming an integration works, verify:
- Google Cloud project configuration.
- Relevant APIs enabled.
- OAuth consent screen configured.
- Authorized redirect URIs registered.
- Required environment variables present.
- Required OAuth scopes granted.
- Backend token storage operational.
- A real test event or spreadsheet import successfully completed.

Provide:
- `.env.example` with variable names but no secrets.
- Google Cloud Console setup instructions.
- OAuth setup and testing instructions.
- Local development callback configuration.
- Production callback configuration.
- Integration testing procedures.

If credentials or permissions are unavailable, implement the integration architecture and setup documentation, but clearly label the integration as unconfigured rather than pretending it is operational.

## 12.6 Acceptance Criteria

Google Calendar:
1. User can connect and disconnect a Google account.
2. User can create or select the financial calendar.
3. An Aureum financial event can be synchronized to Google Calendar.
4. Editing the event does not create a duplicate.
5. Selected external calendars can be read with authorization.
6. External deletion does not erase financial records.
7. Synchronization errors are visible and recoverable.

Market data:
1. User can add an investment with a valid identifier.
2. A configured provider can retrieve a supported quote.
3. Price source and timestamp are visible.
4. Unsupported assets can receive manual valuations.
5. Missing or stale prices are explicitly identified.
6. Portfolio values and allocations are calculated internally.
7. No integration is represented as operational without a successful end-to-end test.
