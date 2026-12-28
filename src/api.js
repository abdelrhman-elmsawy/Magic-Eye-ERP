import axios from "axios";

/* =====================================
   CONFIG
===================================== */

const LOCAL_HOSTS = [
  "localhost",
  "127.0.0.1"
];

const REQUEST_TIMEOUT =
  20000;

const MAX_RETRIES = 1;

/* =====================================
   BASE URL
===================================== */

function getBaseURL() {

  const runtimeBase = window.magicEye?.apiBaseUrl;
  if (runtimeBase) return runtimeBase;

  const env =
    import.meta.env.VITE_API_URL;

  if (env) {
    return env;
  }

  const {
    hostname,
    protocol,
    origin
  } = window.location;

  /* Electron */

  if (
    protocol === "file:" ||
    protocol === "magic-eye:"
  ) {

    return "http://127.0.0.1:5000/api";

  }

  /* Local */

  if (
    LOCAL_HOSTS.includes(
      hostname
    )
  ) {

    return "http://127.0.0.1:5000/api";

  }

  /* Production */

  return `${origin}/api`;

}

/* =====================================
   AXIOS INSTANCE
===================================== */

const api = axios.create({

  baseURL:
    getBaseURL(),

  timeout:
    REQUEST_TIMEOUT,

  withCredentials:
    true,

  headers:{

    "Content-Type":
    "application/json"

  }

});

/* =====================================
   HELPERS
===================================== */

function toast(
  message,
  type="info"
){

  try{

    window.dispatchEvent(

      new CustomEvent(
        "app-toast",
        {

          detail:{

            message,
            type

          }

        }
      )

    );

  }
  catch{}

}

function clearSession(){

  localStorage.removeItem(
    "user"
  );
  localStorage.removeItem(
    "token"
  );
  localStorage.removeItem(
    "selected_branch_id"
  );

}

async function logout(){

  try{

    await api.post(
      "/auth/logout",
      {},
      {
        _skipAuthLogout:
        true
      }
    );

  }
  catch{}

  clearSession();

  try{

    window.dispatchEvent(

      new CustomEvent(
        "app-logout"
      )

    );

  }
  catch{}

}

function sleep(ms){

  return new Promise(
    resolve=>
      setTimeout(
        resolve,
        ms
      )
  );

}

/* =====================================
   REQUEST INTERCEPTOR
===================================== */

let cachedCsrfToken = null;
const UNSAFE_HTTP_METHODS = new Set(["post", "put", "patch", "delete"]);

async function ensureCsrfToken() {
  if (cachedCsrfToken) return cachedCsrfToken;
  try {
    const res = await axios.get(`${getBaseURL()}/csrf-token`, { withCredentials: true });
    const token = res?.data?.csrfToken;
    if (typeof token === "string" && token) {
      cachedCsrfToken = token;
      return token;
    }
  } catch {}
  return null;
}

api.interceptors.request.use(

async (config)=>{

   const token = localStorage.getItem("token");
   config.headers = config.headers || {};
   if (token) {
     config.headers.Authorization = `Bearer ${token}`;
   } else if (UNSAFE_HTTP_METHODS.has(String(config.method || "").toLowerCase())) {
     const csrfToken = await ensureCsrfToken();
     if (csrfToken) {
       config.headers["x-csrf-token"] = csrfToken;
     }
   }

   try {
     const storedUser = JSON.parse(localStorage.getItem("user") || "{}");
     const role = String(storedUser?.role || "").trim().toLowerCase();
     const canSelectBranch = role === "owner" || role === "superadmin";
     const selectedBranchId = Number(localStorage.getItem("selected_branch_id"));

     if (canSelectBranch && Number.isSafeInteger(selectedBranchId) && selectedBranchId > 0) {
       config.headers["X-Branch-Id"] = String(selectedBranchId);
     } else {
       delete config.headers["X-Branch-Id"];
     }
   } catch {
     delete config.headers["X-Branch-Id"];
   }

   config.metadata={

      start:
      Date.now()

   };

   return config;

},

(error)=>
Promise.reject(
   error
)

);

/* =====================================
   RESPONSE INTERCEPTOR
===================================== */

api.interceptors.response.use(

(response)=>response,

async(error)=>{

/* CANCELLED REQUEST */

if(
axios.isCancel(error) ||
error.code === "ERR_CANCELED"
){
return Promise.reject(error);
}

const status=
error?.response
?.status;

const config=
error.config
||{};

const requestPath = String(config.url || "")
  .split("?")[0]
  .replace(/\/+$/, "");
const isLoginRequest =
  requestPath === "auth/login" ||
  requestPath.endsWith("/auth/login");

/* TIMEOUT */

if(
error.code===
"ECONNABORTED"
){

toast(
"Request timeout",
"error"
);

return Promise.reject(
error
);

}

/* SERVER OFFLINE */

if(
!error.response
){

toast(
"Cannot connect to server",
"error"
);

return Promise.reject(
error
);

}

/* UNAUTHORIZED */

if(
status===401 &&
!config._skipAuthLogout &&
!isLoginRequest
){

toast(
"Session expired",
"warning"
);

await logout();

return Promise.reject(
error
);

}

/* RETRY */

if(

status===429 &&

(
config._retryCount
||0
)
<
MAX_RETRIES

){

config._retryCount=

(
config._retryCount
||0
)
+1;

toast(
"Retrying request",
"warning"
);

await sleep(
1500
);

return api(
config
);

}

/* CLIENT ERRORS */

if(
status===400
){

toast(

error.response
?.data
?.message ||

"Invalid data",

"warning"

);

}

if(
status===403
){

toast(
"Access denied",
"warning"
);

}

if(
status===404
){

toast(
"Resource not found",
"warning"
);

}

/* SERVER ERRORS */

if(
status>=500
){

toast(
"Server error",
"error"
);

}

/* DEV LOGS */

if(

import.meta.env.DEV &&
!(status === 401 && config._skipAuthLogout)

){

console.error(

"API Error:",

{

status,

url:
config.url,

method:
config.method,

data:
error.response
?.data

}

);

}

return Promise.reject(
error
);

}

);

/* =====================================
   EXPORT
===================================== */

export default api;
