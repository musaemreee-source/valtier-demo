"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const read=p=>fs.readFileSync(path.join(__dirname,"..",p),"utf8");
test("Desktop hero contains fully functional quick-booking form linked to actual catalog",()=>{
 const html=read("index.html"),js=read("site.js");
 for(const id of ["heroQuickForm","heroQuickService","heroQuickBarber"]){
  assert.ok(html.includes('id="'+id+'"'),id);
 }
 assert.match(js,/for\(const service of cfg\.services\)/);
 assert.match(js,/for\(const master of cfg\.masters\)/);
 assert.match(js,/params\.set\("usta",quickBarber\.value\)/);
 assert.match(js,/new URLSearchParams\(\{hizmet:quickService\.value\}\)/);
 assert.match(js,/location\.assign\("\.\/booking\.html\?"\+params\.toString\(\)\)/);
 assert.match(html,/Bu bir randevu talebidir; kesin saat salon teyidine bağlıdır/);
 assert.doesNotThrow(()=>new Function(js));
});
test("Services precede optional tools and adviser, avoiding an empty first desktop scroll",()=>{
 const html=read("index.html");
 const services=html.indexOf('<section id="hizmetler"');
 const tools=html.indexOf('<div class="customer-tools container"');
 const adviser=html.indexOf('<section id="stil-danismani"');
 const masters=html.indexOf('<section id="ustalar"');
 assert.ok(services>=0&&tools>services&&adviser>tools&&masters>adviser);
 assert.ok(html.includes('<section class="passport-promo'));
 assert.ok(html.includes('<section class="archive-promo'));
});
test("Wide desktop has two-column hero, wider layout and no fabricated photography",()=>{
 const html=read("index.html"),css=read("style.css");
 assert.match(css,/@media\(min-width:1024px\)/);
 assert.match(css,/grid-template-columns:minmax\(0,1fr\) minmax\(325px,390px\)/);
 assert.match(css,/hero-content>\.hero-quick\{grid-column:2/);
 assert.match(css,/\.customer-tools\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(css,/@media\(max-width:690px\)/);
 assert.match(html,/hero--no-photo/);
 assert.doesNotMatch(html,/<img[^>]*src="https?:\/\//i);
});
