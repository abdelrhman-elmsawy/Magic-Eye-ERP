import {
  useCallback,
  useEffect,
  useMemo,
  useState
} from "react";

import {
  Building2,
  Plus,
  RefreshCw,
  Pencil,
  Save,
  X,
  Power,
  ShieldCheck,
  Database,
  ChevronLeft,
  ChevronRight,
  CheckSquare,
  Square,
  AlertTriangle,
  ClipboardCheck
} from "lucide-react";

import api from "../api";
import PageHeader from "./ui/PageHeader";

const LEGACY_TYPES = [
  { key: "products", label: "Products", ar: "المنتجات" },
  { key: "customers", label: "Customers", ar: "العملاء" },
  { key: "suppliers", label: "Suppliers", ar: "الموردون" },
  { key: "sales", label: "Sales", ar: "المبيعات" },
  { key: "purchases", label: "Purchases", ar: "المشتريات" },
  { key: "installments", label: "Installments", ar: "الأقساط" },
  { key: "logs", label: "Activity logs", ar: "سجلات النشاط" }
];

const PAGE_SIZE = 100;
const MAX_ASSIGNMENT = 500;

function errorMessage(error, fallback) {
  return error?.response?.data?.message || error?.message || fallback;
}

function formatNumber(value) {
  return new Intl.NumberFormat().format(Number(value) || 0);
}

