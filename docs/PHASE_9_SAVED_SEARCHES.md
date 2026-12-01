# Phase 9 — Saved searches for operational lists

## User problem

Products, customers, and suppliers already support text search, but users must re-enter the same terms each time they return to a module. This batch adds named, reusable search shortcuts without changing the existing list filters or business data.

## Behavior

- Save the current text query with a short user-defined name.
- Apply a saved search with one click, using the module's existing search behavior.
- Update a saved search by saving a new query under the same name.
- Remove saved searches from the current module.
- Keep up to eight saved searches per module.

## Isolation and data boundaries

- Storage is local to the current desktop/browser profile; it is not synchronized to a server.
- Storage keys include the authenticated user ID, module, and server-resolved active branch ID.
- Switching users, modules, or branches opens a separate saved-search collection.
- Saved items contain only a display name and search text; no record data, financial values, or business mutations are stored.
- Invalid branch or user context disables persistence rather than falling back to a shared global key.
- Storage parsing is defensive and storage write failures do not block list search.
- No database migration, API endpoint, or live-data mutation is introduced.

## Verification

Node regression tests cover user/module/branch namespace separation, malformed storage, validation, the eight-item cap, duplicate-name updates, and deletion. CI also runs backend tests, the production build, dependency audits, Windows packaging, and CodeQL.

Manual desktop checks remain recommended for saving/applying/removing searches, branch changes, user changes, and Arabic RTL/English LTR layout.
