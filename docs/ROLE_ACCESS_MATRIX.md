# Role and Resource Access Matrix

The canonical source of truth is `shared/rolePolicy.json`. Both the React client and the Express backend consume this file. Changes to role access must update this file and the matching policy tests in the same pull request.

## Application pages

| Role | Dashboard | Reports | Products / POS | Sales | Purchases | Customers | Suppliers | Installments | Users / Settings |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Admin | All | All | All | All | All | All | All | All | All |
| Owner | All | All | All | All | All | All | All | All | All |
| Superadmin | All | All | All | All | All | All | All | All | All |
| Manager | Yes | Yes | Yes | Yes | No | Yes | Yes | No | No |
| Cashier | Yes | No | Yes (sell-only) | Yes | No | Yes | No | No | No |
| Storekeeper | Yes | No | Yes (inventory only) | No | Yes (read-only) | No | Yes (read-only) | No | No |
| Accountant | Yes | Yes | No (report data only) | No (report data only) | No (report data only) | Yes | No | Yes | No |
| Staff | Yes | No | Yes (sell-only) | Yes | No | Yes | No | Yes | No |

The Cashier has Products/POS page access because the current sell workflow is implemented in the Products screen. This access does not include product cost, stock valuation, product administration, or purchase access.

## Backend data resources

A data resource is not the same as a navigable page. Report pages need source datasets even when the source module itself is not visible in the navigation.

| Role | Dashboard | Products | Sales | Purchases | Customers | Suppliers | Installments | Users |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Admin / Owner / Superadmin | All | All | All | All | All | All | All | All |
| Manager | Yes | Yes | Yes | Yes | Yes | Yes | Yes | No |
| Cashier | Yes | Yes | Yes | No | Yes | No | No | No |
| Storekeeper | Yes | Yes | No | Yes | No | Yes | No | No |
| Accountant | Yes | Yes | Yes | Yes | Yes | No | Yes | No |
| Staff | Yes | Yes | Yes | No | Yes | No | Yes | No |

Manager and Accountant can load purchase source rows for Reports. Accountant's purchase and sales records are projected without purchase totals/unit costs or sales profit. Manager retains the existing financial-detail permission. These source permissions do not reveal hidden navigation pages or grant actions on those pages.

## Capability flags

| Capability | Admin | Owner | Superadmin | Manager | Cashier | Storekeeper | Accountant | Staff |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Full administrator | Yes | Yes | Yes | No | No | No | No | No |
| Operations administrator | Yes | Yes | Yes | Yes | No | No | No | No |
| View financial details | Yes | Yes | Yes | Yes | No | No | No | No |
| Assign Owner / Superadmin | No | Yes | Yes | No | No | No | No | No |

Owner and Superadmin assignments remain restricted to an existing Owner or Superadmin. The default Admin role can manage ordinary roles but cannot grant owner-controlled access.

## Mutation rules

- POS sale creation requires both access to the Products page and the Sales data resource. A Storekeeper can view inventory but cannot submit a sale.
- Purchase creation/reversal requires the Purchases page and the operations-administrator capability. Manager's report-source access alone does not permit purchase mutations.
- Installment creation/deletion requires the Installments page and the operations-administrator capability. Manager's report-source access alone does not permit installment mutations. Payment requires the Installments page and the Installments resource.
- Supplier mutations require the Suppliers page and the operations-administrator capability.
- Customer creation requires the Customers page and the Customers resource. Customer updates/deletion additionally retain the existing operations-administrator restriction.
- Product mutations retain the operations-administrator restriction. Read access never implies permission to edit, adjust stock, or delete.
- User administration remains full-administrator only.
- Global and quick search results are filtered by the caller's data-resource permissions.

## Unknown and legacy roles

Supported roles are exactly: `admin`, `owner`, `superadmin`, `manager`, `cashier`, `storekeeper`, `accountant`, and `staff`.

Login and authenticated requests reject an unknown stored role rather than silently converting it to Staff. User create/update rejects unknown role values instead of falling back. Any pre-existing account with an unsupported role must be reviewed and assigned a supported role by an authorized administrator before that account can sign in.

## Change control

- Add a policy test for every role/page/resource/capability change.
- Add an HTTP-level test for every sensitive route that enforces the change.
- Preserve financial redaction independently from page visibility.
- Do not treat frontend navigation hiding as backend authorization.
- Do not claim multi-branch isolation: branch ownership and query scoping remain tracked separately in Issue #8.
