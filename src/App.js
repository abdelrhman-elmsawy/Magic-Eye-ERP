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

/* =====================================
   LAZY IMPORTS
===================================== */

const LoginPage =
lazy(
()=>import(
"./pages/LoginPage"
)
);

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

window.location
.protocol

===

"file:"

);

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

const[
user,
setUser
]=
useState(
getStoredUser()
);

const[
theme,
setTheme
]=
useState(

localStorage.getItem(
"theme"
)

||

getSystemTheme()

);

const[
language,
setLanguage
]=
useState(

localStorage.getItem(
"language"
)

||

"en"

);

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

/* THEME */

useEffect(()=>{

const root=
document.documentElement;

root.classList.remove(
"dark",
"light"
);

root.classList.add(
theme
);

localStorage.setItem(
"theme",
theme
);

},[
theme
]);

/* LANGUAGE */

useEffect(()=>{

const root=
document.documentElement;

root.lang=
language;

root.dir=

language==="ar"

?

"rtl"

:

"ltr";

localStorage.setItem(
"language",
language
);

},[
language
]);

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

const res=

await api.get(
"/auth/me",
{
signal:
controller.signal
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
path="/login"
element={

user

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
/>

}
/>

<Route
path="/*"
element={

user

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