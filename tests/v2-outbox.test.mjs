import assert from "node:assert/strict";
import test from "node:test";
import {createOutbox} from "../v2/outbox.js";
test("outbox persists across reloads, preserves day and removes only acknowledged entries",()=>{
 const map=new Map();
 const storage={get length(){return map.size},key:i=>[...map.keys()][i],getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 const q=createOutbox(storage,"event.");
 q.add({name:"A",value:25},"uid","2026-12-13","id1",100);
 q.add({name:"B",value:.2,points:3,game:"pong"},"uid","2026-12-13","id2",200);
 const reopened=createOutbox(storage,"event.");
 assert.deepEqual(reopened.rows().map(r=>r.id),["id1","id2"]);
 assert.equal(reopened.rows()[0].day,"2026-12-13");
 assert.equal(createOutbox(storage,"other.").rows().length,0);
 reopened.remove("id1");
 assert.deepEqual(q.rows().map(r=>r.id),["id2"]);
 storage.setItem("event.bad","bad");
 assert.equal(q.rows().length,1);
 assert.throws(()=>createOutbox({...storage,setItem(){throw Error("quota")}},"event.").add({name:"C"},"uid","2026-12-13","id3"));
});
