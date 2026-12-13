import { cp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
const dir=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(dir,".."),www=path.join(dir,"www");
const version=process.env.ANDROID_VERSION_CODE||"1";
if(!/^\d+$/.test(version)||Number(version)<1)throw Error("Invalid Android version");
execFileSync("npm",["run","build"],{cwd:root,stdio:"inherit"});
await rm(www,{recursive:true,force:true});
await cp(path.join(root,"dist"),www,{recursive:true});
let index=await readFile(path.join(www,"index.html"),"utf8");
index=index.replace("<head>",'<head><script>if(!location.hash)location.replace("./v2/index.html");</script>');
await writeFile(path.join(www,"index.html"),index);
await build({entryPoints:[path.join(dir,"bridge.js")],bundle:true,format:"iife",platform:"browser",outfile:path.join(www,"v2","android-bridge.js"),define:{__APP_VERSION__:JSON.stringify(version)}});
const page=path.join(www,"v2","index.html");
let html=await readFile(page,"utf8");
html=html.replace("</head>",'<script src="./android-bridge.js"></script></head>');
await writeFile(page,html);
// Bundle every asset used by the V2 games. Fail the build instead of silently shipping missing assets.
const sounds=["shared_game_start_01.wav","shared_game_start_02.wav","flappy_agitated_bird_01.wav","flappy_point_up_01.wav","shared_game_over_01.wav","shared_point_01.wav","squirrel_rush_jump_01.wav","squirrel_rush_boost_01.wav","squirrel_rush_fall_01.wav"];
const assets=[...sounds.map(s=>"sounds/"+s),"squirrel/forest-run-seamless-v2.png",...["log","moss","branches","rock","autumn"].flatMap(t=>["top","middle","bottom"].map(p=>"squirrel/platforms/"+t+"-"+p+".png"))];
await Promise.all(assets.map(async asset=>{
 const destination=path.join(www,"1v1-assets",asset);
 await mkdir(path.dirname(destination),{recursive:true});
 for(let i=0;i<3;i++){
   try{
     const response=await fetch("https://dynoforce.web.app/1v1-assets/"+asset,{signal:AbortSignal.timeout(30000)});
     if(!response.ok)throw Error("HTTP "+response.status);
     const data=Buffer.from(await response.arrayBuffer());
     if(!data.length||response.headers.get("content-type")?.includes("text/html"))throw Error("Invalid asset");
     await writeFile(destination,data);return;
   }catch(e){if(i===2)throw Error("Cannot bundle "+asset+": "+e.message);}
 }
}));
console.log("Packaged offline web assets, version "+version);
