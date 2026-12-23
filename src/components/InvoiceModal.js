import {
  FileDown,
  Printer,
  X,
  Receipt,
  CalendarDays,
  Package,
  Hash,
  User,
  Phone,
  CheckCircle2
} from "lucide-react";

import { exportInvoicePDF } from "../services/invoiceService";
import { money } from "../utils/money";
import { safeText } from "../utils/strings";
import useAccessibleDialog from "../hooks/useAccessibleDialog";

export default function InvoiceModal({
  invoice,
  onClose,
  company =
    "Magic Eye ERP"
}) {
  const { dialogRef, titleId } = useAccessibleDialog(Boolean(invoice), onClose);

  if (!invoice)
    return null;

  // money function is now imported from ../utils/money
  // const money = (v) => `${Number(v || 0).toLocaleString()} EGP`;

  const invoiceNo =
    invoice.id ||
    Date.now();

  const dateText =
    invoice.time ||
    new Date().toLocaleString();

  const customer =
    safeText(
      invoice.customer ||
      invoice.customer_name ||
      "Walk-in Customer"
    );

  const product =
    safeText(
      invoice.product ||
      invoice.product_name ||
      "-"
    );

  const qty =
    invoice.qty ||
    invoice.quantity ||
    1;

  function printInvoice() {
    window.print();
  }

  return (
    <div
      className="app-dialog-backdrop fixed inset-0 z-[9999] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <section
        id="invoice-print"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        className="app-dialog-panel card glow w-full max-w-[620px] p-6 max-h-[95vh] overflow-y-auto"
      >
        {/* Header */}

        <div className="flex items-center justify-between gap-4 mb-6">

          <div className="flex items-center gap-4">

            <div className="w-16 h-16 rounded-3xl grid place-items-center bg-gradient-to-br from-blue-600 to-violet-600 shadow-xl">
              <Receipt
                size={28}
                color="#fff"
              />
            </div>

            <div>
              <h2 id={titleId} className="text-3xl font-bold">
                {company}
              </h2>

              <p className="text-slate-400 mt-1">
                Premium Sales Invoice
              </p>
            </div>

          </div>

          <button
            type="button"
            aria-label="Close invoice dialog"
            className="gray-btn w-11 h-11 !p-0"
            onClick={onClose}
          >
            <X size={18} />
          </button>

        </div>

        {/* Info */}

        <div className="grid sm:grid-cols-2 gap-4">

          <Box
            icon={<Hash size={18} />}
            label="Invoice No"
            value={invoiceNo}
            ltr
          />

          <Box
            icon={<CalendarDays size={18} />}
            label="Date"
            value={dateText}
          />

        </div>

        {/* Customer */}

        <div className="card mt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">

            <div className="flex items-center gap-2">
              <User size={16} />
              <span>{customer}</span>
            </div>

            {invoice.phone && (
              <div className="flex items-center gap-2">
                <Phone size={16} />
                <span dir="ltr" className="tabular-nums">
                  {invoice.phone}
                </span>
              </div>
            )}

          </div>
        </div>

        {/* Details */}

        <div className="card mt-4">

          <div className="flex items-center gap-2 mb-4">
            <Package size={18} />
            <strong>
              Order Details
            </strong>
          </div>

          <div className="space-y-3">

            <Row
              label="Product"
              value={product}
            />

            <Row
              label="Quantity"
              value={qty}
            />

            <Row
              label="Unit Price"
              value={money(
                invoice.price
              )}
            />

            <Row
              label="Total"
              value={money(
                invoice.total
              )}
              big
            />

          </div>

        </div>

        {/* Footer */}

        <div className="text-center text-slate-400 leading-7 mt-5">
          <CheckCircle2
            size={18}
            className="inline me-2"
          />
          Thank you for your purchase
          <br />
          We appreciate your trust.
        </div>

        {/* Actions */}

        <div className="no-print grid gap-3 mt-6">

          <button
            type="button"
            className="primary-btn"
            onClick={() =>
              exportInvoicePDF(
                invoice
              )
            }
          >
            <FileDown size={16} />
            Download PDF
          </button>

          <button
            type="button"
            className="success-btn"
            onClick={
              printInvoice
            }
          >
            <Printer size={16} />
            Print Invoice
          </button>

          <button
            type="button"
            className="gray-btn"
            onClick={onClose}
          >
            Close
          </button>

        </div>

      </section>

      <style>
        {`
        @media print {
          html,
          body {
            background: #fff !important;
            color: #000 !important;
            overflow: visible !important;
          }

          body * {
            visibility: hidden;
          }

          .app-dialog-backdrop {
            position: static !important;
            display: block !important;
            padding: 0 !important;
            background: #fff !important;
            backdrop-filter: none !important;
          }

          #invoice-print,
          #invoice-print * {
            visibility: visible;
          }

          #invoice-print {
            position: relative !important;
            width: 100% !important;
            max-width: none !important;
            max-height: none !important;
            overflow: visible !important;
            box-shadow: none !important;
            border: 0 !important;
            background: #fff !important;
            color: #000 !important;
          }

          .no-print {
            display: none !important;
          }
        }
        `}
      </style>
    </div>
  );
}

/* =====================================
   SUB COMPONENTS
===================================== */

function Box({
  icon,
  label,
  value,
  ltr = false
}) {
  return (
    <div className="card glow">
      <div className="flex items-center gap-3">
        {icon}

        <div>
          <p className="text-sm text-slate-400">
            {label}
          </p>

          <h3 className={ltr ? "font-bold text-lg tabular-nums" : "font-bold text-lg"} dir={ltr ? "ltr" : undefined}>
            {value}
          </h3>
        </div>
      </div>
    </div>
  );
}

function Row({
  label,
  value,
  big = false
}) {
  return (
    <div className="flex items-center justify-between rounded-2xl bg-white/5 px-4 py-3">
      <span className="text-slate-400">
        {label}
      </span>

      <strong
        dir="auto"
        className={
          big
            ? "text-xl text-emerald-400 tabular-nums"
            : "tabular-nums"
        }
      >
        {value}
      </strong>
    </div>
  );
}
