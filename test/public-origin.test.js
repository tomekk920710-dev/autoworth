import test from "node:test";
import assert from "node:assert/strict";
import {resolvePublicAppOrigin} from "../public-origin.js";

test("production requires an explicit public app URL",()=>{
 assert.throws(()=>resolvePublicAppOrigin("",{production:true}),/required in production/);
});
test("production accepts a clean HTTPS origin and normalizes trailing slash",()=>{
 assert.equal(resolvePublicAppOrigin("https://app.example.com/",{production:true}),"https://app.example.com");
});
test("production rejects HTTP URLs",()=>{
 assert.throws(()=>resolvePublicAppOrigin("http://app.example.com",{production:true}),/HTTPS/);
});
test("rejects credentials, paths, queries and fragments",()=>{
 for(const value of ["https://user:pass@app.example.com","https://app.example.com/path","https://app.example.com/?x=1","https://app.example.com/#x"]){
  assert.throws(()=>resolvePublicAppOrigin(value,{production:true}));
 }
});
test("development has a localhost fallback and accepts configured HTTP",()=>{
 assert.equal(resolvePublicAppOrigin("",{production:false,port:3456}),"http://localhost:3456");
 assert.equal(resolvePublicAppOrigin("http://localhost:3000",{production:false}),"http://localhost:3000");
});
