/* Pure portfolio maths, shared with test_core.js. */
(function (root) {
  "use strict";
  // Pounds for one unit of a quoted price.
  function gbpPer(ccy, quotes) {
    if (ccy === "GBP") return 1;
    if (ccy === "GBp") return 0.01;
    var pair = { USD: "GBPUSD=X", EUR: "GBPEUR=X", SEK: "GBPSEK=X", AUD: "GBPAUD=X", NOK: "GBPNOK=X" }[ccy];
    var q = pair && quotes[pair];
    return q && q.p ? 1 / q.p : null;
  }
  /* holdings: {sym, qty, cost (per share, quoted units), ccy, price (manual), bucket}
     Value and P&L are at today's FX rate: currency gains since purchase are not included. */
  function value(holdings, quotes) {
    var total = 0, cost = 0, day = 0, unpriced = 0;
    var rows = holdings.map(function (h) {
      var q = quotes[h.sym], ccy = q && q.c ? q.c : h.ccy, fx = gbpPer(ccy, quotes);
      var px = q ? q.p : h.price > 0 ? +h.price : null;
      var r = { h: h, ccy: ccy, px: px, live: !!q, val: null, pl: null, plPct: null, day: null };
      if (px == null || fx == null) { unpriced++; return r; }
      r.val = px * h.qty * fx; total += r.val;
      if (h.cost > 0) { r.pl = (px - h.cost) * h.qty * fx; r.plPct = 100 * (px / h.cost - 1); cost += h.cost * h.qty * fx; }
      if (q) { r.day = (q.p - q.pc) * h.qty * fx; day += r.day; }
      return r;
    });
    rows.forEach(function (r) { r.weight = r.val != null && total ? 100 * r.val / total : null; });
    var pl = rows.reduce(function (s, r) { return s + (r.pl || 0); }, 0);
    return { rows: rows, total: total, pl: pl, plPct: cost ? 100 * pl / cost : null, day: day, unpriced: unpriced };
  }
  function csvRows(text) {
    var rows = [], row = [], cell = "", q = false, i, c;
    text = text.replace(/^\uFEFF/, "");
    for (i = 0; i < text.length; i++) {
      c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
      else cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.length > 1; });
  }
  // What is still held after all buys and sells in a Trading 212 export, at average cost.
  function fromT212(text) {
    var rows = csvRows(text); if (!rows.length) return { error: "Empty file." };
    var head = rows.shift().map(function (h) { return h.trim().toLowerCase(); });
    var A = head.indexOf("action"), T = head.indexOf("time"), K = head.indexOf("ticker"), Q = head.indexOf("no. of shares"),
      P = head.indexOf("price / share"), C = head.indexOf("currency (price / share)");
    if ([A, T, K, Q, P, C].some(function (x) { return x < 0; })) return { error: "Not a Trading 212 history export." };
    var pos = {};
    rows.sort(function (a, b) { return a[T] < b[T] ? -1 : a[T] > b[T] ? 1 : 0; }).forEach(function (r) {
      var act = r[A].toLowerCase(), buy = / buy$/.test(act), sell = / sell$/.test(act), q = parseFloat(r[Q]), p = parseFloat(r[P]);
      if ((!buy && !sell) || !(q > 0) || !(p > 0)) return;
      var ccy = r[C] === "GBX" ? "GBp" : r[C], key = r[K] + "|" + ccy, x = pos[key] || (pos[key] = { t: r[K], ccy: ccy, qty: 0, spent: 0 });
      if (buy) { x.qty += q; x.spent += q * p; }
      else { var take = Math.min(q, x.qty); if (x.qty) x.spent -= x.spent * take / x.qty; x.qty -= take; }
    });
    return { holdings: Object.keys(pos).map(function (k) { return pos[k]; }).filter(function (x) { return x.qty > 1e-6; }).map(function (x) {
      var london = x.ccy === "GBp" || x.ccy === "GBP";
      return { sym: london ? x.t.replace(/\.$/, "") + ".L" : x.t, qty: +x.qty.toFixed(6), cost: +(x.spent / x.qty).toFixed(4), ccy: x.ccy, price: "", bucket: "satellite" };
    }) };
  }
  var api = { gbpPer: gbpPer, value: value, fromT212: fromT212 };
  if (typeof module !== "undefined") module.exports = api; else root.Core = api;
})(this);
