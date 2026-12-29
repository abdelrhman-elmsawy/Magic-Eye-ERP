# 🚀 Magic Eye ERP System

Professional ERP & POS Desktop Solution built for stores, companies, and retail businesses.

**Current release: 7.5.1** — Security & runtime maintenance update upgrading Electron to `45.8.2` (Chromium security backports), refreshing Socket.IO / Express rate limiting / React Router / backend dependencies with `minimatch >=11.0.8` CVE resolution, and pinning updated GitHub Actions SHAs, built atop the v7.5.0 Clean-Slate Setup Wizard and Hybrid Cloud SaaS architecture.

> Fast • Secure • Offline Ready • Desktop EXE • Modern UI

---

# 📌 Overview

Magic Eye ERP is an all-in-one business management platform that helps manage daily operations with speed and accuracy.

It provides complete control over:

- 📦 Products
- 📊 Inventory
- 💰 Sales
- 🛒 Purchases
- 👥 Customers
- 🏢 Suppliers
- 💳 Installments
- 👮 Users & Permissions
- 📈 Reports
- 📡 Live Dashboard
- 💻 Desktop Application

---

# ✨ Main Features

## 📦 Inventory Management

- Add / Edit / Delete Products
- Barcode Support
- Stock Tracking
- Low Stock Alerts
- Categories Management

## 💰 POS Sales System

- Fast Sales Screen
- Invoice Printing
- Profit Calculation
- Real-time Updates

## 🛒 Purchases

- Supplier Purchases
- Cost Tracking
- Automatic Stock Increase

## 👥 CRM

- Customers Management
- Suppliers Management
- Search & History

## 💳 Installments

- Installment Plans
- Payment Tracking
- Remaining Balance

## 👮 User Roles

- Superadmin
- Owner
- Admin
- Manager
- Staff

Protected routes with secure login.

## 📊 Reports

- Revenue Reports
- Profit Reports
- Sales Reports
- Product Reports

## 🧮 Expanded ERP Modules (included in `7.5.1`)

- **Accounting & Financial Statements** — Chart of accounts, general journal, general ledger, trial balance, income statement, and balance sheet (`AccountingWorkspace`, `AccountingReports`).
- **Treasury & Banking** — Cashboxes, bank accounts, transfers, and GL-linked treasury movements.
- **Warehouses & Units** — Multi-warehouse inventory, stock transfers, and multiple units of measurement (`WarehouseManagement`).
- **Commercial Documents & Subledgers** — Quotations, orders, commercial workflows, and customer/supplier financial subledgers (`CommercialDocuments`).
- **Fixed Assets, Checks & Expenses** — Fixed-asset registry/depreciation, check lifecycle tracking, and expense management (`FinanceOps`).
- **Manufacturing** — Bills of materials, recipes, and production orders (`ManufacturingWorkspace`).

## 💻 Desktop Version

- Windows Installer
- Portable EXE
- Offline Mode
- High Performance

---

# 🛠 Tech Stack

## Frontend

- React 18
- Tailwind CSS
- Axios
- Framer Motion
- Recharts

## Backend

- Node.js
- Express.js
- SQLite
- JWT Authentication
- Better SQLite3

## Desktop

- Electron.js

## Requirements

- Node.js 22 or later (required by the current SQLite native binding).
- npm compatible with the installed Node.js release.

## Run locally

From the project directory, install dependencies and start both the API and React app in a browser:

```bash
npm install
npm run dev
```

To launch the Electron desktop shell during development (Electron starts its own backend process), use:

```bash
npm run electron-dev
```

`npm run desktop` is an alias for the same Electron development workflow. `npm run dist`, `npm run installer`, and `npm run portable` create the packaged deliverables.

The React app runs at `http://localhost:3000` and the API listens on `127.0.0.1:5000`. The API creates a local SQLite database on first start. Set `ADMIN_USER` and `ADMIN_PASS` in `backend/.env` before the first start to choose the initial administrator credentials; otherwise the API prints a generated password in its startup log.

