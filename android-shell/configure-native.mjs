import {cp, mkdir,readFile,writeFile} from "node:fs/promises";
import path from "node:path";
import {fileURLToPath} from "node:url";
const dir=path.dirname(fileURLToPath(import.meta.url));
const app=path.join(dir,"android/app");
const java=path.join(app,"src/main/java/ch/dynoforce/event");
await mkdir(java,{recursive:true});
for(const file of ["MainActivity.java","EventDevicePlugin.java","EventUpdate.java"])await cp(path.join(dir,"native",file),path.join(java,file));
const manifest=path.join(app,"src/main/AndroidManifest.xml");
let xml=await readFile(manifest,"utf8");
xml=xml.replace(/@mipmap\/ic_launcher(?:_round)?/g,"@drawable/event_icon");
xml=xml.replace(/\sandroid:allowBackup="[^"]*"/g,"").replace("<application","<application android:allowBackup=\"false\"");
if(!xml.includes('android.permission.BLUETOOTH_SCAN'))xml=xml.replace("</manifest>",`
    <uses-permission android:name="android.permission.BLUETOOTH_SCAN" android:usesPermissionFlags="neverForLocation" />
    <uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />
    <uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />
    <uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30" />
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" android:maxSdkVersion="30" />
    <uses-feature android:name="android.hardware.bluetooth_le" android:required="true" />
</manifest>`);
// Android launches the selected HOME activity at startup and on Home presses.
if(!xml.includes('android.intent.category.HOME')){
  const main=/(<activity\b[^>]*android:name="(?:ch\.dynoforce\.event)?\.MainActivity"[^>]*>)/;
  if(!main.test(xml))throw Error("MainActivity missing from Android manifest");
  xml=xml.replace(main,`$1
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.HOME" />
                <category android:name="android.intent.category.DEFAULT" />
            </intent-filter>`);
}
if(!xml.includes('android.permission.REQUEST_INSTALL_PACKAGES')){
  xml=xml.replace("</application>",`
    <receiver android:name=".EventUpdate" android:exported="false">
      <intent-filter><action android:name="android.intent.action.MY_PACKAGE_REPLACED" /></intent-filter>
    </receiver>
  </application>
  <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />
  <uses-permission android:name="android.permission.UPDATE_PACKAGES_WITHOUT_USER_ACTION" />`);
}
await writeFile(manifest,xml);
const drawable=path.join(app,"src/main/res/drawable");await mkdir(drawable,{recursive:true});
await cp(path.join(dir,"www/dynoforce-icon.png"),path.join(drawable,"event_icon.png"));
const gradle=path.join(app,"build.gradle");
let text=await readFile(gradle,"utf8");
const code=process.env.ANDROID_VERSION_CODE||"1";
if(!/^\d+$/.test(code))throw Error("Invalid version code");
text=text.replace(/versionCode\s+\d+/,"versionCode "+code).replace(/versionName\s+"[^"]+"/,'versionName "1.0.'+code+'"');
// Stable release signing uses private CI secrets.
if(!text.includes("EVENT_ANDROID_KEYSTORE")){
  text+=`
android {
    signingConfigs {
        eventRelease {
            if (System.getenv("EVENT_ANDROID_KEYSTORE")) {
                storeFile file(System.getenv("EVENT_ANDROID_KEYSTORE"))
                storePassword System.getenv("EVENT_ANDROID_STORE_PASSWORD")
                keyAlias System.getenv("EVENT_ANDROID_KEY_ALIAS")
                keyPassword System.getenv("EVENT_ANDROID_KEY_PASSWORD")
            }
        }
    }
    buildTypes {
        release {
            if (System.getenv("EVENT_ANDROID_KEYSTORE")) {
                signingConfig signingConfigs.eventRelease
            }
        }
    }
}
`;
}
await writeFile(gradle,text);
