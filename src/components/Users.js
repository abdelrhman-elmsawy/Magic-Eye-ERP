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
  Users as UsersIcon,
  Eye,
  EyeOff,
  Activity,
  Crown
} from "lucide-react";

import {
 formatDate
}
from "../utils/dates";

/* =====================================
HELPERS
===================================== */

const formatter =
new Intl.DateTimeFormat(
"en-US",
{
dateStyle:"medium",
timeStyle:"short"
}
);

const VALID_ROLES=[
"staff",
"admin"
];

/* =====================================
COMPONENT
===================================== */

export default function Users({

users=[],
user,
addUser,
updateUser,
deleteUser,
resetPassword

}){

const isAdmin=[

"admin",
"owner",
"superadmin"

].includes(
user?.role
);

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
x.last_seen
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

VALID_ROLES.includes(
item.role
)

?

item.role

:

"staff"

});

setOpen(
true
);

}

async function save(){

const username=
form.username
.trim();

if(
!username
){

alert(
"Username required"
);

return;

}

if(

!editMode &&

form.password
.length<8

){

alert(
"Password minimum 8 characters"
);

return;

}

const exists=

users.some(

x=>

x.username
?.toLowerCase()

===

username
.toLowerCase()

&&

x.id
!==currentId

);

if(
exists
){

alert(
"Username already exists"
);

return;

}

try{

setLoading(
true
);

if(
editMode
){

await updateUser?.(

currentId,

form

);

}
else{

await addUser?.(
form
);

}

setOpen(
false
);

resetForm();

}
finally{

setLoading(
false
);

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

async function resetPass(
id
){

const ok=
window.confirm(
"Reset password?"
);

if(
!ok)
return;

await resetPassword?.(
id
);

}

/* =====================================
UI
===================================== */

function Card({

title,
value,
icon

}){

return(

<div className="rounded-3xl border border-white/10 bg-white/5 p-5">

<div className="flex items-center justify-between">

<div>

<p className="text-sm text-slate-400">
{title}
</p>

<h3 className="text-2xl font-bold mt-2">
{value}
</h3>

</div>

<div className="w-12 h-12 rounded-2xl bg-indigo-600/20 grid place-items-center">

{icon}

</div>

</div>

</div>

);

}

/* بقية JSX الحالية تبقى كما هي */

return (
<div className="space-y-6">

<Card
title="Users"
value={users.length}
icon={<UsersIcon size={20}/>}
/>

<Card
title="Admins"
value={stats.admins}
icon={<Shield size={20}/>}
/>

<Card
title="Staff"
value={stats.staff}
icon={<User size={20}/>}
/>

<Card
title="Active"
value={stats.active}
icon={<Activity size={20}/>}
/>

</div>
);

}