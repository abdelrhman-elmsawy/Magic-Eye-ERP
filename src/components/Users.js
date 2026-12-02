import {
  useEffect,
  useMemo,
  useState,
  useCallback
} from "react";

import {
  Search,
  Pencil,
  Trash2,
  Shield,
  User,
  KeyRound,
  X,
  ChevronLeft,
  ChevronRight,
  UserPlus,
  UserCheck,
  Users as UsersIcon,
  Eye,
  EyeOff,
  Activity
} from "lucide-react";

import { formatDate } from "../utils/dates"; // Import centralized formatDate
import api from "../api";
import { isAdmin, roleIds, ownerRoleIds, roleLabels } from "../utils/permissions";
import StatCard from "./ui/StatCard"; // Import centralized StatCard
import useAccessibleDialog from "../hooks/useAccessibleDialog";

/* =====================================
HELPERS
===================================== */

// formatter is now part of utils/dates


/* =====================================
COMPONENT
===================================== */

export default function Users({
  users = [],
  user,
  addUser,
  updateUser,
  deleteUser,
  resetPassword,
  toggleUserStatus
}) {
  // isAdmin check is now centralized
  const adminAccess =
    isAdmin(
      user?.role
    );

  const canManageOwners =
    ["owner", "superadmin"].includes(
      String(user?.role || "").trim().toLowerCase()
    );

  const roleOptions = canManageOwners
    ? roleIds
    : roleIds.filter((role) => !ownerRoleIds.includes(role));

  const isArabic = typeof document !== "undefined" && document.documentElement.dir === "rtl";
  let activityBranchScope = String(user?.branch_id ?? "");
  try {
    if (canManageOwners) {
      activityBranchScope = localStorage.getItem("selected_branch_id") || activityBranchScope;
    }
  } catch {}
  const activityScopeKey = `${user?.id ?? "anonymous"}:${user?.role ?? ""}:${activityBranchScope}`;

  const [activityRows, setActivityRows] = useState([]);
  const [activityActions, setActivityActions] = useState([]);
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityError, setActivityError] = useState("");
  const [activityQuery, setActivityQuery] = useState("");
  const [activityAction, setActivityAction] = useState("");
  const [activityPage, setActivityPage] = useState(1);
  const [activityTotal, setActivityTotal] = useState(0);
  const [activityReload, setActivityReload] = useState(0);
  const activityLimit = 10;
  const activityPages = Math.max(1, Math.ceil(activityTotal / activityLimit));

const limit=10;

const[
search,
setSearch
]=useState("");

const[
page,
setPage
]=useState(1);

const[
open,
setOpen
]=useState(false);
const { dialogRef, titleId } = useAccessibleDialog(open, () => setOpen(false));

const [resetPasswordOpen, setResetPasswordOpen] = useState(false);
const [resetPasswordTarget, setResetPasswordTarget] = useState(null);
const [resetPasswordValue, setResetPasswordValue] = useState("");
const [resetPasswordLoading, setResetPasswordLoading] = useState(false);
const [showResetPassword, setShowResetPassword] = useState(false);
const {
  dialogRef: resetDialogRef,
  titleId: resetDialogTitleId
} = useAccessibleDialog(resetPasswordOpen, () => setResetPasswordOpen(false));

const[
editMode,
setEditMode
]=useState(false);

const[
currentId,
setCurrentId
]=useState(null);

const[
loading,
setLoading
]=useState(false);

const[
showPass,
setShowPass
]=useState(false);

const[
form,
setForm
]=useState({

username:"",
password:"",
role:"staff"

});

/* =====================================
UPDATE FIELD
===================================== */

const updateField=
useCallback(

(
key,
value
)=>{

setForm(
prev=>({

...prev,

[key]:
value

})
);

},

[]

);

/* =====================================
FILTER
===================================== */

const filtered=
useMemo(()=>{

const q=
search
.trim()
.toLowerCase();

return users.filter(

x=>

String(
x.username||""
)

.toLowerCase()

.includes(q)

||

String(
x.role||""
)

.toLowerCase()

.includes(q)

);

},[
users,
search
]);

useEffect(()=>{

setPage(
1
);

},[
search
]);

const pages=
Math.max(

1,

Math.ceil(

filtered.length
/
limit

)

);

useEffect(()=>{

if(
page>
pages
){

setPage(
pages
);

}

},[
page,
pages
]);

