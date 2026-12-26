const C = require("./core.js"), assert = require("assert");
const t = C.ticket({ px: 10, up: 15, dn: 6, p: 60, fx: 0.8, account: 10000, riskPct: 2, maxPosPct: 10 });
assert(Math.abs(t.be - 0.4 / 0.9) < 1e-9);
assert(Math.abs(t.ev - (0.6 * 0.5 - 0.4 * 0.4)) < 1e-9);
assert(Math.abs(t.size - 500) < 1e-9 && Math.abs(t.lose - 200) < 1e-9);   // 2% of 10k / 40%
assert(Math.abs(t.shares - 62.5) < 1e-9);
assert.strictEqual(C.ticket({ px: 10, up: 15, dn: 6, p: 20, fx: 1, account: 100, riskPct: 2, maxPosPct: 10 }).size, 0);
assert.strictEqual(C.ticket({ px: 10, up: 9, dn: 6, p: 50, fx: 1, account: 100, riskPct: 2, maxPosPct: 10 }), null);
const s = C.summary([10, -5, 20, -5]);
assert(s.mean === 5 && s.hit === 0.5 && s.factor === 3 && s.median === 2.5);
const csv = 'Action,Time,ISIN,Ticker,Name,No. of shares,Price / share,Currency (Price / share)\n' +
 'Market buy,2026-10-01 10:00:00,x,ABC,"Abc, Inc",10,5,USD\nLimit buy,2026-10-02 10:00:00,x,ABC,"Abc, Inc",10,7,USD\n' +
 'Market sell,2026-10-09 10:00:00,x,ABC,"Abc, Inc",15,8,USD\nDeposit,2026-10-09 11:00:00,,,,,,\nMarket sell,2026-10-10 10:00:00,x,ZZZ,Z,1,8,USD\n';
const r = C.fromT212(csv);
assert.strictEqual(r.trades.length, 1); assert.strictEqual(r.unmatched, 1);
assert(Math.abs(r.trades[0].entry - 85 / 15) < 1e-3); assert.strictEqual(r.trades[0].ret, 41.18);
assert(C.fromT212("a,b\n1,2\n").error);
assert.strictEqual(C.calibration([{ p: 100, worked: "yes" }, { p: 50, worked: "no" }]).brier, 0.125);
console.log("core ok");
