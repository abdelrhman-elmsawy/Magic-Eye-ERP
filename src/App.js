import {
  BrowserRouter,
  HashRouter,
  Routes,
  Route,
  Navigate
} from "react-router-dom";

import {
  useEffect,
  useMemo,
  useState,
  Suspense,
  lazy
} from "react";

import MainLayout from "./layouts/MainLayout";

import ErrorBoundary from "./components/ErrorBoundary";

import api from "./api";
import { applyTheme, applyPalette, readPalette } from "./utils/theme";
import { applyArabicTranslations } from "./utils/localization";

/* =====================================
   LAZY IMPORTS
===================================== */

const LoginPage =
lazy(
()=>import(
"./pages/LoginPage"
)
);

const SetupWizardPage = lazy(() => import("./pages/SetupWizardPage"));
const SignupPage = lazy(() => import("./pages/SignupPage"));

/* =====================================
   HELPERS
===================================== */

function getStoredUser(){

try{

return JSON.parse(

localStorage.getItem(
"user"
)

)||null;

}
catch{

return null;

}

}

function isElectron(){

return (

[
"file:",
"magic-eye:"
].includes(
window.location.protocol

));

}

function getSystemTheme(){

return window
.matchMedia(

"(prefers-color-scheme: dark)"

)

.matches

?

"dark"

:

"light";

}

function readUserPreferences(userId) {
  const key = `magic_eye_preferences:${userId ?? "guest"}`;
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(key) || "null");
  } catch {}

  if (saved && typeof saved === "object") {
    return {
      theme: ["dark", "light"].includes(saved.theme) ? saved.theme : getSystemTheme(),
      language: ["ar", "en"].includes(saved.language) ? saved.language : "ar"
    };
  }

  const migrated = localStorage.getItem("magic_eye_preferences_migrated") === "true";
  const legacyTheme = migrated ? null : localStorage.getItem("theme");
  const legacyLanguage = migrated ? null : localStorage.getItem("language");
  return {
    theme: ["dark", "light"].includes(legacyTheme) ? legacyTheme : getSystemTheme(),
    language: ["ar", "en"].includes(legacyLanguage) ? legacyLanguage : "ar"
  };
}

/* =====================================
   LOADING
===================================== */

function LoadingScreen(){

return(

<div className="min-h-screen flex items-center justify-center bg-slate-950 text-white">

<div className="animate-pulse text-lg font-medium">

Loading Magic Eye ERP...

</div>

</div>

);

}

/* =====================================
APP
===================================== */

export default function App(){

const[
booting,
setBooting
]=
useState(
true
);

const [needsSetup, setNeedsSetup] = useState(false);
const [saasMode, setSaasMode] = useState(false);

const[
user,
setUser
]=
useState(
getStoredUser()
);

const [preferences, setPreferences] = useState(() => {
  const initialUser = getStoredUser();
  return {
    userId: String(initialUser?.id ?? "guest"),
    ...readUserPreferences(initialUser?.id)
  };
});

const theme = preferences.theme;
const language = preferences.language;

function setTheme(value) {
  setPreferences((current) => ({
    ...current,
    theme: typeof value === "function" ? value(current.theme) : value
  }));
}

function setLanguage(value) {
  setPreferences((current) => ({
    ...current,
    language: typeof value === "function" ? value(current.language) : value
  }));
}

const Router=
useMemo(

()=>

isElectron()

?

HashRouter

:

BrowserRouter

,

[]

);

/* Load the selected account's preferences when the authenticated user changes. */
useEffect(() => {
  const nextUserId = String(user?.id ?? "guest");
  setPreferences((current) => {
    if (current.userId === nextUserId) return current;
    return {
      userId: nextUserId,
      ...readUserPreferences(user?.id)
    };
  });
}, [user?.id]);

/* Apply appearance globally, but persist it under the signed-in account only. */
useEffect(() => {
  const currentUserId = String(user?.id ?? "guest");
  if (preferences.userId !== currentUserId) return;

  applyTheme(preferences.theme === "dark");
  applyPalette(readPalette(user?.id), user?.id);
  const root = document.documentElement;
  root.lang = preferences.language;
  root.dir = preferences.language === "ar" ? "rtl" : "ltr";

  if (user?.id != null) {
    localStorage.setItem(
      `magic_eye_preferences:${user.id}`,
      JSON.stringify({
        theme: preferences.theme,
        language: preferences.language
      })
    );
    localStorage.setItem("magic_eye_preferences_migrated", "true");
    localStorage.setItem("theme", preferences.theme);
    localStorage.setItem("language", preferences.language);
  }
}, [preferences, user?.id]);

/* Keep visible interface copy in sync with the selected language, including lazy pages. */
useEffect(()=>{
const root=document.getElementById("root");
if(!root) return;
const translateSubtree=applyArabicTranslations(language,root);
// Only observe DOM mutations when Arabic translation is active.
if(language!=="ar") return;
const pending=new Set();
let rafId=0;
const flush=()=>{
rafId=0;
pending.forEach(node=>{
if(node.isConnected) translateSubtree(node);
});
pending.clear();
};
const schedule=(node)=>{
if(!node) return;
pending.add(node);
if(!rafId) rafId=window.requestAnimationFrame(flush);
};
const observer=new MutationObserver(records=>{
for(const record of records){
if(record.type==="characterData"||record.type==="attributes") schedule(record.target);
else record.addedNodes.forEach(schedule);
}
});
observer.observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:["placeholder","title","aria-label"]});
return()=>{
observer.disconnect();
if(rafId) window.cancelAnimationFrame(rafId);
pending.clear();
};
},[language]);

