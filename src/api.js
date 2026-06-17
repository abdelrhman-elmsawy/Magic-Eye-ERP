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

  const env =
    process.env
      .REACT_APP_API_URL;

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
    protocol ===
    "file:"
  ) {

    return "http://localhost:5000/api";

  }

  /* Local */

  if (
    LOCAL_HOSTS.includes(
      hostname
    )
  ) {

    return "http://localhost:5000/api";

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

}

function redirectToLogin(){

  if(
    window.location
    .pathname !==
    "/login"
  ){

    window.location.replace(
      "/login"
    );

  }

}

async function logout(){

  try{

    await api.post(
      "/auth/logout",
      null,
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

  redirectToLogin();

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

api.interceptors.request.use(

(config)=>{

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

const status=
error?.response
?.status;

const config=
error.config
||{};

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
!config._skipAuthLogout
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

process.env
.NODE_ENV !==
"production"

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