## Windows handoff

Run `npm run dist` from the repository root to build both Windows deliverables:

- `dist/Magic-Eye-ERP-Setup.exe` — guided installer.
- `dist/Magic-Eye-ERP-Portable.exe` — portable app.

On a fresh desktop install, the first launch starts with a **100% clean-slate database** (zero users, branches, products, customers, suppliers, sales, purchases, or pre-seeded accounts) and opens the interactive bilingual **First-Run Setup Wizard (`/setup`)** so every user chooses their own company name, currency, branch name, owner credentials, and Chart of Accounts mode. Portable builds (`Magic-Eye-ERP-Portable.exe`) store data inside a sibling `MagicEyeData` folder so every device stays completely isolated. `.env`, secrets, live development databases and database backups are never bundled. Installing an update preserves existing business records without overwriting them.

## Cloud SaaS & Hybrid Monthly Subscriptions

Magic Eye ERP also runs in **Cloud Multi-Tenant SaaS mode** (`SAAS_MODE=true`) using a central Control Plane + **Database-per-Tenant SQLite** isolation, self-service 14-day free trial signup (`/signup`), monthly/yearly billing via **Paymob** (Egypt/EGP), **Paddle & Lemon Squeezy** (Global/USD), and **Instapay/Manual transfer** (`/billing`, `/platform-admin`), plus **Ed25519 offline-capable monthly Desktop POS license leases**. See [`docs/SAAS_ARCHITECTURE.md`](docs/SAAS_ARCHITECTURE.md), [`Dockerfile`](Dockerfile), [`docker-compose.yml`](docker-compose.yml), and [`.env.saas.example`](.env.saas.example).

USB barcode readers that type the scanned code and send Enter work with the product scanner field. Invoice layout was reviewed in the app; verify alignment and paper size with the actual receipt printer before the shop starts printing. The Windows builds are not digitally signed, so Windows may identify the publisher as unknown until a code-signing certificate is applied.

The app displays publisher and copyright information for **Abdelrhman Elmsawy** in Settings and the sidebar. The portfolio link opens in the external browser. Windows executable metadata also includes the copyright notice; the app remains unsigned until a code-signing certificate is configured.

---

# 📂 Project Structure

```text
.github/
backend/
docs/
public/
scripts/
shared/
src/
tests/
AGENTS.md
CHANGELOG.md
electron.js
index.html
LICENSE
package.json
package-lock.json
preload.js
README.md
SECURITY.md
vite.config.mjs
```

## Database and account maintenance

- The application initializes its schema and applies the bundled migrations when the backend starts. To run the explicit migration/integrity check, use `npm --prefix backend run migrate`.
- `npm --prefix backend run seed` requires an explicit `ADMIN_USER` and `ADMIN_PASS` in `backend/.env` (the password must be at least 12 characters). An optional staff account is created only when both `STAFF_USER` and `STAFF_PASS` are set. Existing accounts are never reset by the seed command; the former destructive `--reset` mode is disabled.
- To rotate an existing administrator password in an emergency, set `RESET_USERNAME`, `RESET_PASSWORD`, and `CONFIRM_ADMIN_PASSWORD_RESET=I_UNDERSTAND_THIS_RESETS_ONE_ACCOUNT` in the environment, then run `npm --prefix backend run reset-password`. The utility requires an existing admin/owner/superadmin, preserves its active state, and revokes current sessions. Do not commit the environment values.
- `npm --prefix backend run diagnose-user -- <username>` checks account metadata read-only. It does not test candidate passwords or print password hashes.

---

## License & Security

- **License:** Proprietary software (`UNLICENSED`). See [`LICENSE`](LICENSE) for full terms.
- **Security:** See [`SECURITY.md`](SECURITY.md) for supported versions, security scope, and responsible vulnerability disclosure.
