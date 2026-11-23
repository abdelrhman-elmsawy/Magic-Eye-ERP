import {
  useState,
  useCallback,
  useEffect,
  useRef
} from "react";

import api from "../api";

import {
  canAccess
} from "../utils/permissions";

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
    page: "products",
    url: "/products?limit=500",
    key: "products"
  },
  {
    page: "sales",
    url: "/sales",
    key: "sales"
  },
  {
    page: "purchases",
    url: "/purchases",
    key: "purchases"
  },
  {
    page: "customers",
    url: "/customers",
    key: "customers"
  },
  {
    page: "suppliers",
    url: "/suppliers",
    key: "suppliers"
  },
  {
    page: "users",
    url: "/users",
    key: "users"
  },
  {
    page: "installments",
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
  showToast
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
      time: 0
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

        const now =
          Date.now();

        /* CACHE */

if (
  !silent &&
  cacheRef.current.data &&
  now - cacheRef.current.time < CACHE_TIME
) {

          safeSet(
            setStats,
            cacheRef.current.data
          );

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
      canAccess(
        user?.role,
        source.page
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

            time:
            Date.now()

          };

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
        user?.role,
        showToast,
        safeSet
      ]
    );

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

    stats,

    loading,

    refreshing,

    connected,

    setConnected,

    reload:
      loadAll,

    loadAll

  };

}
