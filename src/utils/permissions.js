/* =====================================
   ROLE PERMISSIONS
===================================== */

export const permissions =
  Object.freeze({
    admin: [
      "*"
    ],

    owner: [
      "*"
    ],

    superadmin: [
      "*"
    ],

    manager: [
      "dashboard",
      "reports",
      "products",
      "sales",
      "customers",
      "suppliers"
    ],

    cashier: [
      "dashboard",
      "sales",
      "customers"
    ],

    storekeeper: [
      "dashboard",
      "products",
      "purchases",
      "suppliers"
    ],

    accountant: [
      "dashboard",
      "reports",
      "customers",
      "installments"
    ],

    staff: [
      "dashboard",
      "products",
      "sales",
      "customers",
      "installments"
    ]
  });

/* =====================================
   NORMALIZE
===================================== */

function normalize(
  value
) {
  return String(
    value || ""
  )
    .trim()
    .toLowerCase();
}

/* =====================================
   ACCESS CHECK
===================================== */

export function canAccess(
  role,
  page
) {
  const safeRole =
    normalize(role);

  const safePage =
    normalize(page);

  const allowed =
    permissions[
      safeRole
    ] || [];

  return (
    allowed.includes(
      "*"
    ) ||
    allowed.includes(
      safePage
    )
  );
}

/* =====================================
   HELPERS
===================================== */

export function isAdmin(
  role
) {
  return [
    "admin",
    "owner",
    "superadmin"
  ].includes(normalize(role));
}

export function getAllowedPages(
  role
) {
  const safeRole =
    normalize(role);

  return [
    ...(
      permissions[
        safeRole
      ] || []
    )
  ];
}

export function hasAnyAccess(
  role,
  pages = []
) {
  return pages.some(
    (page) =>
      canAccess(
        role,
        page
      )
  );
}

export function hasAllAccess(
  role,
  pages = []
) {
  return pages.every(
    (page) =>
      canAccess(
        role,
        page
      )
  );
}

export function roleExists(
  role
) {
  return Boolean(
    permissions[
      normalize(
        role
      )
    ]
  );
}

/* =====================================
   ROLE LABELS
===================================== */

export const roleLabels =
  Object.freeze({
    admin:
      "Administrator",

    owner:
      "Owner",

    superadmin:
      "Super Administrator",

    manager:
      "Manager",

    cashier:
      "Cashier",

    storekeeper:
      "Store Keeper",

    accountant:
      "Accountant",

    staff:
      "Staff"
  });

/* =====================================
   DEFAULT EXPORT
===================================== */

export default {
  permissions,
  canAccess,
  isAdmin,
  getAllowedPages,
  hasAnyAccess,
  hasAllAccess,
  roleExists,
  roleLabels
};
