import { useCallback } from "react";
import * as XLSX from "xlsx";
import { FileSpreadsheet } from "lucide-react";

import { num } from "../utils/numbers"; // Centralized num utility
import { formatDate } from "../utils/dates"; // Centralized formatDate utility

/* =====================================
   HELPERS
===================================== */

// num is now imported

function dateText(v) { // Renamed from original for clarity, as formatDate now covers this
  return formatDate(v);
}

function autoWidth(
  rows = []
) {
  const keys =
    Object.keys(
      rows[0] || {}
    );

  return keys.map(
    (key) => {
      const max =
        Math.max(
          key.length,
          ...rows.map(
            (r) =>
              String(
                r[key] ??
                  ""
              ).length
          )
        );

      return {
        wch:
          Math.min(
            max + 4,
            40
          )
      };
    }
  );
}

/* =====================================
   COMPONENT
===================================== */

export default function ExportExcelButton({
  sales = [],
  purchases = []
}) {
  const exportExcel =
    useCallback(() => {
      try {
        const book =
          XLSX.utils.book_new();

        /* SALES */

        const salesRows =
          sales.map(
            (
              item,
              i
            ) => ({
              "#":
                i + 1,

              Product:
                item.product_name ||
                "-",

              Customer:
                item.customer_name ||
                "-",

              Qty:
                num(
                  item.quantity
                ),

              Total:
                num(
                  item.total
                ),

              Profit:
                num(
                  item.profit
                ),

              Date:
                dateText(
                  item.created_at
                )
            })
          );

        /* PURCHASES */

        const purchaseRows =
          purchases.map(
            (
              item,
              i
            ) => ({
              "#":
                i + 1,

              Product:
                item.product_name ||
                "-",

              Supplier:
                item.supplier_name ||
                "-",

              Qty:
                num(
                  item.quantity
                ),

              Total:
                num(
                  item.total
                ),

              Date:
                dateText(
                  item.created_at
                )
            })
          );

        /* SUMMARY */

        const summaryRows =
          [
            {
              Metric:
                "Total Sales",
              Value:
                sales.reduce(
                  (
                    s,
                    x
                  ) =>
                    s +
                    num(
                      x.total
                    ),
                  0
                )
            },

            {
              Metric:
                "Total Profit",
              Value:
                sales.reduce(
                  (
                    s,
                    x
                  ) =>
                    s +
                    num(
                      x.profit
                    ),
                  0
                )
            },

            {
              Metric:
                "Total Purchases",
              Value:
                purchases.reduce(
                  (
                    s,
                    x
                  ) =>
                    s +
                    num(
                      x.total
                    ),
                  0
                )
            },

            {
              Metric:
                "Sales Records",
              Value:
                sales.length
            },

            {
              Metric:
                "Purchase Records",
              Value:
                purchases.length
            },

            {
              Metric:
                "Generated At",
              Value:
                dateText()
            }
          ];

        /* SHEETS */

        const summarySheet =
          XLSX.utils.json_to_sheet(
            summaryRows
          );

        const salesSheet =
          XLSX.utils.json_to_sheet(
            salesRows
          );

        const purchasesSheet =
          XLSX.utils.json_to_sheet(
            purchaseRows
          );

        summarySheet[
          "!cols"
        ] =
          autoWidth(
            summaryRows
          );

        salesSheet[
          "!cols"
        ] =
          autoWidth(
            salesRows
          );

        purchasesSheet[
          "!cols"
        ] =
          autoWidth(
            purchaseRows
          );

        XLSX.utils.book_append_sheet(
          book,
          summarySheet,
          "Summary"
        );

        XLSX.utils.book_append_sheet(
          book,
          salesSheet,
          "Sales"
        );

        XLSX.utils.book_append_sheet(
          book,
          purchasesSheet,
          "Purchases"
        );

        const file =
          `MagicEye_Report_${
            new Date()
              .toISOString()
              .slice(
                0,
                10
              )
          }.xlsx`;

        XLSX.writeFile(
          book,
          file
        );

      }
catch (error) {
  console.error(
    "Excel export error:",
    error
  );

  alert(
    "Failed to export Excel file"
  );
}
    }, [
      sales,
      purchases
    ]);

  return (
    <button
      onClick={
        exportExcel
      }
      className="success-btn flex items-center gap-2"
    >
      <FileSpreadsheet
        size={16}
      />
      Export Excel
    </button>
  );
}
