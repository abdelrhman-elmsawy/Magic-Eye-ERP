import React from "react";
import { createRoot } from "react-dom/client";
import { act } from "react-dom/test-utils";
import SavedSearches from "../../src/components/SavedSearches";
import BulkSelectionToolbar from "../../src/components/BulkSelectionToolbar";
import GlobalSearch from "../../src/components/GlobalSearch";
import Reports from "../../src/components/Reports";
import { exportRowsToCsv } from "../../src/utils/exportSelectedRows";
import Dashboard from "../../src/components/Dashboard";
import AlertsPanel from "../../src/components/AlertsPanel";
import Sidebar from "../../src/components/Sidebar";
import BranchManagement from "../../src/components/BranchManagement";
import SkipLink from "../../src/components/ui/SkipLink";
import InvoiceModal from "../../src/components/InvoiceModal";
import ThermalInvoice from "../../src/components/ThermalInvoice";
import Users from "../../src/components/Users";
import Stocktakes from "../../src/components/Stocktakes";
import useAppData from "../../src/hooks/useAppData";
import { updateUser, addUser, resetPassword as resetUserPassword, toggleUserStatus as toggleServiceUserStatus } from "../../src/services/userService";
import { ToastProvider, useToast } from "../../src/context/ToastContext";
import { applyArabicTranslations } from "../../src/utils/localization";
import api from "../../src/api";
import { MemoryRouter, useLocation } from "react-router-dom";

const results = [];
const noopToast = () => {};

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function todayKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

async function waitFor(predicate, message, timeout = 5000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(message);
}

async function runCase(name, callback) {
  try {
    await callback();
    results.push({ name, status: "passed" });
  } catch (error) {
    results.push({ name, status: "failed", error: error?.stack || String(error) });
  }
}

async function withRoot(callback) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    await callback(root, host);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
}

async function click(element) {
  assert(element, "Expected clickable element was not found");
  await act(async () => element.dispatchEvent(new MouseEvent("click", { bubbles: true })));
}