export default function BranchManagement({ language = "en" }) {
  const isArabic = language === "ar";
  const t = isArabic ? {
    title: "إدارة الفروع",
    description: "إنشاء الفروع ومراجعة البيانات القديمة قبل توزيعها.",
    registry: "الفروع المسجلة",
    activities: "أنشطة المنشأة",
    activityHint: "أنشئ أنواع الأنشطة ثم اربط كل فرع بنشاطه بعد التحقق من بياناته.",
    activitySummaryHint: "المبيعات والمشتريات للفترة المحددة؛ المخزون والعملاء والفروع لقطتهم الحالية. هذه بيانات تشغيلية ولا تمثل قوائم محاسبية.",
    activityBranchScope: "نطاق الفرع",
    allActivityBranches: "كل الفروع المصنفة",
    activityStartDate: "من تاريخ",
    activityEndDate: "إلى تاريخ",
    applyActivityRange: "تطبيق الفترة",
    resetActivityRange: "آخر 30 يومًا",
    activityRangeRequired: "اختر تاريخ البداية والنهاية معًا.",
    activityRangeInvalid: "تاريخ البداية يجب ألا يتجاوز تاريخ النهاية.",
    activityRangeTooLong: "اختر فترة لا تتجاوز 366 يومًا.",
    activityRangeLabel: "فترة المبيعات والمشتريات",
    activityCode: "كود النشاط",
    activityName: "اسم النشاط",
    createActivity: "إضافة نشاط",
    branchActivity: "نشاط الفرع",
    unassignedActivity: "بدون تصنيف",
    saveAssignment: "حفظ التصنيف",
    branchCount: "الفروع المرتبطة",
    activeBranchCount: "فروع نشطة",
    salesCount: "عمليات البيع",
    salesTotal: "إجمالي المبيعات",
    purchaseCount: "عمليات الشراء",
    purchaseTotal: "إجمالي المشتريات",
    productCount: "الأصناف",
    stockUnits: "وحدات المخزون",
    customerCount: "العملاء",
    activateActivity: "تفعيل النشاط",
    deactivateActivity: "تعطيل النشاط",
    newBranch: "إضافة فرع",
    code: "كود الفرع",
    name: "اسم الفرع",
    create: "إنشاء الفرع",
    active: "نشط",
    inactive: "غير نشط",
    default: "الفرع الافتراضي",
    edit: "تعديل",
    save: "حفظ",
    cancel: "إلغاء",
    enable: "تفعيل",
    disable: "تعطيل",
    legacy: "مراجعة السجلات القديمة",
    legacyHint: "السجلات القديمة لا تُنسب لأي فرع تلقائيًا. راجع السجلات وحددها يدويًا ثم اختر الفرع المستهدف.",
    type: "نوع السجلات",
    target: "الفرع المستهدف",
    preview: "السجلات غير المعينة",
    selected: "سجل محدد",
    selectPage: "تحديد الصفحة",
    clearPage: "إلغاء تحديد الصفحة",
    assign: "إسناد السجلات المحددة",
    validateSelection: "فحص الاختيار",
    validating: "جارٍ فحص الاختيار...",
    validationReady: "الفحص مكتمل: يمكن محاولة إسناد السجلات المحددة.",
    validationBlocked: "تعذر اعتماد الاختيار. راجع أسباب التعارض التالية.",
    validationRequired: "افحص الاختيار الحالي قبل الإسناد.",
    blockers: "المشكلات المكتشفة",
    selectedSummary: "ملخص الاختيار",
    backupNote: "سيتم إنشاء نسخة احتياطية قبل تنفيذ الإسناد، وسيعيد الخادم التحقق من العلاقات أثناء العملية.",
    previous: "السابق",
    next: "التالي",
    noRows: "لا توجد سجلات غير معينة في هذا النوع.",
    loading: "جارٍ التحميل...",
    refresh: "تحديث",
    activeBranches: "الفروع النشطة",
    unassigned: "سجلات غير معينة",
    branchCodeRequired: "أدخل كودًا واسمًا صالحين للفرع.",
    chooseTarget: "اختر فرعًا نشطًا أولًا.",
    selectRows: "حدد سجلًا واحدًا على الأقل.",
    selectConfirm: "هل تريد إسناد السجلات المحددة إلى الفرع المختار؟ سيتم إنشاء نسخة احتياطية قبل التنفيذ.",
    successCreate: "تم إنشاء الفرع.",
    successUpdate: "تم تحديث الفرع.",
    successAssign: "تم إسناد السجلات بنجاح.",
    successActivityCreate: "تم إنشاء النشاط.",
    successActivityUpdate: "تم تحديث النشاط.",
    successActivityAssignment: "تم تحديث نشاط الفرع.",
    activityCodeRequired: "أدخل كودًا واسمًا صالحين للنشاط.",
    failedLoad: "تعذر تحميل بيانات الفروع."
  } : {
    title: "Branch management",
    description: "Create branches and review legacy records before assigning ownership.",
    registry: "Branch registry",
    activities: "Business activities",
    activityHint: "Create activity types, then map each verified branch to its activity.",
    activitySummaryHint: "Sales and purchases use the selected period; stock, customers, and branches are current snapshots. These are operational data, not accounting statements.",
    activityBranchScope: "Branch scope",
    allActivityBranches: "All classified branches",
    activityStartDate: "From date",
    activityEndDate: "To date",
    applyActivityRange: "Apply period",
    resetActivityRange: "Last 30 days",
    activityRangeRequired: "Choose both a start date and an end date.",
    activityRangeInvalid: "The start date must not be after the end date.",
    activityRangeTooLong: "Choose a period no longer than 366 days.",
    activityRangeLabel: "Sales and purchase period",
    activityCode: "Activity code",
    activityName: "Activity name",
    createActivity: "Add activity",
    branchActivity: "Branch activity",
    unassignedActivity: "Unclassified",
    saveAssignment: "Save classification",
    branchCount: "Linked branches",
    activeBranchCount: "Active branches",
    salesCount: "Sales transactions",
    salesTotal: "Sales total",
    purchaseCount: "Purchase transactions",
    purchaseTotal: "Purchase total",
    productCount: "Products",
    stockUnits: "Stock units",
    customerCount: "Customers",
    activateActivity: "Activate activity",
    deactivateActivity: "Deactivate activity",
    newBranch: "Add branch",
    code: "Branch code",
    name: "Branch name",
    create: "Create branch",
    active: "Active",
    inactive: "Inactive",
    default: "Default branch",
    edit: "Edit",
    save: "Save",
    cancel: "Cancel",
    enable: "Activate",
    disable: "Deactivate",
    legacy: "Legacy record review",
    legacyHint: "Historical records are not assigned automatically. Review the rows, select them explicitly, and choose a target branch.",
    type: "Record type",
    target: "Target branch",
    preview: "Unassigned records",
    selected: "selected",
    selectPage: "Select page",
    clearPage: "Clear page",
    assign: "Assign selected records",
    validateSelection: "Validate selection",
    validating: "Validating selection...",
    validationReady: "Preflight passed. The selected records may be assigned.",
    validationBlocked: "The selection is blocked. Review the conflicts below.",
    validationRequired: "Validate the current selection before assigning it.",
    blockers: "Detected issues",
    selectedSummary: "Selection summary",
    backupNote: "A database backup is created before assignment. The server rechecks all relationships inside the write transaction.",
    previous: "Previous",
    next: "Next",
    noRows: "No unassigned records for this type.",
    loading: "Loading...",
    refresh: "Refresh",
    activeBranches: "Active branches",
    unassigned: "Unassigned records",
    branchCodeRequired: "Enter a valid branch code and name.",
    chooseTarget: "Choose an active target branch first.",
    selectRows: "Select at least one record.",
    selectConfirm: "Assign the selected records to the target branch? A backup will be created before the operation.",
    successCreate: "Branch created.",
    successUpdate: "Branch updated.",
    successAssign: "Legacy records were assigned successfully.",
    successActivityCreate: "Activity created.",
    successActivityUpdate: "Activity updated.",
    successActivityAssignment: "Branch activity updated.",
    activityCodeRequired: "Enter a valid activity code and name.",
    failedLoad: "Unable to load branch data."
  };

  const [branches, setBranches] = useState([]);
  const [activities, setActivities] = useState([]);
  const [activityRange, setActivityRange] = useState(null);
  const [activityRangeDraft, setActivityRangeDraft] = useState({ startDate: "", endDate: "" });
  const [activityRangeResult, setActivityRangeResult] = useState(null);
  const [activityBranchId, setActivityBranchId] = useState("");
  const [branchActivityDraft, setBranchActivityDraft] = useState({});
  const [summary, setSummary] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [createForm, setCreateForm] = useState({ code: "", name: "" });
  const [activityForm, setActivityForm] = useState({ code: "", name: "" });
  const [editingActivityId, setEditingActivityId] = useState(null);
  const [editActivityForm, setEditActivityForm] = useState({ code: "", name: "" });
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({ code: "", name: "" });

  const [selectedType, setSelectedType] = useState("products");
  const [previewRows, setPreviewRows] = useState([]);
  const [offset, setOffset] = useState(0);
  const [pagination, setPagination] = useState({
    limit: PAGE_SIZE,
    offset: 0,
    returned: 0,
    remaining: 0,
    nextOffset: null,
    total: 0
  });
  const [selectionByTable, setSelectionByTable] = useState({});
  const [targetBranchId, setTargetBranchId] = useState("");
  const [preflight, setPreflight] = useState(null);
  const [preflightKey, setPreflightKey] = useState("");
  const [preflightLoading, setPreflightLoading] = useState(false);

  const activeBranches = useMemo(
    () => branches.filter((branch) => Number(branch.is_active) === 1),
    [branches]
  );
  const activeActivities = useMemo(
    () => activities.filter((activity) => Number(activity.is_active) === 1),
    [activities]
  );

  const totalSelected = useMemo(
    () => Object.values(selectionByTable).reduce(
      (total, ids) => total + (Array.isArray(ids) ? ids.length : 0),
      0
    ),
    [selectionByTable]
  );

  const currentSelected = useMemo(
    () => new Set(selectionByTable[selectedType] || []),
    [selectionByTable, selectedType]
  );

  const selectedRecords = useMemo(
    () => Object.entries(selectionByTable)
      .filter(([, ids]) => Array.isArray(ids) && ids.length > 0)
      .map(([table, ids]) => ({ table, ids: [...ids].sort((a, b) => a - b) }))
      .sort((a, b) => LEGACY_TYPES.findIndex((item) => item.key === a.table) -
        LEGACY_TYPES.findIndex((item) => item.key === b.table)),
    [selectionByTable]
  );

  const selectionKey = JSON.stringify({
    branchId: Number(targetBranchId) || null,
    records: selectedRecords
  });
  const preflightMatchesSelection = Boolean(
    preflight && preflightKey === selectionKey
  );
  const preflightReady = Boolean(
    preflightMatchesSelection && preflight.ready
  );

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const activityParams = {
        ...(activityRange || {}),
        ...(activityBranchId ? { branchId: Number(activityBranchId) } : {})
      };
      const [branchResponse, summaryResponse, activityResponse] = await Promise.all([
        api.get("/branches"),
        api.get("/branches/legacy/summary"),
        api.get("/branches/activities", Object.keys(activityParams).length ? { params: activityParams } : undefined)
      ]);

      const branchRows = Array.isArray(branchResponse?.data?.data)
        ? branchResponse.data.data
        : [];
      const safeRows = branchRows.filter((item) =>
        Number.isSafeInteger(Number(item.id)) && Number(item.id) > 0
      );

      setBranches(safeRows);
      setActivityBranchId((previous) =>
        previous && safeRows.some((item) =>
          Number(item.id) === Number(previous) && item.activity_id !== null && item.activity_id !== undefined
        ) ? previous : ""
      );
      setBranchActivityDraft(Object.fromEntries(safeRows.map((item) => [
        Number(item.id), item.activity_id === null || item.activity_id === undefined
          ? ""
          : String(item.activity_id)
      ])));
      setActivities(Array.isArray(activityResponse?.data?.data) ? activityResponse.data.data : []);
      setActivityRangeResult(activityResponse?.data?.range || null);
      setSummary(Array.isArray(summaryResponse?.data?.data) ? summaryResponse.data.data : []);

      setTargetBranchId((previous) => {
        const previousId = Number(previous);
        if (safeRows.some((item) => Number(item.id) === previousId && Number(item.is_active) === 1)) {
          return String(previousId);
        }

        const defaultBranch = safeRows.find((item) =>
          Number(item.is_active) === 1 && Number(item.is_default) === 1
        );
        const firstActive = safeRows.find((item) => Number(item.is_active) === 1);
        return String((defaultBranch || firstActive)?.id || "");
      });
    } catch (loadError) {
      setError(errorMessage(loadError, t.failedLoad));
    } finally {
      setLoading(false);
    }
  }, [activityBranchId, activityRange, t.failedLoad]);

  const loadPreview = useCallback(async () => {
    setPreviewLoading(true);
    setPreviewRows([]);

    try {
      const response = await api.get(
        "/branches/legacy/preview/" + encodeURIComponent(selectedType),
        { params: { limit: PAGE_SIZE, offset } }
      );
      setPreviewRows(Array.isArray(response?.data?.data) ? response.data.data : []);
      setPagination(response?.data?.pagination || {
        limit: PAGE_SIZE,
        offset: 0,
        returned: 0,
        remaining: 0,
        nextOffset: null,
        total: 0
      });
    } catch (previewError) {
      setError(errorMessage(previewError, t.failedLoad));
    } finally {
      setPreviewLoading(false);
    }
  }, [selectedType, offset, t.failedLoad]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    loadPreview();
  }, [loadPreview]);

  function toggleRow(id) {
    const isAdding = !currentSelected.has(id);
    if (isAdding && totalSelected >= MAX_ASSIGNMENT) {
      setError("A maximum of 500 records may be assigned in one operation.");
      return;
    }

    setSelectionByTable((previous) => {
      const ids = new Set(previous[selectedType] || []);
      if (ids.has(id)) ids.delete(id);
      else ids.add(id);
      return { ...previous, [selectedType]: [...ids] };
    });
    setPreflight(null);
    setPreflightKey("");
    setError("");
  }

  function togglePage() {
    const pageIds = previewRows
      .map((row) => Number(row.id))
      .filter((id) => Number.isSafeInteger(id) && id > 0);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => currentSelected.has(id));
    const additions = allSelected ? 0 : pageIds.filter((id) => !currentSelected.has(id)).length;

    if (totalSelected + additions > MAX_ASSIGNMENT) {
      setError("A maximum of 500 records may be assigned in one operation.");
      return;
    }

    setSelectionByTable((previous) => {
      const ids = new Set(previous[selectedType] || []);
      if (allSelected) pageIds.forEach((id) => ids.delete(id));
      else pageIds.forEach((id) => ids.add(id));
      return { ...previous, [selectedType]: [...ids] };
    });
    setPreflight(null);
    setPreflightKey("");
    setError("");
  }

  async function createBranch(event) {
    event.preventDefault();
    const code = createForm.code.trim().toUpperCase();
    const name = createForm.name.trim();

    if (!/^[A-Z0-9][A-Z0-9_-]{1,19}$/.test(code) || !name || name.length > 80) {
      setError(t.branchCodeRequired);
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");

    try {
      await api.post("/branches", { code, name });
      setCreateForm({ code: "", name: "" });
      setNotice(t.successCreate);
      await loadWorkspace();
    } catch (createError) {
      setError(errorMessage(createError, t.failedLoad));
    } finally {
      setSaving(false);
    }
  }

  function beginEdit(branch) {
    setEditingId(Number(branch.id));
    setEditForm({ code: branch.code || "", name: branch.name || "" });
    setError("");
    setNotice("");
  }

  async function saveBranch(branchId) {
    const code = editForm.code.trim().toUpperCase();
    const name = editForm.name.trim();

    if (!/^[A-Z0-9][A-Z0-9_-]{1,19}$/.test(code) || !name || name.length > 80) {
      setError(t.branchCodeRequired);
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");

    try {
      await api.patch("/branches/" + branchId, { code, name });
      setEditingId(null);
      setNotice(t.successUpdate);
      await loadWorkspace();
    } catch (saveError) {
      setError(errorMessage(saveError, t.failedLoad));
    } finally {
      setSaving(false);
    }
  }

  async function toggleBranch(branch) {
    const nextActive = Number(branch.is_active) !== 1;
    const prompt = isArabic
      ? (nextActive ? "تفعيل هذا الفرع؟" : "تعطيل هذا الفرع؟")
      : (nextActive ? "Activate this branch?" : "Deactivate this branch?");

    if (!window.confirm(prompt)) return;

    setSaving(true);
    setError("");
    setNotice("");

    try {
      await api.patch("/branches/" + branch.id, { is_active: nextActive });
      setNotice(t.successUpdate);
      await loadWorkspace();
    } catch (toggleError) {
      const usage = toggleError?.response?.data?.usage;
      const message = errorMessage(toggleError, t.failedLoad);
      setError(usage
        ? message + " (" + usage.activeUsers + " active users, " + usage.operationalRecords + " operational records)"
        : message);
    } finally {
      setSaving(false);
    }
  }

  async function validateLegacyRecords() {
    const branchId = Number(targetBranchId);
    if (!Number.isSafeInteger(branchId) || !activeBranches.some((item) => Number(item.id) === branchId)) {
      setError(t.chooseTarget);
      return;
    }
    if (totalSelected < 1 || totalSelected > MAX_ASSIGNMENT) {
      setError(t.selectRows);
      return;
    }

    const requestedKey = selectionKey;
    setPreflightLoading(true);
    setPreflight(null);
    setPreflightKey("");
    setError("");
    setNotice("");

    try {
      const response = await api.post("/branches/legacy/preflight", {
        branch_id: branchId,
        records: selectedRecords
      });
      const result = response?.data?.data || null;
      setPreflight(result);
      setPreflightKey(requestedKey);
      if (!result?.ready) setError(t.validationBlocked);
    } catch (validationError) {
      setError(errorMessage(validationError, t.failedLoad));
    } finally {
      setPreflightLoading(false);
    }
  }

  async function assignLegacyRecords() {
    const branchId = Number(targetBranchId);
    const records = selectedRecords;

    if (!preflightReady) {
      setError(t.validationRequired);
      return;
    }

    if (!Number.isSafeInteger(branchId) || !activeBranches.some((item) => Number(item.id) === branchId)) {
      setError(t.chooseTarget);
      return;
    }
    if (totalSelected < 1 || totalSelected > MAX_ASSIGNMENT) {
      setError(t.selectRows);
      return;
    }
    const targetBranch = activeBranches.find((item) => Number(item.id) === branchId);
    const confirmation = isArabic
      ? `إسناد ${totalSelected} سجل إلى ${targetBranch?.name || "الفرع المحدد"}؟ سيتم إنشاء نسخة احتياطية أولًا.`
      : `Assign ${totalSelected} records to ${targetBranch?.name || "the selected branch"}? A database backup will be created first.`;
    if (!window.confirm(confirmation)) return;

    setAssigning(true);
    setError("");
    setNotice("");

    try {
      const response = await api.post("/branches/legacy/assign", {
        branch_id: branchId,
        records
      });

      setSelectionByTable({});
      setPreflight(null);
      setPreflightKey("");
      setNotice(t.successAssign + " " + formatNumber(response?.data?.totalAssigned || totalSelected));

      await loadWorkspace();

      if (offset === 0) {
        await loadPreview();
      } else {
        setOffset(0);
      }
    } catch (assignError) {
      if (assignError?.response?.data?.code === "LEGACY_PREFLIGHT_STALE") {
        setPreflight(null);
        setPreflightKey("");
        setError(t.validationRequired);
      } else {
        setError(errorMessage(assignError, t.failedLoad));
      }
    } finally {
      setAssigning(false);
    }
  }

  async function createActivity(event) {
    event.preventDefault();
    const code = activityForm.code.trim().toUpperCase();
    const name = activityForm.name.trim();
    if (!/^[A-Z0-9][A-Z0-9_-]{1,29}$/.test(code) || !name || name.length > 100) {
      setError(t.activityCodeRequired);
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api.post("/branches/activities", { code, name });
      setActivityForm({ code: "", name: "" });
      setNotice(t.successActivityCreate);
      await loadWorkspace();
    } catch (createError) {
      setError(errorMessage(createError, t.failedLoad));
    } finally {
      setSaving(false);
    }
  }

  function beginActivityEdit(activity) {
    setEditingActivityId(Number(activity.id));
    setEditActivityForm({ code: activity.code || "", name: activity.name || "" });
    setError("");
    setNotice("");
  }

  async function saveActivity(activityId, changes = editActivityForm) {
    const code = changes.code.trim().toUpperCase();
    const name = changes.name.trim();
    if (!/^[A-Z0-9][A-Z0-9_-]{1,29}$/.test(code) || !name || name.length > 100) {
      setError(t.activityCodeRequired);
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api.patch("/branches/activities/" + activityId, {
        code,
        name,
        ...(changes.is_active === undefined ? {} : { is_active: changes.is_active })
      });
      setEditingActivityId(null);
      setNotice(t.successActivityUpdate);
      await loadWorkspace();
    } catch (saveError) {
      setError(errorMessage(saveError, t.failedLoad));
    } finally {
      setSaving(false);
    }
  }

  async function toggleActivity(activity) {
    const nextActive = Number(activity.is_active) !== 1;
    await saveActivity(Number(activity.id), {
      code: activity.code,
      name: activity.name,
      is_active: nextActive
    });
  }

  function applyActivityRange(event) {
    event.preventDefault();
    const { startDate, endDate } = activityRangeDraft;
    if (!startDate || !endDate) {
      setError(t.activityRangeRequired);
      return;
    }
    if (startDate > endDate) {
      setError(t.activityRangeInvalid);
      return;
    }
    const dayCount = (Date.parse(endDate + "T00:00:00Z") - Date.parse(startDate + "T00:00:00Z")) / 86400000 + 1;
    if (!Number.isFinite(dayCount) || dayCount > 366) {
      setError(t.activityRangeTooLong);
      return;
    }
    setError("");
    setActivityRange({ startDate, endDate });
  }

  function resetActivityRange() {
    setActivityRangeDraft({ startDate: "", endDate: "" });
    setActivityRange(null);
    setError("");
  }

  async function saveBranchActivity(branch) {
    if (Number(branch.is_active) !== 1) return;
    const draft = branchActivityDraft[Number(branch.id)];
    const activityId = draft === "" || draft === undefined ? null : Number(draft);
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api.patch("/branches/" + branch.id + "/activity", { activity_id: activityId });
      setNotice(t.successActivityAssignment);
      await loadWorkspace();
    } catch (assignmentError) {
      setError(errorMessage(assignmentError, t.failedLoad));
    } finally {
      setSaving(false);
    }
  }

  const tableLabel = (key) =>
    LEGACY_TYPES.find((item) => item.key === key)?.[isArabic ? "ar" : "label"] || key;

  const pageIds = previewRows
    .map((row) => Number(row.id))
    .filter((id) => Number.isSafeInteger(id) && id > 0);
  const pageFullySelected = pageIds.length > 0 && pageIds.every((id) => currentSelected.has(id));
  const previewColumns = previewRows.length
    ? Object.keys(previewRows[0]).filter((key) => key !== "branch_id").slice(0, 7)
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.title}
        description={t.description}
        eyebrow={isArabic ? "الإدارة المركزية" : "Central administration"}
        actions={
          <button
            type="button"
            onClick={loadWorkspace}
            disabled={loading}
            className="inline-flex h-11 items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 text-sm hover:bg-white/10 disabled:opacity-50"
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            {t.refresh}
          </button>
        }
      />

      {error && (
        <div role="alert" className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
          <div className="flex items-start gap-2">
            <AlertTriangle size={17} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        </div>
      )}

      {notice && (
        <div role="status" className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-4 text-sm text-emerald-300">
          <div className="flex items-center gap-2">
            <ShieldCheck size={17} />
            {notice}
          </div>
        </div>
      )}

      <section className="grid gap-3 sm:grid-cols-2">
        <div className="app-surface rounded-2xl p-4">
          <p className="text-sm text-slate-400">{t.activeBranches}</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums">{formatNumber(activeBranches.length)}</p>
        </div>
        <div className="app-surface rounded-2xl p-4">
          <p className="text-sm text-slate-400">{t.unassigned}</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums">
            {formatNumber(summary.reduce((total, item) => total + Number(item.unassigned || 0), 0))}
          </p>
        </div>
      </section>

      <section className="app-surface rounded-3xl p-5 space-y-5">
        <div className="flex items-center gap-3">
          <Building2 size={19} className="text-indigo-300" />
          <div>
            <h2 className="text-lg font-semibold">{t.registry}</h2>
            <p className="text-sm text-slate-400">{formatNumber(branches.length)} branches</p>
          </div>
        </div>

        <form onSubmit={createBranch} className="grid gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4 md:grid-cols-[1fr_2fr_auto]">
          <label className="space-y-1">
            <span className="text-xs text-slate-400">{t.code}</span>
            <input
              value={createForm.code}
              onChange={(event) => setCreateForm((old) => ({ ...old, code: event.target.value }))}
              maxLength={20}
              placeholder="BRANCH-02"
              className="h-11 w-full rounded-xl border border-white/10 bg-slate-950/50 px-3 text-sm outline-none focus:border-indigo-400"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-slate-400">{t.name}</span>
            <input
              value={createForm.name}
              onChange={(event) => setCreateForm((old) => ({ ...old, name: event.target.value }))}
              maxLength={80}
              placeholder="Downtown Branch"
              className="h-11 w-full rounded-xl border border-white/10 bg-slate-950/50 px-3 text-sm outline-none focus:border-indigo-400"
            />
          </label>
          <div className="flex items-end">
            <button type="submit" disabled={saving} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-medium hover:bg-indigo-500 disabled:opacity-50">
              <Plus size={16} />
              {t.create}
            </button>
          </div>
        </form>

        <div className="space-y-3">
          {loading ? (
            <div className="py-8 text-center text-sm text-slate-400">{t.loading}</div>
          ) : branches.map((branch) => {
            const active = Number(branch.is_active) === 1;
            const editing = editingId === Number(branch.id);

            return (
              <div key={branch.id} className="rounded-2xl border border-white/10 bg-white/[0.025] p-4">
                {editing ? (
                  <div className="grid gap-3 md:grid-cols-[1fr_2fr_auto_auto]">
                    <input
                      value={editForm.code}
                      onChange={(event) => setEditForm((old) => ({ ...old, code: event.target.value }))}
                      maxLength={20}
                      aria-label={t.code}
                      className="h-10 rounded-xl border border-white/10 bg-slate-950/50 px-3 text-sm"
                    />
                    <input
                      value={editForm.name}
                      onChange={(event) => setEditForm((old) => ({ ...old, name: event.target.value }))}
                      maxLength={80}
                      aria-label={t.name}
                      className="h-10 rounded-xl border border-white/10 bg-slate-950/50 px-3 text-sm"
                    />
                    <button type="button" onClick={() => saveBranch(branch.id)} disabled={saving} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm disabled:opacity-50">
                      <Save size={15} />{t.save}
                    </button>
                    <button type="button" onClick={() => setEditingId(null)} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-white/10 px-4 text-sm">
                      <X size={15} />{t.cancel}
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold">{branch.name}</h3>
                        <span className="rounded-lg border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-xs text-slate-300">{branch.code}</span>
                        <span className={`rounded-lg px-2 py-0.5 text-xs ${active ? "bg-emerald-500/10 text-emerald-300" : "bg-amber-500/10 text-amber-300"}`}>
                          {active ? t.active : t.inactive}
                        </span>
                        {Number(branch.is_default) === 1 && (
                          <span className="rounded-lg bg-indigo-500/10 px-2 py-0.5 text-xs text-indigo-300">{t.default}</span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">ID {branch.id}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => beginEdit(branch)} className="inline-flex h-9 items-center gap-2 rounded-xl border border-white/10 px-3 text-xs hover:bg-white/5">
                        <Pencil size={14} />{t.edit}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleBranch(branch)}
                        disabled={saving || Number(branch.is_default) === 1}
                        className="inline-flex h-9 items-center gap-2 rounded-xl border border-white/10 px-3 text-xs hover:bg-white/5 disabled:opacity-40"
                      >
                        <Power size={14} />{active ? t.disable : t.enable}
                      </button>
                    </div>
                  </div>
                )}
                <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto]">
                  <label className="space-y-1">
                    <span className="text-xs text-slate-400">{t.branchActivity}</span>
                    <select
                      aria-label={t.branchActivity + ": " + branch.name}
                      value={branchActivityDraft[Number(branch.id)] ?? ""}
                      onChange={(event) => setBranchActivityDraft((previous) => ({
                        ...previous,
                        [Number(branch.id)]: event.target.value
                      }))}
                      disabled={saving || (!active && !branch.activity_id)}
                      className="h-10 w-full rounded-xl border border-white/10 bg-slate-950/50 px-3 text-sm disabled:opacity-50"
                    >
                      <option value="">{t.unassignedActivity}</option>
                      {activeActivities.map((activity) => (
                        <option key={activity.id} value={String(activity.id)}>
                          {activity.code} · {activity.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={() => saveBranchActivity(branch)}
                      disabled={saving || (!active && Boolean(branchActivityDraft[Number(branch.id)])) || String(branch.activity_id ?? "") === String(branchActivityDraft[Number(branch.id)] ?? "")}
                      className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-white/10 px-3 text-xs hover:bg-white/5 disabled:opacity-40"
                    >
                      <Save size={14} />{t.saveAssignment}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="app-surface rounded-3xl p-5 space-y-5">
        <div className="flex items-center gap-3">
          <Building2 size={19} className="text-cyan-300" />
          <div>
            <h2 className="text-lg font-semibold">{t.activities}</h2>
            <p className="text-sm text-slate-400">{t.activityHint}</p>
            <p className="mt-1 text-xs text-slate-500">{t.activitySummaryHint}</p>
          </div>
        </div>

        <form onSubmit={applyActivityRange} className="flex flex-wrap items-end gap-3 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
          <label className="space-y-1">
            <span className="block text-xs text-slate-400">{t.activityBranchScope}</span>
            <select
              aria-label={t.activityBranchScope}
              value={activityBranchId}
              onChange={(event) => setActivityBranchId(event.target.value)}
              className="h-10 rounded-xl border border-white/10 bg-slate-950/50 px-3 text-sm"
            >
              <option value="">{t.allActivityBranches}</option>
              {branches.filter((branch) => branch.activity_id !== null && branch.activity_id !== undefined).map((branch) => (
                <option key={branch.id} value={String(branch.id)}>{branch.code} · {branch.name}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="block text-xs text-slate-400">{t.activityStartDate}</span>
            <input type="date" value={activityRangeDraft.startDate} onChange={(event) => setActivityRangeDraft((old) => ({ ...old, startDate: event.target.value }))} className="h-10 rounded-xl border border-white/10 bg-slate-950/50 px-3 text-sm" />
          </label>
          <label className="space-y-1">
            <span className="block text-xs text-slate-400">{t.activityEndDate}</span>
            <input type="date" value={activityRangeDraft.endDate} onChange={(event) => setActivityRangeDraft((old) => ({ ...old, endDate: event.target.value }))} className="h-10 rounded-xl border border-white/10 bg-slate-950/50 px-3 text-sm" />
          </label>
          <button type="submit" disabled={loading} className="h-10 rounded-xl bg-indigo-600 px-4 text-sm font-medium disabled:opacity-50">{t.applyActivityRange}</button>
          <button type="button" onClick={resetActivityRange} disabled={loading} className="h-10 rounded-xl border border-white/10 px-4 text-sm disabled:opacity-50">{t.resetActivityRange}</button>
          {activityRangeResult && <p className="w-full text-xs text-slate-500">{t.activityRangeLabel}: {activityRangeResult.startDate} — {activityRangeResult.endDate}</p>}
        </form>

        <form onSubmit={createActivity} className="grid gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4 md:grid-cols-[1fr_2fr_auto]">
          <label className="space-y-1">
            <span className="text-xs text-slate-400">{t.activityCode}</span>
            <input
              value={activityForm.code}
              onChange={(event) => setActivityForm((old) => ({ ...old, code: event.target.value }))}
              maxLength={30}
              placeholder="RETAIL"
              className="h-11 w-full rounded-xl border border-white/10 bg-slate-950/50 px-3 text-sm outline-none focus:border-indigo-400"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-slate-400">{t.activityName}</span>
            <input
              value={activityForm.name}
              onChange={(event) => setActivityForm((old) => ({ ...old, name: event.target.value }))}
              maxLength={100}
              className="h-11 w-full rounded-xl border border-white/10 bg-slate-950/50 px-3 text-sm outline-none focus:border-indigo-400"
            />
          </label>
          <div className="flex items-end">
            <button type="submit" disabled={saving} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-medium hover:bg-indigo-500 disabled:opacity-50">
              <Plus size={16} />{t.createActivity}
            </button>
          </div>
        </form>

        <div className="space-y-3">
          {loading ? (
            <div className="py-5 text-center text-sm text-slate-400">{t.loading}</div>
          ) : activities.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/10 p-5 text-center text-sm text-slate-400">{t.unassignedActivity}</div>
          ) : activities.map((activity) => {
            const editing = editingActivityId === Number(activity.id);
            return (
              <div key={activity.id} className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.025] p-4 sm:flex-row sm:items-center sm:justify-between">
                {editing ? (
                  <div className="grid flex-1 gap-3 sm:grid-cols-[1fr_2fr]">
                    <input
                      value={editActivityForm.code}
                      onChange={(event) => setEditActivityForm((old) => ({ ...old, code: event.target.value }))}
                      maxLength={30}
                      aria-label={t.activityCode}
                      className="h-10 rounded-xl border border-white/10 bg-slate-950/50 px-3 text-sm"
                    />
                    <input
                      value={editActivityForm.name}
                      onChange={(event) => setEditActivityForm((old) => ({ ...old, name: event.target.value }))}
                      maxLength={100}
                      aria-label={t.activityName}
                      className="h-10 rounded-xl border border-white/10 bg-slate-950/50 px-3 text-sm"
                    />
                  </div>
                ) : (
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold">{activity.name}</h3>
                      <span className="rounded-lg border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-xs text-slate-300">{activity.code}</span>
                      <span className={`rounded-lg px-2 py-0.5 text-xs ${Number(activity.is_active) === 1 ? "bg-emerald-500/10 text-emerald-300" : "bg-amber-500/10 text-amber-300"}`}>
                        {Number(activity.is_active) === 1 ? t.active : t.inactive}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">{t.branchCount}: {formatNumber(activity.branch_count)}</p>
                    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
                      {[
                        [t.activeBranchCount, activity.active_branch_count],
                        [t.salesCount, activity.sales_count],
                        [t.salesTotal, activity.sales_total],
                        [t.purchaseCount, activity.purchase_count],
                        [t.purchaseTotal, activity.purchase_total],
                        [t.productCount, activity.product_count],
                        [t.stockUnits, activity.stock_units],
                        [t.customerCount, activity.customer_count]
                      ].map(([label, value]) => (
                        <div key={label} className="rounded-xl border border-white/5 bg-white/[0.025] px-3 py-2">
                          <p className="text-[11px] text-slate-500">{label}</p>
                          <p className="mt-1 text-sm font-medium tabular-nums text-slate-200">{formatNumber(value)}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  {editing ? (
                    <>
                      <button type="button" onClick={() => saveActivity(activity.id)} disabled={saving} className="inline-flex h-9 items-center gap-2 rounded-xl bg-indigo-600 px-3 text-xs disabled:opacity-50">
                        <Save size={14} />{t.save}
                      </button>
                      <button type="button" onClick={() => setEditingActivityId(null)} className="inline-flex h-9 items-center gap-2 rounded-xl border border-white/10 px-3 text-xs">
                        <X size={14} />{t.cancel}
                      </button>
                    </>
                  ) : (
                    <>
                      <button type="button" onClick={() => beginActivityEdit(activity)} className="inline-flex h-9 items-center gap-2 rounded-xl border border-white/10 px-3 text-xs hover:bg-white/5">
                        <Pencil size={14} />{t.edit}
                      </button>
                      <button type="button" onClick={() => toggleActivity(activity)} disabled={saving} className="inline-flex h-9 items-center gap-2 rounded-xl border border-white/10 px-3 text-xs hover:bg-white/5 disabled:opacity-40">
                        <Power size={14} />{Number(activity.is_active) === 1 ? t.deactivateActivity : t.activateActivity}
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="app-surface rounded-3xl p-5 space-y-5">
        <div className="flex items-center gap-3">
          <Database size={19} className="text-amber-300" />
          <div>
            <h2 className="text-lg font-semibold">{t.legacy}</h2>
            <p className="text-sm text-slate-400">{t.legacyHint}</p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {LEGACY_TYPES.map((type) => {
            const count = Number(summary.find((item) => item.table === type.key)?.unassigned || 0);
            const selected = selectedType === type.key;
            return (
              <button
                type="button"
                key={type.key}
                onClick={() => {
                  setSelectedType(type.key);
                  setOffset(0);
                }}
                className={`rounded-2xl border p-3 text-left transition ${selected ? "border-indigo-500/70 bg-indigo-500/10" : "border-white/10 bg-white/[0.025] hover:bg-white/5"}`}
              >
                <span className="block text-sm text-slate-300">{isArabic ? type.ar : type.label}</span>
                <span className="mt-1 block text-xl font-semibold tabular-nums">{formatNumber(count)}</span>
              </button>
            );
          })}
        </div>

        <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
          <label className="space-y-1">
            <span className="text-xs text-slate-400">{t.type}</span>
            <select
              value={selectedType}
              onChange={(event) => {
                setSelectedType(event.target.value);
                setOffset(0);
              }}
              className="h-11 w-full rounded-xl border border-white/10 bg-slate-950/50 px-3 text-sm"
            >
              {LEGACY_TYPES.map((type) => (
                <option key={type.key} value={type.key}>{isArabic ? type.ar : type.label}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs text-slate-400">{t.target}</span>
            <select
              value={targetBranchId}
              onChange={(event) => {
                setTargetBranchId(event.target.value);
                setPreflight(null);
                setPreflightKey("");
              }}
              className="h-11 w-full rounded-xl border border-white/10 bg-slate-950/50 px-3 text-sm"
            >
              <option value="">—</option>
              {activeBranches.map((branch) => (
                <option key={branch.id} value={String(branch.id)}>{branch.name} ({branch.code})</option>
              ))}
            </select>
          </label>
          <div className="flex items-end">
            <div className="rounded-xl border border-white/10 px-4 py-2 text-sm tabular-nums">
              {formatNumber(totalSelected)} / {MAX_ASSIGNMENT} {t.selected}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm font-medium">{t.preview}: {tableLabel(selectedType)}</div>
          <button
            type="button"
            onClick={togglePage}
            disabled={previewLoading || previewRows.length === 0}
            className="inline-flex h-9 items-center gap-2 rounded-xl border border-white/10 px-3 text-xs disabled:opacity-40"
          >
            {pageFullySelected ? <CheckSquare size={15} /> : <Square size={15} />}
            {pageFullySelected ? t.clearPage : t.selectPage}
          </button>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-white/10">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-white/5 text-xs uppercase text-slate-400">
              <tr>
                <th className="w-12 px-3 py-3">Select</th>
                {previewColumns.map((column) => (
                  <th key={column} className="whitespace-nowrap px-3 py-3">{column.replace(/_/g, " ")}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {previewLoading ? (
                <tr><td colSpan={previewColumns.length + 1} className="px-3 py-8 text-center text-slate-400">{t.loading}</td></tr>
              ) : previewRows.length === 0 ? (
                <tr><td colSpan={previewColumns.length + 1} className="px-3 py-8 text-center text-slate-400">{t.noRows}</td></tr>
              ) : previewRows.map((row) => {
                const id = Number(row.id);
                const checked = currentSelected.has(id);
                return (
                  <tr key={id} className={checked ? "bg-indigo-500/5" : "hover:bg-white/[0.025]"}>
                    <td className="px-3 py-3">
                      <input type="checkbox" checked={checked} onChange={() => toggleRow(id)} aria-label={"Select record " + id} />
                    </td>
                    {previewColumns.map((column) => (
                      <td key={column} className="max-w-[260px] truncate px-3 py-3 text-slate-300" title={String(row[column] ?? "")}>
                        {String(row[column] ?? "—")}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500">
            {pagination.returned > 0 ? formatNumber(offset + 1) : 0}–{formatNumber(offset + pagination.returned)} / {formatNumber(pagination.total)}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={previewLoading || offset <= 0}
              onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-white/10 px-3 text-xs disabled:opacity-40"
            >
              <ChevronLeft size={14} />{t.previous}
            </button>
            <button
              type="button"
              disabled={previewLoading || pagination.nextOffset === null}
              onClick={() => setOffset(pagination.nextOffset)}
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-white/10 px-3 text-xs disabled:opacity-40"
            >
              {t.next}<ChevronRight size={14} />
            </button>
          </div>
        </div>

        {preflightMatchesSelection && (
          <section
            aria-live="polite"
            className={`rounded-2xl border p-4 space-y-3 ${
              preflight.ready
                ? "border-emerald-500/30 bg-emerald-500/5"
                : "border-amber-500/30 bg-amber-500/5"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold">{t.selectedSummary}</h3>
              <span className={`text-xs font-medium ${preflight.ready ? "text-emerald-300" : "text-amber-300"}`}>
                {preflight.ready ? t.validationReady : t.validationBlocked}
              </span>
            </div>
            <div className="text-sm text-slate-400">
              {isArabic ? "الفرع المستهدف" : "Target branch"}: <span className="font-medium text-slate-200">{preflight.targetBranch?.name || "—"}</span>
              {preflight.targetBranch?.id ? <span className="ml-1 font-mono text-xs">#{preflight.targetBranch.id}</span> : null}
            </div>
            <div className="flex flex-wrap gap-2">
              {(preflight.counts || []).map((item) => (
                <span key={item.table} className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs">
                  {tableLabel(item.table)}: {formatNumber(item.count)}
                </span>
              ))}
              <span className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs tabular-nums">
                {formatNumber(preflight.totalRecords)} / {MAX_ASSIGNMENT}
              </span>
            </div>
            {!preflight.ready && (
              <div>
                <h4 className="mb-2 text-sm font-medium">{t.blockers}</h4>
                <ul className="space-y-2 text-xs text-amber-200">
                  {(preflight.blockers || []).map((item, index) => {
                    const tableName = item.table ? tableLabel(item.table) : "";
                    const relatedTable = item.relatedTable ? tableLabel(item.relatedTable) : "";
                    const detail = item.code === "target_branch_inactive"
                      ? (isArabic ? "الفرع المستهدف غير نشط" : "Target branch is not active")
                      : item.code === "record_missing"
                      ? (isArabic ? "السجل لم يعد موجودًا" : "Selected record no longer exists")
                      : item.code === "record_already_assigned"
                        ? (isArabic ? "السجل مُسند بالفعل إلى فرع آخر" : "Record is already assigned to a branch")
                        : item.code === "related_record_missing"
                          ? (isArabic ? "السجل المرتبط غير موجود" : "Related record does not exist")
                          : item.code === "dependency_not_selected"
                            ? (isArabic ? "يجب تحديد السجل المرتبط أو إسناده مسبقًا للفرع المستهدف" : "Select the related record or assign it to the target branch first")
                            : item.code === "cross_branch_dependency"
                              ? (isArabic ? "السجل المرتبط يتبع فرعًا آخر" : "Related record belongs to another branch")
                              : (isArabic ? "الفرع المستهدف غير نشط" : "Target branch is not active");
                    const recordLabel = item.recordId
                      ? `${tableName} #${item.recordId}`
                      : (isArabic ? "الفرع المستهدف" : "Target branch");
                    return (
                      <li key={item.code + ":" + item.table + ":" + item.recordId + ":" + index}>
                        {recordLabel}
                        {relatedTable ? ` → ${relatedTable} #${item.relatedId}: ` : ": "}
                        {detail}
                      </li>
                    );
                  })}
                </ul>
                {Number(preflight.blockerCount || 0) > (preflight.blockers || []).length && (
                  <p className="mt-2 text-xs text-slate-400">
                    {isArabic ? "تم إخفاء بعض النتائج لتقليل حجم التقرير." : "Additional blockers were omitted to keep the report concise."}
                  </p>
                )}
              </div>
            )}
            <p className="text-xs text-slate-400">{t.backupNote}</p>
          </section>
        )}

        <div className="flex flex-col gap-3 border-t border-white/10 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-400">
            {totalSelected} {t.selected}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={validateLegacyRecords}
              disabled={preflightLoading || assigning || totalSelected === 0 || !targetBranchId}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-white/10 px-4 text-sm font-medium hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {preflightLoading ? <RefreshCw size={16} className="animate-spin" /> : <ShieldCheck size={16} />}
              {preflightLoading ? t.validating : t.validateSelection}
            </button>
            <button
              type="button"
              onClick={assignLegacyRecords}
              disabled={assigning || preflightLoading || !preflightReady}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-medium hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {assigning ? <RefreshCw size={16} className="animate-spin" /> : <ClipboardCheck size={16} />}
              {assigning ? t.loading : t.assign}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
