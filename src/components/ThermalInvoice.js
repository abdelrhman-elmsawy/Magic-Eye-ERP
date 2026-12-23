import {
  useEffect,
  useMemo,
  useState
} from "react";

import QRCode from "react-qr-code";

import {
  Printer,
  X,
  ShoppingBag,
  CalendarDays,
  Hash,
  Phone,
  MapPin,
  User,
  CreditCard
} from "lucide-react";

import { num } from "../utils/numbers";
import { safeText } from "../utils/strings";
import { logoOrDefault } from "../utils/branding";
import useAccessibleDialog from "../hooks/useAccessibleDialog";

export default function ThermalInvoice({
  open,
  onClose,
  invoice
}) {
  const [printing, setPrinting] =
    useState(false);
  const { dialogRef, titleId } = useAccessibleDialog(Boolean(open && invoice), onClose);

  const source = invoice || {};

  /* ===============================
     SETTINGS
  =============================== */

  let settings = {};

  try {
    settings =
      JSON.parse(
        localStorage.getItem(
          "app_settings"
        ) || "{}"
      );
  } catch {}

  const company =
    safeText(
      settings.company_name ||
      "Magic Eye Store"
    );

  const phone =
    safeText(
      settings.phone || ""
    );

  const address =
    safeText(
      settings.address || ""
    );

  const logo = logoOrDefault(settings.logo);

  const currency =
    safeText(
      settings.currency ||
      "EGP"
    );

  const configuredPrinterWidth = settings.printerWidth || settings.printer_width;
  const width =
    ["58mm", "80mm"].includes(configuredPrinterWidth)
      ? configuredPrinterWidth
      : "80mm";

  /* ===============================
     DATA
  =============================== */

  const items =
    source.items ||
    [
      {
        name:
          source.product_name ||
          "Product",
        qty:
          source.quantity ||
          1,
        price:
          source.price ?? source.unit_price ?? (
            num(source.total) /
            Math.max(1, num(source.quantity) || 1)
          )
      }
    ];

  const subTotal =
    items.reduce(
      (
        s,
        x
      ) =>
        s +
        num(
          x.qty
        ) *
          num(
            x.price
          ),
      0
    );

  const discount =
    num(
      source.discount
    );

  const total =
    num(
      source.total ||
        subTotal -
          discount
    );

  const paid =
    num(
      source.paid ??
        total
    );

  const remain =
    Math.max(
      0,
      total - paid
    );

  const billNo =
    source.id ||
    Date.now();

  const customer =
    safeText(
      source.customer ||
      source.customer_name ||
      "Walk-in Customer"
    );

  const customerPhone =
    safeText(source.customer_phone || source.phone || "");

  const dateText =
    source.created_at
      ? new Date(
          source.created_at
        ).toLocaleString(document.documentElement.lang === "ar" ? "ar-EG" : "en-US")
      : new Date().toLocaleString(document.documentElement.lang === "ar" ? "ar-EG" : "en-US");

  function money(v) {
    return `${num(v).toFixed(
      2
    )} ${currency}`;
  }

  const qrValue =
    useMemo(
      () =>
        `${company}
Invoice:${billNo}
Total:${money(total)}
Date:${dateText}`,
      [
        company,
        billNo,
        total,
        dateText
      ]
    );

  /* ===============================
     EVENTS
  =============================== */

  if (!open || !invoice) return null;

  function printNow() {
    setPrinting(true);

    setTimeout(() => {
      window.print();
      setPrinting(
        false
      );
    }, 150);
  }

  /* ===============================
     UI
  =============================== */

  return (
    <div
      onClick={onClose}
      className="app-dialog-backdrop fixed inset-0 z-[9999] bg-black/70 flex items-center justify-center p-4"
    >
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(e) =>
          e.stopPropagation()
        }
        className="app-dialog-panel w-full max-w-md rounded-3xl overflow-hidden border border-white/10 bg-slate-900"
      >
        {/* HEADER */}

        <div className="no-print p-3 border-b border-white/10 flex gap-3">
          <h2 id={titleId} className="sr-only">Thermal invoice preview</h2>

          <button
            type="button"
            aria-label="Close thermal invoice dialog"
            onClick={onClose}
            className="flex-1 h-11 rounded-2xl bg-white/5 text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
          >
            <div className="flex items-center justify-center gap-2">
              <X size={16} />
              Close
            </div>
          </button>

          <button
            type="button"
            aria-label={printing ? "Printing invoice" : "Print invoice"}
            disabled={printing}
            onClick={
              printNow
            }
            className="flex-1 h-11 rounded-2xl bg-indigo-600 text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
          >
            <div className="flex items-center justify-center gap-2">
              <Printer size={16} />
              {printing
                ? "Printing..."
                : "Print"}
            </div>
          </button>

        </div>

        {/* PAPER */}

        <div
          id="thermal-print"
          className="mx-auto bg-white text-black p-4 text-[12px] leading-[1.45] font-mono"
          style={{
            width
          }}
        >
          {/* LOGO */}

          <div className="text-center">

            {logo ? (
              <img
                src={logoOrDefault(logo)}
                alt="logo"
                className="w-[72px] h-[72px] mx-auto rounded-xl object-cover"
              />
            ) : (
              <ShoppingBag
                size={42}
                className="mx-auto"
              />
            )}

            <h2 className="text-[18px] font-black mt-2">
              {company}
            </h2>

            <p>
              SALES INVOICE
            </p>

            {phone && <p>
              <Phone
                size={11}
                className="inline"
              />{" "}
              {phone}
            </p>}

            {address && <p>
              <MapPin
                size={11}
                className="inline"
              />{" "}
              {address}
            </p>}

          </div>

          <hr className="my-2 border-black" />

          <p>
            <Hash
              size={11}
              className="inline"
            />{" "}
            #{billNo}
          </p>

          <p>
            <CalendarDays
              size={11}
              className="inline"
            />{" "}
            {dateText}
          </p>

          <p>
            <User
              size={11}
              className="inline"
            />{" "}
            {customer}
          </p>

          {customerPhone && (
            <p>
              <Phone size={11} className="inline" /> {customerPhone}
            </p>
          )}

          <hr className="my-2 border-black" />

          {/* ITEMS */}

          {items.map(
            (
              item,
              i
            ) => {
              const line =
                num(
                  item.qty
                ) *
                num(
                  item.price
                );

              return (
                <div
                  key={i}
                  className="mb-2"
                >
                  <b dir="auto">
                    {
                      safeText(item.name)
                    }
                  </b>

                  <div className="flex justify-between" dir="ltr">
                    <span>{item.qty} × {money(item.price)}</span>

                    <span>
                      {money(
                        line
                      )}
                    </span>
                  </div>
                </div>
              );
            }
          )}

          <hr className="my-2 border-black" />

          <div className="flex justify-between">
            <span>
              SUBTOTAL
            </span>
            <span>
              {money(
                subTotal
              )}
            </span>
          </div>

          {discount >
            0 && (
            <div className="flex justify-between">
              <span>
                DISCOUNT
              </span>
              <span>
                -{" "}
                {money(
                  discount
                )}
              </span>
            </div>
          )}

          <div className="flex justify-between text-[16px] font-black mt-2">
            <span>
              TOTAL
            </span>
            <span>
              {money(
                total
              )}
            </span>
          </div>

          <div className="flex justify-between">
            <span>
              PAID
            </span>
            <span>
              {money(
                paid
              )}
            </span>
          </div>

          {remain >
            0 && (
            <div className="flex justify-between font-bold">
              <span>
                REMAIN
              </span>
              <span>
                {money(
                  remain
                )}
              </span>
            </div>
          )}

          <hr className="my-2 border-black" />

          {/* QR */}

          <div className="flex justify-center py-2">
            <QRCode
              value={
                qrValue
              }
              size={78}
            />
          </div>

          <p className="text-center mt-2">
            Thank you for shopping with us
          </p>

          <p className="text-center text-[11px]">
            Powered by Magic Eye ERP
          </p>

        </div>

      </section>

      <style>
        {`
        @media print {
          /* Let the installed printer/driver choose its supported media size.
             The old fixed "80mm auto" @page size is rejected by some Windows
             printer drivers as an unsupported custom paper format. */
          @page {
            size: auto;
            margin: 0;
          }

          html,
          body {
            width: auto !important;
            min-width: 0 !important;
            min-height: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
            overflow: visible !important;
            background: #fff !important;
          }

          body * {
            visibility: hidden;
          }

          .app-dialog-backdrop {
            position: static !important;
            display: block !important;
            width: auto !important;
            height: auto !important;
            min-height: 0 !important;
            padding: 0 !important;
            overflow: visible !important;
            background: #fff !important;
            backdrop-filter: none !important;
          }

          .app-dialog-panel {
            width: auto !important;
            max-width: none !important;
            max-height: none !important;
            overflow: visible !important;
            border: 0 !important;
            border-radius: 0 !important;
            background: transparent !important;
            box-shadow: none !important;
          }

          #thermal-print,
          #thermal-print * {
            visibility: visible;
          }

          #thermal-print {
            position: relative;
            inset: auto;
            width: ${width};
            max-width: 100%;
            margin: 0 !important;
            box-shadow: none !important;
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
