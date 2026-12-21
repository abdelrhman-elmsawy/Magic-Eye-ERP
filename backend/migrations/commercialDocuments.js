"use strict";

/**
 * Phase 8 — Commercial Documents: Sales, Purchases & Returns.
 *
 * Additive, idempotent migration providing header + lines documents
 * for quotes, orders, invoices, and returns without altering legacy
 * sales/purchases tables or auto-posting historical rows.
 */
function migrateCommercialDocuments(db) {
  const run = db.transaction(() => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS commercial_documents (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        doc_number TEXT NOT NULL UNIQUE,
        branch_id INTEGER NOT NULL,
        doc_type TEXT NOT NULL CHECK (doc_type IN (
          'sale_quote',
          'sale_order',
          'sale_invoice',
          'sale_return',
          'purchase_order',
          'purchase_invoice',
          'purchase_return'
        )),
        status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN (
          'draft',
          'posted',
          'converted',
          'cancelled'
        )),
        party_type TEXT NOT NULL DEFAULT 'none' CHECK (party_type IN (
          'customer',
          'supplier',
          'none'
        )),
        party_id INTEGER,
        party_name TEXT NOT NULL DEFAULT '',
        doc_date TEXT NOT NULL,
        due_date TEXT,
        warehouse_id INTEGER REFERENCES warehouses(id),
        source_document_id INTEGER REFERENCES commercial_documents(id),
        subtotal_cents INTEGER NOT NULL DEFAULT 0 CHECK (subtotal_cents >= 0),
        discount_cents INTEGER NOT NULL DEFAULT 0 CHECK (discount_cents >= 0),
        tax_cents INTEGER NOT NULL DEFAULT 0 CHECK (tax_cents >= 0),
        total_cents INTEGER NOT NULL DEFAULT 0 CHECK (total_cents >= 0),
        currency_code TEXT NOT NULL DEFAULT 'EGP',
        notes TEXT NOT NULL DEFAULT '',
        created_by INTEGER,
        created_by_name TEXT,
        posted_by INTEGER,
        posted_at TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_commercial_docs_branch_type
        ON commercial_documents(branch_id, doc_type, status, id DESC);

      CREATE INDEX IF NOT EXISTS idx_commercial_docs_party
        ON commercial_documents(branch_id, party_type, party_id);

      CREATE TABLE IF NOT EXISTS commercial_document_lines (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        document_id INTEGER NOT NULL REFERENCES commercial_documents(id) ON DELETE CASCADE,
        product_id INTEGER REFERENCES products(id),
        description TEXT NOT NULL DEFAULT '',
        unit_name TEXT NOT NULL DEFAULT '',
        quantity REAL NOT NULL CHECK (quantity > 0),
        unit_price_cents INTEGER NOT NULL DEFAULT 0 CHECK (unit_price_cents >= 0),
        discount_cents INTEGER NOT NULL DEFAULT 0 CHECK (discount_cents >= 0),
        tax_cents INTEGER NOT NULL DEFAULT 0 CHECK (tax_cents >= 0),
        line_total_cents INTEGER NOT NULL DEFAULT 0 CHECK (line_total_cents >= 0),
        sort_order INTEGER NOT NULL DEFAULT 0
      );

      CREATE INDEX IF NOT EXISTS idx_commercial_doc_lines_doc
        ON commercial_document_lines(document_id, sort_order);

      CREATE TRIGGER IF NOT EXISTS trg_commercial_docs_no_delete_locked
        BEFORE DELETE ON commercial_documents
        WHEN OLD.status IN ('posted', 'converted')
        BEGIN
          SELECT RAISE(ABORT, 'Posted or converted commercial documents cannot be deleted');
        END;

      CREATE TRIGGER IF NOT EXISTS trg_commercial_lines_no_insert_locked
        BEFORE INSERT ON commercial_document_lines
        WHEN (SELECT status FROM commercial_documents WHERE id = NEW.document_id) IN ('posted', 'converted', 'cancelled')
        BEGIN
          SELECT RAISE(ABORT, 'Cannot add lines to a locked commercial document');
        END;

      CREATE TRIGGER IF NOT EXISTS trg_commercial_lines_no_update_locked
        BEFORE UPDATE ON commercial_document_lines
        WHEN (SELECT status FROM commercial_documents WHERE id = OLD.document_id) IN ('posted', 'converted', 'cancelled')
        BEGIN
          SELECT RAISE(ABORT, 'Cannot modify lines on a locked commercial document');
        END;

      CREATE TRIGGER IF NOT EXISTS trg_commercial_lines_no_delete_locked
        BEFORE DELETE ON commercial_document_lines
        WHEN (SELECT status FROM commercial_documents WHERE id = OLD.document_id) IN ('posted', 'converted', 'cancelled')
        BEGIN
          SELECT RAISE(ABORT, 'Cannot delete lines from a locked commercial document');
        END;

      CREATE TABLE IF NOT EXISTS app_migrations (
        name TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    db.prepare(`
      INSERT OR IGNORE INTO app_migrations (name)
      VALUES ('commercial_documents_v1')
    `).run();
  });

  run();
}

module.exports = { migrateCommercialDocuments };
