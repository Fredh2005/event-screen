(function () {
  "use strict";
  var C = window.Core, main = document.getElementById("main");
  var S = window.__SCREEN__ || { names: [] };
  var F = { news: [], quotes: {}, built: null };
  var KEY = "terminal-v1", storageOk = true;
  var db = { holdings: [], watch: ["^GSPC", "^NDX", "^FTSE", "VWRP.L", "GBPUSD=X", "^TNX", "NVDA", "XBI"], alerts: [], notes: {} };
  try { var saved = localStorage.getItem(KEY); if (saved) db = Object.assign(db, JSON.parse(saved)); localStorage.setItem(KEY + "-probe", "1"); }
  catch (e) { storageOk = false; }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { storageOk = false; } }

  var NAMES = { "^GSPC": "S&P 500", "^NDX": "Nasdaq 100", "^DJI": "Dow", "^RUT": "Russell 2000", "^FTSE": "FTSE 100", "^FTMC": "FTSE 250", "^GDAXI": "DAX", "^STOXX50E": "Stoxx 50", "^N225": "Nikkei", "^HSI": "Hang Seng", "^VIX": "VIX", "^TNX": "US 10y %", "^TYX": "US 30y %", "GBPUSD=X": "GBP/USD", "EURUSD=X": "EUR/USD", "GBPEUR=X": "GBP/EUR", "GC=F": "Gold", "SI=F": "Silver", "BZ=F": "Brent", "CL=F": "WTI", "NG=F": "Nat gas", "HG=F": "Copper", "BTC-USD": "Bitcoin", "ETH-USD": "Ether" };
  // Words that mark a headline as being about a symbol.
  var WORDS = { NVDA: "Nvidia", AAPL: "Apple", MSFT: "Microsoft", AMZN: "Amazon", GOOGL: "Google|Alphabet", META: "Meta", TSLA: "Tesla", AVGO: "Broadcom", MU: "Micron", AMD: "AMD", TSM: "TSMC", "CRH": "CRH", "BBY.L": "Balfour", NBIS: "Nebius", BE: "Bloom Energy", SYM: "Symbotic", OUST: "Ouster", NOVT: "Novanta", USAR: "USA Rare Earth", CAT: "Caterpillar", JPM: "JPMorgan", V: "Visa", UNH: "UnitedHealth", "SHEL.L": "Shell", "BP.L": "BP", "AZN.L": "AstraZeneca" };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function $(s) { return main.querySelector(s); }
  function $$(s, root) { return Array.prototype.slice.call((root || main).querySelectorAll(s)); }
  function label(s) { return NAMES[s] || s; }
  function num(v) { if (v == null || isNaN(v)) return "—"; var a = Math.abs(v); return v.toLocaleString("en-GB", { minimumFractionDigits: a < 10 ? 4 : a < 10000 ? 2 : 0, maximumFractionDigits: a < 10 ? 4 : a < 10000 ? 2 : 0 }); }
  function gbp(v, signed) { if (v == null || isNaN(v)) return "—"; return (v < 0 ? "-" : signed && v > 0 ? "+" : "") + "£" + Math.abs(v).toLocaleString("en-GB", { maximumFractionDigits: Math.abs(v) < 1000 ? 2 : 0 }); }
  function pc(v) { return v == null || isNaN(v) ? "—" : (v > 0 ? "+" : "") + v.toFixed(2) + "%"; }
  function tone(v) { return v > 0 ? "up" : v < 0 ? "down" : ""; }
  function chg(q) { return q ? 100 * (q.p / q.pc - 1) : null; }
  function spark(a) {
    if (!a || a.length < 2) return "";
    var lo = Math.min.apply(null, a), r = Math.max.apply(null, a) - lo || 1;
    return '<svg class="spark" viewBox="0 0 70 18"><polyline fill="none" stroke="var(--' + (a[a.length - 1] >= a[0] ? "up" : "down") + ')" points="' + a.map(function (v, i) { return (i / (a.length - 1) * 70).toFixed(1) + "," + (16 - (v - lo) / r * 14).toFixed(1); }).join(" ") + '"/></svg>';
  }
  function tv(sym) {
    var map = { "^GSPC": "FOREXCOM:SPXUSD", "^NDX": "FOREXCOM:NSXUSD", "^DJI": "FOREXCOM:DJI", "^FTSE": "FOREXCOM:UKXGBP", "^GDAXI": "FOREXCOM:GRXEUR", "^VIX": "CAPITALCOM:VIX", "^TNX": "FRED:DGS10", "GBPUSD=X": "FX:GBPUSD", "EURUSD=X": "FX:EURUSD", "GBPEUR=X": "FX_IDC:GBPEUR", "GC=F": "TVC:GOLD", "BZ=F": "TVC:UKOIL", "CL=F": "TVC:USOIL", "BTC-USD": "BITSTAMP:BTCUSD", "ETH-USD": "BITSTAMP:ETHUSD" };
    if (map[sym]) return map[sym];
    if (/\.L$/.test(sym)) return "LSE:" + sym.slice(0, -2).replace("-", ".");
    if (/\.ST$/.test(sym)) return "OMXSTO:" + sym.slice(0, -3).replace("-", "_");
    if (/\.AX$/.test(sym)) return "ASX:" + sym.slice(0, -3);
    return sym.replace("-", ".");
  }
  // Our own line chart from the feed. TradingView's free chart does not carry many London listings.
  function lineChart(a) {
    var lo = Math.min.apply(null, a), hi = Math.max.apply(null, a), r = hi - lo || 1;
    var pts = a.map(function (v, i) { return (i / (a.length - 1) * 1000).toFixed(1) + "," + (390 - (v - lo) / r * 380).toFixed(1); }).join(" ");
    return '<div style="height:100%;display:flex;flex-direction:column;padding:6px 8px"><div class="dim">Daily closes, last ' + a.length + " sessions · high " + num(hi) + " · low " + num(lo) + '</div><svg viewBox="0 0 1000 400" preserveAspectRatio="none" style="flex:1;min-height:0;width:100%"><polyline fill="none" stroke="var(--amber)" stroke-width="1.5" vector-effect="non-scaling-stroke" points="' + pts + '"/></svg></div>';
  }
  var useTv = {};
  function widget(el, kind, cfg) {
    if (!el) return;
    el.innerHTML = '<div class="tradingview-widget-container"><div class="tradingview-widget-container__widget"></div></div>';
    var s = document.createElement("script");
    s.src = "https://s3.tradingview.com/external-embedding/embed-widget-" + kind + ".js"; s.async = true;
    s.text = JSON.stringify(Object.assign({ colorTheme: "dark", isTransparent: true, locale: "en", width: "100%", height: "100%" }, cfg));
    s.onerror = function () { el.innerHTML = '<div class="msg">TradingView did not load. Check your connection or content blocker.</div>'; };
    el.firstChild.appendChild(s);
  }
  function panel(title, cols, rows, id, note, flush) {
    return '<section class="p" style="grid-column:span ' + cols + ";grid-row:span " + rows + '"><h2>' + title + "<span>" + (note || "") + '</span></h2><div class="b' + (flush ? " flush" : "") + '" id="' + id + '"></div></section>';
  }

  // ------------------------------------------------------------ pieces
  function mySymbols() { return db.holdings.map(function (h) { return h.sym; }).concat(db.watch).filter(function (s) { return !NAMES[s]; }); }
  function mineRe() {
    var w = []; mySymbols().forEach(function (s) { if (WORDS[s]) w.push(WORDS[s]); });
    return w.length ? new RegExp("\\b(" + w.join("|") + ")\\b", "i") : null;
  }
  function newsHtml(items) {
    if (!items.length) return '<div class="msg">No headlines' + (F.built ? " match." : " yet. The feed has not loaded.") + "</div>";
    var re = mineRe();
    return items.map(function (n) {
      var d = new Date(n.d), today = d.toDateString() === new Date().toDateString();
      return '<div class="news' + (re && re.test(n.t) ? " mine" : "") + '"><span class="dim">' + (today ? d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })) + '</span><span class="dim">' + esc(n.f) + '</span><a href="' + esc(n.u) + '" target="_blank" rel="noopener noreferrer">' + esc(n.t) + "</a></div>";
    }).join("");
  }
  function quoteTable(list, removable) {
    return "<table><tr><th>Name</th><th>Last</th><th>Day</th><th>1m</th><th>30d</th>" + (removable ? "<th></th>" : "") + "</tr>" + list.map(function (s) {
      var q = F.quotes[s];
      return '<tr data-go="' + esc(s) + '"><td class="amb">' + esc(label(s)) + "</td><td>" + (q ? num(q.p) : '<span class="dim">chart only</span>') + '</td><td class="' + tone(chg(q)) + '">' + pc(chg(q)) + '</td><td class="' + tone(q && q.m) + '">' + pc(q && q.m) + "</td><td>" + spark(q && q.s.slice(-30)) + "</td>" + (removable ? '<td><button class="x" data-unwatch="' + esc(s) + '" aria-label="Remove">✕</button></td>' : "") + "</tr>";
    }).join("") + "</table>";
  }
  function wireRows() {
    $$("[data-go]").forEach(function (r) { r.onclick = function (e) { if (e.target.closest("button")) return; openChart(r.dataset.go); }; });
    $$("[data-unwatch]").forEach(function (b) { b.onclick = function () { db.watch = db.watch.filter(function (s) { return s !== b.dataset.unwatch; }); save(); render(); }; });
  }
  function valued() { return C.value(db.holdings, F.quotes); }
  function catalysts(n) {
    var t = new Date().toISOString().slice(0, 10);
    var list = (S.names || []).filter(function (x) { return x.date >= t; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; }).slice(0, n);
    return list.length ? "<table><tr><th>Date</th><th>Ticker</th><th>Event</th></tr>" + list.map(function (x) { return '<tr data-go="' + esc(x.symbol) + '"><td>' + esc(x.date.slice(5)) + '</td><td class="amb" style="text-align:left">' + esc(x.symbol) + '</td><td style="text-align:left;white-space:normal">' + esc(x.event) + "</td></tr>"; }).join("") + "</table>" : '<div class="msg">No upcoming events on your screen.</div>';
  }

  // ------------------------------------------------------------- views
  var chartSym = "VWRP.L", newsFeed = "All", newsText = "";
  var VIEWS = [["home", "Home"], ["port", "Portfolio"], ["chart", "Chart"], ["news", "News"], ["mkts", "Markets"], ["cal", "Calendar"], ["help", "Help"]];
  var V = {};

  var TILES = ["^GSPC", "^NDX", "^FTSE", "^VIX", "^TNX", "GBPUSD=X", "BZ=F", "BTC-USD"];
  var SECTORS = { XLK: "Technology", SMH: "Semiconductors", XLC: "Comms", XLY: "Consumer disc.", XLF: "Financials", XLI: "Industrials", XLB: "Materials", XLE: "Energy", XLV: "Health care", XBI: "Biotech", XLP: "Staples", XLU: "Utilities", XLRE: "Real estate" };
  var ETFS = /^(VWRP|VWRL|VUSA|VUAG|CSPX|EQQQ|SWDA|ISF|VUKE|SGLN)\.L$|^(SPY|QQQ|IWM|XBI|SMH|SOXX|ARKK|BOTZ|URA|XL[A-Z]+)$/;
  var homeSym = "^GSPC", homeDays = 130;
  function movers() {
    var list = Object.keys(F.quotes).filter(function (s) { return !/[\^=]|-USD$/.test(s) && !ETFS.test(s); })
      .sort(function (a, b) { return chg(F.quotes[b]) - chg(F.quotes[a]); });
    function side(title, syms) {
      return '<div><div class="dim">' + title + "</div><table>" + syms.map(function (s) { var q = F.quotes[s]; return '<tr data-go="' + esc(s) + '"><td class="amb">' + esc(s) + "</td><td>" + num(q.p) + '</td><td class="' + tone(chg(q)) + '">' + pc(chg(q)) + "</td></tr>"; }).join("") + "</table></div>";
    }
    return list.length ? '<div class="two">' + side("Up most", list.slice(0, 8)) + side("Down most", list.slice(-8).reverse()) + "</div>" : '<div class="msg">Waiting for prices.</div>';
  }
  function sectors() {
    var list = Object.keys(SECTORS).filter(function (s) { return F.quotes[s]; }).sort(function (a, b) { return chg(F.quotes[b]) - chg(F.quotes[a]); });
    var max = Math.max.apply(null, list.map(function (s) { return Math.abs(chg(F.quotes[s])); }).concat([0.01]));
    return list.length ? list.map(function (s) {
      var d = chg(F.quotes[s]);
      return '<div class="sec" data-go="' + s + '"><span>' + SECTORS[s] + '</span><i><em class="' + (d < 0 ? "neg" : "pos") + '" style="width:' + (Math.abs(d) / max * 50).toFixed(1) + '%"></em></i><b class="' + tone(d) + '">' + pc(d) + "</b></div>";
    }).join("") : '<div class="msg">Waiting for prices.</div>';
  }

  V.home = function () {
    var v = valued();
    var tiles = TILES.map(function (s) {
      var q = F.quotes[s];
      return '<div class="tile" data-go="' + esc(s) + '"><span>' + esc(label(s)) + "</span><b>" + (q ? num(q.p) : "—") + '</b><span class="' + tone(chg(q)) + '">' + pc(chg(q)) + "</span>" + spark(q && q.s.slice(-30)) + "</div>";
    }).join("");
    function area(name, title, note, id) { return '<section class="p" style="grid-area:' + name + '"><h2>' + title + "<span>" + (note || "") + '</span></h2><div class="b" id="' + id + '"></div></section>'; }
    var picks = ["^GSPC", "^NDX", "^FTSE", "VWRP.L"].concat(db.holdings.map(function (h) { return h.sym; }).filter(function (s) { return s !== "VWRP.L" && F.quotes[s]; }).slice(0, 3));
    main.innerHTML = '<div class="tiles">' + tiles + "</div>" + area("port", "PORTFOLIO", db.holdings.length ? "today" : "", "hp") + area("chart", esc(label(homeSym)), "daily closes", "hg") +
      area("news", "CNBC", "your names in amber", "hn") + area("watch", "WATCHLIST", "click to chart", "hw") + area("move", "BIGGEST MOVERS", "last session, shares in your feed", "hv") +
      area("sect", "US SECTORS", "last session", "hs") + area("cat", "YOUR CATALYSTS", "", "hc");
    $("#hp").innerHTML = db.holdings.length ? '<div class="stats"><div><span>Value</span><b>' + gbp(v.total) + '</b></div><div><span>Today</span><b class="' + tone(v.day) + '">' + gbp(v.day, true) + '</b></div><div><span>Total P&L</span><b class="' + tone(v.pl) + '">' + gbp(v.pl, true) + "</b></div></div><table>" +
      v.rows.slice().sort(function (a, b) { return (b.val || 0) - (a.val || 0); }).map(function (r) { return '<tr data-go="' + esc(r.h.sym) + '"><td class="amb">' + esc(r.h.sym) + "</td><td>" + gbp(r.val) + '</td><td class="' + tone(r.day) + '">' + gbp(r.day, true) + '</td><td class="dim">' + (r.weight == null ? "—" : r.weight.toFixed(0) + "%") + "</td></tr>"; }).join("") + "</table>"
      : '<div class="msg">Nothing here yet. Press 2 and add your holdings.</div>';
    var q = F.quotes[homeSym];
    $("#hg").innerHTML = '<div class="pick">' + picks.map(function (s) { return '<button data-pick="' + esc(s) + '"' + (s === homeSym ? ' class="on"' : "") + ">" + esc(label(s)) + "</button>"; }).join("") + '<span></span>' +
      [["1M", 22], ["3M", 66], ["6M", 130]].map(function (d) { return '<button data-days="' + d[1] + '"' + (d[1] === homeDays ? ' class="on"' : "") + ">" + d[0] + "</button>"; }).join("") + "</div>" +
      (q ? '<div class="big">' + num(q.p) + ' <span class="' + tone(chg(q)) + '">' + pc(chg(q)) + '</span></div><div class="plot">' + lineChart(q.s.slice(-homeDays)) + "</div>" : '<div class="msg">Waiting for prices.</div>');
    $("#hn").innerHTML = newsHtml(F.news.slice(0, 60));
    $("#hw").innerHTML = quoteTable(db.watch);
    $("#hv").innerHTML = movers();
    $("#hs").innerHTML = sectors();
    $("#hc").innerHTML = catalysts(8);
    $$("[data-pick]").forEach(function (b) { b.onclick = function () { homeSym = b.dataset.pick; render(); }; });
    $$("[data-days]").forEach(function (b) { b.onclick = function () { homeDays = +b.dataset.days; render(); }; });
    wireRows();
  };

  V.port = function () {
    var v = valued();
    var core = v.rows.filter(function (r) { return r.h.bucket === "core"; }).reduce(function (s, r) { return s + (r.val || 0); }, 0);
    var byCcy = {}; v.rows.forEach(function (r) { if (r.val) { var k = r.ccy === "GBp" ? "GBP" : r.ccy; byCcy[k] = (byCcy[k] || 0) + r.val; } });
    main.innerHTML = panel("HOLDINGS", 9, 6, "ph", "stored only in this browser") + panel("EXPOSURE", 3, 6, "px", "");
    $("#ph").innerHTML = (storageOk ? "" : '<div class="down">This browser is not saving data.</div>') +
      '<div class="stats"><div><span>Value</span><b>' + gbp(v.total) + '</b></div><div><span>Today</span><b class="' + tone(v.day) + '">' + gbp(v.day, true) + '</b></div><div><span>Unrealised P&L</span><b class="' + tone(v.pl) + '">' + gbp(v.pl, true) + " <small>" + pc(v.plPct) + "</small></b></div></div>" +
      '<form class="form" id="add"><input name="sym" placeholder="Ticker (BBY.L)" required><input name="qty" type="number" step="any" min="0" placeholder="Shares" required><input name="cost" type="number" step="any" min="0" placeholder="Avg cost/share" required><select name="ccy" aria-label="Price currency"><option>USD</option><option value="GBp">GBp (pence)</option><option value="GBP">GBP</option><option>EUR</option><option>SEK</option></select><select name="bucket" aria-label="Bucket"><option value="core">Core</option><option value="satellite">Satellite</option></select><button>Add / replace</button></form>' +
      '<div class="form"><label>Or load a Trading 212 history CSV: <input type="file" id="csv" accept=".csv" style="width:auto"></label><button id="exp">Back up</button><label>Restore: <input type="file" id="rest" accept=".json" style="width:auto"></label><span id="msg" class="amb"></span></div>' +
      (v.unpriced ? '<div class="amb">' + v.unpriced + " holding(s) have no price in the feed. Type one in the Price box; they are left out of totals until then.</div>" : "") +
      "<table><tr><th>Ticker</th><th>Bucket</th><th>Shares</th><th>Avg cost</th><th>Price</th><th>Day</th><th>Value</th><th>P&L</th><th>P&L %</th><th>Weight</th><th></th></tr>" + v.rows.map(function (r, i) {
        var h = r.h;
        return '<tr data-go="' + esc(h.sym) + '"><td class="amb">' + esc(h.sym) + "</td><td>" + esc(h.bucket) + "</td><td>" + esc(h.qty) + "</td><td>" + num(+h.cost) + "</td><td>" + (r.live ? num(r.px) + ' <span class="dim">' + esc(r.ccy) + "</span>" : '<input data-price="' + i + '" type="number" step="any" value="' + esc(h.price) + '" style="width:90px" aria-label="Price for ' + esc(h.sym) + '">') + '</td><td class="' + tone(r.day) + '">' + gbp(r.day, true) + "</td><td>" + gbp(r.val) + '</td><td class="' + tone(r.pl) + '">' + gbp(r.pl, true) + '</td><td class="' + tone(r.plPct) + '">' + pc(r.plPct) + "</td><td>" + (r.weight == null ? "—" : r.weight.toFixed(1) + "%") + '</td><td><button class="x" data-del="' + i + '" aria-label="Delete">✕</button></td></tr>';
      }).join("") + '</table><div class="dim">P&L converts at today\'s exchange rate, so currency moves since you bought are not in it. Trading 212 is the record.</div>';
    function bars(title, obj) { return '<div class="amb">' + title + "</div>" + Object.keys(obj).sort(function (a, b) { return obj[b] - obj[a]; }).map(function (k) { var w = v.total ? 100 * obj[k] / v.total : 0; return "<div>" + esc(k) + ' <span class="dim">' + w.toFixed(1) + '%</span><div class="bar" style="width:' + w + '%"></div></div>'; }).join("") + "<br>"; }
    var byName = {}; v.rows.forEach(function (r) { if (r.val) byName[r.h.sym] = r.val; });
    $("#px").innerHTML = v.total ? bars("CORE / SATELLITE", { core: core, satellite: v.total - core }) + bars("LISTING CURRENCY", byCcy) + bars("BY HOLDING", byName) + '<div class="dim">A fund listed in pounds can still hold mostly foreign shares.</div>' : '<div class="msg">Add holdings to see exposure.</div>';
    $("#add").onsubmit = function (e) {
      e.preventDefault(); var f = e.target, h = { sym: f.sym.value.trim().toUpperCase().replace(/\.L$/i, ".L"), qty: +f.qty.value, cost: +f.cost.value, ccy: f.ccy.value, bucket: f.bucket.value, price: "" };
      db.holdings = db.holdings.filter(function (x) { return x.sym !== h.sym; }).concat([h]); save(); render();
    };
    $$("[data-del]").forEach(function (b) { b.onclick = function () { db.holdings.splice(+b.dataset.del, 1); save(); render(); }; });
    $$("[data-price]").forEach(function (i) { i.onclick = function (e) { e.stopPropagation(); }; i.onchange = function () { db.holdings[+i.dataset.price].price = i.value; save(); render(); }; });
    $("#csv").onchange = function () {
      var f = this.files[0]; if (!f) return;
      f.text().then(function (t) {
        var r = C.fromT212(t);
        if (r.error) { $("#msg").textContent = r.error; return; }
        if (db.holdings.length && !confirm("Replace your current holdings with the " + r.holdings.length + " in this file?")) return;
        var buckets = {}; db.holdings.forEach(function (h) { buckets[h.sym] = h.bucket; });
        r.holdings.forEach(function (h) { h.bucket = buckets[h.sym] || (/^(VWRP|VWRL)\.L$/.test(h.sym) ? "core" : "satellite"); });
        db.holdings = r.holdings; save(); render();
        $("#msg").textContent = "Loaded " + r.holdings.length + ". Check share counts against Trading 212: the file must cover your whole history.";
      });
    };
    $("#exp").onclick = function () { var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(db)], { type: "application/json" })); a.download = "terminal-backup.json"; a.click(); };
    $("#rest").onchange = function () {
      var f = this.files[0]; if (!f) return;
      f.text().then(function (t) { try { var j = JSON.parse(t); if (!Array.isArray(j.holdings) || !Array.isArray(j.watch)) throw 0; db = { holdings: j.holdings, watch: j.watch, alerts: j.alerts || [], notes: j.notes || {} }; save(); render(); } catch (e) { $("#msg").textContent = "Not a terminal backup."; } });
    };
    wireRows();
  };

  V.chart = function () {
    var s = chartSym, q = F.quotes[s], t = tv(s);
    main.innerHTML = panel(esc(label(s)) + " CHART", 9, 4, "cc", q ? '<button class="x" id="src">switch chart source</button>' : esc(t), true) + panel("SYMBOL", 3, 2, "cq", "") + panel("NOTES", 3, 2, "cn", "saved as you type") + panel("NEWS ON " + esc(label(s)), 5, 2, "ct", "TradingView", true) + panel("ALERTS", 4, 2, "ca", "while open") + panel("COMPANY", 3, 2, "co", "", true);
    var own = q && (useTv[s] === undefined ? /\.L$/.test(s) : !useTv[s]);
    if ($("#src")) $("#src").onclick = function () { useTv[s] = !!own; render(); };
    if (own) $("#cc").innerHTML = lineChart(q.s);
    else widget($("#cc"), "advanced-chart", { symbol: t, interval: "D", theme: "dark", autosize: true, allow_symbol_change: true, timezone: "Europe/London", style: "1", studies: ["STD;SMA"] });
    widget($("#ct"), "timeline", { feedMode: "symbol", symbol: t, displayMode: "regular" });
    widget($("#co"), "symbol-profile", { symbol: t });
    var held = db.holdings.filter(function (h) { return h.sym === s; })[0];
    $("#cq").innerHTML = '<div class="stats"><div><span>Last (feed)</span><b>' + (q ? num(q.p) : "—") + '</b></div><div><span>Day</span><b class="' + tone(chg(q)) + '">' + pc(chg(q)) + "</b></div></div>" + (held ? "<div>You hold " + esc(held.qty) + " at " + num(+held.cost) + "</div>" : "") +
      '<div class="form"><button id="w">' + (db.watch.indexOf(s) >= 0 ? "Remove from" : "Add to") + ' watchlist</button></div><a class="amb" target="_blank" rel="noopener" href="https://www.cnbc.com/quotes/' + encodeURIComponent(s.replace(/\.L$/, "-GB")) + '">CNBC quote page ↗</a>';
    if (/[\^=]/.test(s)) $("#cq a").remove();
    $("#cn").innerHTML = '<textarea id="note" placeholder="Thesis, what is priced in, what would change your mind"></textarea>';
    $("#note").value = db.notes[s] || ""; $("#note").oninput = function () { db.notes[s] = this.value; save(); };
    $("#w").onclick = function () { var i = db.watch.indexOf(s); if (i >= 0) db.watch.splice(i, 1); else db.watch.push(s); save(); render(); };
    var mine = db.alerts.filter(function (a) { return a.sym === s; });
    $("#ca").innerHTML = q ? '<form class="form" id="al"><select name="dir" aria-label="Direction"><option value="above">Above</option><option value="below">Below</option></select><input name="px" type="number" step="any" min="0" placeholder="Price" required><button>Set alert</button></form>' + mine.map(function (a) { return "<div>" + a.dir + " " + num(a.px) + (a.hit ? ' <span class="amb">hit</span>' : "") + ' <button class="x" data-al="' + db.alerts.indexOf(a) + '">✕</button></div>'; }).join("") + '<div class="dim">Checked against the delayed feed, only while the terminal is open. Not a stop-loss.</div>' : '<div class="msg">This ticker is not in the price feed, so alerts cannot run on it.</div>';
    if ($("#al")) $("#al").onsubmit = function (e) { e.preventDefault(); db.alerts.push({ sym: s, dir: e.target.dir.value, px: +e.target.px.value, hit: false }); save(); if (window.Notification && Notification.permission === "default") Notification.requestPermission(); render(); checkAlerts(); };
    $$("[data-al]").forEach(function (b) { b.onclick = function () { db.alerts.splice(+b.dataset.al, 1); save(); render(); }; });
  };

  V.news = function () {
    var feeds = ["All", "Mine", "Top", "World", "Finance", "Investing", "Earnings", "Economy", "Europe", "Tech", "Health"];
    main.innerHTML = panel("CNBC HEADLINES", 8, 6, "nn", "opens on cnbc.com") + panel("LIVE WIRE", 4, 6, "nw", "TradingView", true);
    $("#nn").innerHTML = '<div class="form"><select id="nf" aria-label="Feed">' + feeds.map(function (f) { return "<option" + (f === newsFeed ? " selected" : "") + ">" + f + "</option>"; }).join("") + '</select><input id="nq" placeholder="Search headlines" style="width:260px" value="' + esc(newsText) + '"></div><div id="nl"></div>';
    function list() {
      var re = mineRe();
      $("#nl").innerHTML = newsHtml(F.news.filter(function (n) { return (newsFeed === "All" || (newsFeed === "Mine" ? re && re.test(n.t) : n.f === newsFeed)) && n.t.toLowerCase().indexOf(newsText.toLowerCase()) >= 0; }));
    }
    $("#nf").onchange = function () { newsFeed = this.value; list(); }; $("#nq").oninput = function () { newsText = this.value; list(); }; list();
    widget($("#nw"), "timeline", { feedMode: "all_symbols", displayMode: "regular" });
  };

  // TradingView index maps, labelled with a London fund that tracks each index.
  var MAPS = [["SPX500", "S&P 500 · VUSA"], ["NASDAQ100", "Nasdaq 100 · EQQQ"], ["UK100", "FTSE 100 · ISF"], ["DJDJI", "Dow 30"], ["AllUSA", "All US"], ["funds", "Compare funds"]];
  var FUNDS = ["VWRP.L", "SWDA.L", "VUSA.L", "CSPX.L", "EQQQ.L", "ISF.L", "VUKE.L", "SGLN.L", "SPY", "QQQ", "IWM", "SMH", "SOXX", "XBI", "ARKK", "BOTZ", "URA", "XLK", "XLF", "XLE", "XLV"];
  var mapSrc = "SPX500", mapDays = 1;
  // Sessions back for each period; the colour scales with the period so long ones are not all solid.
  function move(q, n) { var k = Math.min(n, q.s.length - 1); return k >= 0.9 * n ? 100 * (q.p / q.s[q.s.length - 1 - k] - 1) : null; }
  function fundMap() {
    var full = { 1: 2, 5: 4, 22: 8, 125: 25 }[mapDays];
    var list = FUNDS.concat(db.holdings.map(function (h) { return h.sym; }).filter(function (s) { return ETFS.test(s) && FUNDS.indexOf(s) < 0; })).filter(function (s) { return F.quotes[s]; })
      .map(function (s) { return { s: s, d: mapDays === 1 ? chg(F.quotes[s]) : move(F.quotes[s], mapDays) }; })
      .filter(function (x) { return x.d != null; }).sort(function (a, b) { return b.d - a.d; });
    var held = db.holdings.map(function (h) { return h.sym; });
    return list.length ? '<div class="heat">' + list.map(function (x) {
      var k = (0.18 + 0.72 * Math.min(1, Math.abs(x.d) / full)).toFixed(2);
      return '<div data-go="' + esc(x.s) + '"' + (held.indexOf(x.s) >= 0 ? ' class="held"' : "") + ' style="background:rgba(' + (x.d < 0 ? "200,45,45," : "20,150,85,") + k + ')"><b>' + esc(x.s) + "</b><span>" + pc(x.d) + "</span></div>";
    }).join("") + "</div>" : '<div class="msg">Waiting for prices.</div>';
  }
  V.mkts = function () {
    main.innerHTML = panel("HEATMAP", 8, 4, "mh", mapSrc === "funds" ? "one tile per fund, from the feed" : "TradingView", true) + panel("OVERVIEW", 4, 6, "mo", "TradingView", true) + panel("FEED PRICES", 8, 2, "mf", "delayed");
    $("#mh").innerHTML = '<div class="mapbar pick">' + MAPS.map(function (m) { return '<button data-map="' + m[0] + '"' + (m[0] === mapSrc ? ' class="on"' : "") + ">" + esc(m[1]) + "</button>"; }).join("") + "<span></span>" +
      (mapSrc === "funds" ? [["1D", 1], ["1W", 5], ["1M", 22], ["6M", 125]].map(function (d) { return '<button data-md="' + d[1] + '"' + (d[1] === mapDays ? ' class="on"' : "") + ">" + d[0] + "</button>"; }).join("") : "") + '</div><div class="mapbody"></div>';
    var body = $("#mh .mapbody");
    if (mapSrc === "funds") body.innerHTML = fundMap();
    else widget(body, "stock-heatmap", { dataSource: mapSrc, grouping: "sector", blockSize: "market_cap_basic", blockColor: "change", hasTopBar: true });
    $$("[data-map]").forEach(function (b) { b.onclick = function () { mapSrc = b.dataset.map; render(); }; });
    $$("[data-md]").forEach(function (b) { b.onclick = function () { mapDays = +b.dataset.md; render(); }; });
    widget($("#mo"), "market-quotes", { symbolsGroups: [
      { name: "Indices", symbols: ["^GSPC", "^NDX", "^DJI", "^FTSE", "^GDAXI"].map(function (s) { return { name: tv(s), displayName: label(s) }; }) },
      { name: "FX", symbols: ["GBPUSD=X", "EURUSD=X", "GBPEUR=X"].map(function (s) { return { name: tv(s), displayName: label(s) }; }) },
      { name: "Commodities & crypto", symbols: ["GC=F", "BZ=F", "CL=F", "BTC-USD"].map(function (s) { return { name: tv(s), displayName: label(s) }; }) }] });
    $("#mf").innerHTML = quoteTable(Object.keys(NAMES).filter(function (s) { return F.quotes[s]; })); wireRows();
  };

  V.cal = function () {
    main.innerHTML = panel("ECONOMIC CALENDAR", 7, 6, "ce", "TradingView", true) + panel("YOUR EVENT SCREEN", 5, 6, "cs", '<a href="../">open the screen ↗</a>');
    widget($("#ce"), "events", { importanceFilter: "0,1", countryFilter: "us,gb,eu,de,cn,jp" });
    $("#cs").innerHTML = catalysts(30); wireRows();
  };

  V.help = function () {
    main.innerHTML = panel("COMMANDS", 6, 6, "hl") + panel("PUT IT IN YOUR DOCK", 6, 6, "hd");
    $("#hl").innerHTML = "<table>" + [["NVDA, BBY.L …", "Chart any ticker (London ends .L)"], ["ADD NVDA", "Add to watchlist"], ["HOME or 1", "Overview"], ["PORT or 2", "Portfolio"], ["CHART or 3", "Chart"], ["NEWS or 4", "Headlines"], ["NEWS OIL", "Search headlines"], ["MKTS or 5", "Heatmap and markets"], ["CAL or 6", "Economic calendar and your catalysts"], ["R", "Check for new data"], ["/", "Jump to the command line"]].map(function (r) { return '<tr><td class="amb">' + r[0] + '</td><td style="text-align:left">' + r[1] + "</td></tr>"; }).join("") + "</table>";
    $("#hd").innerHTML = "<p><b>Safari:</b> open this page, then File → Add to Dock.</p><p><b>Chrome:</b> the install icon in the address bar, or ⋮ → Cast, save and share → Install.</p><p>Add it first, then enter your portfolio inside the Dock app. The app and the browser may keep separate storage.</p><p class='dim'>CNBC headlines and feed prices are rebuilt by GitHub and can lag by 15 minutes to an hour or more. TradingView panels update on their own; some exchanges are delayed and some symbols are not available in free widgets. Check Trading 212 before you trade.</p>";
  };

  // ------------------------------------------------------ chrome + data
  var view = "home";
  function go(v) { view = v; if (location.hash !== "#" + v) history.replaceState(null, "", "#" + v); render(); }
  function openChart(s) { chartSym = s; go("chart"); }
  function render() {
    document.getElementById("tabs").innerHTML = VIEWS.map(function (v, i) { return '<button data-v="' + v[0] + '"' + (v[0] === view ? ' aria-current="page"' : "") + "><b>" + (i + 1) + "</b>" + v[1] + "</button>"; }).join("");
    $$("[data-v]", document.getElementById("tabs")).forEach(function (b) { b.onclick = function () { go(b.dataset.v); }; });
    main.className = view;
    V[view]();
    tape();
  }
  function tape() {
    document.getElementById("tape").innerHTML = ["^GSPC", "^NDX", "^FTSE", "^VIX", "^TNX", "GBPUSD=X", "BZ=F", "GC=F", "BTC-USD", "VWRP.L"].map(function (s) { var q = F.quotes[s]; return q ? "<span>" + esc(label(s)) + " " + num(q.p) + ' <span class="' + tone(chg(q)) + '">' + pc(chg(q)) + "</span></span>" : ""; }).join("") || '<span class="dim">Waiting for the price feed</span>';
  }
  function tick() {
    var now = new Date(), age = F.built ? Math.round((now - new Date(F.built)) / 60000) : null, el = document.getElementById("age");
    el.textContent = age == null ? "NO FEED" : "FEED " + (age < 60 ? age + "m" : age < 2880 ? Math.round(age / 60) + "h" : Math.round(age / 1440) + "d") + " OLD";
    el.className = age == null || age > 45 ? "old" : "";
    document.getElementById("clock").textContent = "LON " + now.toLocaleTimeString("en-GB", { timeZone: "Europe/London" }) + "  NY " + now.toLocaleTimeString("en-GB", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit" });
  }
  function checkAlerts() {
    var banner = document.getElementById("banner");
    db.alerts.forEach(function (a) {
      var q = F.quotes[a.sym]; if (!q || a.hit || !(a.dir === "above" ? q.p >= a.px : q.p <= a.px)) return;
      a.hit = true; save();
      var text = a.sym + " is " + a.dir + " " + num(a.px) + " (last " + num(q.p) + ", delayed)";
      var d = document.createElement("div"); d.textContent = "ALERT  " + text + "  · click to dismiss"; d.onclick = function () { d.remove(); }; banner.appendChild(d);
      try { if (window.Notification && Notification.permission === "granted") new Notification("Terminal alert", { body: text }); } catch (e) {}
    });
  }
  // feed.js is a script, so the page also works where fetch of a local file would not.
  function load() {
    var s = document.createElement("script"); s.src = "feed.js?t=" + Date.now();
    s.onload = function () {
      s.remove(); var next = window.__FEED__;
      if (!next || next.built === F.built) return;
      var first = !F.built; F = next; checkAlerts();
      // Do not redraw under someone who is typing, or reload the live widgets.
      var typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) && document.activeElement.id !== "cmd";
      // Chart, markets and news hold live widgets, so only the first load redraws them.
      if (!typing && (first || view === "home" || view === "port")) render(); else tape();
      tick();
    };
    s.onerror = function () { s.remove(); };
    document.body.appendChild(s);
  }
  function command(raw) {
    var parts = raw.trim().toUpperCase().split(/\s+/), c = parts[0], rest = parts.slice(1).join(" ");
    if (!c) return;
    var alias = { "1": "home", "2": "port", "3": "chart", "4": "news", "5": "mkts", "6": "cal", "7": "help", HOME: "home", PORT: "port", CHART: "chart", NEWS: "news", MKTS: "mkts", CAL: "cal", HELP: "help" };
    if (c === "R") return load();
    if (c === "ADD" && rest) { if (db.watch.indexOf(rest) < 0) db.watch.push(rest); save(); return render(); }
    if (c === "CHART" && rest) return openChart(rest);
    if (alias[c]) { if (c === "NEWS") { newsText = rest.toLowerCase(); newsFeed = "All"; } return go(alias[c]); }
    openChart(c);
  }
  document.getElementById("cmdform").onsubmit = function (e) { e.preventDefault(); var i = document.getElementById("cmd"); command(i.value); i.value = ""; i.blur(); };
  document.addEventListener("keydown", function (e) {
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "/") { e.preventDefault(); document.getElementById("cmd").focus(); }
    else if (/^[1-7]$/.test(e.key)) go(VIEWS[+e.key - 1][0]);
  });
  view = V[location.hash.slice(1)] ? location.hash.slice(1) : "home";
  render(); tick(); load();
  setInterval(tick, 1000); setInterval(load, 120000);
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(function () {});
})();
