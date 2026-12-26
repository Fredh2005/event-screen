/* Pure calculations: no DOM, so test_core.js can run them in Node. */
(function (root) {
  "use strict";
  function mean(a) { return a.length ? a.reduce(function (s, v) { return s + v; }, 0) / a.length : null; }
  function median(a) { if (!a.length) return null; var s = a.slice().sort(function (x, y) { return x - y; }), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }

  // 90% bootstrap interval for the mean. Seeded, so the page does not flicker.
  function interval(a) {
    if (a.length < 5) return null;
    var seed = 12345, means = [], i, k, s;
    function rnd() { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }
    for (i = 0; i < 4000; i++) { s = 0; for (k = 0; k < a.length; k++) s += a[Math.floor(rnd() * a.length)]; means.push(s / a.length); }
    means.sort(function (x, y) { return x - y; });
    return [means[200], means[3799]];
  }

  function summary(a) {
    var wins = a.filter(function (v) { return v > 0; }), losses = a.filter(function (v) { return v <= 0; });
    var gain = wins.reduce(function (s, v) { return s + v; }, 0), pain = -losses.reduce(function (s, v) { return s + v; }, 0);
    var sorted = a.slice().sort(function (x, y) { return y - x; });
    return { n: a.length, mean: mean(a), median: median(a), hit: a.length ? wins.length / a.length : null,
      win: mean(wins), loss: mean(losses), factor: pain ? gain / pain : null, ci: interval(a),
      best: sorted.length ? sorted[0] : null, worst: sorted.length ? sorted[sorted.length - 1] : null,
      exTop: sorted.length > 3 ? mean(sorted.slice(3)) : null };
  }

  // Trades needed before an average this size stands clear of noise (~95%).
  function tradesNeeded(a) {
    if (a.length < 5) return null;
    var m = mean(a); if (!(m > 0)) return null;
    var v = a.reduce(function (s, x) { return s + (x - m) * (x - m); }, 0) / (a.length - 1);
    return Math.ceil(v * Math.pow(1.96 / m, 2));
  }

  /* Position size from the price you get if it FAILS, not from a stop: a binary
     result gaps through stops. Prices in the instrument's unit; fx is GBP per unit. */
  function ticket(o) {
    var px = +o.px, up = +o.up, dn = +o.dn, p = +o.p / 100, fx = +o.fx, account = +o.account;
    if (!(px > 0 && up > px && dn >= 0 && dn < px && fx > 0 && account > 0)) return null;
    var u = up / px - 1, d = 1 - dn / px;
    var be = d / (u + d), ev = p * u - (1 - p) * d;
    var kelly = Math.max(0, p / d - (1 - p) / u);          // fraction of account
    var byRisk = account * (+o.riskPct / 100) / d;          // £ position
    var byKelly = account * kelly / 4;                      // quarter Kelly ceiling
    var cap = account * (+o.maxPosPct / 100);
    var size = ev > 0 ? Math.min(byRisk, byKelly, cap) : 0;
    return { u: u, d: d, be: be, ev: ev, rr: u / d, kelly: kelly, size: size,
      shares: size / (px * fx), lose: size * d, gain: size * u,
      binds: ev <= 0 ? "no positive expectation at your odds" : size === byRisk ? "your loss limit" : size === byKelly ? "quarter Kelly" : "your position cap" };
  }

  // Brier score of stated odds against what happened (0 best, 0.25 = coin flip).
  function calibration(trades) {
    var t = trades.filter(function (x) { return x.p !== "" && x.p != null && (x.worked === "yes" || x.worked === "no"); });
    if (!t.length) return null;
    return { n: t.length, brier: mean(t.map(function (x) { var y = x.worked === "yes" ? 1 : 0; return Math.pow(x.p / 100 - y, 2); })),
      said: mean(t.map(function (x) { return x.p / 100; })), got: mean(t.map(function (x) { return x.worked === "yes" ? 1 : 0; })) };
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

  /* Trading 212 history export -> closed round trips, first in first out.
     Returns are on the share price in its own currency, before FX and fees.
     Pie and long-term buys that were never sold are simply left open. */
  function fromT212(text) {
    var rows = csvRows(text); if (!rows.length) return { error: "Empty file." };
    var head = rows.shift().map(function (h) { return h.trim().toLowerCase(); });
    function col(n) { return head.indexOf(n); }
    var A = col("action"), T = col("time"), K = col("ticker"), Q = col("no. of shares"), P = col("price / share");
    var C = col("currency (price / share)"), N = col("name");
    if ([A, T, K, Q, P].some(function (x) { return x < 0; })) return { error: "This does not look like a Trading 212 history export (needs Action, Time, Ticker, No. of shares, Price / share)." };
    var lots = {}, out = [], unmatched = 0;
    rows.slice().sort(function (a, b) { return a[T] < b[T] ? -1 : a[T] > b[T] ? 1 : 0; }).forEach(function (r) {
      var act = (r[A] || "").toLowerCase(), buy = / buy$/.test(act), sell = / sell$/.test(act);
      var q = parseFloat(r[Q]), p = parseFloat(r[P]), t = r[K];
      if ((!buy && !sell) || !(q > 0) || !(p > 0)) return;
      lots[t] = lots[t] || [];
      if (buy) { lots[t].push({ q: q, p: p, time: r[T] }); return; }
      var left = q, cost = 0, matched = 0, first = null;
      while (left > 1e-9 && lots[t].length) {
        var lot = lots[t][0], take = Math.min(left, lot.q);
        cost += take * lot.p; matched += take; first = first || lot.time; lot.q -= take; left -= take;
        if (lot.q <= 1e-9) lots[t].shift();
      }
      if (left > 1e-6) unmatched++;
      if (!matched) return;
      var entry = cost / matched, gbp = entry * matched;
      var cur = C >= 0 ? r[C] : "";
      out.push({ id: "t212|" + t + "|" + r[T] + "|" + q, ticker: t, name: N >= 0 ? r[N] : t, type: "untagged",
        opened: first.slice(0, 10), closed: r[T].slice(0, 10), entry: +entry.toFixed(4), exit: p,
        shares: +matched.toFixed(6), currency: cur, ret: +((p / entry - 1) * 100).toFixed(2), p: "", worked: "", source: "t212", cost: gbp });
    });
    return { trades: out, unmatched: unmatched };
  }

  var api = { mean: mean, median: median, summary: summary, interval: interval, tradesNeeded: tradesNeeded, ticket: ticket, calibration: calibration, csvRows: csvRows, fromT212: fromT212 };
  if (typeof module !== "undefined") module.exports = api; else root.Core = api;
})(this);
