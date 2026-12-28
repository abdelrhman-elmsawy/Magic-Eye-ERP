# Magic Eye ERP — Clean-Slate Onboarding & Hybrid Cloud SaaS Architecture

This document describes the clean-slate desktop initialization workflow and the Database-per-Tenant Cloud SaaS + Hybrid Desktop Monthly Licensing architecture implemented in Magic Eye ERP.

## 1. Clean-Slate Database & First-Run Setup Wizard (Desktop & Standalone)

Every fresh Windows installation (NSIS Installer or Portable EXE) starts with a **100% empty database** (`0` users, `0` branches, `0` products, `0` customers, `0` suppliers, `0` sales, `0` purchases, `0` installments, and `0` pre-seeded accounts):

- **Portable isolation (`desktop/firstRunSetup.js`, `electron.js`):** When `PORTABLE_EXECUTABLE_DIR` is present, Portable EXE writes to `<PORTABLE_EXECUTABLE_DIR>/MagicEyeData` instead of sharing `%APPDATA%`.
- **Clean-slate bootstrap (`CLEAN_SLATE_SETUP=1`):** Skips hardcoded `admin`, `Main Branch`, and forced EGP COA seeding.
- **Interactive Setup Wizard (`GET /api/setup/status`, `POST /api/setup/initialize`, `src/pages/SetupWizardPage.js`):**
  1. Language (`ar`/`en`), base currency (`EGP`, `SAR`, `AED`, `USD`, `EUR`, `KWD`, `QAR`, `JOD`), printer width, and company details.
  2. Owner credentials chosen directly by the business owner (no random popup passwords).
  3. Starting data choice: **100% Empty Database** or **Standard Bilingual Chart of Accounts** in the chosen currency, plus an opt-in (off by default) Demo Data toggle.
- **Encrypted Backup, Verified Restore & Factory Reset (`backend/routes/systemRoutes.js`, `src/components/SettingsPage.js`):**
  - Encrypted backups (`BACKUP_ENCRYPTION_KEY`) delete the temporary plaintext `.db` snapshot immediately after AES-256-GCM encryption succeeds.
  - `POST /api/system/backups/restore` verifies owner password, SQLite header, and `PRAGMA integrity_check`, creates an automatic safety backup, and stages `restore-pending.db` for clean startup application.
  - `POST /api/system/factory-reset` requires owner password, exact company name confirmation, and `RESET_ALL_DATA`, writes a mandatory safety backup first, and stages a clean-slate reset.

## 2. Database-per-Tenant Cloud SaaS Architecture

When `SAAS_MODE=true`, Magic Eye ERP runs as a multi-tenant Cloud SaaS platform with physical SQLite file isolation per subscriber:

- **Control Plane (`backend/saas/controlPlaneDb.js`):** Central SQLite database storing `saas_plans`, `saas_tenants`, `saas_subscriptions`, `saas_invoices`, `saas_webhook_events`, `saas_license_leases`, and `saas_platform_admins`.
- **Tenant Pool (`backend/saas/tenantDbManager.js`):** Each workspace gets `<SAAS_DATA_DIR>/tenants/<slug>.db`, provisioned completely clean-slate upon `POST /api/saas/signup`, managed through an LRU pool (`SAAS_MAX_OPEN_TENANTS`, default `50`).
- **Transparent Request Scoping (`backend/saas/tenantContext.js`, `backend/db.js`):** Authenticated requests resolve `tenant_id` strictly from the verified JWT (never overridable by client headers) and execute inside `AsyncLocalStorage` (`db.tenantDbStore`), automatically isolating all 20 ERP route modules and Socket.IO rooms (`tenant:<id>:branch:<id>`).
- **Plan Entitlements & Read-Only Expiry (`backend/saas/subscriptionState.js`):**
  - Enforces `max_branches`, `max_users`, `max_products`, and plan module entitlements (`402 PLAN_UPGRADE_REQUIRED` / `402 PLAN_QUOTA_EXCEEDED`).
  - Subscriptions follow `trialing -> active -> past_due -> grace_period -> read_only -> canceled`. Expired accounts enter `read_only` (reads and exports stay accessible; mutations return `402 SUBSCRIPTION_READ_ONLY` until renewed).

## 3. Payment Gateways (Egypt + Global)

Implemented via adapters under `backend/saas/payments/`:

| Provider | Target Market | Webhook Verification | Endpoint |
|---|---|---|---|
| **Paymob** | Egypt / MENA (Cards, Meeza, Vodafone Cash / Wallets, Fawry — EGP) | Official 20-field canonical `HMAC-SHA512` (`timingSafeEqual`) | `POST /api/saas/webhooks/paymob` |
| **Paddle Billing v2** | Global / GCC (Merchant of Record — USD) | `Paddle-Signature` (`ts=...;h1=...`) `HMAC-SHA256` with replay window | `POST /api/saas/webhooks/paddle` |
| **Lemon Squeezy** | Global / GCC alternative (USD) | `X-Signature` `HMAC-SHA256` (`timingSafeEqual`) | `POST /api/saas/webhooks/lemonsqueezy` |
| **Manual / Instapay** | Egypt / Regional bank & wallet transfers | Platform Super-Admin approval via `/platform-admin` | `POST /api/saas/platform/tenants/:id/activate` |

All webhook handlers deduplicate via `saas_webhook_events (provider, event_id)` inside a transaction.

## 4. Hybrid Desktop Monthly Licensing (Ed25519 Offline Leases)

- Workspace owners on eligible plans (`Business`, `Enterprise`, or trial) issue signed Ed25519 tokens (`ME1.<payloadB64>.<signatureB64>`) via `POST /api/saas/license/issue` bound to a desktop `machineId`.
- Desktop clients verify tokens completely offline via `desktop/licenseVerifier.js`:
  - `valid` during active lease,
  - `grace_period` for offline resilience after expiry,
  - `expired_read_only` past grace (never deletes or locks customer data).

## 5. Cloud Deployment (Docker)

```bash
cp .env.saas.example .env.saas
# Fill JWT_SECRET, PLATFORM_ADMIN_*, PAYMOB_*, PADDLE_* / LEMONSQUEEZY_*, SAAS_LICENSE_*_KEY
docker compose up -d --build
```

Put Nginx or Caddy with HTTPS TLS in front of port `5000` and configure automated encrypted backups of the `/data/saas` volume.
