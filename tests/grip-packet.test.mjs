import test from "node:test";
import assert from "node:assert/strict";
import {parseGripForce} from "../v2/grip-packet.js";
test("DynoGrip state packet matches the React Native BLE contract",()=>{
 const base=new DataView(new ArrayBuffer(20));base.setFloat32(4,-18.5,true);
 assert.equal(parseGripForce(base),18.5);
 const extended=new DataView(new ArrayBuffer(38));extended.setFloat32(4,12.25,true);
 assert.equal(parseGripForce(extended),-12.25);
 assert.equal(parseGripForce(new DataView(new ArrayBuffer(19))),null);
 base.setFloat32(4,NaN,true);assert.equal(parseGripForce(base),null);
 base.setFloat32(4,1001,true);assert.equal(parseGripForce(base),null);
});
