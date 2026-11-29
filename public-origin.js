export function resolvePublicAppOrigin(value,{production=false,port=3000}={}){
 const raw=String(value||"").trim();
 if(!raw){
  if(production) throw new Error("PUBLIC_APP_URL is required in production.");
  return `http://localhost:${port}`;
 }
 let parsed;
 try{ parsed=new URL(raw); }catch{ throw new Error("PUBLIC_APP_URL must be an absolute URL."); }
 if(!["http:","https:"].includes(parsed.protocol) || parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname!=="/"){
  throw new Error("PUBLIC_APP_URL must be a clean HTTP(S) origin without credentials, path, query, or fragment.");
 }
 if(production && parsed.protocol!=="https:") throw new Error("PUBLIC_APP_URL must use HTTPS in production.");
 return parsed.origin;
}
