"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const fav=require("../customer-favorites.js");
const read=p=>fs.readFileSync(path.join(__dirname,"..",p),"utf8");
const catalog=[{id:"sac",name:"Saç Kesimi"},{id:"sakal",name:"Sakal Tıraşı"},{id:"vip",name:"VIP"}];
function storage(){
 const map=new Map();
 return {getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
}
test("Only valid distinct service ids are remembered, never sensitive booking details",()=>{
 const mem=storage();
 assert.equal(fav.write(["sac","sac","missing","sakal"],catalog,mem),true);
 assert.deepEqual(fav.read(catalog,mem),["sac","sakal"]);
 const serialized=mem.getItem(fav.storageKey);
 assert.doesNotMatch(serialized,/phone|name|appointment|guest|date|time/i);
 assert.equal(fav.write([],catalog,mem),true);
 assert.deepEqual(fav.read(catalog,mem),[]);
});
test("Unavailable storage and malformed favorite data do not break booking",()=>{
 const bad={getItem:()=>{throw Error("blocked")},setItem:()=>{throw Error("blocked")},removeItem:()=>{throw Error("blocked")}};
 assert.deepEqual(fav.read(catalog,bad),[]);
 assert.equal(fav.write(["sac"],catalog,bad),false);
 const mem=storage();mem.setItem(fav.storageKey,"{");
 assert.deepEqual(fav.read(catalog,mem),[]);
 mem.setItem(fav.storageKey,JSON.stringify({version:2,ids:["sac"]}));
 assert.deepEqual(fav.read(catalog,mem),[]);
});
test("Booking favorite actions are optional and keep URL deep-link precedence",()=>{
 const html=read("booking.html"),js=read("booking-v2.js"),home=read("index.html"),site=read("site.js");
 for(const id of ["favoriteApply","favoriteSave","favoriteRemove","favoriteInfo"])
  assert.ok(html.includes('id="'+id+'"'),id);
 const favoritesScript=html.indexOf('src="./customer-favorites.js?');
 const bookingScript=html.indexOf('src="./booking-v2.js?');
 assert.ok(favoritesScript>=0&&bookingScript>favoritesScript);
 assert.ok(home.indexOf("customer-favorites.js?v=1")<home.indexOf("site.js?v=nevista-favorites-1"));
 assert.match(js,/function favoriteApply\(/);
 assert.match(js,/function favoriteSave\(/);
 assert.match(js,/function favoriteRemove\(/);
 assert.match(js,/requestedService=new URLSearchParams\(location.search\).get\("hizmet"\)/);
 assert.match(site,/favoriteReturnLink/);
 assert.match(site,/encodeURIComponent\(savedFavoriteIds.join\(","\)\)/);
 assert.doesNotThrow(()=>new Function(js));
 assert.doesNotThrow(()=>new Function(site));
});
