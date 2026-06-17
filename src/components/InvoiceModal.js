import {
  useEffect
} from "react";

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

import {
  exportInvoicePDF
} from "../services/invoiceService";

/* =====================================
   COMPONENT
===================================== */

import { useEffect } from "react";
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
import { money } from "../utils/money"; // Centralized money
import { safeText } from "../utils/strings"; // Centralized safeText

/* =====================================
   COMPONENT
===================================== */

export default function InvoiceModal({
  invoice,
  onClose,
  company =
    "Magic Eye ERP"
}) {
  useEffect(() => {
    function esc(e) {
      if (
        e.key ===
        "Escape"
      ) {
        onClose?.();
      }
    }

    window.addEventListener(
      "keydown",
      esc
    );

    return () =>
      window.removeEventListener(
        "keydown",
        esc
      );
  }, [onClose]);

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
      className="fixed inset-0 z-[9999] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="card glow w-full max-w-[620px] p-6 max-h-[95vh] overflow-y-auto"
        onClick={(e) =>
          e.stopPropagation()
        }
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
              <h2 className="text-3xl font-bold">
                {company}
              </h2>

              <p className="text-slate-400 mt-1">
                Premium Sales Invoice
              </p>
            </div>

          </div>

          <button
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
                <span>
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
            className="inline mr-2"
          />
          Thank you for your purchase
          <br />
          We appreciate your trust.
        </div>

        {/* Actions */}

        <div className="grid gap-3 mt-6">

          <button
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
            className="success-btn"
            onClick={
              printInvoice
            }
          >
            <Printer size={16} />
            Print Invoice
          </button>

          <button
            className="gray-btn"
            onClick={onClose}
          >
            Close
          </button>

        </div>

      </div>
    </div>
  );
}

/* =====================================
   SUB COMPONENTS
===================================== */

function Box({
  icon,
  label,
  value
}) {
  return (
    <div className="card glow">
      <div className="flex items-center gap-3">
        {icon}

        <div>
          <p className="text-sm text-slate-400">
            {label}
          </p>

          <h3 className="font-bold text-lg">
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
        className={
          big
            ? "text-xl text-emerald-400"
            : ""
        }
      >
        {value}
      </strong>
    </div>
  );
}
