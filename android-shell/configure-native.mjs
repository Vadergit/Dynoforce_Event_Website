import {cp, mkdir,readFile,writeFile} from "node:fs/promises";
import path from "node:path";
import {fileURLToPath} from "node:url";
const dir=path.dirname(fileURLToPath(import.meta.url));
const app=path.join(dir,"android/app");
const java=path.join(app,"src/main/java/ch/dynoforce/event");
await mkdir(java,{recursive:true});
for(const file of ["MainActivity.java","EventDevicePlugin.java"])await cp(path.join(dir,"native",file),path.join(java,file));
const manifest=path.join(app,"src/main/AndroidManifest.xml");
let xml=await readFile(manifest,"utf8");
xml=xml.replace(/@mipmap\/ic_launcher(?:_round)?/g,"@drawable/event_icon");
xml=xml.replace("<application","<application android:allowBackup=\"false\"").replace(/ android:allowBackup="true"/g,"");
if(!xml.includes('android.permission.BLUETOOTH_SCAN'))xml=xml.replace("</manifest>",`
    <uses-permission android:name="android.permission.BLUETOOTH_SCAN" android:usesPermissionFlags="neverForLocation" />
    <uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />
    <uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />
    <uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30" />
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" android:maxSdkVersion="30" />
    <uses-feature android:name="android.hardware.bluetooth_le" android:required="true" />
</manifest>`);
await writeFile(manifest,xml);
const drawable=path.join(app,"src/main/res/drawable");await mkdir(drawable,{recursive:true});
await cp(path.join(dir,"www/dynoforce-icon.png"),path.join(drawable,"event_icon.png"));
const gradle=path.join(app,"build.gradle");
let text=await readFile(gradle,"utf8");
const code=process.env.ANDROID_VERSION_CODE||"1";
if(!/^\d+$/.test(code))throw Error("Invalid version code");
text=text.replace(/versionCode\s+\d+/,"versionCode "+code).replace(/versionName\s+"[^"]+"/,'versionName "1.0.'+code+'"');
await writeFile(gradle,text);
