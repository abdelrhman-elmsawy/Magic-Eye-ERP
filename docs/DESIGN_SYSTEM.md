# Magic Eye ERP — UI Design System

## Direction

The ERP keeps its current dark navy/indigo identity while making layout, spacing, surfaces, typography, and interaction states consistent. The light theme uses the same component hierarchy with paper-white surfaces and cool neutral canvas tones. The sidebar remains dark in both themes to anchor navigation.

## Tokens

| Token group | Purpose |
|---|---|
| Canvas and surfaces | App background, cards, raised panels, and toolbars |
| Text | Primary, secondary, muted, and subtle text |
| Brand | Indigo primary and hover colors |
| Status | Success, warning, and danger |
| Borders and focus | Dividers, focus ring, hover border |
| Shape and elevation | Shared radii and card shadows |
| Layout | Page max width, spacing, and responsive breakpoints |

Tokens are defined in `src/styles.css` and referenced by Tailwind's semantic palette in `tailwind.config.js`. Legacy utility classes remain supported during migration.

## Shared primitives

- `PageHeader`: consistent page title, description, eyebrow, and actions.
- `StatCard`: consistent KPI cards with optional accent color and icon.
- `app-surface` / `app-toolbar`: reusable content and toolbar surfaces.
- `app-table-surface` / `app-data-table`: consistent table shell, header, hover, and row separators.
- `app-sidebar-item`: shared active, hover, and focus states for navigation.
- `app-mini-stat`: compact topbar metrics.

## Layout rules

- Page content uses a fluid width capped by `--app-content-width`.
- KPI cards use four columns on wide screens, two columns on medium screens, and one column on narrow screens.
- Content sections use consistent rounded surfaces, border contrast, and restrained shadows.
- Tables retain horizontal scrolling where the number of columns requires it.
- Directional spacing and page alignment use logical CSS properties where applicable to support RTL.

## Accessibility and behavior

- Visible focus rings remain available for keyboard users.
- Interactive controls retain visible hover/active states and disabled-state contrast.
- Reduced-motion preferences remain respected.
- Data in KPI cards uses tabular numerals where possible.
- Theme tokens do not change business logic, API payloads, or financial calculations.

## Migration approach

1. Migrate the application shell and shared primitives first.
2. Apply the primitives to high-traffic pages (Dashboard, Products, Customers).
3. Apply the shared page shell, header, card, toolbar, and table surfaces to Sales, Purchases, Suppliers, Installments, Reports, and Settings.
4. Keep role-sensitive financial values hidden in both the Reports UI/export and purchase/supplier API projections.
5. Remove legacy light-theme utility overrides only after every affected screen has been migrated and visually verified.
