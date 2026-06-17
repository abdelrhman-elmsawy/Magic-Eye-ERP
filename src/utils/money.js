const currency=
new Intl.NumberFormat(
"en-US",
{
style:"currency",
currency:"EGP"
}
);

export function money(v){

return currency.format(
Number(v)||0
);

}