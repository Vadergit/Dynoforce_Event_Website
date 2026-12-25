import test from "node:test";
import assert from "node:assert/strict";
import {forceScale} from "../v2/force-chart.js";

test("Live scale leaves headroom for weak and strong attempts",()=>{
  assert.deepEqual(forceScale([0,1,-0.5]),{min:0,max:10});
  assert.deepEqual(forceScale([10,45,32]),{min:0,max:50});
  assert.deepEqual(forceScale([100.1,20]),{min:0,max:110});
});

test("Reverse force uses a symmetric range covering both directions",()=>{
  assert.deepEqual(forceScale([-12,3]),{min:-20,max:20});
  assert.deepEqual(forceScale([-1,24]),{min:-30,max:30});
});
