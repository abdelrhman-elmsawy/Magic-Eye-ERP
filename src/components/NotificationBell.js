import {
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";

import { io } from "socket.io-client";

import {
  Bell,
  AlertTriangle,
  CreditCard,
  CheckCircle2,
  Trash2,
  X
} from "lucide-react";

/* =====================================
   HELPERS
===================================== */

function buildStaticAlerts(
  products,
  installments
) {
  const alerts = [];

  products.forEach((p) => {
    const qty =
      Number(
        p.quantity
      ) || 0;

    const min =
      Number(
        p.min_quantity ||
        3
      );

    if (qty === 0) {
      alerts.push({
        id: `out-${p.id}`,
        text: `Out of stock: ${p.name}`,
        type: "danger",
        static: true
      });
    } else if (
      qty <= min
    ) {
      alerts.push({
        id: `low-${p.id}`,
        text: `Low stock: ${p.name}`,
        type: "warning",
        static: true
      });
    }
  });

  installments.forEach((x) => {
    if (
      Number(
        x.remaining
      ) > 0
    ) {
      alerts.push({
        id: `ins-${x.id}`,
        text: `Pending installment: ${x.customer_name}`,
        type: "info",
        static: true
      });
    }
  });

  return alerts;
}

/* =====================================
   COMPONENT
===================================== */

export default function NotificationBell({
  products = [],
  installments = []
}) {
  const [open, setOpen] =
    useState(false);

  const [liveItems, setLiveItems] =
    useState([]);

  const boxRef =
    useRef(null);

  const socketRef =
    useRef(null);

  /* STATIC */

  const staticItems =
    useMemo(
      () =>
        buildStaticAlerts(
          products,
          installments
        ),
      [
        products,
        installments
      ]
    );

  const items = [
    ...liveItems,
    ...staticItems
  ].slice(0, 30);

  /* SOCKET */

  useEffect(() => {
    const url =
      process.env
        .REACT_APP_API_URL ||
      window.location.origin;

    socketRef.current =
      io(url);

    socketRef.current.on(
      "sale-added",
      (data) => {
        setLiveItems(
          (prev) => [
            {
              id:
                "sale-" +
                Date.now(),
              text:
                safeText(
                  `New Sale: ${
                    data.product ||
                    "-"
                  }`
                ),
              type:
                "success"
            },
            ...prev
          ].slice(0, 15)
        );
      }
    );

    socketRef.current.on(
      "installment-paid",
      () => {
        setLiveItems(
          (prev) => [
            {
              id:
                "pay-" +
                Date.now(),
              text:
                "Installment Paid",
              type:
                "success"
            },
            ...prev
          ].slice(0, 15)
        );
      }
    );

    return () =>
      socketRef.current?.disconnect();
  }, []);

  /* OUTSIDE CLICK */

  useEffect(() => {
    const close =
      (e) => {
        if (
          boxRef.current &&
          !boxRef.current.contains(
            e.target
          )
        ) {
          setOpen(false);
        }
      };

    document.addEventListener(
      "mousedown",
      close
    );

    return () =>
      document.removeEventListener(
        "mousedown",
        close
      );
  }, []);

  /* ACTIONS */

  function clearAll() {
    setLiveItems([]);
  }

  function removeOne(id) {
    setLiveItems(
      (prev) =>
        prev.filter(
          (x) =>
            x.id !== id
        )
    );
  }

  function icon(type) {
    if (
      type ===
      "danger"
    )
      return (
        <AlertTriangle
          size={16}
          className="text-red-500"
        />
      );

    if (
      type ===
      "warning"
    )
      return (
        <AlertTriangle
          size={16}
          className="text-amber-500"
        />
      );

    if (
      type ===
      "success"
    )
      return (
        <CheckCircle2
          size={16}
          className="text-emerald-500"
        />
      );

    return (
      <CreditCard
        size={16}
        className="text-sky-500"
      />
    );
  }

  /* UI */

  return (
    <div
      ref={boxRef}
      className="relative"
    >
      <button
        className="gray-btn relative min-w-[52px]"
        onClick={() =>
          setOpen(!open)
        }
      >
        <Bell size={18} />

        {items.length >
          0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 rounded-full bg-red-500 text-white text-[11px] grid place-items-center font-bold px-1">
            {items.length}
          </span>
        )}
      </button>

      {open && (
        <div className="card glow absolute top-14 right-0 w-[360px] max-w-[92vw] z-[999] max-h-[420px] overflow-y-auto">

          <div className="flex items-center justify-between mb-3">

            <h3 className="font-bold">
              Notifications
            </h3>

            <div className="flex gap-2 items-center">
              <span className="badge">
                {items.length}
              </span>

              <button
                className="danger-btn px-3 py-2 h-auto"
                onClick={
                  clearAll
                }
              >
                <Trash2 size={15} />
              </button>
            </div>

          </div>

          {!items.length ? (
            <div className="panel flex items-center gap-2">
              <CheckCircle2
                size={18}
                className="text-emerald-500"
              />
              <span>
                No alerts right now
              </span>
            </div>
          ) : (
            <div className="space-y-2">

              {items.map(
                (item) => (
                  <div
                    key={
                      item.id
                    }
                    className="panel flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3">
                      {icon(
                        item.type
                      )}

                      <span className="text-sm">
                        {safeText(
                          item.text
                        )}
                      </span>
                    </div>

                    {!item.static && (
                      <button
                        onClick={() =>
                          removeOne(
                            item.id
                          )
                        }
                        className="opacity-70 hover:opacity-100"
                      >
                        <X size={14} />
                      </button>
                    )}

                  </div>
                )
              )}

            </div>
          )}

        </div>
      )}

    </div>
  );
}
