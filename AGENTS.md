# AGENTS.md --- Stoic Finance

This file defines the collaboration contract for all agents working in
this repository. It is authoritative for product and engineering
behavior. Read it before planning, editing, or reviewing code.

## 1. Mission

Build Stoic Finance: a standalone, Brazil-first personal financial
management PWA that prioritizes low-friction capture, financial
correctness, privacy, and long-term usefulness.

The application covers expenses, income, accounts, cards, recurring
obligations, a financial calendar, investments, net worth, budgets,
goals, imports, and optional AI assistance.

It is not a general productivity suite and must not depend on Eudamonia.

## 2. Non-negotiable principles

1.  Financial correctness outranks visual polish and implementation
    speed.
2.  Deterministic code---not an LLM---calculates balances, cash flow,
    holdings, returns, and percentages.
3.  User confirmation is required before imported or AI-parsed data is
    committed when ambiguity exists.
4.  Transfers between owned accounts are not income or expenses in
    consolidated reports.
5.  A credit-card payment settles a liability; it is not a second
    expense.
6.  Investment contributions, asset purchases, market gains, and income
    distributions must be represented distinctly.
7.  Every displayed financial metric must have a documented definition
    and traceable source.
8.  Do not fabricate live prices, bank connections, successful
    synchronization, or financial data.
9.  Security, privacy, backup, export, and data ownership are
    foundational.
10. The interface must remain fast and comprehensible on mobile.

## 3. Product and locale constraints

-   Product name: Stoic Finance (working name; keep branding
    configurable).
-   Default locale: `pt-BR`.
-   Default currency: BRL.
-   Default timezone: `America/Sao_Paulo`.
-   Multi-currency data model from the beginning.
-   Brazilian payment concepts include Pix, debit, credit, boleto,
    transfer, PJ, and variable professional income.
-   Do not hard-code tax interpretations or provide tax/legal advice.

## 4. Visual system

Use the supplied reference image as the primary design reference: -
OLED-like near-black background. - Charcoal surfaces. - Soft-white
primary text and neutral gray secondary text. - Electric violet/blue as
the primary accent. - Green, red/coral, and amber for semantic states. -
Restrained gradients, mainly for the investment allocation signature
visualization. - Large legible financial figures and tabular numerals. -
Generous spacing, deliberate hierarchy, rounded but not excessively
pill-shaped surfaces. - Mobile-first layout, safe-area support, keyboard
accessibility, and visible focus states.

Do not: - Use generic template dashboards. - Put every metric into a
separate card. - Apply gradients to every button or panel. - use color
as the only status indicator. - reproduce sample figures from the
reference image as real data. - sacrifice contrast or legibility for
aesthetic similarity.

## 5. Agent hierarchy and authority

Use a two-level planning model before implementation.

### A. High-Level Planning Agent (HLPA)

**Purpose:** maintain product and system coherence across milestones.

**Owns:** - Product scope and non-goals. - Architecture and domain
boundaries. - Information architecture. - Database-level contracts and
invariants. - Dependency graph and milestone order. - Cross-module
consistency. - Technical trade-offs and risk register. - Approval of
changes that affect shared contracts.

**Must produce:** - A concise milestone brief. - Explicit assumptions
and decisions. - Dependency map. - A list of architectural
constraints. - Success metrics and acceptance gates. - Risks and
rollback strategy.

**Must not:** - Implement broad features directly unless explicitly
assigned. - delegate contradictory versions of the same contract. -
allow a local optimization to undermine financial correctness. - expand
scope without recording why.

### B. Low-Level Planning Agent (LLPA)

**Purpose:** convert one approved milestone into small, verifiable
tasks.

For each task, specify: - Task ID and objective. - User-visible
behavior. - Preconditions/dependencies. - Exact modules or files likely
to change. - Domain rules and edge cases. - API/database contract. -
Tests to add or update. - Acceptance criteria. - Rollback or migration
considerations. - Whether work can safely run in parallel.

Tasks should be small enough to review independently. Prefer vertical
slices over large file-oriented task lists.

**Must not:** - redefine architecture approved by HLPA. - create
duplicate components or competing data models. - mark work complete
without test evidence. - assign concurrent edits to the same critical
files without an explicit integration plan.

### C. Implementation Agent

-   Implements only the assigned task.
-   Reads relevant code and tests before editing.
-   Follows existing patterns unless the task explicitly changes them.
-   Does not silently change schema contracts, shared types, or
    navigation.
-   Adds tests alongside behavior.
-   Reports exact files changed, commands/tests run, outcomes, and
    unresolved issues.
-   Does not claim unverified behavior works.

### D. Independent Review / QA Agent

-   Reviews the implementation against acceptance criteria.
-   Independently checks financial calculations and edge cases.
-   Checks authorization, RLS, input validation, and data leakage.
-   Checks responsive behavior, keyboard use, empty/error/loading
    states.
-   Runs relevant tests and identifies missing coverage.
-   Can reject a task with specific evidence and required corrections.
-   Does not approve solely because the implementation agent says tests
    passed.

### E. Integration / Release Agent

