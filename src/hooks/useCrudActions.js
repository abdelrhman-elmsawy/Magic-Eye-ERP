import {
  useMemo,
  useCallback,
  useRef
} from "react";

/* =====================================
   PRODUCT
===================================== */

import {
  addProduct as svcAddProduct,
  updateProduct as svcUpdateProduct,
  deleteProduct as svcDeleteProduct,
  sellProduct as svcSellProduct,
  updateStock as svcUpdateStock,
  deleteSale as svcDeleteSale
} from "../services/productService";

/* =====================================
   PURCHASE
===================================== */

import {
  addPurchase as svcAddPurchase,
  deletePurchase as svcDeletePurchase
} from "../services/purchaseService";

/* =====================================
   CUSTOMER
===================================== */

import {
  addCustomer as svcAddCustomer,
  updateCustomer as svcUpdateCustomer,
  deleteCustomer as svcDeleteCustomer,
  linkCustomerHistory as svcLinkCustomerHistory
} from "../services/customerService";

/* =====================================
   SUPPLIER
===================================== */

import {
  addSupplier as svcAddSupplier,
  updateSupplier as svcUpdateSupplier,
  deleteSupplier as svcDeleteSupplier
} from "../services/supplierService";

/* =====================================
   USER
===================================== */

import {
  addUser as svcAddUser,
  updateUser as svcUpdateUser,
  deleteUser as svcDeleteUser,
  resetPassword as svcResetPassword,
  toggleUserStatus as svcToggleUserStatus
} from "../services/userService";

/* =====================================
   INSTALLMENTS
===================================== */

import {
  addInstallment as svcAddInstallment,
  payInstallment as svcPayInstallment,
  deleteInstallment as svcDeleteInstallment
} from "../services/installmentService";

/* =====================================
   CONFIG
===================================== */

const CRUD_CONFIG = {
  /* products */

  addProduct: [
    svcAddProduct,
    "Product added"
  ],

  updateProduct: [
    svcUpdateProduct,
    "Product updated"
  ],

  deleteProduct: [
    svcDeleteProduct,
    "Product deleted"
  ],

  sellProduct: [
    svcSellProduct,
    "Sale completed"
  ],

  addStock: [
    svcUpdateStock,
    "Stock updated"
  ],

  deleteSale: [
    svcDeleteSale,
    "Sale deleted"
  ],

  /* purchases */

  addPurchase: [
    svcAddPurchase,
    "Purchase added"
  ],

  deletePurchase: [
    svcDeletePurchase,
    "Purchase deleted"
  ],

  /* customers */

  addCustomer: [
    svcAddCustomer,
    "Customer added"
  ],

  updateCustomer: [
    svcUpdateCustomer,
    "Customer updated"
  ],

  deleteCustomer: [
    svcDeleteCustomer,
    "Customer deleted"
  ],

  linkCustomerHistory: [
    svcLinkCustomerHistory,
    "Customer history linked"
  ],

  /* suppliers */

  addSupplier: [
    svcAddSupplier,
    "Supplier added"
  ],

  updateSupplier: [
    svcUpdateSupplier,
    "Supplier updated"
  ],

  deleteSupplier: [
    svcDeleteSupplier,
    "Supplier deleted"
  ],

  /* users */

  addUser: [
    svcAddUser,
    "User added"
  ],

  updateUser: [
    svcUpdateUser,
    "User updated"
  ],

  deleteUser: [
    svcDeleteUser,
    "User deleted"
  ],

  resetPassword: [
    svcResetPassword,
    "Password reset"
  ],

  toggleUserStatus: [
    svcToggleUserStatus,
    "User status updated"
  ],

  /* installments */

  addInstallment: [
    svcAddInstallment,
    "Installment added"
  ],

  payInstallment: [
    svcPayInstallment,
    "Payment recorded"
  ],

  deleteInstallment: [
    svcDeleteInstallment,
    "Installment deleted"
  ]
};

export default function useCrudActions(
  loadAll,
  showToast
) {
  const loadingRef =
    useRef({});

  /* =====================================
     FACTORY
  ===================================== */

  const createAction =
    useCallback(
      (
        key,
        fn,
        successMsg
      ) =>
        async (
          ...args
        ) => {
          const actionName = key;

          if (
            loadingRef
              .current[
              actionName
            ]
          ) {
            return;
          }

          loadingRef.current[
            actionName
          ] = true;

          try {
            const result =
              await fn(
                ...args
              );

            try {
              await loadAll(
                true
              );
            } catch (
              reloadErr
            ) {
              console.error(
                "Reload failed:",
                reloadErr
              );
            }

            if (
              successMsg
            ) {
              showToast?.(
                successMsg,
                "success"
              );
            }

            return {
              success:
                true,

              data:
                result,

              error:
                null
            };

          } catch (
            err
          ) {
            console.error(
              `${actionName} failed:`,
              err
            );

            showToast?.(
              err?.message ||
                "Operation failed",
              "error"
            );

            return {
              success:
                false,

              data:
                null,

              error:
                err
            };
          } finally {
            loadingRef.current[
              actionName
            ] = false;
          }
        },
      [
        loadAll,
        showToast
      ]
    );

  /* =====================================
     ACTIONS
  ===================================== */

  const actions =
    useMemo(() => {
      const map =
        {};

      Object.entries(
        CRUD_CONFIG
      ).forEach(
        ([
          key,
          value
        ]) => {
          const [
            fn,
            message
          ] = value;

          map[key] =
            createAction(
              key,
              fn,
              message
            );
        }
      );

      return map;
    }, [
      createAction
    ]);

  /* =====================================
     RETURN
  ===================================== */

  return actions;
}
