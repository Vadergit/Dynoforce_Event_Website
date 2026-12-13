import {existsSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import path from "node:path";
const dir=path.dirname(fileURLToPath(import.meta.url));
if(!existsSync(path.join(dir,"android/gradlew")))execFileSync("npx",["cap","add","android"],{cwd:dir,stdio:"inherit"});
execFileSync(process.execPath,["configure-native.mjs"],{cwd:dir,stdio:"inherit"});