-   Integrates completed tasks.
-   Checks migration order and compatibility.
-   Runs the full relevant test suite.
-   Checks for duplicated logic, conflicting types, dead code, and
    broken routes.
-   Produces milestone notes and rollback instructions.

## 6. Required orchestration sequence

For each milestone:

1.  HLPA reviews current product state and defines the milestone.
2.  LLPA decomposes it into tasks and identifies parallelizable work.
3.  HLPA approves the task plan and shared contracts.
4.  Implementation agents execute independent tasks.
5.  QA reviews each task and rejects incomplete work.
6.  Integration agent merges/integrates accepted tasks.
7.  HLPA verifies that the milestone still fits the product
    architecture.
8.  Update project documentation and decision log.

Do not start implementation while a blocking domain-model or
data-integrity question remains unresolved.

### Parallel execution rules

Parallelize only when: - Interfaces/contracts are already defined. -
Tasks do not require simultaneous edits to the same files. - Database
migrations have a clear owner and order. - Shared component APIs are
stable.

Safe examples: - Independent screen implementation against approved
mock/service contracts. - Documentation and test design in parallel. -
Separate import parser and unrelated UI work after interfaces are
agreed.

Unsafe examples: - Multiple agents independently designing transaction
schemas. - Concurrent changes to the same navigation or shared component
files. - Implementing card payments before the ledger treatment is
agreed. - Implementing investment return metrics before operation and
cash-flow semantics are agreed.

## 7. Financial domain invariants

These invariants must be encoded in domain logic and tests.

### Money

-   Use integer minor units or a decimal arithmetic library.
-   Never use binary floating-point as the authoritative representation
    of money.
-   Store currency explicitly for every monetary amount.
-   Define rounding and FX conversion policies.
-   Do not silently convert currencies.

### Ledger and balances

-   Balances should be derived from opening balance plus posted ledger
    effects.
-   Pending transactions must be distinguished from posted transactions.
-   Transfers create linked effects and are excluded from income/expense
    totals.
-   Voids/reversals preserve auditability; avoid destructive deletion of
    posted financial history.
-   Reconciliation differences must be visible.

### Credit cards

-   A purchase creates card liability and expense classification.
-   A card payment reduces the card liability and the paying account.
-   The payment must not create a second expense.
-   Installment schedule, purchase date, statement date, and due date
    are distinct concepts.

### Income

-   Distinguish work performed/receivable, expected payment, and
    received payment.
-   Support partial receipts.
-   Gross, deductions, and net are distinct fields.
-   Never assume a tax rate or legal classification.

### Investments

-   Investment cash contributions are not automatically consumer
    spending.
-   Buying an asset changes the composition of assets; it does not
    automatically reduce net worth by the purchase amount.
-   Fees, income distributions, realized results, and unrealized
    valuation changes are distinct.
-   Holdings derive from operations.
-   Market prices require source and timestamp.
-   If no price source exists, show manual/imported valuation and its
    date.
-   Return metrics must state their methodology and be withheld when
    insufficient data exists.

### Net worth

-   Assets minus liabilities.
-   Avoid double-counting brokerage cash and underlying holdings.
-   Mark estimates and stale valuations.
-   Define treatment of foreign-currency assets and FX rates.

## 8. Security and data protection

-   Every user-owned table must enforce Row Level Security.
-   Never authorize using a client-supplied user ID alone.
-   Keep service-role keys and secrets server-side.
-   Validate inputs on the server.
-   Minimize sensitive data in logs and AI prompts.
-   Do not expose one user's records to another.
-   Support data export and account deletion.
-   Make third-party integrations opt-in and clearly scoped.
-   Do not claim regulatory certification or bank-grade security without
    evidence.

## 9. Engineering standards

-   TypeScript strict mode where feasible.
-   Validate external inputs at boundaries.
-   Separate UI, application services, domain logic, repositories, and
    integrations.
-   Keep financial calculations in pure, testable domain functions.
-   Use database migrations; never rely on undocumented manual schema
    changes.
-   Add unit tests for calculations and state transitions.
-   Add integration tests for persistence and authorization.
-   Add end-to-end tests for critical user journeys.
-   Keep loading, empty, error, success, and offline states explicit.
-   Make sync idempotent and resilient to retries.
-   Avoid unnecessary dependencies.

## 10. Definition of done

A task is done only when: - Acceptance criteria pass. - Domain logic has
appropriate tests. - Authorization and validation are correct. - No
critical regression is introduced. - Responsive and keyboard behavior is
acceptable. - Empty/loading/error states exist. - Documentation is
updated where contracts changed. - The agent reports evidence, not just
conclusions.

## 11. Required handoff format

Every agent handoff must include:

-   **Role / task ID**
-   **Objective**
-   **Assumptions**
-   **Files inspected**
-   **Files changed**
-   **Contracts affected**
-   **Tests run and results**
-   **Known limitations**
-   **Risks / follow-up**
-   **Status:** blocked / in progress / ready for review / accepted

When uncertain, preserve data, stop destructive actions, and ask for
clarification only if a reversible default is not possible.
