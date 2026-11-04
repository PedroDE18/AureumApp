# SKILLS.md --- Stoic Finance Agent Playbook

This file describes reusable specialist skills and the expected workflow
for agents. It complements `AGENTS.md`; it does not override its product
invariants or security requirements.

Agents should load only the skills relevant to their assigned task. A
skill is a repeatable method, not permission to expand scope.

------------------------------------------------------------------------

## Skill 1 --- High-Level Product Planning

**Use when:** starting a project, defining a milestone, resolving scope
conflicts, or changing architecture.

### Procedure

1.  Inspect repository structure, existing documentation, current
    implementation, and test status.
2.  Restate the user problem and the product outcome.
3.  Identify what is in scope and explicitly out of scope.
4.  Map the user journey and relevant modules.
5.  Identify domain contracts and invariants affected.
6.  Map dependencies and sequencing.
7.  Compare at least two viable approaches when a consequential
    trade-off exists.
8.  Choose a default and record why.
9.  Define milestone-level acceptance gates and risks.
10. Hand an approved brief to the Low-Level Planning skill.

### Output

-   Problem and outcome.
-   Scope / non-goals.
-   User journeys.
-   Architecture and domain impact.
-   Dependencies.
-   Trade-offs and decisions.
-   Risks.
-   Milestone acceptance gates.

### Quality bar

The plan must explain why the proposed work belongs in this milestone
and how it avoids breaking existing functionality.

------------------------------------------------------------------------

## Skill 2 --- Low-Level Task Planning

**Use when:** translating an approved milestone into implementation
work.

### Procedure

1.  Read the approved high-level brief.
2.  Inspect relevant files and existing patterns.
3.  Break work into small vertical slices.
4.  Define interfaces and data contracts before parallel work.
5.  Identify migration and backward-compatibility concerns.
6.  List edge cases and failure states.
7.  Specify tests and measurable acceptance criteria.
8.  Mark tasks as sequential or parallelizable.
9.  Assign one owner to shared contracts and migrations.
10. Return the plan for high-level approval.

### Task template

For each task provide:

-   ID:
-   Title:
-   User outcome:
-   Preconditions:
-   Dependencies:
-   Files/modules:
-   Domain rules:
-   API/database contract:
-   Edge cases:
-   Tests:
-   Acceptance criteria:
-   Migration/rollback:
-   Parallelization: yes/no, with reason.
-   Owner role:

### Quality bar

A developer should be able to implement the task without inventing
product behavior or modifying unrelated architecture.

------------------------------------------------------------------------

## Skill 3 --- Financial Domain Modeling

**Use when:** changing transaction, account, card, income, investment,
budget, or net-worth behavior.

### Procedure

1.  Identify the economic event represented by the user action.
2.  Identify which assets/liabilities change.
3.  Determine whether the event is income, expense, transfer, asset
    acquisition, liability settlement, valuation change, or internal
    reclassification.
4.  Define lifecycle states: pending, posted, settled, reconciled,
    reversed, etc.
5.  Define currency and date semantics.
6.  Define whether the event affects cash flow, spending, income, net
    worth, and investment performance.
7.  Define idempotency and reversal behavior.
8.  Add examples with expected ledger effects.
9.  Add tests for normal, boundary, and reversal cases.

### Required review questions

-   Does this double-count income or expense?
-   Does it double-count an asset or liability?
-   Is a transfer being misclassified?
-   Is a credit-card payment being counted twice?
-   Is investment principal being confused with investment return?
-   Is a pending event being shown as settled?
-   Is a currency conversion explicit and traceable?

Never approve a financial model based only on how the screen looks.

------------------------------------------------------------------------

## Skill 4 --- Financial Calculation and Testing

**Use when:** implementing balances, reports, cash flow, budgets,
allocations, returns, or net worth.

### Procedure

1.  Write the formula in plain language.
2.  Define included and excluded event types.
3.  Define treatment of refunds, transfers, fees, pending events, and
    FX.
4.  Choose decimal-safe representation.
5.  Implement calculation as a pure function where possible.
6.  Add table-driven tests with known expected results.
7.  Test zero values, negative values, rounding, large values, date
    boundaries, and missing data.
8.  Compare UI totals with independently calculated fixtures.
9.  Document the methodology next to the feature.

### Minimum test scenarios

-   No transactions.
-   One expense.
-   One income.
-   Transfer between two owned accounts.
-   Refund linked to an expense.
-   Credit-card purchase and later payment.
-   Installment purchase across month boundaries.
-   Partial professional-income receipt.
-   Investment purchase and valuation increase.
-   Dividend/distribution.
-   Foreign-currency holding with missing FX rate.
-   Reversal/void.
-   Duplicate import retry.

Do not expose an investment-return metric if the available data cannot
support its methodology.

------------------------------------------------------------------------

## Skill 5 --- Stoic Visual Design

**Use when:** creating or reviewing screens, components, charts, and
responsive behavior.

### Procedure

1.  Review the supplied visual reference and existing design tokens.
2.  Preserve OLED-black and charcoal surfaces.
3.  Use soft-white primary text and neutral secondary text.
4.  Use violet/blue as the main accent.
5.  Reserve vivid gradients for selected data visualizations, especially
    portfolio allocation.
