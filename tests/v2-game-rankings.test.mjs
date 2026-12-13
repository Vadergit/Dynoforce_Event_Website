import assert from "node:assert/strict";
import test from "node:test";
import {addGameRecord, gameRows, isGameRecord, gameRankingsMarkup} from "../v2/game-rankings.js";
test("impulse is primary, points break ties, categories independent",()=>{
 let b={};
 b=addGameRecord(b,"flappy","pull","male",{name:"A",value:.35,points:10});
 b=addGameRecord(b,"flappy","pull","male",{name:"B",value:.4,points:1});
 b=addGameRecord(b,"flappy","pull","male",{name:"C",value:.4,points:2});
 b=addGameRecord(b,"flappy","push","female",{name:"D",value:.2,points:0});
 assert.deepEqual(gameRows(b,"flappy","pull","male").map(r=>r.name),["C","B","A"]);
 assert.equal(isGameRecord(b,"flappy","pull","male",{value:.4,points:3}),true);
 assert.equal(isGameRecord(b,"flappy","pull","male",{value:.4,points:2}),false);
 assert.equal(isGameRecord(b,"flappy","pull","male",{value:.39,points:9999}),false);
 assert.equal(gameRows(b,"flappy","push","female").length,1);
 assert.equal(gameRows(b,"flappy","pull","female").length,0);
 assert.equal(gameRows(b,"pong","pull","male").length,0);
 assert.equal(isGameRecord(b,"pong","pull","male",{value:0,points:10}),false);
});
test("public and PDF tables contain four categories per game and escaped names",()=>{
 const b=addGameRecord({},"pong","pull","male",{name:"<test>",value:.6,points:2});
 const html=gameRankingsMarkup(b);
 assert.equal((html.match(/<table>/g)||[]).length,12);
 assert.equal((gameRankingsMarkup(b,"pong").match(/<table>/g)||[]).length,4);
 assert.ok(html.includes("&lt;test&gt;"));
 assert.ok(!html.includes("<test>"));
});