export const USERS_PAGE_SIZE = 10;
export const ACTIVITY_PAGE_SIZE = 10;

export const DEFAULT_USER_FORM = {
  username: "",
  password: "",
  role: "staff"
};

export function canRoleManageOwners(role) {
  return ["owner", "superadmin"].includes(String(role || "").trim().toLowerCase());
}

export function getActivityScopeKey(user, canManageOwners) {
  let activityBranchScope = String(user?.branch_id ?? "");
  try {
    if (canManageOwners) {
      activityBranchScope = localStorage.getItem("selected_branch_id") || activityBranchScope;
    }
  } catch {}
  return `${user?.id ?? "anonymous"}:${user?.role ?? ""}:${activityBranchScope}`;
}