const rows=
useMemo(

()=>

filtered.slice(

(page-1)
*
limit,

page
*
limit

),

[
filtered,
page
]

);

useEffect(() => {
  if (!adminAccess) return undefined;

  const controller = new AbortController();
  setActivityLoading(true);
  setActivityError("");

  const timer = setTimeout(() => {
    api.get("/system/activity", {
      params: {
        page: activityPage,
        limit: activityLimit,
        q: activityQuery,
        action: activityAction || undefined
      },
      signal: controller.signal
    })
      .then((response) => {
        const payload = response?.data || {};
        setActivityRows(Array.isArray(payload.data) ? payload.data : []);
        setActivityActions(Array.isArray(payload.filters?.actions) ? payload.filters.actions : []);
        setActivityTotal(Number(payload.pagination?.total || 0));
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setActivityError(
            error?.response?.data?.message ||
            (isArabic ? "تعذر تحميل سجل النشاط" : "Unable to load activity history")
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setActivityLoading(false);
      });
  }, 250);

  return () => {
    clearTimeout(timer);
    controller.abort();
  };
}, [
  adminAccess,
  activityAction,
  activityPage,
  activityQuery,
  activityReload,
  activityScopeKey,
  isArabic
]);

// A branch change starts a fresh, unfiltered view rather than leaving the
// user on a page or action that may not exist in the newly selected branch.
useEffect(() => {
  setActivityPage(1);
  setActivityAction("");
  setActivityQuery("");
}, [activityScopeKey]);

/* =====================================
STATS
===================================== */

const stats=
useMemo(()=>{

const admins=

users.filter(

x=>

[
"admin",
"owner",
"superadmin"
]

.includes(
x.role
)

).length;

return{

admins,

staff:
users.length
-
admins,

active:

users.filter(
x=>
Number(x.is_active) === 1
).length

};

},[
users
]);

/* =====================================
FORM
===================================== */

function resetForm(){

setForm({

username:"",
password:"",
role:"staff"

});

setCurrentId(
null
);

setShowPass(
false
);

}

function openAdd(){

resetForm();

setEditMode(
false
);

setOpen(
true
);

}

function openEdit(
item
){

setEditMode(
true
);

setCurrentId(
item.id
);

setForm({

username:
item.username
||
"",

password:"",
role:
roleOptions.includes(item.role) ? item.role : ""

});

setOpen(
true
);

}

async function save() {
  if (!roleOptions.includes(form.role)) {
    alert(isArabic ? "اختر صلاحية صحيحة" : "Select a supported role");
    return;
  }

  const username = form.username.trim();
  if (!username) {
    alert(isArabic ? "اسم المستخدم مطلوب" : "Username required");
    return;
  }

  if (!editMode && (form.password.length < 8 || !/[A-Za-z]/.test(form.password) || !/\d/.test(form.password))) {
    alert(isArabic ? "كلمة المرور يجب ألا تقل عن 8 أحرف وتحتوي على حروف وأرقام" : "Password must be at least 8 characters and contain letters and numbers");
    return;
  }

  const exists = users.some((item) =>
    item.username?.toLowerCase() === username.toLowerCase() &&
    item.id !== currentId
  );
  if (exists) {
    alert(isArabic ? "اسم المستخدم موجود بالفعل" : "Username already exists");
    return;
  }

  const action = editMode ? updateUser : addUser;
  if (typeof action !== "function") {
    alert(isArabic ? "إجراء حفظ المستخدم غير متاح" : "User save action is unavailable");
    return;
  }

  try {
    setLoading(true);
    const result = editMode
      ? await action(currentId, { username, role: form.role })
      : await action({ ...form, username });

    if (result?.success === false) return;

    setOpen(false);
    resetForm();
  } finally {
    setLoading(false);
  }
}

/* =====================================
ACTIONS
===================================== */

async function remove(
id
){

if(
id===user?.id
){

alert(
"You cannot delete your own account"
);

return;

}

const ok=
window.confirm(
"Delete user?"
);

if(
!ok)
return;

await deleteUser?.(
id
);

}

async function reactivate(id) {
  if (typeof toggleUserStatus !== "function") {
    alert(isArabic ? "إجراء إعادة التفعيل غير متاح" : "Reactivate action is unavailable");
    return;
  }

  const result = await toggleUserStatus(id, true);
  if (result?.success === false) return;
}

function resetPass(id) {
  const target = users.find((item) => Number(item.id) === Number(id));
  if (!target || typeof resetPassword !== "function") return;

  setResetPasswordTarget(target);
  setResetPasswordValue("");
  setShowResetPassword(false);
  setResetPasswordOpen(true);
}

async function submitPasswordReset() {
  if (!resetPasswordTarget || typeof resetPassword !== "function") return;

  const password = resetPasswordValue;
  if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    alert(isArabic
      ? "كلمة المرور يجب ألا تقل عن 8 أحرف وتحتوي على حروف وأرقام"
      : "Password must be at least 8 characters and contain letters and numbers");
    return;
  }

  try {
    setResetPasswordLoading(true);
    const result = await resetPassword(resetPasswordTarget.id, password);
    if (result?.success === false) return;

    setResetPasswordOpen(false);
    setResetPasswordTarget(null);
    setResetPasswordValue("");
    setShowResetPassword(false);
  } finally {
    setResetPasswordLoading(false);
  }
}

