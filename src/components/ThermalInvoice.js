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

export default function ThermalInvoice({
  open,
  onClose,
  invoice
}) {
  const [printing, setPrinting] =
    useState(false);

  if (!open || !invoice)
    return null;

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
      settings.phone ||
      "01000000000"
    );

  const address =
    safeText(
      settings.address ||
      "Egypt"
    );

  const logo =
    settings.logo || "";

  const currency =
    safeText(
      settings.currency ||
      "EGP"
    );

  const width =
    settings.printerWidth ||
    "80mm";

  const taxRate =
    num(
      settings.tax
    );

  /* ===============================
     DATA
  =============================== */

  const items =
    invoice.items ||
    [
      {
        name:
          invoice.product_name ||
          "Product",
        qty:
          invoice.quantity ||
          1,
        price:
          invoice.price ||
          0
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
      invoice.discount
    );

  const tax =
    (
      (subTotal -
        discount) *
      taxRate
    ) / 100;

  const total =
    num(
      invoice.total ||
        subTotal -
          discount +
          tax
    );

  const paid =
    num(
      invoice.paid ||
        total
    );

  const remain =
    Math.max(
      0,
      total - paid
    );

  const billNo =
    invoice.id ||
    Date.now();

  const customer =
    safeText(
      invoice.customer ||
      invoice.customer_name ||
      "Walk-in Customer"
    );

  const dateText =
    invoice.created_at
      ? new Date(
          invoice.created_at
        ).toLocaleString()
      : new Date().toLocaleString();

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

  useEffect(() => {
    function key(e) {
      if (
        e.key ===
        "Escape"
      ) {
        onClose?.();
      }
    }

    window.addEventListener(
      "keydown",
      key
    );

    return () =>
      window.removeEventListener(
        "keydown",
        key
      );
  }, [onClose]);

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
      className="fixed inset-0 z-[9999] bg-black/70 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) =>
          e.stopPropagation()
        }
        className="w-full max-w-md rounded-3xl overflow-hidden border border-white/10 bg-slate-900"
      >
        {/* HEADER */}

        <div className="no-print p-3 border-b border-white/10 flex gap-3">

          <button
            onClick={
              onClose
            }
            className="flex-1 h-11 rounded-2xl bg-white/5"
          >
            <div className="flex items-center justify-center gap-2">
              <X size={16} />
              Close
            </div>
          </button>

          <button
            disabled={
              printing
            }
            onClick={
              printNow
            }
            className="flex-1 h-11 rounded-2xl bg-indigo-600"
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
                src={logo}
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

            <p>
              <Phone
                size={11}
                className="inline"
              />{" "}
              {phone}
            </p>

            <p>
              <MapPin
                size={11}
                className="inline"
              />{" "}
              {address}
            </p>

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
                  <b>
                    {
                      safeText(item.name)
                    }
                  </b>

                  <div className="flex justify-between">
                    <span>
                      {
                        item.qty
                      } x{" "}
                      {money(
                        item.price
                      )}
                    </span>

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

          {tax >
            0 && (
            <div className="flex justify-between">
              <span>
                TAX
              </span>
              <span>
                {money(
                  tax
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

      </div>

      <style>
        {`
        @media print{
          body *{
            visibility:hidden;
          }

          #thermal-print,
          #thermal-print *{
            visibility:visible;
          }

          #thermal-print{
            position:absolute;
            top:0;
            left:0;
            width:${width};
          }

          .no-print{
            display:none !important;
          }

          @page{
            size:${width} auto;
            margin:0;
          }
        }
        `}
      </style>

    </div>
  );
}