/* EVENTS */

useEffect(()=>{

const logoutHandler=
()=>{

setUser(
null
);

localStorage.removeItem(
"user"
);
        localStorage.removeItem(
          "token"
        );

};

window.addEventListener(
"app-logout",
logoutHandler
);

return()=>{

window.removeEventListener(
"app-logout",
logoutHandler
);

};

},[]);

/* AUTH BOOT */

useEffect(()=>{

const controller=
new AbortController();

async function boot(){

try{
  try {
    const setupRes = await api.get("/setup/status", {
      signal: controller.signal,
      _skipAuthLogout: true
    });
    if (setupRes?.data?.saasMode) {
      setSaasMode(true);
    }
    if (setupRes?.data?.needsSetup === true) {
      setNeedsSetup(true);
      setUser(null);
      localStorage.removeItem("user");
      localStorage.removeItem("token");
      return;
    }
  } catch {}

const res=

await api.get(
"/auth/me",
{
    signal:
    controller.signal,
    _skipAuthLogout: true
}
);

const safeUser=

res.data
?.user

||

null;

setUser(
safeUser
);

localStorage.setItem(

"user",

JSON.stringify(
safeUser
)

);

}
catch(err){

if(
err.name
!=="CanceledError"
){

localStorage.removeItem(
"user"
);

if (
err.response?.status === 401 ||
err.response?.status === 403
) {
localStorage.removeItem(
"token"
);
}

setUser(
null
);

}

}
finally{

setBooting(
false
);

}

}

boot();

return()=>{

controller.abort();

};

},[]);

if(
booting
){

return(
<LoadingScreen/>
);

}

return(

<ErrorBoundary>

<Router>

<Suspense
fallback={
<LoadingScreen/>
}
>

<Routes>

<Route
path="/setup"
element={
  needsSetup ? (
    <SetupWizardPage
      setUser={setUser}
      setNeedsSetup={setNeedsSetup}
      language={language}
      setLanguage={setLanguage}
      theme={theme}
      setTheme={setTheme}
    />
  ) : (
    <Navigate to={user ? "/" : "/login"} replace />
  )
}
/>

<Route
path="/signup"
element={
  user ? (
    <Navigate to="/" replace />
  ) : (
    <SignupPage
      setUser={setUser}
      language={language}
      setLanguage={setLanguage}
    />
  )
}
/>

<Route
path="/login"
element={

needsSetup ? (
  <Navigate to="/setup" replace />
) : user

?

<Navigate
to="/"
replace
/>

:

<LoginPage
setUser={
setUser
}
saasMode={saasMode}
/>

}
/>

<Route
path="/*"
element={

needsSetup ? (
  <Navigate to="/setup" replace />
) : user

?

<MainLayout

user={
user
}

setUser={
setUser
}

theme={
theme
}

setTheme={
setTheme
}

language={
language
}

setLanguage={
setLanguage
}

saasMode={saasMode}

/>

:

<Navigate
to="/login"
replace
/>

}
/>

</Routes>

</Suspense>

</Router>

</ErrorBoundary>

);

}