/* =====================================
UI
===================================== */

  return (
    <div className="space-y-6">

      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">
            Users
          </h1>

          <p className="text-slate-400 mt-1">
            Manage system users & permissions
          </p>
        </div>

        {adminAccess && (
          <button
            onClick={openAdd}
            className="h-11 rounded-2xl bg-indigo-600 hover:bg-indigo-500 flex items-center justify-center gap-2"
          >
            <UserPlus size={18} />
            Add User
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">

        <StatCard // Using centralized StatCard
          title="Users"
          value={users.length}
          icon={<UsersIcon size={20} />}
        />

        <StatCard // Using centralized StatCard
          title="Admins"
          value={stats.admins}
          icon={<Shield size={20} />}
        />

        <StatCard // Using centralized StatCard
          title="Staff"
          value={stats.staff}
          icon={<User size={20} />}
        />

        <StatCard // Using centralized StatCard
          title="Active"
          value={stats.active}
          icon={<Activity size={20} />}
        />

      </div>

      <div className="rounded-3xl border border-white/10 bg-white/5 p-4">

        <div className="relative">
          <Search
            size={18}
            className="absolute left-3 top-3.5 text-slate-400"
          />

          <input
            placeholder="Search users..."
            value={search}
            onChange={(e) =>
              setSearch(
                e.target.value
              )
            }
            className="w-full h-11 rounded-2xl bg-slate-900 border border-white/10 pl-10 pr-4 outline-none"
          aria-label="Search users..." />
        </div>

      </div>

      <div className="rounded-3xl border border-white/10 bg-white/5 overflow-hidden">

        <div className="overflow-auto">

          <table className="w-full min-w-[950px]">

            <thead className="bg-white/5 text-left">
              <tr>
                <th className="p-4">Username</th>
                <th className="p-4">Role</th>
                <th className="p-4">Status</th>
                <th className="p-4">Last Seen</th>
                <th className="p-4">Actions</th>
              </tr>
            </thead>

            <tbody>

              {!rows.length && (
                <tr>
                  <td
                    colSpan="5"
                    className="p-8 text-center text-slate-400"
                  >
                    No users found
                  </td>
                </tr>
              )}

              {rows.map(
                (item) => {
                  const isActive =
                    Number(
                      item.is_active
                    ) === 1;

                  const canManageItem =
                    canManageOwners ||
                    !["owner", "superadmin"].includes(
                      String(item.role || "").trim().toLowerCase()
                    );

                  return (
                    <tr
                      key={item.id}
                      className="border-t border-white/5"
                    >
                      <td className="p-4 font-medium">
                        {item.username}
                      </td>

                      <td className="p-4 text-slate-400">
                        {roleLabels[item.role] || item.role}
                      </td>

                      <td className="p-4">
                        <span className={`px-3 py-1 rounded-xl text-xs font-medium ${
                          isActive
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-red-500/15 text-red-300"
                        }`}>
                          {isActive
                            ? "Active"
                            : "Disabled"}
                        </span>
                      </td>

                      <td className="p-4 text-slate-400">
                        {item.last_seen
                          ? formatDate(
                              item.last_seen
                            )
                          : "-"}
                      </td>

                      <td className="p-4">
                        <div className="flex gap-2 flex-wrap">

                          {adminAccess &&
                            canManageItem &&
                            item.id !==
                            user?.id && (
                              <button
                                type="button"
                                aria-label={isArabic ? `تعديل المستخدم ${item.username}` : `Edit user ${item.username}`}
                                onClick={() =>
                                  openEdit(item)
                                }
                                className="p-2 rounded-xl bg-amber-500/20"
                              >
                                <Pencil size={16} />
                              </button>
                            )}

                          {adminAccess && canManageItem && (
                            <button
                              type="button"
                              aria-label={isArabic ? `إعادة تعيين كلمة مرور ${item.username}` : `Reset password for ${item.username}`}
                              onClick={() =>
                                resetPass(
                                  item.id
                                )
                              }
                              className="p-2 rounded-xl bg-indigo-600/20"
                            >
                              <KeyRound size={16} />
                            </button>
                          )}

                          {adminAccess &&
                            canManageItem &&
                            item.id !== user?.id &&
                            (isActive ? (
                              <button
                                type="button"
                                aria-label={isArabic ? `تعطيل المستخدم ${item.username}` : `Disable user ${item.username}`}
                                onClick={() => remove(item.id)}
                                className="p-2 rounded-xl bg-red-500/20"
                              >
                                <Trash2 size={16} />
                              </button>
                            ) : (
                              <button
                                type="button"
                                aria-label={isArabic ? `إعادة تفعيل المستخدم ${item.username}` : `Reactivate user ${item.username}`}
                                onClick={() => reactivate(item.id)}
                                className="p-2 rounded-xl bg-emerald-500/20 text-emerald-300"
                              >
                                <UserCheck size={16} />
                              </button>
                            ))}

                        </div>
                      </td>
                    </tr>
                  );
                }
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex items-center justify-center gap-3">
        <button
          disabled={
            page === 1
          }
          onClick={() =>
            setPage(
              page - 1
            )
          }
          className="p-2 rounded-xl bg-white/5 disabled:opacity-40"
        >
          <ChevronLeft size={18} />
        </button>

        <div className="px-4 py-2 rounded-xl bg-white/5">
          {page} / {pages}
        </div>

        <button
          disabled={
            page === pages
          }
          onClick={() =>
            setPage(
              page + 1
            )
          }
          className="p-2 rounded-xl bg-white/5 disabled:opacity-40"
        >
          <ChevronRight size={18} />
        </button>
      </div>

      {adminAccess && (
        <section className="rounded-3xl border border-white/10 bg-white/5 overflow-hidden">
          <div className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-10 h-10 shrink-0 rounded-2xl bg-indigo-600/20 text-indigo-300 flex items-center justify-center">
                <Activity size={19} />
              </div>
              <div className="min-w-0">
                <h2 className="font-semibold">
                  {isArabic ? "سجل النشاط والتدقيق" : "Activity & audit history"}
                </h2>
                <p className="text-sm text-slate-400 mt-1">
                  {isArabic
                    ? "يعرض العمليات المسجلة للفرع النشط فقط. السجلات القديمة غير المرتبطة بفرع تظل مخفية."
                    : "Shows recorded activity for the active branch only. Legacy records without verified branch ownership stay hidden."}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActivityReload((value) => value + 1)}
              disabled={activityLoading}
              className="h-10 px-4 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 disabled:opacity-50 text-sm"
            >
              {activityLoading
                ? (isArabic ? "جارٍ التحديث..." : "Refreshing...")
                : (isArabic ? "تحديث السجل" : "Refresh history")}
            </button>
          </div>

          <div className="grid gap-3 p-4 border-y border-white/10 md:grid-cols-[minmax(0,1fr)_240px]">
            <div className="relative min-w-0">
              <Search size={17} className="absolute left-3 top-3.5 text-slate-400" />
              <input
                type="search"
                value={activityQuery}
                onChange={(event) => {
                  setActivityQuery(event.target.value);
                  setActivityPage(1);
                }}
                placeholder={isArabic ? "بحث باسم المستخدم أو العملية أو التفاصيل..." : "Search actor, action or details..."}
                aria-label={isArabic ? "بحث في سجل النشاط" : "Search activity history"}
                className="w-full h-11 rounded-2xl bg-slate-900 border border-white/10 pl-10 pr-4 outline-none focus:border-indigo-500"
              />
            </div>
            <select
              aria-label="Filter activity by action"
              value={activityAction}
              onChange={(event) => {
                setActivityAction(event.target.value);
                setActivityPage(1);
              }}
              aria-label={isArabic ? "تصفية حسب العملية" : "Filter by action"}
              className="h-11 rounded-2xl bg-slate-900 border border-white/10 px-3 outline-none focus:border-indigo-500"
            >
              <option value="">{isArabic ? "كل العمليات" : "All actions"}</option>
              {activityActions.map((action) => (
                <option key={action} value={action}>{String(action).replace(/_/g, " ")}</option>
              ))}
            </select>
          </div>

          {activityLoading ? (
            <div className="p-8 text-center text-sm text-slate-400" role="status">
              {isArabic ? "جارٍ تحميل السجل..." : "Loading activity..."}
            </div>
          ) : activityError ? (
            <div className="p-6 text-center">
              <p className="text-sm text-red-300" role="alert">{activityError}</p>
              <button
                type="button"
                onClick={() => setActivityReload((value) => value + 1)}
                className="mt-3 h-9 px-4 rounded-xl bg-white/10 text-sm"
              >
                {isArabic ? "إعادة المحاولة" : "Try again"}
              </button>
            </div>
          ) : activityRows.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              {isArabic ? "لا توجد عمليات مطابقة في هذا الفرع." : "No matching activity in this branch."}
            </div>
          ) : (
            <div className="divide-y divide-white/5" aria-live="polite">
              {activityRows.map((entry) => (
                <article key={entry.id} className="p-4 flex flex-col sm:flex-row sm:items-start gap-3">
                  <div className="w-9 h-9 shrink-0 rounded-xl bg-white/5 text-slate-300 flex items-center justify-center">
                    <Activity size={16} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-100">
                        {String(entry.action || "ACTIVITY").replace(/_/g, " ")}
                      </span>
                      <span className="text-xs text-slate-400">
                        {entry.username || (entry.user_id ? `User #${entry.user_id}` : (isArabic ? "مستخدم غير معروف" : "Unknown user"))}
                      </span>
                    </div>
                    {entry.details && (
                      <p className="mt-1 text-sm text-slate-300 break-words">{entry.details}</p>
                    )}
                  </div>
                  <time className="text-xs text-slate-500 shrink-0" dateTime={entry.created_at || undefined}>
                    {entry.created_at ? formatDate(entry.created_at) : "—"}
                  </time>
                </article>
              ))}
            </div>
          )}

          <div className="p-4 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3">
            <span className="text-xs text-slate-400">
              {isArabic
                ? `${activityTotal} عملية مسجلة`
                : `${activityTotal} recorded events`}
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={activityPage <= 1 || activityLoading}
                onClick={() => setActivityPage((value) => Math.max(1, value - 1))}
                aria-label={isArabic ? "الصفحة السابقة" : "Previous activity page"}
                className="p-2 rounded-xl bg-white/5 disabled:opacity-40"
              >
                <ChevronLeft size={18} />
              </button>
              <span className="text-sm text-slate-300 tabular-nums">
                {activityPage} / {activityPages}
              </span>
              <button
                type="button"
                disabled={activityPage >= activityPages || activityLoading}
                onClick={() => setActivityPage((value) => Math.min(activityPages, value + 1))}
                aria-label={isArabic ? "الصفحة التالية" : "Next activity page"}
                className="p-2 rounded-xl bg-white/5 disabled:opacity-40"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
        </section>
      )}

      {/* MODAL */}

      <div
        aria-hidden={!open}
        inert={open ? undefined : ""}
        className={`fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 transition-all duration-300 ${
          open
            ? "opacity-100 scale-100"
            : "opacity-0 scale-95 pointer-events-none"
        }`}
      >
        <section ref={dialogRef} role={open ? "dialog" : undefined} aria-modal={open ? "true" : undefined} aria-labelledby={titleId} tabIndex={-1} className="app-dialog-panel w-full max-w-xl rounded-3xl border border-white/10 bg-slate-900 p-6">

          <div className="flex items-center justify-between mb-5">
            <h2 id={titleId} className="text-xl font-bold">
              {editMode ? "Edit User" : "Add User"}
            </h2>

            <button
              type="button"
              aria-label="Close user dialog"
              onClick={() => setOpen(false)}
              className="p-2 rounded-xl bg-white/5"
            >
              <X size={18} />
            </button>
          </div>

          <div className="grid gap-4">

            <input
              className="input"
              placeholder="Username"
              value={form.username}
              readOnly={editMode && Number(currentId) === 1}
              onChange={(e) =>
                updateField(
                  "username",
                  e.target.value
                )
              }
            aria-label="Username" />

            {!editMode && (
              <div className="relative">
                <input
                  className="input"
                  type={
                    showPass
                      ? "text"
                      : "password"
                  }
                  placeholder="Password"
                  value={form.password}
                  onChange={(e) =>
                    updateField(
                      "password",
                      e.target.value
                    )
                  }
                aria-label="Password" />

                <button
                  type="button"
                  aria-label={showPass ? "Hide password" : "Show password"}
                  onClick={() =>
                    setShowPass(
                      !showPass
                    )
                  }
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                >
                  {showPass ? (
                    <EyeOff size={18} />
                  ) : (
                    <Eye size={18} />
                  )}
                </button>
              </div>
            )}

            <select
              aria-label="User role"
              className="input"
              value={form.role}
              onChange={(e) =>
                updateField(
                  "role",
                  e.target.value
                )
              }
            >
              <option value="">Select role</option>
              {roleOptions.map(
                (r) => (
                  <option
                    key={r}
                    value={r}
                  >
                    {roleLabels[r] || r}
                  </option>
                )
              )}
            </select>

            <button
              disabled={loading}
              onClick={save}
              className="h-12 rounded-2xl bg-indigo-600 hover:bg-indigo-500 font-semibold"
            >
              {loading ? "Saving..." : "Save User"}
            </button>

          </div>

        </section>
      </div>

      <div
        aria-hidden={!resetPasswordOpen}
        inert={resetPasswordOpen ? undefined : ""}
        className={`fixed inset-0 z-[60] bg-black/70 flex items-center justify-center p-4 transition-all duration-200 ${
          resetPasswordOpen ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
      >
        <section
          ref={resetDialogRef}
          role={resetPasswordOpen ? "dialog" : undefined}
          aria-modal={resetPasswordOpen ? "true" : undefined}
          aria-labelledby={resetDialogTitleId}
          tabIndex={-1}
          className="app-dialog-panel w-full max-w-md rounded-3xl border border-white/10 bg-slate-900 p-6"
        >
          <div className="flex items-center justify-between gap-3 mb-5">
            <h2 id={resetDialogTitleId} className="text-xl font-bold">
              {isArabic ? "إعادة تعيين كلمة المرور" : "Reset password"}
            </h2>
            <button
              type="button"
              aria-label={isArabic ? "إغلاق نافذة إعادة تعيين كلمة المرور" : "Close reset password dialog"}
              onClick={() => setResetPasswordOpen(false)}
              className="p-2 rounded-xl bg-white/5"
            >
              <X size={18} />
            </button>
          </div>

          <p className="text-sm text-slate-400 mb-4">
            {resetPasswordTarget?.username || ""}
          </p>

          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              submitPasswordReset();
            }}
          >
            <div className="relative">
              <input
                autoComplete="new-password"
                required
                minLength={8}
                type={showResetPassword ? "text" : "password"}
                value={resetPasswordValue}
                onChange={(event) => setResetPasswordValue(event.target.value)}
                placeholder={isArabic ? "كلمة المرور الجديدة" : "New password"}
                aria-label={isArabic ? "كلمة المرور الجديدة" : "New password"}
                className="input w-full"
              />
              <button
                type="button"
                aria-label={showResetPassword
                  ? (isArabic ? "إخفاء كلمة المرور" : "Hide password")
                  : (isArabic ? "إظهار كلمة المرور" : "Show password")}
                onClick={() => setShowResetPassword((value) => !value)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              >
                {showResetPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>

            <p className="text-xs text-slate-400">
              {isArabic
                ? "8 أحرف على الأقل، مع حرف واحد ورقم واحد على الأقل."
                : "At least 8 characters, including a letter and a number."}
            </p>

            <button
              type="submit"
              disabled={resetPasswordLoading}
              className="h-12 rounded-2xl bg-indigo-600 hover:bg-indigo-500 font-semibold disabled:opacity-50"
            >
              {resetPasswordLoading
                ? (isArabic ? "جارٍ الحفظ..." : "Saving...")
                : (isArabic ? "حفظ كلمة المرور" : "Save password")}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
