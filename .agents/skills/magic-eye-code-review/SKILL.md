---
name: magic-eye-code-review
description: Use before committing Magic Eye ERP changes or when reviewing a diff for regressions, security gaps, data integrity, or duplicate implementations.
---

# Magic Eye code review workflow

## Review order

1. Read the full diff and repository guidance. Check for unrelated, generated, secret, or customer-data changes.
2. Trace changed workflows through UI/API/database and their failure/reversal paths.
3. Check server authorization, branch isolation, response redaction, input validation, transaction scope, migration safety, and audit history.
4. Check bilingual labels, accessibility, export/print behavior, and Electron boundaries where relevant.
5. Confirm tests cover the observable behavior and regressions. Verify claims against the actual command output.
6. Run `git diff --check` and inspect staged changes before commit.

## Finding format

Report actionable findings first. Include severity, file/line, triggering condition, impact, and a practical fix. Distinguish confirmed defects from open product decisions and unverified risks. If no issue is found, state the scope and checks that support that result.

## Guardrails

- Do not approve a change based only on a plan, test names, scanner result, or successful compile.
- Do not remove working behavior or historical records to simplify the diff.
- Do not push unrelated changes or rewrite shared history.

## Completion evidence

List the reviewed revision, files/workflows covered, findings, tests inspected, and remaining risk.
