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
  function costIn(h, ccy, quotes) {
    var from = gbpPer(h.ccy || ccy, quotes), to = gbpPer(ccy, quotes);
    return h.cost > 0 && from && to ? h.cost * from / to : null;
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
      // The cost may be in pounds while the quote is in pence: put it in the quote's units.
      var paid = costIn(h, ccy, quotes);
      if (paid > 0) { r.paid = paid; r.pl = (px - paid) * h.qty * fx; r.plPct = 100 * (px / paid - 1); cost += paid * h.qty * fx; }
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
    // A file re-saved by a spreadsheet may use semicolons or tabs.
    var first = text.split(/\r?\n/)[0], sep = [",", ";", "\t"].sort(function (a, b) { return first.split(b).length - first.split(a).length; })[0];
    for (i = 0; i < text.length; i++) {
      c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true;
      else if (c === sep) { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
      else cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.length > 1; });
  }
  // What is still held after all buys and sells, at average cost. Trading 212 caps each export
  // at a year, so this takes several files; a trade that appears in two is counted once.
  function fromT212(files, names) {
    var seen = {}, trades = [], bad = null, skipped = 0;
    [].concat(files).forEach(function (text, n) {
      var file = (names && names[n]) || "File " + (n + 1);
      var rows = csvRows(text), head = (rows.shift() || []).map(function (h) { return h.trim().toLowerCase(); });
      // Trading 212 has used both "Time" and "Time (UTC)".
      var A = head.indexOf("action"), T = head.findIndex(function (h) { return /^time\b/.test(h); }), K = head.indexOf("ticker"), Q = head.indexOf("no. of shares"),
        P = head.indexOf("price / share"), C = head.indexOf("currency (price / share)"), I = head.indexOf("id");
      if (A < 0 || T < 0) {
        bad = bad || file + " is not a Trading 212 history CSV. " + (/^pk|^%pdf/i.test(text) ? "It is a spreadsheet or PDF file." : "Its first line reads: " + text.split(/\r?\n/)[0].slice(0, 80));
        return;
      }
      // Trading 212 drops the share columns from a period that had no trades.
      if ([K, Q, P, C].some(function (x) { return x < 0; })) {
        if (rows.some(function (r) { return / (buy|sell)$/i.test(r[A]); })) bad = bad || file + " has trades but is missing the ticker, shares or price columns.";
        else skipped++;
        return;
      }
      rows.forEach(function (r) {
        var id = I >= 0 && r[I] ? r[I] : [r[A], r[T], r[K], r[Q], r[P]].join("|");
        if (seen[id]) return; seen[id] = 1;
        trades.push({ act: r[A].toLowerCase(), time: r[T], t: r[K], q: parseFloat(r[Q]), p: parseFloat(r[P]), c: r[C] });
      });
    });
    if (bad) return { error: bad };
    if (!trades.some(function (r) { return / (buy|sell)$/.test(r.act); })) return { error: "No buys or sells in " + (skipped > 1 ? "these files" : "that file") + ". In Trading 212, include orders and pick the years you traded." };
    var pos = {};
    trades.sort(function (a, b) { return a.time < b.time ? -1 : a.time > b.time ? 1 : 0; }).forEach(function (r) {
      var buy = / buy$/.test(r.act), sell = / sell$/.test(r.act), q = r.q, p = r.p;
      if ((!buy && !sell) || !(q > 0) || !(p > 0)) return;
      var ccy = r.c === "GBX" ? "GBp" : r.c, london = ccy === "GBp" || ccy === "GBP", key = r.t + "|" + (london ? "L" : ccy);
      var x = pos[key] || (pos[key] = { t: r.t, ccy: ccy, london: london, qty: 0, spent: 0 });
      if (ccy !== x.ccy) p *= ccy === "GBP" ? 100 : 0.01;
      if (buy) { x.qty += q; x.spent += q * p; }
      else { var take = Math.min(q, x.qty); if (x.qty) x.spent -= x.spent * take / x.qty; x.qty -= take; }
    });
    return { holdings: Object.keys(pos).map(function (k) { return pos[k]; }).filter(function (x) { return x.qty > 1e-6; }).map(function (x) {
      return { sym: x.london ? x.t.replace(/\.$/, "") + ".L" : x.t, qty: +x.qty.toFixed(6), cost: +(x.spent / x.qty).toFixed(4), ccy: x.ccy, price: "", bucket: "satellite" };
    }) };
  }
  // Measures from daily closes. Returns are price only, in the share's own currency.
  function ret(s, n) { var k = Math.min(n, s.length - 1); return k >= 0.9 * n ? 100 * (s[s.length - 1] / s[s.length - 1 - k] - 1) : null; }
  function stats(s) {
    var i, d = [], peak = s[0], dd = 0;
    for (i = 1; i < s.length; i++) d.push(s[i] / s[i - 1] - 1);
    for (i = 0; i < s.length; i++) { peak = Math.max(peak, s[i]); dd = Math.min(dd, s[i] / peak - 1); }
    var last = d.slice(-60), mean = last.reduce(function (a, b) { return a + b; }, 0) / (last.length || 1);
    var sd = Math.sqrt(last.reduce(function (a, b) { return a + (b - mean) * (b - mean); }, 0) / (last.length - 1 || 1));
    var abs = last.map(Math.abs).sort(function (a, b) { return a - b; }), m = abs.length >> 1;
    var hi = Math.max.apply(null, s), lo = Math.min.apply(null, s), px = s[s.length - 1];
    function avg(n) { return s.length >= n ? s.slice(-n).reduce(function (a, b) { return a + b; }, 0) / n : null; }
    return { hi: hi, lo: lo, pos: hi > lo ? 100 * (px - lo) / (hi - lo) : null, ma50: avg(50), ma200: avg(200),
      typical: abs.length ? 100 * (abs.length % 2 ? abs[m] : (abs[m - 1] + abs[m]) / 2) : null,
      vol: last.length > 1 ? 100 * sd * Math.sqrt(252) : null, drawdown: 100 * dd };
  }
  // Yearly earnings growth needed to earn `need` % a year if the P/E is `exit` after `years`. Ignores dividends.
  function implied(pe, need, exit, years) {
    if (!(pe > 0 && exit > 0 && years > 0)) return null;
    return 100 * (Math.pow(pe * Math.pow(1 + need / 100, years) / exit, 1 / years) - 1);
  }
  var api = { costIn: costIn, ret: ret, stats: stats, implied: implied, gbpPer: gbpPer, value: value, fromT212: fromT212 };
  if (typeof module !== "undefined") module.exports = api; else root.Core = api;
})(this);