6.  Make financial figures the visual hierarchy's anchor.
7.  Prefer compact, meaningful information over decorative cards.
8.  Ensure mobile-first layouts and iOS safe-area behavior.
9.  Define loading, empty, error, selected, disabled, and focus states.
10. Test contrast, touch targets, keyboard navigation, and
    reduced-motion preferences.

### Review checklist

-   Is the most important number immediately legible?
-   Can the primary action be reached quickly?
-   Is every color meaningful?
-   Are chart labels and percentages understandable without color?
-   Does the screen remain useful with no data?
-   Does it work at narrow mobile widths?
-   Are there unnecessary cards, dividers, shadows, or gradients?

------------------------------------------------------------------------

## Skill 6 --- Quick Capture and Interaction Design

**Use when:** implementing manual transaction entry or AI-assisted
capture.

### Procedure

1.  Put amount entry first.
2.  Default date to today in the user's timezone.
3.  Suggest category from history, but allow correction.
4.  Remember account/payment method only when context makes the
    suggestion safe.
5.  Keep description optional.
6.  Hide infrequent fields behind progressive disclosure.
7.  Preserve a one-step save path for ordinary entries.
8.  Provide undo or reversal.
9.  Ensure keyboard and numeric keypad behavior.
10. Measure the number of taps and time required for a typical entry.

### AI parsing rules

-   Treat extracted values as suggestions.
-   Show a confirmation preview for ambiguous parsing.
-   Never invent amount, currency, account, or date.
-   Do not send unnecessary transaction history to the model.
-   Keep manual entry available if AI is unavailable.
-   Do not let an AI response write directly to the ledger without
    validation and user authorization.

------------------------------------------------------------------------

## Skill 7 --- Import, Deduplication, and Reconciliation

**Use when:** implementing CSV/OFX imports or transaction matching.

### Procedure

1.  Preserve the original uploaded file or a safe source reference
    according to retention policy.
2.  Identify format, encoding, and account context.
3.  Parse into a normalized staging structure.
4.  Let the user map unknown CSV columns.
5.  Normalize dates, amounts, signs, currencies, and descriptions.
6.  Detect duplicates using multiple attributes and external IDs where
    available.
7.  Display uncertain matches rather than silently discarding them.
8.  Preview the import and its effect.
9.  Commit only after confirmation.
10. Store import-batch metadata and a reconciliation summary.
11. Make retries idempotent.

### Safety

Never overwrite or delete existing transactions merely because an
imported row looks similar. Preserve provenance and allow the user to
inspect conflicts.

------------------------------------------------------------------------

## Skill 8 --- Investment Tracking

**Use when:** implementing holdings, operations, valuations, allocation,
or performance.

### Procedure

1.  Model investment operations before designing portfolio screens.
2.  Distinguish buys, sells, fees, contributions, withdrawals, maturity,
    interest, dividends, and corporate actions.
3.  Derive holdings from operations.
4.  Track cost basis using a documented method.
5.  Store valuations with source, timestamp, and currency.
6.  Allow manual valuation when external quotes are unavailable.
7.  Define allocation basis; default to current market value.
8.  Distinguish realized, unrealized, and distributed income.
9.  Select return methodology only when data supports it.
10. Label stale and estimated prices.

### Prohibited shortcuts

-   Do not treat every deposit into a brokerage account as a gain.
-   Do not treat every purchase of an investment as consumer spending.
-   Do not invent quote data.
-   Do not compare returns with incompatible periods or methodologies.
-   Do not imply that a portfolio is diversified merely because it has
    multiple tickers.

------------------------------------------------------------------------

## Skill 9 --- Security and Privacy Review

**Use when:** changing authentication, database access, imports,
integrations, AI, storage, or deployment.

### Procedure

1.  Identify personal and financial data involved.
2.  Trace data from client to server to database and third parties.
3.  Check Row Level Security and ownership enforcement.
4.  Check server-side secret handling.
5.  Validate all external inputs.
6.  Review logs for unnecessary sensitive data.
7.  Review AI payload minimization and opt-out.
8.  Review file upload type/size handling.
9.  Check export and deletion paths.
10. Document residual risks.

### Stop conditions

Block release if: - A user can read another user's financial records. -
A privileged secret is exposed to the client. - Untrusted data can
execute or alter financial records without validation. - An import can
silently overwrite records. - A critical financial action lacks an
audit/reversal path.

------------------------------------------------------------------------

## Skill 10 --- Accessibility and Responsive QA

**Use when:** reviewing any user-facing feature.

Check: - Mobile widths, including narrow iPhone screens. - iOS safe
areas and bottom navigation. - Keyboard-only navigation. - Visible
focus. - Semantic labels and accessible names. - Contrast in dark
mode. - Text scaling and long currency values. - Touch target sizes. -
Reduced motion. - Empty, loading, error, and offline states. - Charts
with non-color labels or textual summaries.

------------------------------------------------------------------------

## Skill 11 --- Documentation and Handoff

**Use when:** completing a task or milestone.

Update relevant documentation: - Product decisions. - Architecture. -
Schema and migrations. - Domain formulas. - API contracts. - Environment
variables (names only; never secrets). - Setup and deployment. - Known
limitations. - Test instructions.

Every handoff must state: - Task and role. - Summary of behavior
delivered. - Files changed. - Contracts changed. - Tests executed and
exact result. - Manual verification performed. - Known limitations. -
Risks and follow-up work. - Status: blocked / in progress / ready for
review / accepted.

Never report tests as passing if they were not run. Distinguish code
inspection from runtime verification.