async function typeInto(element, value) {
  assert(element, "Expected input was not found");
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

async function run() {
  await runCase("Accessible names translate with the selected Arabic and English language", async () => {
    const host = document.createElement("div");
    const field = document.createElement("input");
    field.setAttribute("aria-label", "Close product dialog");
    host.appendChild(field);
    document.body.appendChild(host);
    try {
      applyArabicTranslations("ar", host);
      assert(field.getAttribute("aria-label") === "إغلاق نافذة المنتج", "Arabic localization did not translate the accessible name");
      applyArabicTranslations("en", host);
      assert(field.getAttribute("aria-label") === "Close product dialog", "English localization did not restore the source accessible name");
    } finally {
      host.remove();
    }
  });

  await runCase("Invoice dialog exposes semantics, contains keyboard focus, closes on Escape, and restores focus", async () => {
    function Harness() {
      const [open, setOpen] = React.useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>Open invoice</button>
          {open && <InvoiceModal invoice={{ id: 17, customer: "Dialog fixture", product: "Widget", qty: 1, price: 25, total: 25 }} onClose={() => setOpen(false)} />}
        </>
      );
    }
    await withRoot(async (root, host) => {
      await act(async () => root.render(<Harness />));
      const trigger = host.querySelector("button");
      trigger.focus();
      await click(trigger);
      const dialog = host.querySelector('[role="dialog"]');
      assert(dialog?.getAttribute("aria-modal") === "true", "Invoice preview is not exposed as a modal dialog");
      assert(dialog?.getAttribute("aria-labelledby"), "Invoice dialog has no accessible name");
      const controls = [...dialog.querySelectorAll("button:not([disabled])")];
      assert(controls.length >= 3, "Invoice dialog action controls are missing");
      assert(document.activeElement === controls[0], "Invoice dialog did not move focus to its first control");
      controls[0].focus();
      await act(async () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true })));
      assert(document.activeElement === controls[controls.length - 1], "Shift+Tab did not wrap within the invoice dialog");
      controls[controls.length - 1].focus();
      await act(async () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true })));
      assert(document.activeElement === controls[0], "Tab did not wrap within the invoice dialog");
      await act(async () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
      assert(!host.querySelector('[role="dialog"]'), "Escape did not close the invoice dialog");
      assert(document.activeElement === trigger, "Invoice dialog did not restore focus to its opener");
    });
  });

  await runCase("Thermal invoice dialog follows the same accessible keyboard lifecycle", async () => {
    function Harness() {
      const [open, setOpen] = React.useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>Open thermal invoice</button>
          <ThermalInvoice open={open} invoice={{ id: 18, customer: "Thermal fixture", items: [{ name: "Widget", qty: 1, price: 25 }], total: 25 }} onClose={() => setOpen(false)} />
        </>
      );
    }
    await withRoot(async (root, host) => {
      await act(async () => root.render(<Harness />));
      const trigger = host.querySelector("button");
      trigger.focus();
      await click(trigger);
      const dialog = host.querySelector('[role="dialog"]');
      assert(dialog?.getAttribute("aria-modal") === "true", "Thermal invoice is not exposed as a modal dialog");
      assert(dialog?.getAttribute("aria-labelledby"), "Thermal invoice dialog has no accessible name");
      const controls = [...dialog.querySelectorAll("button:not([disabled])")];
      assert(controls.length >= 2 && document.activeElement === controls[0], "Thermal dialog did not focus its first control");
      controls[0].focus();
      await act(async () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true })));
      assert(document.activeElement === controls[controls.length - 1], "Thermal Shift+Tab did not wrap within the dialog");
      controls[controls.length - 1].focus();
      await act(async () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true })));
      assert(document.activeElement === controls[0], "Thermal Tab did not wrap within the dialog");
      await act(async () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
      assert(!host.querySelector('[role="dialog"]'), "Escape did not close the thermal invoice dialog");
      assert(document.activeElement === trigger, "Thermal dialog did not restore focus to its opener");
    });
  });

  await runCase("Toast feedback announces status and errors and names the dismiss action", async () => {
    function Harness() {
      const toast = useToast();
      return (
        <>
          <button type="button" onClick={() => toast.success("Saved fixture")}>Show success</button>
          <button type="button" onClick={() => toast.error("Failed fixture")}>Show error</button>
        </>
      );
    }
    await withRoot(async (root, host) => {
      await act(async () => root.render(<ToastProvider><Harness /></ToastProvider>));
      await click([...host.querySelectorAll("button")].find((button) => button.textContent.includes("Show success")));
      await click([...host.querySelectorAll("button")].find((button) => button.textContent.includes("Show error")));
      assert(host.querySelector('[role="status"][aria-live="polite"]')?.textContent.includes("Saved fixture"), "Success toast is not announced politely");
      assert(host.querySelector('[role="alert"][aria-live="assertive"]')?.textContent.includes("Failed fixture"), "Error toast is not announced assertively");
      const dismiss = host.querySelector('button[aria-label="Dismiss notification"]');
      assert(dismiss, "Toast dismiss control has no accessible name");
      await click(dismiss);
      assert(!host.querySelector('[role="alert"]'), "Dismiss action did not remove its notification");
    });
  });

  await runCase("Skip link targets the stable main-content landmark", async () => {
    await withRoot(async (root, host) => {
      await act(async () => root.render(
        <>
          <SkipLink language="en" targetId="main-content" />
          <main id="main-content" tabIndex={-1}>Main application content</main>
        </>
      ));
      const link = host.querySelector('a.app-skip-link');
      const target = host.querySelector("#main-content");
      assert(link?.getAttribute("href") === "#main-content", "Skip link does not target the main landmark");
      assert(target?.getAttribute("tabindex") === "-1", "Main landmark cannot receive programmatic focus");
      assert(link.textContent.includes("Skip to main content"), "Skip link label is not available to keyboard and assistive-technology users");
    });
  });

  await runCase("Mobile navigation uses one controlled drawer, closes on Escape, and restores focus", async () => {
    function SidebarHarness() {
      const [open, setOpen] = React.useState(false);
      const [selected, setSelected] = React.useState("");
      const close = () => {
        setOpen(false);
        document.querySelector('[aria-label="Open navigation"]')?.focus();
      };
      return (
        <>
          <button type="button" aria-label="Open navigation" aria-expanded={open} aria-controls="app-sidebar-nav" onClick={() => setOpen(true)}>Open navigation</button>
          <output data-testid="drawer-state">{String(open)}</output>
          <output data-testid="selected-page">{selected}</output>
          <Sidebar
            page="dashboard"
            setPage={(page) => { setSelected(page); close(); }}
            user={{ id: 1, username: "accessibility-test", role: "admin" }}
            logout={async () => {}}
            language="en"
            mobileOpen={open}
            onMobileOpenChange={setOpen}
            onClose={close}
          />
        </>
      );
    }

    await withRoot(async (root, host) => {
      await act(async () => root.render(<SidebarHarness />));
      const trigger = host.querySelector('[aria-label="Open navigation"]');
      assert(host.querySelector("#app-sidebar-nav").className.includes("invisible"), "Closed drawer remained exposed to keyboard navigation");
      await click(trigger);
      assert(trigger.getAttribute("aria-expanded") === "true", "Menu trigger did not expose its expanded state");
      assert(host.querySelector("#app-sidebar-nav nav[aria-label='Navigation links']"), "Navigation landmark is missing");
      assert(host.querySelector("#app-sidebar-nav").className.includes("translate-x-0"), "Controlled drawer did not open");
      assert(host.querySelector("#app-sidebar-nav").className.includes("visible"), "Open drawer is still hidden");
      assert(host.querySelector("#app-sidebar-nav nav button") === document.activeElement, "Opening the drawer did not move focus to its first destination");

      const drawerButtons = [...host.querySelectorAll("#app-sidebar-nav button:not(:disabled)")];
      drawerButtons[0].focus();
      await act(async () => drawerButtons[0].dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true })));
      assert(document.activeElement === drawerButtons[drawerButtons.length - 1], "Shift+Tab did not wrap focus to the last drawer control");
      drawerButtons[drawerButtons.length - 1].focus();
      await act(async () => drawerButtons[drawerButtons.length - 1].dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true })));
      assert(document.activeElement === drawerButtons[0], "Tab did not wrap focus to the first drawer control");

      await act(async () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
      assert(host.querySelector('[data-testid="drawer-state"]').textContent === "false", "Escape did not close the drawer");
      assert(document.activeElement === trigger, "Closing the drawer did not return focus to its trigger");

      await click(trigger);
      await click(host.querySelector("#app-sidebar-nav button[aria-label='Close navigation']"));
      assert(host.querySelector('[data-testid="drawer-state"]').textContent === "false", "Close control did not close the drawer");

      await click(trigger);
      const customers = [...host.querySelectorAll("#app-sidebar-nav nav button")].find((button) => button.textContent.includes("Customers"));
      await click(customers);
      assert(host.querySelector('[data-testid="selected-page"]').textContent === "customers", "Navigation selection did not reach the page handler");
      assert(host.querySelector('[data-testid="drawer-state"]').textContent === "false", "Selecting a destination did not close the drawer");
    });
  });

  await runCase("Saved searches save, apply, delete, and isolate by branch", async () => {
    localStorage.clear();
    let applied = "";
    await withRoot(async (root, host) => {
      await act(async () => root.render(<SavedSearches module="products" userId="test-user" branchId={1} query="wireless mouse" onApply={(value) => { applied = value; }} />));
      await click([...host.querySelectorAll("button")].find((item) => item.textContent.includes("Save current search")));
      await typeInto(host.querySelector('input[aria-label="Saved search name"]'), "Wireless");
      await click([...host.querySelectorAll("button")].find((item) => item.textContent.trim() === "Save"));
      await waitFor(() => host.textContent.includes("Wireless"), "Saved search chip did not appear");
      await click([...host.querySelectorAll("button")].find((item) => item.textContent.trim() === "Wireless"));
      assert(applied === "wireless mouse", "Saved search did not apply its stored query");
      await click(host.querySelector('button[aria-label="Delete saved search Wireless"]'));
      assert(!host.textContent.includes("Wireless"), "Saved search was not deleted");
      await act(async () => root.render(<SavedSearches module="products" userId="test-user" branchId={2} query="" onApply={() => {}} />));
      assert(!host.textContent.includes("Wireless"), "Saved search leaked across branch scope");
    });
  });

  await runCase("Bulk selection toolbar enables export and exposes clear/select callbacks", async () => {
    let toggled = 0;
    let exported = 0;
    let cleared = 0;
    await withRoot(async (root, host) => {
      await act(async () => root.render(<BulkSelectionToolbar selectedCount={2} visibleCount={3} allVisibleSelected={false} onToggleVisible={() => toggled++} onExport={() => exported++} onClear={() => cleared++} />));
      const exportButton = [...host.querySelectorAll("button")].find((item) => item.textContent.includes("Export selected CSV"));
      assert(exportButton && !exportButton.disabled, "Export should be enabled when rows are selected");
      await click(host.querySelector('input[aria-label="Select all rows on this page"]'));
      await click(exportButton);
      await click([...host.querySelectorAll("button")].find((item) => item.textContent.includes("Clear selection")));
      assert(toggled === 1 && exported === 1 && cleared === 1, "Toolbar actions did not invoke their callbacks exactly once");
    });
  });

  await runCase("Selected CSV export downloads only supplied rows with UTF-8 BOM and safe formula text", async () => {
    let capturedBlob = null;
    let downloadName = "";
    const originalCreate = URL.createObjectURL;
    const originalClick = HTMLAnchorElement.prototype.click;
    URL.createObjectURL = (blob) => {
      capturedBlob = blob;
      return "blob:frontend-test";
    };
    HTMLAnchorElement.prototype.click = function () {
      downloadName = this.download;
    };
    try {
      const success = exportRowsToCsv(
        "selected-records.csv",
        [{ id: 2, name: "=HYPERLINK(\"x\")", phone: "0100" }],
        [{ key: "name", label: "Name" }, { key: "phone", label: "Phone" }]
      );
      assert(success, "CSV export helper reported failure for valid selected rows");
      assert(downloadName === "selected-records.csv", "CSV export used an unexpected filename");
      const bytes = new Uint8Array(await capturedBlob.arrayBuffer());
      assert(bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf, "CSV export is missing its UTF-8 BOM");
      const content = new TextDecoder().decode(bytes.subarray(3));
      assert(content.includes("'=HYPERLINK"), "CSV export did not neutralize formula-like text");
      assert(content.includes('"0100"'), "CSV export omitted the selected record's phone value");
    } finally {
      URL.createObjectURL = originalCreate;
      HTMLAnchorElement.prototype.click = originalClick;
    }
  });

  await runCase("Reports custom date filters update visible rows and hide staff profit", async () => {
    const today = todayKey();
    const sales = [
      { id: 1, product_name: "Included Item", quantity: 2, total: 40, profit: 10, created_at: `${today}T10:00:00` },
      { id: 2, product_name: "Excluded Item", quantity: 1, total: 20, profit: 5, created_at: "2020-01-01T10:00:00" }
    ];
    await withRoot(async (root, host) => {
      await act(async () => root.render(<Reports sales={sales} purchases={[]} customers={[]} installments={[]} products={[]} user={{ role: "staff" }} />));
      const range = host.querySelector("select");
      await act(async () => {
        range.value = "custom";
        range.dispatchEvent(new Event("change", { bubbles: true }));
      });
      const start = host.querySelector('input[aria-label="Start date"]');
      const end = host.querySelector('input[aria-label="End date"]');
      await typeInto(start, today);
      await typeInto(end, today);
      await waitFor(() => host.textContent.includes("Included Item"), "Custom date filter did not show matching row");
      assert(!host.textContent.includes("Excluded Item"), "Custom date filter retained an out-of-range row");
      assert(![...host.querySelectorAll("th")].some((item) => item.textContent.trim() === "Profit"), "Staff report exposed the Profit column");
    });
  });

  await runCase("Global search supports Ctrl/Cmd+K, arrow navigation, Enter selection, and Escape", async () => {
    let selected = null;
    await withRoot(async (root, host) => {
      await act(async () => root.render(<GlobalSearch language="en" onSelect={(...args) => { selected = args; }} />));
      await act(async () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true })));
      const input = host.querySelector('input[role="combobox"]');
      assert(document.activeElement === input, "Ctrl/Cmd+K did not focus global search");
      await typeInto(input, "key");
      await waitFor(() => host.querySelectorAll('[role="option"]').length === 2, "Search results did not load from the isolated fixture API");
      await act(async () => input.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })));
      await act(async () => input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
      assert(selected && selected[0] === "customers" && selected[1] === "key" && selected[2] === 22, "Keyboard selection did not open the active result");
      await typeInto(input, "key");
      await waitFor(() => host.querySelectorAll('[role="option"]').length === 2, "Search results did not reopen for Escape verification");
      await act(async () => input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
      assert(!host.querySelector('[role="listbox"]'), "Escape did not dismiss the search results");
    });
  });

  document.documentElement.dir = "rtl";
  await runCase("Dashboard hides top-product revenue for staff and drills inventory signals into Products", async () => {
    document.documentElement.dir = "ltr";
    const originalGet = api.get;
    const payloads = {
      "/reports/stats": { data: { success: true, todayRevenue: 120, monthRevenue: 500, products: 1, stock: 8, activeInstallments: 0, lowStock: 1 } },
      "/reports/chart": { data: { success: true, data: [] } },
      "/reports/top-products": { data: { success: true, data: [{ product_name: "Top Widget", qty: 3, revenue: 987654 }] } },
      "/reports/low-stock": { data: { success: true, data: [] } },
      "/reports/inventory-health": { data: { success: true, data: {
        asOfDate: "2026-12-01",
        summary: { totalProducts: 1, totalUnits: 4, zeroStockProducts: 0, lowStockProducts: 1, overstockProducts: 0, slowMovingProducts: 0 },
        items: [{ id: 7, name: "Inventory Drilldown Widget", quantity: 4, minQuantity: 5, unitsSold30: 2, status: "low_stock" }]
      } } },
      "/reports/collections": { data: { success: true, data: {
        available: true,
        asOfDate: "2026-12-01",
        contracts: { total: 3, active: 2, settled: 1, inconsistent: 0 },
        balances: null,
        schedule: {
          available: false, dueAmount: null, overdueAmount: null,
          reason: "Installment records do not store contractual due dates or period schedules."
        },
        paymentHistoryAvailable: false,
        paymentHistoryReason: "The current data model stores aggregate paid and remaining balances on each contract, not individual payment events."
      } } }
    };
    api.get = async (url) => {
      if (!Object.prototype.hasOwnProperty.call(payloads, url)) throw new Error("Unexpected dashboard request: " + url);
      return payloads[url];
    };

    function LocationProbe() {
      const location = useLocation();
      return <div data-testid="route-probe">{location.pathname}:{location.state?.globalSearchQuery || ""}</div>;
    }

    try {
      await withRoot(async (root, host) => {
        await act(async () => root.render(
          <MemoryRouter>
            <Dashboard user={{ id: 1, role: "staff" }} branchId={1} />
            <LocationProbe />
          </MemoryRouter>
        ));
        await waitFor(() => host.textContent.includes("Top Widget"), "Dashboard top-products did not load");
        assert(!host.textContent.includes("987,654"), "Staff dashboard rendered top-product revenue");
        assert(host.textContent.includes("Inventory Drilldown Widget"), "Inventory health candidate did not render");
        assert(host.textContent.includes("Collections & installments"), "Collections summary section did not render");
        assert(host.textContent.includes("Due-date schedule unavailable"), "Missing due-date limitation was not explained");
        const openButton = [...host.querySelectorAll("button")].find((item) => item.textContent.includes("Open product"));
        await click(openButton);
        await waitFor(
          () => host.querySelector('[data-testid="route-probe"]')?.textContent === "/products:Inventory Drilldown Widget",
          "Inventory product action did not navigate to the existing Products search"
        );
      });
    } finally {
      api.get = originalGet;
      document.documentElement.dir = "rtl";
    }
  });


  await runCase("Alerts Center adds fresh stock-movement signals and withholds stale inventory alerts", async () => {
    const originalGet = api.get;
    const today = todayKey();
    try {
      api.get = async (url) => {
        if (url === "/reports/inventory-health") return { data: { success: true, data: {
          asOfDate: today,
          items: [
            { id: 41, name: "Slow Movement Fixture", status: "slow_moving", daysSinceLastSale: 44 },
            { id: 42, name: "Overstock Fixture", status: "overstock", stockCoverageDays: 91 }
          ]
        } } };
        throw new Error("Unexpected alerts request: " + url);
      };
      await withRoot(async (root, host) => {
        await act(async () => root.render(
          <MemoryRouter><AlertsPanel products={[]} installments={[]} user={{ id: 5, role: "manager" }} branchId={1} language="en" /></MemoryRouter>
        ));
        await waitFor(() => host.textContent.includes("Overstock Fixture"), "Fresh overstock alert did not render");
        assert(host.textContent.includes("Slow Movement Fixture"), "Fresh slow-moving alert did not render");
      });

      api.get = async (url) => {
        if (url === "/reports/inventory-health") return { data: { success: true, data: { asOfDate: today, items: [] } } };
        throw new Error("Unexpected alerts request: " + url);
      };
      await withRoot(async (root, host) => {
        await act(async () => root.render(
          <MemoryRouter><AlertsPanel products={[]} installments={[{ id: 88, customer_name: "Staff Collection Fixture", remaining: 50000 }]} user={{ id: 7, role: "staff" }} branchId={1} language="en" /></MemoryRouter>
        ));
        await waitFor(() => host.textContent.includes("Pending Installment"), "Pending installment alert did not render");
        assert(host.textContent.includes("Open balance"), "Non-financial role did not receive a generic installment alert label");
        assert(!host.textContent.includes("50,000"), "Installment alert leaked a financial amount to staff");
      });

      api.get = async (url) => {
        if (url === "/reports/inventory-health") return { data: { success: true, data: {
          asOfDate: "2000-01-01",
          items: [{ id: 43, name: "Stale Overstock Fixture", status: "overstock", stockCoverageDays: 99 }]
        } } };
        throw new Error("Unexpected alerts request: " + url);
      };
      await withRoot(async (root, host) => {
        await act(async () => root.render(
          <MemoryRouter><AlertsPanel products={[]} installments={[]} user={{ id: 6, role: "manager" }} branchId={1} language="en" /></MemoryRouter>
        ));
        await waitFor(() => host.textContent.includes("not current for today"), "Stale inventory source warning did not render");
        assert(!host.textContent.includes("Stale Overstock Fixture"), "Stale inventory signal was rendered as a current alert");
      });
    } finally {
      api.get = originalGet;
    }
  });


  await runCase("Legacy branch assignment requires a current read-only preflight for the selected branch and IDs", async () => {
    const originalGet = api.get;
    const originalPost = api.post;
    const originalConfirm = window.confirm;
    const branches = [
      { id: 1, code: "MAIN", name: "Main Branch", is_active: 1, is_default: 1 },
      { id: 2, code: "BR-02", name: "Second Branch", is_active: 1, is_default: 0 }
    ];
    const preflightCalls = [];
    const assignmentCalls = [];
    api.get = async (url) => {
      if (url === "/branches") return { data: { success: true, data: branches } };
      if (url === "/branches/activities") return { data: { success: true, data: [] } };
      if (url === "/branches/legacy/summary") return { data: { success: true, data: [{ table: "products", unassigned: 1 }] } };
      if (url === "/branches/legacy/preview/products") return { data: {
        success: true,
        data: [{ id: 10, name: "Legacy product fixture", quantity: 3 }],
        pagination: { limit: 100, offset: 0, returned: 1, remaining: 0, nextOffset: null, total: 1 }
      } };
      throw new Error("Unexpected branch-management GET: " + url);
    };
    api.post = async (url, payload) => {
      if (url === "/branches/legacy/preflight") {
        preflightCalls.push(payload);
        return { data: { success: true, data: {
          ready: true,
          targetBranch: { id: payload.branch_id, name: payload.branch_id === 2 ? "Second Branch" : "Main Branch" },
          totalRecords: 1,
          counts: [{ table: "products", count: 1 }],
          blockerCount: 0,
          blockers: []
        } } };
      }
      if (url === "/branches/legacy/assign") {
        assignmentCalls.push(payload);
        return { data: { success: true, totalAssigned: 1 } };
      }
      throw new Error("Unexpected branch-management POST: " + url);
    };
    window.confirm = () => true;

    try {
      await withRoot(async (root, host) => {
        await act(async () => root.render(<BranchManagement language="en" />));
        await waitFor(() => host.textContent.includes("Legacy record review"), "Branch management did not load");
        const selectRecord = host.querySelector('input[aria-label="Select record 10"]');
        assert(selectRecord, "Legacy record selection control is missing");
        const buttons = () => [...host.querySelectorAll("button")];
        const validate = () => buttons().find((button) => button.textContent.includes("Validate selection"));
        const assign = () => buttons().find((button) => button.textContent.includes("Assign selected records"));

        await click(selectRecord);
        assert(assign()?.disabled, "Assignment must remain disabled before preflight");

        await click(validate());
        await waitFor(() => host.textContent.includes("Preflight passed"), "Successful preflight summary did not render");
        assert(preflightCalls.length === 1 && preflightCalls[0].branch_id === 1, "Preflight did not validate the current target branch");
        assert(!assign()?.disabled, "Assignment did not unlock after successful current preflight");

        const targetSelect = [...host.querySelectorAll("select")].find((select) =>
          select.parentElement?.textContent.includes("Target branch")
        );
        await act(async () => {
          targetSelect.value = "2";
          targetSelect.dispatchEvent(new Event("change", { bubbles: true }));
        });
        assert(assign()?.disabled, "Changing the target branch did not invalidate the previous preflight");
        assert(assignmentCalls.length === 0, "A stale preflight allowed an assignment request");

        await click(validate());
        await waitFor(() => preflightCalls.length === 2, "Changed target branch was not revalidated");
        assert(preflightCalls[1].branch_id === 2, "Second preflight did not use the updated branch");
        assert(!assign()?.disabled, "Assignment did not unlock after validating the updated target");

        await click(assign());
        await waitFor(() => assignmentCalls.length === 1, "Validated assignment was not submitted");
        assert(assignmentCalls[0].branch_id === 2, "Assignment payload did not use the preflighted target branch");
        assert(assignmentCalls[0].records[0].ids.includes(10), "Assignment payload did not preserve the selected record ID");
      });
    } finally {
      api.get = originalGet;
      api.post = originalPost;
      window.confirm = originalConfirm;
    }
  });

  await runCase("Arabic activity management creates activities and assigns them to verified branches", async () => {
    const originalGet = api.get;
    const originalPost = api.post;
    const originalPatch = api.patch;
    const branches = [
      { id: 1, code: "MAIN", name: "Main Branch", is_active: 1, is_default: 1, activity_id: null },
      { id: 2, code: "BR-02", name: "Second Branch", is_active: 1, is_default: 0, activity_id: null }
    ];
    const activities = [];
    const patchCalls = [];
    const activityQueries = [];
    api.get = async (url, config) => {
      if (url === "/branches") return { data: { success: true, data: branches } };
      if (url === "/branches/activities") {
        activityQueries.push(config?.params || null);
        return {
          data: {
            success: true,
            range: {
              startDate: config?.params?.startDate || "2026-01-01",
              endDate: config?.params?.endDate || "2026-01-30"
            },
            data: activities.map((activity) => ({ ...activity }))
          }
        };
      }
      if (url === "/branches/legacy/summary") return { data: { success: true, data: [] } };
      if (url === "/branches/legacy/preview/products") return { data: { success: true, data: [], pagination: { limit: 100, offset: 0, returned: 0, remaining: 0, nextOffset: null, total: 0 } } };
      throw new Error("Unexpected activity-management GET: " + url);
    };
    api.post = async (url, payload) => {
      if (url !== "/branches/activities") throw new Error("Unexpected activity-management POST: " + url);
      const activity = {
        id: 8,
        ...payload,
        is_active: 1,
        branch_count: 1,
        active_branch_count: 1,
        sales_count: 2,
        sales_total: 150,
        purchase_count: 1,
        purchase_total: 50,
        product_count: 4,
        stock_units: 17,
        customer_count: 3
      };
      activities.push(activity);
      return { data: { success: true, data: activity } };
    };
    api.patch = async (url, payload) => {
      patchCalls.push({ url, payload });
      if (url === "/branches/1/activity") {
        branches[0].activity_id = payload.activity_id;
        return { data: { success: true, data: branches[0] } };
      }
      if (url === "/branches/activities/8") {
        Object.assign(activities[0], payload);
        return { data: { success: true, data: activities[0] } };
      }
      throw new Error("Unexpected activity-management PATCH: " + url);
    };

    try {
      await withRoot(async (root, host) => {
        await act(async () => root.render(<BranchManagement language="ar" />));
        await waitFor(() => host.textContent.includes("أنشطة المنشأة"), "Activity registry did not render in Arabic");

        const labelledInput = (label) => [...host.querySelectorAll("label")]
          .find((item) => item.textContent.includes(label))?.querySelector("input");
        await typeInto(labelledInput("كود النشاط"), "retail");
        await typeInto(labelledInput("اسم النشاط"), "تجارة التجزئة");
        await click([...host.querySelectorAll("button")].find((button) => button.textContent.includes("إضافة نشاط")));
        await waitFor(() => host.textContent.includes("RETAIL") && host.textContent.includes("تجارة التجزئة"), "Created activity did not render");
        assert(host.textContent.includes("إجمالي المبيعات") && host.textContent.includes("150"), "Activity-level operational totals did not render");
        assert(host.textContent.includes("ولا تمثل قوائم محاسبية"), "Activity summary did not explain that totals are operational");

        const dateInput = (label) => [...host.querySelectorAll("label")]
          .find((item) => item.textContent.includes(label))?.querySelector('input[type="date"]');
        await typeInto(dateInput("من تاريخ"), "2026-01-05");
        await typeInto(dateInput("إلى تاريخ"), "2026-01-12");
        await click([...host.querySelectorAll("button")].find((button) => button.textContent.includes("تطبيق الفترة")));
        await waitFor(() => activityQueries.some((params) => params?.startDate === "2026-01-05"), "Selected activity period was not sent to the API");
        assert(activityQueries.at(-1).endDate === "2026-01-12", "Activity period end date was not sent");
        assert(host.textContent.includes("2026-01-05 — 2026-01-12"), "Applied activity period was not displayed");
        await click([...host.querySelectorAll("button")].find((button) => button.textContent.includes("آخر 30 يومًا")));
        await waitFor(() => activityQueries.length >= 3 && activityQueries.at(-1) === null, "Reset did not restore the default activity period");

        const branchActivity = host.querySelector('select[aria-label="نشاط الفرع: Main Branch"]');
        assert(branchActivity, "Branch activity selector is missing an accessible name");
        await waitFor(() => [...branchActivity.options].some((option) => option.value === "8"), "Active activity option did not appear in the branch selector (fixture=" + JSON.stringify(activities) + ", select=" + branchActivity.outerHTML + ")");
        await act(async () => {
          branchActivity.value = "8";
          branchActivity.dispatchEvent(new Event("change", { bubbles: true }));
        });
        const saveClassification = [...host.querySelectorAll("button")].find((button) => button.textContent.includes("حفظ التصنيف"));
        assert(saveClassification && !saveClassification.disabled, "Selecting an activity did not enable its branch save action (value=" + branchActivity.value + ", options=" + [...branchActivity.options].map((option) => option.value).join(",") + ")");
        await click(saveClassification);
        await waitFor(() => patchCalls.some((call) => call.url === "/branches/1/activity"), "Branch activity mapping was not submitted");

        const activityScope = host.querySelector('select[aria-label="نطاق الفرع"]');
        assert(activityScope, "Activity report is missing its branch scope selector");
        await waitFor(() => [...activityScope.options].some((option) => option.value === "1"), "Mapped branch was not offered as an activity report scope");
        await act(async () => {
          activityScope.value = "1";
          activityScope.dispatchEvent(new Event("change", { bubbles: true }));
        });
        await waitFor(() => activityQueries.some((params) => params?.branchId === 1), "Selected activity branch scope was not sent to the API");

        const editButtons = [...host.querySelectorAll("button")].filter((button) => button.textContent.includes("تعديل"));
        await click(editButtons.at(-1));
        await typeInto(host.querySelector('input[aria-label="اسم النشاط"]'), "تجارة متنوعة");
        await click([...host.querySelectorAll("button")].find((button) => button.textContent.trim() === "حفظ"));
        await waitFor(() => patchCalls.some((call) => call.url === "/branches/activities/8"), "Activity edit was not submitted");

        assert(patchCalls[0].payload.activity_id === 8, "Branch mapping sent the wrong activity ID");
        assert(patchCalls[1].payload.name === "تجارة متنوعة", "Arabic activity edit was not preserved");
      });
    } finally {
      api.get = originalGet;
      api.post = originalPost;
      api.patch = originalPatch;
    }
  });


  await runCase("Branch changes hide prior-branch data before the next request finishes", async () => {
    const originalGet = api.get;
    let requestCount = 0;
    const branchTwoResolvers = [];
    api.get = async (url) => {
      requestCount += 1;
      if (requestCount <= 7) {
        return {
          data: {
            data: url.startsWith("/products")
              ? [{ id: 101, name: "Branch One Product" }]
              : []
          }
        };
      }
      return new Promise((resolve) => {
        branchTwoResolvers.push(() => resolve({
          data: {
            data: url.startsWith("/products")
              ? [{ id: 202, name: "Branch Two Product" }]
              : []
          }
        }));
      });
    };

    function Probe({ branchId }) {
      const { stats, loading } = useAppData(
        { id: 1, role: "admin" },
        noopToast,
        branchId,
        true
      );
      return (
        <div>
          <output data-testid="branch-loading">{String(loading)}</output>
          <output data-testid="branch-products">{stats.products.map((item) => item.name).join(",")}</output>
        </div>
      );
    }

    try {
      await withRoot(async (root, host) => {
        await act(async () => root.render(<Probe branchId={1} />));
        await waitFor(
          () => host.querySelector('[data-testid="branch-products"]')?.textContent.includes("Branch One Product"),
          "First branch data did not load"
        );

        await act(async () => root.render(<Probe branchId={2} />));
        assert(host.querySelector('[data-testid="branch-products"]')?.textContent === "", "Previous branch data remained visible while the next branch loaded");
        assert(host.querySelector('[data-testid="branch-loading"]')?.textContent === "true", "Branch transition did not expose a loading state");
        assert(branchTwoResolvers.length === 7, "Expected all seven branch-scoped data sources to start");

        await act(async () => branchTwoResolvers.forEach((resolve) => resolve()));
        await waitFor(
          () => host.querySelector('[data-testid="branch-products"]')?.textContent.includes("Branch Two Product"),
          "Second branch data did not replace the empty transition state"
        );
      });
    } finally {
      api.get = originalGet;
    }
  });

  await runCase("User service sends partial updates safely and uses the dedicated password endpoint", async () => {
    const originalPut = api.put;
    const originalPost = api.post;
    const calls = [];
    api.put = async (url, payload) => {
      calls.push({ method: "put", url, payload });
      return { data: { success: true } };
    };
    api.post = async (url, payload) => {
      calls.push({ method: "post", url, payload });
      return { data: { success: true } };
    };
    try {
      await updateUser(17, { username: "updated_user", role: "owner" });
      await resetUserPassword(17, "  NewPassword123  ");
      await addUser({ username: "new_owner", password: "ValidPassword123", role: "superadmin" });
      await toggleServiceUserStatus(17, true);

      assert(calls[0].url === "/users/17", "User update used an unexpected endpoint");
      assert(!Object.prototype.hasOwnProperty.call(calls[0].payload, "is_active"), "Partial update incorrectly forced the account inactive");
      assert(calls[0].payload.role === "owner", "Owner role was rejected by the client service");
      assert(calls[1].url === "/users/17/password", "Password reset did not use the dedicated endpoint");
      assert(calls[1].payload.password === "  NewPassword123  ", "Password whitespace was modified");
      assert(calls[2].payload.role === "superadmin", "Superadmin role was rejected by the client service");
      assert(calls[3].url === "/users/17" && calls[3].payload.is_active === 1, "Reactivation did not send an active status update");
    } finally {
      api.put = originalPut;
      api.post = originalPost;
    }
  });

  await runCase("Users page counts enabled accounts, keeps failed edits open, and completes password reset", async () => {
    const originalGet = api.get;
    const originalDirection = document.documentElement.dir;
    document.documentElement.dir = "ltr";
    const updateCalls = [];
    const resetCalls = [];
    const statusCalls = [];
    api.get = async (url) => {
      if (url === "/system/activity") {
        return { data: { data: [], filters: { actions: [] }, pagination: { total: 0 } } };
      }
      throw new Error("Unexpected Users API request: " + url);
    };

    const users = [
      { id: 2, username: "enabled_no_seen", role: "staff", is_active: 1, last_seen: null },
      { id: 3, username: "disabled_seen_one", role: "staff", is_active: 0, last_seen: "2026-12-01 10:00:00" },
      { id: 4, username: "disabled_seen_two", role: "staff", is_active: 0, last_seen: "2026-12-01 11:00:00" }
    ];

    try {
      await withRoot(async (root, host) => {
        await act(async () => root.render(
          <Users
            users={users}
            user={{ id: 99, username: "admin-fixture", role: "admin", branch_id: 1 }}
            updateUser={async (id, payload) => {
              updateCalls.push({ id, payload });
              return { success: false, error: new Error("Rejected fixture") };
            }}
            deleteUser={async () => ({ success: true })}
            resetPassword={async (id, password) => {
              resetCalls.push({ id, password });
              return { success: true };
            }}
            toggleUserStatus={async (id, active) => {
              statusCalls.push({ id, active });
              return { success: true };
            }}
          />
        ));

        const activeCard = [...host.querySelectorAll(".app-stat-card")].find((card) =>
          card.querySelector(".app-stat-card__label")?.textContent.trim() === "Active"
        );
        assert(activeCard?.querySelector(".app-stat-card__value")?.textContent.trim() === "1", "Active statistic counted last-seen users instead of enabled accounts");

        const editButton = host.querySelector('button[aria-label="Edit user disabled_seen_one"]');
        assert(editButton, "Edit user action is missing an accessible name");
        await click(editButton);
        await typeInto(host.querySelector('input[aria-label="Username"]'), "renamed_disabled_user");
        await click([...host.querySelectorAll("button")].find((button) => button.textContent.includes("Save User")));

        assert(updateCalls.length === 1, "Edit action was not submitted");
        assert(updateCalls[0].payload.username === "renamed_disabled_user", "Edit payload omitted the new username");
        assert(host.querySelector('[role="dialog"]'), "Failed save closed the edit dialog and hid the failure");
        await click(host.querySelector('button[aria-label="Close user dialog"]'));

        await click(host.querySelector('button[aria-label="Reset password for enabled_no_seen"]'));
        const passwordInput = host.querySelector('input[aria-label="New password"]');
        assert(passwordInput, "Password reset input is missing");
        await typeInto(passwordInput, "NewPassword123");
        await click([...host.querySelectorAll("button")].find((button) => button.textContent.includes("Save password")));

        assert(resetCalls.length === 1, "Password reset action did not run");
        assert(resetCalls[0].id === 2 && resetCalls[0].password === "NewPassword123", "Password reset used the wrong user or password");
        assert(![...host.querySelectorAll('[role="dialog"]')].some((dialog) => dialog.textContent.includes("Reset password")), "Successful password reset left its dialog open");

        await click(host.querySelector('button[aria-label="Reactivate user disabled_seen_two"]'));
        assert(statusCalls.length === 1, "Reactivation action did not run");
        assert(statusCalls[0].id === 4 && statusCalls[0].active === true, "Reactivation targeted the wrong user or active state");
      });
    } finally {
      api.get = originalGet;
      document.documentElement.dir = originalDirection;
    }
  });

  await runCase("Saved-search controls retain Arabic RTL labels", async () => {
    localStorage.clear();
    await withRoot(async (root, host) => {
      await act(async () => root.render(<SavedSearches module="customers" userId="rtl-user" branchId={1} query="عميل" onApply={() => {}} />));
      assert(host.textContent.includes("حفظ البحث الحالي"), "Arabic saved-search action label is missing in RTL mode");
    });
  });

  await runCase("Physical stocktake captures a count and reviews variance without posting stock", async () => {
    const originalGet = api.get;
    const originalPost = api.post;
    const originalDirection = document.documentElement.dir;
    document.documentElement.dir = "ltr";
    const product = { id: 41, name: "Counted Widget", barcode: "CW-41", quantity: 10 };
    const session = { id: 73, status: "counting", created_at: "2026-12-21 10:00:00", line_count: 0 };
    const savedCounts = [];
    const posts = [];
    const getCalls = [];

    api.get = async (url) => {
      getCalls.push(url);
      if (url === "/stocktakes") return { data: { success: true, data: [session] } };
      if (url === "/stocktakes/73") return { data: { success: true, data: {
        stocktake: session,
        lines: savedCounts.length ? [{
          product_id: product.id,
          product_name: product.name,
          counted_quantity: savedCounts[savedCounts.length - 1].countedQuantity,
          book_quantity_now: 10,
          variance: -1,
          counted_at: "2026-12-21 10:03:00",
          count_attempts: savedCounts.length
        }] : []
      } } };
      if (url === "/products") return { data: { success: true, data: [product] } };
      throw new Error("Unexpected stocktake request: " + url);
    };
    api.post = async (url, payload) => {
      posts.push({ url, payload });
      if (url === "/stocktakes/73/counts") {
        savedCounts.push(payload);
        return { data: { success: true, data: { id: 2 } } };
      }
      throw new Error("Unexpected stocktake write: " + url);
    };

    try {
      await withRoot(async (root, host) => {
        await act(async () => root.render(<Stocktakes branchId={1} />));
        await click([...host.querySelectorAll("button")].find((button) => button.textContent.includes("Physical stocktake")));
        await waitFor(() => [...host.querySelectorAll("button")].some((button) => button.textContent.includes("Session #73")), "Stocktake list did not load");
        await click([...host.querySelectorAll("button")].find((button) => button.textContent.includes("Session #73")));
        await waitFor(() => host.querySelector("#stocktake-product-search"), "Stocktake product search did not open; requests: " + getCalls.join(", "));
        await typeInto(host.querySelector("#stocktake-product-search"), "Counted Widget");
        await waitFor(() => host.querySelector('input[aria-label="Counted quantity: Counted Widget"]'), "Matching product was not found");
        await typeInto(host.querySelector('input[aria-label="Counted quantity: Counted Widget"]'), "9");
        await click([...host.querySelectorAll("button")].find((button) => button.textContent.includes("Save count")));
        await waitFor(() => host.textContent.includes("-1"), "Variance review did not show the saved count");

        assert(posts.some((call) => call.url === "/stocktakes/73/counts" && call.payload.countedQuantity === 9), "Count was not sent to the stocktake API");
        assert(host.textContent.includes("does not post adjustments"), "The no-posting boundary was not explained");
        await click(host.querySelector('button[aria-label="Close stocktakes"]'));
        assert(!host.querySelector('[role="dialog"]'), "Close action did not dismiss the stocktake dialog");
      });
    } finally {
      api.get = originalGet;
      api.post = originalPost;
      document.documentElement.dir = originalDirection;
    }
  });

  await runCase("Physical stocktake communicates its review-only behavior in Arabic RTL", async () => {
    const originalGet = api.get;
    const originalDirection = document.documentElement.dir;
    document.documentElement.dir = "rtl";
    api.get = async (url) => {
      if (url === "/stocktakes") return { data: { success: true, data: [] } };
      throw new Error("Unexpected stocktake request: " + url);
    };
    try {
      await withRoot(async (root, host) => {
        await act(async () => root.render(<Stocktakes branchId={1} />));
        const open = [...host.querySelectorAll("button")].find((button) => button.textContent.includes("الجرد الفعلي"));
        assert(open, "Arabic stocktake action is missing");
        await click(open);
        await waitFor(() => host.querySelector('[role="dialog"]'), "Stocktake dialog did not open");
        assert(host.textContent.includes("لا يغيّر رصيد المخزون"), "Arabic no-posting notice is missing");
        assert(host.querySelector('button[aria-label="إغلاق الجرد"]'), "Arabic dialog close name is missing");
      });
    } finally {
      api.get = originalGet;
      document.documentElement.dir = originalDirection;
    }
  });

  await runCase("Physical stocktake captures keyboard-wedge barcode scans in increment mode", async () => {
    const originalGet = api.get;
    const originalPost = api.post;
    const originalDirection = document.documentElement.dir;
    document.documentElement.dir = "ltr";
    const session = { id: 88, status: "counting", created_at: "2026-12-21 11:00:00", line_count: 0 };
    let scanCount = 0;
    const posts = [];

    api.get = async (url) => {
      if (url === "/stocktakes") return { data: { success: true, data: [session] } };
      if (url === "/stocktakes/88") return { data: { success: true, data: {
        stocktake: session,
        lines: scanCount > 0 ? [{
          product_id: 55,
          product_name: "Scanned Widget",
          counted_quantity: scanCount,
          book_quantity_now: 5,
          variance: scanCount - 5,
          counted_at: "2026-12-21 11:02:00",
          count_attempts: scanCount
        }] : []
      } } };
      throw new Error("Unexpected stocktake scan request: " + url);
    };
    api.post = async (url, payload) => {
      posts.push({ url, payload });
      if (url === "/stocktakes/88/scan") {
        scanCount += Number(payload.quantity || 1);
        return { data: { success: true, data: {
          id: scanCount,
          stocktakeId: 88,
          productId: 55,
          productName: "Scanned Widget",
          barcode: payload.barcode,
          mode: payload.mode,
          countedQuantity: scanCount,
          countAttempts: scanCount
        } } };
      }
      throw new Error("Unexpected stocktake scan write: " + url);
    };

    try {
      await withRoot(async (root, host) => {
        await act(async () => root.render(<Stocktakes branchId={1} />));
        await click([...host.querySelectorAll("button")].find((button) => button.textContent.includes("Physical stocktake")));
        await waitFor(() => [...host.querySelectorAll("button")].some((button) => button.textContent.includes("Session #88")), "Stocktake list did not load");
        await click([...host.querySelectorAll("button")].find((button) => button.textContent.includes("Session #88")));
        await waitFor(() => host.querySelector("#stocktake-barcode-input"), "Barcode scanner input did not render");
        await typeInto(host.querySelector("#stocktake-barcode-input"), "SW-55");
        await click(host.querySelector('button[data-stocktake-scan-submit="true"]'));
        await waitFor(() => host.textContent.includes("Scanned Widget"), "Scanned product did not appear in variance review");
        assert(posts.some((call) => call.url === "/stocktakes/88/scan" && call.payload.barcode === "SW-55" && call.payload.mode === "increment"), "Barcode scan payload was not sent");
        assert(host.querySelector("#stocktake-barcode-input").value === "", "Barcode input should clear after a successful scan");
        assert(host.querySelector('[role="status"]').textContent.includes("Scanned Widget"), "Status announcement did not report the scanned product");
      });
    } finally {
      api.get = originalGet;
      api.post = originalPost;
      document.documentElement.dir = originalDirection;
    }
  });
  document.documentElement.dir = "ltr";

  window.testBridge.report(results);
}

run().catch((error) => {
  window.testBridge.report([{ name: "Frontend test harness", status: "failed", error: error?.stack || String(error) }]);
});
