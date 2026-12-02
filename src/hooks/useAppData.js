import {
  useState,
  useCallback,
  useEffect,
  useRef
} from "react";

import api from "../api";

import { canAccessResource } from "../utils/permissions";

/* =====================================
   FACTORY
===================================== */

function createEmptyStats() {
  return {
    products: [],
    sales: [],
    purchases: [],
    customers: [],
    suppliers: [],
    users: [],
    installments: []
  };
}

/* =====================================
   CONFIG
===================================== */

const SOURCES = [
  {
    resource: "products",
    url: "/products?limit=500",
    key: "products"
  },
  {
    resource: "sales",
    url: "/sales",
    key: "sales"
  },
  {
    resource: "purchases",
    url: "/purchases",
    key: "purchases"
  },
  {
    resource: "customers",
    url: "/customers",
    key: "customers"
  },
  {
    resource: "suppliers",
    url: "/suppliers",
    key: "suppliers"
  },
  {
    resource: "users",
    url: "/users",
    key: "users"
  },
  {
    resource: "installments",
    url: "/installments",
    key: "installments"
  }
];

const CACHE_TIME =
  30000;

/* =====================================
   HOOK
===================================== */

export default function useAppData(
  user,
  showToast,
  branchId = null,
  branchReady = false
) {

  const mountedRef =
    useRef(false);

  const requestIdRef =
    useRef(0);

  const abortRef =
    useRef(null);

  const cacheRef =
    useRef({
      data: null,
      time: 0,
      role: null
    });

  const [loading,setLoading] =
    useState(true);

  const [
    refreshing,
    setRefreshing
  ] =
    useState(false);

  const [
    connected,
    setConnected
  ] =
    useState(true);

  const [
    stats,
    setStats
  ] =
    useState(
      createEmptyStats()
    );

  const [statsContextKey, setStatsContextKey] = useState(null);
  const contextKey = `${user?.id ?? "anonymous"}:${String(user?.role || "staff").trim().toLowerCase()}:branch:${Number(branchId) || "none"}`;
  const hasValidBranch = branchReady &&
    Number.isSafeInteger(Number(branchId)) &&
    Number(branchId) > 0;
  const visibleStats = hasValidBranch && statsContextKey === contextKey
    ? stats
    : createEmptyStats();
  const contextLoading = hasValidBranch && statsContextKey !== contextKey;

  /* =====================================
     SAFE SET
  ===================================== */

  const safeSet =
    useCallback(
      (
        setter,
        value
      ) => {

        if(
          mountedRef.current
        ){
          setter(
            value
          );
        }

      },
      []
    );

  /* =====================================
     LOAD
  ===================================== */

  const loadAll =
    useCallback(
      async (
        silent=false
      ) => {

        if (!branchReady || !Number.isSafeInteger(Number(branchId)) || Number(branchId) <= 0) {
          safeSet(setLoading, false);
          return;
        }

        const now = Date.now();
        const roleKey = contextKey;

        /* CACHE */

if (
  !silent &&
  cacheRef.current.data &&
  cacheRef.current.role === roleKey &&
  now - cacheRef.current.time < CACHE_TIME
) {

          safeSet(
            setStats,
            cacheRef.current.data
          );
          safeSet(setStatsContextKey, roleKey);
          safeSet(setLoading, false);

          return;
        }

        const requestId =
          ++requestIdRef.current;

        try{

          abortRef.current
          ?.abort();

          abortRef.current =
            new AbortController();

          if(
            silent
          ){

            safeSet(
              setRefreshing,
              true
            );

          }
          else{

            safeSet(
              setLoading,
              true
            );

          }


          /* race condition */

          if(

            requestId
            !==
            requestIdRef.current

          ){

            return;

          }

const allowed =
  SOURCES.filter(
    (source) =>
      canAccessResource(
        user?.role,
        source.resource
      )
  );

const results =
  await Promise.allSettled(
    allowed.map(
      (source) =>
        api.get(
          source.url,
          {
            signal:
              abortRef.current.signal
          }
        )
    )
  );

          // Ignore results from requests aborted by a newer refresh or by a
          // React StrictMode remount; stale empty data must not replace fresh data.
          if (
            requestId !== requestIdRef.current ||
            !mountedRef.current
          ) {
            return;
          }

          const next =
            createEmptyStats();

          let failed=0;

          results.forEach(

            (
              result,
              index
            )=>{

              const key =
                allowed[
                  index
                ]?.key;

              if(

                result.status
                ===
                "fulfilled"

              ){

                next[key]=

                result.value
                ?.data
                ?.data

                ||

                [];

              }
              else{

                failed++;

                console.error(

                  `Load failed: ${key}`,

                  result.reason

                );

              }

            }

          );

          cacheRef.current = {
            data: next,
            time: Date.now(),
            role: roleKey
          };

          setStatsContextKey(roleKey);

          setStats(
            previous=>{

              if(

                JSON.stringify(
                  previous
                )

                ===

                JSON.stringify(
                  next
                )

              ){

                return previous;

              }

              return next;

            }
          );

          safeSet(
            setConnected,
            true
          );

          if(

            failed>0 &&
            !silent

          ){

            showToast?.(

              `${failed} source(s) failed to load`,

              "warning"

            );

          }

        }
        catch(err){

          if(

            err.name
            !==
            "CanceledError"

          ){

            console.error(
              "AppData error:",
              err
            );

            safeSet(setStats, createEmptyStats());
            safeSet(setStatsContextKey, roleKey);
            safeSet(
              setConnected,
              false
            );

            showToast?.(
              "Failed loading data",
              "error"
            );

          }

        }
        finally{

          safeSet(
            setLoading,
            false
          );

          safeSet(
            setRefreshing,
            false
          );

        }

      },
      [
        user?.id,
        user?.role,
        branchId,
        branchReady,
        showToast,
        safeSet
      ]
    );

  /* =====================================
     ROLE / ACCOUNT CHANGE
  ===================================== */

  useEffect(() => {
    requestIdRef.current += 1;
    abortRef.current?.abort();
    cacheRef.current = { data: null, time: 0, role: null };
    setStats(createEmptyStats());
    setStatsContextKey(null);
    setRefreshing(false);
    setLoading(Boolean(branchReady && branchId));
  }, [user?.id, user?.role, branchId, branchReady]);

  /* =====================================
     INIT
  ===================================== */

  useEffect(()=>{

    mountedRef.current =
      true;

    loadAll();

    return ()=>{

      mountedRef.current =
        false;

      abortRef.current
      ?.abort();

    };

  },[
    loadAll
  ]);

  /* =====================================
     RETURN
  ===================================== */

  return {

    stats: visibleStats,

    loading: loading || contextLoading,

    refreshing,

    connected,

    setConnected,

    reload:
      loadAll,

    loadAll

  };

}
