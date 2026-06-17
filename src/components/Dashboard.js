import {
  useMemo
} from "react";

import {
  Wallet,
  TrendingUp,
  CreditCard,
  AlertTriangle,
  Trophy,
  Receipt,
  ArrowUpRight
} from "lucide-react";

import { money }
from "../utils/money";

import {
 formatDate
}
from "../utils/dates";
import { money } from "../utils/money";
import { formatDate, todayDate } from "../utils/dates";
/* =====================================
   HELPERS
===================================== */

function Card({
title,
value,
icon,
sub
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

{sub&&(

<p className="text-xs text-slate-500 mt-2">
{sub}
</p>

)}

</div>

<div className="w-12 h-12 rounded-2xl bg-indigo-600/20 flex items-center justify-center">

{icon}

</div>

</div>

</div>

);

}

function Section({
title,
children
}){

return(

<div className="rounded-3xl border border-white/10 bg-white/5 p-5">

<h3 className="text-lg font-semibold mb-4">

{title}

</h3>

{children}

</div>

);

}

/* =====================================
   COMPONENT
===================================== */

export default function Dashboard({

sales=[],
products=[],
purchases=[],
customers=[],
installments=[]

}){

const now=
useMemo(
()=>todayDate(),
[]
);

String(x.created_at).slice(0, 10) === now.today
String(x.created_at).slice(0, 7) === now.month

/* =====================================
   STATS
===================================== */

const stats=
useMemo(()=>{

const todaySales=
sales.filter(

x=>

String(
x.created_at||
""
)
.slice(
0,
10
)
===
now.today

);

const monthSales=
sales.filter(

x=>

String(
x.created_at||
""
)
.slice(
0,
7
)
===
now.month

);

const revenueToday=
todaySales.reduce(

(sum,x)=>

sum+

Number(
x.total||
0
),

0

);

const revenueMonth=
monthSales.reduce(

(sum,x)=>

sum+

Number(
x.total||
0
),

0

);

const profitToday=
todaySales.reduce(

(sum,x)=>

sum+

Number(
x.profit||
0
),

0

);

const purchasesTotal=
purchases.reduce(

(sum,x)=>

sum+

Number(
x.total||
0
),

0

);

const stockValue=
products.reduce(

(sum,x)=>

sum+

(
Number(
x.price||
0
)
*
Number(
x.quantity||
0
)
),

0

);

const lowStock=
products.filter(

x=>

Number(
x.quantity||
0
)

<=

Number(
x.min_quantity||
3
)

);

const pending=
installments.reduce(

(sum,x)=>

sum+

Number(
x.remaining||
0
),

0

);

return{

revenueToday,
revenueMonth,
profitToday,
purchasesTotal,
stockValue,
lowStock,
pending

};

},[
sales,
products,
purchases,
installments,
now
]);

/* =====================================
RECENT SALES
===================================== */

const recentSales=
useMemo(()=>{

return sales

.slice()

.sort(

(a,b)=>

new Date(
b.created_at
)

-

new Date(
a.created_at
)

)

.slice(
0,
6
);

},[
sales
]);

/* =====================================
TOP PRODUCTS
===================================== */

const topProducts=
useMemo(()=>{

const map={};

sales.forEach(
x=>{

const key=
x.product_name
||
"Unknown";

map[key]=
(
map[key]
||
0
)
+
Number(
x.quantity||
0
);

}
);

return Object.entries(
map
)
.sort(
(a,b)=>
b[1]-a[1]
)
.slice(
0,
5
);

},[
sales
]);

/* =====================================
WEEK GRAPH
===================================== */

const bars=
useMemo(()=>{

const days=
[0,0,0,0,0,0,0];

sales.forEach(
sale=>{

const d=
new Date(
sale.created_at
);

const day=
d.getDay();

days[day]+=

Number(
sale.total||
0
);

});

const max=
Math.max(
...days,
1
);

return days.map(
x=>
(
x/max
)
*
100
);

},[
sales
]);

/* =====================================
RENDER
===================================== */

return (

<div className="space-y-6">

<div>

<h1 className="text-3xl font-bold">
Dashboard
</h1>

<p className="text-slate-400 mt-1">
Live business overview
</p>

</div>

<div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">

<Card
title="Today Revenue"
value={money(
stats.revenueToday
)}
sub="Current day sales"
icon={<Wallet size={20}/>}
/>

<Card
title="Today Profit"
value={money(
stats.profitToday
)}
sub="Net earnings"
icon={<TrendingUp size={20}/>}
/>

<Card
title="Monthly Revenue"
value={money(
stats.revenueMonth
)}
sub="Current month"
icon={<Receipt size={20}/>}
/>

<Card
title="Pending Installments"
value={money(
stats.pending
)}
sub="Remaining balance"
icon={<CreditCard size={20}/>}
/>

</div>

{/* بقية JSX كما هو بدون تغيير */}

</div>

);

}