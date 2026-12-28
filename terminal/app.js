(function () {
  "use strict";
  var C = window.Core, main = document.getElementById("main");
  var S = window.__SCREEN__ || { names: [] };
  var F = { news: [], quotes: {}, built: null }, INFO = window.__INFO__ || {};
  var KEY = "terminal-v1", storageOk = true;
  var db = { holdings: [], watch: ["^GSPC", "^NDX", "^FTSE", "VWRP.L", "GBPUSD=X", "^TNX", "NVDA", "XBI"], alerts: [], notes: {} };
  try { var saved = localStorage.getItem(KEY); if (saved) db = Object.assign(db, JSON.parse(saved)); localStorage.setItem(KEY + "-probe", "1"); }
  catch (e) { storageOk = false; }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { storageOk = false; } }

  var NAMES = { "^GSPC": "S&P 500", "^NDX": "Nasdaq 100", "^DJI": "Dow", "^RUT": "Russell 2000", "^FTSE": "FTSE 100", "^FTMC": "FTSE 250", "^GDAXI": "DAX", "^STOXX50E": "Stoxx 50", "^N225": "Nikkei", "^HSI": "Hang Seng", "^VIX": "VIX", "^IRX": "US 3m %", "^FVX": "US 5y %", "^TNX": "US 10y %", "^TYX": "US 30y %", "GBPUSD=X": "GBP/USD", "EURUSD=X": "EUR/USD", "GBPEUR=X": "GBP/EUR", "GC=F": "Gold", "SI=F": "Silver", "BZ=F": "Brent", "CL=F": "WTI", "NG=F": "Nat gas", "HG=F": "Copper", "BTC-USD": "Bitcoin", "ETH-USD": "Ether" };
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
    var map = { "^GSPC": "FOREXCOM:SPXUSD", "^NDX": "FOREXCOM:NSXUSD", "^DJI": "FOREXCOM:DJI", "^FTSE": "FOREXCOM:UKXGBP", "^GDAXI": "FOREXCOM:GRXEUR", "^VIX": "CAPITALCOM:VIX", "^IRX": "FRED:DGS3MO", "^FVX": "FRED:DGS5", "^TYX": "FRED:DGS30", "^TNX": "FRED:DGS10", "GBPUSD=X": "FX:GBPUSD", "EURUSD=X": "FX:EURUSD", "GBPEUR=X": "FX_IDC:GBPEUR", "GC=F": "TVC:GOLD", "BZ=F": "TVC:UKOIL", "CL=F": "TVC:USOIL", "BTC-USD": "BITSTAMP:BTCUSD", "ETH-USD": "BITSTAMP:ETHUSD" };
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
  var VIEWS = [["home", "Home"], ["port", "Portfolio"], ["chart", "Research"], ["news", "News"], ["mkts", "Markets"], ["cal", "Calendar"], ["help", "Help"]];
  var V = {};

  var TILES = ["^GSPC", "^NDX", "^FTSE", "^VIX", "^TNX", "GBPUSD=X", "BZ=F", "BTC-USD"];
  var SECTORS = { XLK: "Technology", SMH: "Semiconductors", XLC: "Comms", XLY: "Consumer disc.", XLF: "Financials", XLI: "Industrials", XLB: "Materials", XLE: "Energy", XLV: "Health care", XBI: "Biotech", XLP: "Staples", XLU: "Utilities", XLRE: "Real estate" };
  var ETFS = /^(IGLT|VGOV|IGLS|INXG|SLXX|VAGS)\.L$|^(SHY|IEF|TLT|TIP|LQD|HYG)$|^(VWRP|VWRL|VUSA|VUAG|CSPX|EQQQ|SWDA|ISF|VUKE|SGLN)\.L$|^(SPY|QQQ|IWM|XBI|SMH|SOXX|ARKK|BOTZ|URA|XL[A-Z]+)$/;
  var homeSym = "^GSPC", homeDays = 126;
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
    // A new price feed updates the panels around the chart without reloading TradingView.
    var key = [homeSym, picks.join(), !!db.homeSimple, homeDays, !!F.quotes[homeSym]].join("|");
    if ($("#hg") && main.dataset.key === key) $(".tiles").innerHTML = tiles;
    else {
      main.dataset.key = key;
      main.innerHTML = '<div class="tiles">' + tiles + "</div>" + area("port", "PORTFOLIO", db.holdings.length ? "today" : "", "hp") + area("chart", esc(label(homeSym)), db.homeSimple ? "daily closes" : "TradingView", "hg") +
      area("news", "CNBC", "your names in amber", "hn") + area("watch", "WATCHLIST", "click to chart", "hw") + area("move", "BIGGEST MOVERS", "last session, shares in your feed", "hv") +
      area("sect", "US SECTORS", "last session", "hs") + area("cat", "YOUR CATALYSTS", "", "hc");
    }
    $("#hp").innerHTML = db.holdings.length ? '<div class="stats"><div><span>Value</span><b>' + gbp(v.total) + '</b></div><div><span>Today</span><b class="' + tone(v.day) + '">' + gbp(v.day, true) + '</b></div><div><span>Total P&L</span><b class="' + tone(v.pl) + '">' + gbp(v.pl, true) + "</b></div></div><table>" +
      v.rows.slice().sort(function (a, b) { return (b.val || 0) - (a.val || 0); }).map(function (r) { return '<tr data-go="' + esc(r.h.sym) + '"><td class="amb">' + esc(r.h.sym) + "</td><td>" + gbp(r.val) + '</td><td class="' + tone(r.day) + '">' + gbp(r.day, true) + '</td><td class="dim">' + (r.weight == null ? "—" : r.weight.toFixed(0) + "%") + "</td></tr>"; }).join("") + "</table>"
      : '<div class="msg">Nothing here yet. Press 2 and add your holdings.</div>';
    var q = F.quotes[homeSym], own = q && db.homeSimple;
    if (!$("#hg").firstChild || own) {
      $("#hg").innerHTML = '<div class="pick">' + picks.map(function (x) { return '<button data-pick="' + esc(x) + '"' + (x === homeSym ? ' class="on"' : "") + ">" + esc(label(x)) + "</button>"; }).join("") + "<span></span>" +
        (own ? [["1M", 22], ["3M", 66], ["6M", 126], ["1Y", 253]].map(function (d) { return '<button data-days="' + d[1] + '"' + (d[1] === homeDays ? ' class="on"' : "") + ">" + d[0] + "</button>"; }).join("") : "") +
        (q ? '<button id="hsrc">' + (own ? "TradingView" : "Simple") + "</button>" : "") + '</div><div class="plot chartarea">' + (own ? bigChart(q, null, homeDays) : "") + "</div>";
      if (own) hover($("#hg"), q);
      else widget($("#hg .plot"), "advanced-chart", { symbol: tv(homeSym), interval: "D", theme: "dark", autosize: true, allow_symbol_change: true, withdateranges: true, range: "6M", timezone: "Europe/London", style: "1" });
      if ($("#hsrc")) $("#hsrc").onclick = function () { db.homeSimple = !db.homeSimple; save(); render(); };
    }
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
      '<div class="form"><label>Load Trading 212 history (choose all your CSV files at once): <input type="file" id="csv" accept=".csv" multiple style="width:auto"></label><button id="exp">Back up</button><label>Restore: <input type="file" id="rest" accept=".json" style="width:auto"></label><span id="msg" class="amb"></span></div>' +
      (v.unpriced ? '<div class="amb">' + v.unpriced + " holding(s) have no price in the feed. Type one in the Price box; they are left out of totals until then.</div>" : "") +
      "<table><tr><th>Ticker</th><th>Bucket</th><th>Shares</th><th>Avg cost</th><th>Price</th><th>Day</th><th>Value</th><th>P&L</th><th>P&L %</th><th>Weight</th><th></th></tr>" + v.rows.map(function (r, i) {
        var h = r.h;
        return '<tr data-go="' + esc(h.sym) + '"><td class="amb">' + esc(h.sym) + "</td><td>" + esc(h.bucket) + "</td><td>" + esc(h.qty) + "</td><td>" + num(+h.cost) + "</td><td>" + (r.live ? num(r.px) + ' <span class="dim">' + esc(r.ccy) + "</span>" : '<input data-price="' + i + '" type="number" step="any" value="' + esc(h.price) + '" style="width:90px" aria-label="Price per share for ' + esc(h.sym) + '" placeholder="per share"> <span class="dim">' + esc(r.ccy) + "</span>" + (h.price > 0 && h.cost > 0 && r.paid && (h.price / r.paid > 3 || h.price / r.paid < 1 / 3) ? '<div class="amb">Check units: far from your cost</div>' : "")) + '</td><td class="' + tone(r.day) + '">' + gbp(r.day, true) + "</td><td>" + gbp(r.val) + '</td><td class="' + tone(r.pl) + '">' + gbp(r.pl, true) + '</td><td class="' + tone(r.plPct) + '">' + pc(r.plPct) + "</td><td>" + (r.weight == null ? "—" : r.weight.toFixed(1) + "%") + '</td><td><button class="x" data-del="' + i + '" aria-label="Delete">✕</button></td></tr>';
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
      var files = Array.prototype.slice.call(this.files); if (!files.length) return;
      Promise.all(files.map(function (f) { return f.text(); })).then(function (texts) {
        var r = C.fromT212(texts, files.map(function (f) { return f.name; }));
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

  var span = 126, calc = { need: 10, exit: 18, years: 5 };
  // Price with axis labels, 50-day average, your cost and the dates at each end.
  function bigChart(q, cost, len) {
    len = len || span;
    var all = q.s, n = Math.min(len, all.length), s = all.slice(-n), off = all.length - n;
    var ma = s.map(function (_, i) { var e = off + i + 1; return e >= 50 ? all.slice(e - 50, e).reduce(function (a, b) { return a + b; }, 0) / 50 : null; });
    var vals = s.concat(ma.filter(function (v) { return v != null; }));
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), r = hi - lo || 1;
    function y(v) { return (390 - (v - lo) / r * 380).toFixed(1); }
    function line(a, col, dash) { var p = a.map(function (v, i) { return v == null ? null : (i / (n - 1) * 1000).toFixed(1) + "," + y(v); }).filter(Boolean).join(" "); return '<polyline fill="none" stroke="' + col + '" stroke-width="1.5"' + (dash ? ' stroke-dasharray="5 4"' : "") + ' vector-effect="non-scaling-stroke" points="' + p + '"/>'; }
    var grid = [0, 0.25, 0.5, 0.75, 1].map(function (k) { return '<line x1="0" x2="1000" y1="' + y(lo + r * k) + '" y2="' + y(lo + r * k) + '" stroke="#1c2127" vector-effect="non-scaling-stroke"/>'; }).join("");
    var axis = [1, 0.75, 0.5, 0.25, 0].map(function (k) { return "<span>" + num(lo + r * k) + "</span>"; }).join("");
    var held = cost > lo && cost < hi ? '<line x1="0" x2="1000" y1="' + y(cost) + '" y2="' + y(cost) + '" stroke="var(--blue)" stroke-dasharray="2 3" vector-effect="non-scaling-stroke"/>' : "";
    var start = q.dt ? q.dt[{ 253: 0, 126: 1, 66: 2, 22: 3 }[len]] : "";
    var hiS = Math.max.apply(null, s), loS = Math.min.apply(null, s), change = 100 * (s[n - 1] / s[0] - 1);
    var summary = '<div class="summary"><span>Start <b>' + num(s[0]) + "</b></span><span>Now <b>" + num(s[n - 1]) + '</b></span><span>Change <b class="' + tone(change) + '">' + pc(change) + "</b></span><span>High <b>" + num(hiS) + "</b></span><span>Low <b>" + num(loS) + '</b></span></div>';
    return summary + '<div class="chartbox"><div class="plotarea" data-off="' + off + '"><svg viewBox="0 0 1000 400" preserveAspectRatio="none">' + grid + line(s, "var(--amber)") + line(ma, "var(--dim)", true) + held + '</svg><i class="cross"></i><span class="tip"></span></div><div class="yax">' + axis + '</div></div><div class="xax"><span>' + esc(start) + '</span><span class="dim">solid: price · dashed: 50-day average' + (held ? " · blue: your cost" : "") + "</span><span>" + esc(q.dt ? q.dt[4] : "") + "</span></div>";
  }
  function hover(root, q) {
    var area = root.querySelector(".plotarea"); if (!area) return;
    var cross = area.querySelector(".cross"), tip = area.querySelector(".tip"), off = +area.dataset.off, s = q.s.slice(off);
    area.onmousemove = function (e) {
      var box = area.getBoundingClientRect(), k = Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)), i = Math.round(k * (s.length - 1)), x = i / (s.length - 1) * 100;
      var day = "";
      if (q.o && q.dt) { var d = new Date(q.dt[4] + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() - q.o[off + i]); day = d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) + " · "; }
      cross.style.display = tip.style.display = "block"; cross.style.left = x + "%";
      tip.textContent = day + num(s[i]) + " · " + pc(100 * (s[i] / s[0] - 1)) + " from start";
      tip.style.left = x > 50 ? "auto" : x + "%"; tip.style.right = x > 50 ? 100 - x + "%" : "auto";
    };
    area.onmouseleave = function () { cross.style.display = tip.style.display = "none"; };
  }
  function money(v, ccy) { if (!v) return "—"; var sym = { USD: "$", GBP: "£", GBp: "£", EUR: "€" }[ccy] || (ccy ? ccy + " " : ""); return sym + (v >= 1e12 ? (v / 1e12).toFixed(2) + "tn" : v >= 1e9 ? (v / 1e9).toFixed(1) + "bn" : (v / 1e6).toFixed(0) + "m"); }
  function fix(v, unit) { return v == null || isNaN(v) ? "—" : (+v).toFixed(1) + (unit || ""); }
  function kv(k, v, cls) { return '<div class="kv"><span>' + k + '</span><b class="' + (cls || "") + '">' + v + "</b></div>"; }

  V.chart = function () {
    var s = chartSym, q = F.quotes[s], t = tv(s), co = (INFO.companies || {})[s] || {};
    var held = db.holdings.filter(function (h) { return h.sym === s; })[0];
    var st = q ? C.stats(q.s) : null, bench = F.quotes[/\.L$/.test(s) ? "^FTSE" : "^GSPC"], benchName = /\.L$/.test(s) ? "FTSE 100" : "S&P 500";
    function area(name, title, note, id, flush) { return '<section class="p" style="grid-area:' + name + '"><h2>' + title + "<span>" + (note || "") + '</span></h2><div class="b' + (flush ? " flush" : "") + '" id="' + id + '"></div></section>'; }
    main.innerHTML = area("chart", esc(label(s)) + " " + esc(co.name || ""), co.sector ? esc(co.sector) : esc(t), "cc") + area("stats", "KEY NUMBERS", "from daily closes", "cq") +
      area("priced", "WHAT'S PRICED IN", "your assumptions", "cp") + area("news", "HEADLINES", "CNBC", "ct") + area("notes", "YOUR VIEW", "saved as you type", "cn") + area("you", "YOU AND THIS NAME", "", "ca");

    var picks = db.holdings.map(function (h) { return h.sym; }).concat(db.watch).filter(function (x, i, a) { return a.indexOf(x) === i; }).slice(0, 12);
    var own = q && db.simpleChart;
    $("#cc").innerHTML = '<div class="pick">' + picks.map(function (x) { return '<button data-pick="' + esc(x) + '"' + (x === s ? ' class="on"' : "") + ">" + esc(label(x)) + "</button>"; }).join("") + '</div><div class="pick"><div class="big">' + (q ? num(q.p) + ' <span class="' + tone(chg(q)) + '">' + pc(chg(q)) + "</span>" : "") + "</div><span></span>" +
      (own ? [["1M", 22], ["3M", 66], ["6M", 126], ["1Y", 253]].map(function (d) { return '<button data-span="' + d[1] + '"' + (d[1] === span ? ' class="on"' : "") + ">" + d[0] + "</button>"; }).join("") : "") + (q ? '<button id="src">' + (own ? "TradingView chart" : "Simple chart") + "</button>" : "") + '</div><div class="chartarea"></div>';
    var box = $("#cc .chartarea");
    if (own) { box.innerHTML = bigChart(q, held && q ? C.costIn(held, q.c, F.quotes) : null); hover(box, q); }
    else widget(box, "advanced-chart", { symbol: t, interval: "D", theme: "dark", autosize: true, allow_symbol_change: true, timezone: "Europe/London", style: "1", range: "6M" });
    $$("[data-pick]").forEach(function (b) { b.onclick = function () { chartSym = b.dataset.pick; render(); }; });
    $$("[data-span]").forEach(function (b) { b.onclick = function () { span = +b.dataset.span; render(); }; });
    if ($("#src")) $("#src").onclick = function () { db.simpleChart = !db.simpleChart; save(); render(); };

    if (q) {
      var rows = [["1 week", 5], ["1 month", 21], ["3 months", 63], ["6 months", 125], ["1 year", 250]].map(function (p) {
        var a = C.ret(q.s, p[1]), b = bench && s !== "^GSPC" && s !== "^FTSE" ? C.ret(bench.s, p[1]) : null;
        return "<tr><td>" + p[0] + '</td><td class="' + tone(a) + '">' + pc(a) + '</td><td class="' + (b == null || a == null ? "" : tone(a - b)) + '">' + (b == null || a == null ? "—" : pc(a - b)) + "</td></tr>";
      }).join("");
      $("#cq").innerHTML = "<table><tr><th>Return</th><th>This</th><th>vs " + benchName + "</th></tr>" + rows + "</table>" +
        '<div class="range"><i style="left:' + (st.pos || 0).toFixed(0) + '%"></i></div><div class="kv"><span>low ' + num(st.lo) + "</span><span>52-week closes</span><span>high " + num(st.hi) + "</span></div>" +
        kv("Position in range", fix(st.pos, "%")) + kv("vs 50-day average", st.ma50 ? pc(100 * (q.p / st.ma50 - 1)) : "—", st.ma50 ? tone(q.p - st.ma50) : "") + kv("vs 200-day average", st.ma200 ? pc(100 * (q.p / st.ma200 - 1)) : "—", st.ma200 ? tone(q.p - st.ma200) : "") +
        kv("Typical daily move", "±" + fix(st.typical, "%")) + kv("Today vs typical", st.typical ? fix(Math.abs(chg(q)) / st.typical, "×") : "—") + kv("Volatility, annualised", fix(st.vol, "%")) + kv("Worst fall in the year", fix(st.drawdown, "%"), "down") + (q.vr ? kv("Volume vs 20-day average", fix(q.vr, "×")) : "");
    } else $("#cq").innerHTML = '<div class="msg">This ticker is not in the price feed, so there are no numbers for it. Use the TradingView chart.</div>';

    var earn = co.earn && co.earn * 1000 > Date.now() ? new Date(co.earn * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—";
    var calcHtml = co.pe > 0 ? '<div class="form calc"><label>I need <input data-calc="need" type="number" value="' + calc.need + '">%/yr</label><label>exit P/E <input data-calc="exit" type="number" value="' + calc.exit + '"></label><label>in <input data-calc="years" type="number" value="' + calc.years + '"> yrs</label></div><div id="imp"></div>' : '<div class="dim">No positive earnings, so growth cannot be backed out of the P/E.</div>';
    $("#cp").innerHTML = co.name ? calcHtml + kv("P/E, last year", fix(co.pe)) + kv("P/E, next year", fix(co.fpe)) + kv("Revenue growth", co.growth == null ? "—" : pc(100 * co.growth)) + kv("Operating margin", co.margin == null ? "—" : fix(100 * co.margin, "%")) + kv("EV / EBITDA", fix(co.evebitda)) + kv("Market value", money(co.cap, co.capccy)) + (co.short == null ? "" : kv("Sold short", fix(100 * co.short, "%"))) + kv("Next results", earn) + '<div class="dim">Yahoo figures. Check before relying on them.</div>'
      : '<div class="msg">No company figures for this one. Funds, indices and currencies have none.</div>';
    function imp() {
      var el = $("#imp"); if (!el) return; var g = C.implied(co.pe, calc.need, calc.exit, calc.years);
      el.innerHTML = g == null ? "" : "Earnings must grow <b class='amb'>" + g.toFixed(1) + "% a year</b> for that. Do you believe more, or less? <span class='dim'>Ignores dividends.</span>";
    }
    $$("[data-calc]").forEach(function (i) { i.oninput = function () { calc[i.dataset.calc] = +i.value; imp(); }; }); imp();

    var word = WORDS[s] || (co.name ? co.name.split(/[ ,.]/)[0] : null);
    var re = word && word.length > 2 ? new RegExp("\\b(" + word.replace(/[^\w| &-]/g, "") + ")\\b", "i") : null;
    var hits = re ? F.news.filter(function (x) { return re.test(x.t); }) : [];
    $("#ct").innerHTML = (hits.length ? newsHtml(hits.slice(0, 20)) : '<div class="msg">No current CNBC headline names it.</div>') + (/[\^=]/.test(s) ? "" : '<a class="amb" target="_blank" rel="noopener" href="https://www.cnbc.com/quotes/' + encodeURIComponent(s.replace(/\.L$/, "-GB")) + '">CNBC page for ' + esc(s) + " ↗</a>");

    $("#cn").innerHTML = '<textarea id="note" placeholder="Why own it?&#10;What is the price assuming?&#10;Where do I disagree?&#10;What would prove me wrong?"></textarea>';
    $("#note").value = db.notes[s] || ""; $("#note").oninput = function () { db.notes[s] = this.value; save(); };

    var v = valued(), row = v.rows.filter(function (r) { return r.h.sym === s; })[0];
    var cat = (S.names || []).filter(function (x) { return x.symbol === s; })[0];
    var mine = db.alerts.filter(function (a) { return a.sym === s; });
    $("#ca").innerHTML = (row ? kv("You hold", esc(held.qty) + " at " + num(+held.cost)) + kv("Value", gbp(row.val)) + kv("P&L", gbp(row.pl, true) + " " + pc(row.plPct), tone(row.pl)) + kv("Weight", fix(row.weight, "%")) + (st && row.val ? kv("Typical day, in pounds", "±" + gbp(row.val * st.typical / 100)) : "") : '<div class="dim">Not in your portfolio.</div>') +
      (cat ? '<div class="amb">Catalyst ' + esc(cat.date) + "</div><div>" + esc(cat.event) + "</div>" : "") +
      '<div class="form"><button id="w">' + (db.watch.indexOf(s) >= 0 ? "Remove from" : "Add to") + " watchlist</button></div>" +
      (q ? '<form class="form" id="al"><select name="dir" aria-label="Direction"><option value="above">Above</option><option value="below">Below</option></select><input name="px" type="number" step="any" min="0" placeholder="Price" required><button>Set alert</button></form>' + mine.map(function (a) { return "<div>Alert " + a.dir + " " + num(a.px) + (a.hit ? ' <span class="amb">hit</span>' : "") + ' <button class="x" data-al="' + db.alerts.indexOf(a) + '">✕</button></div>'; }).join("") + '<div class="dim">Alerts run only while the terminal is open.</div>' : "");
    $("#w").onclick = function () { var i = db.watch.indexOf(s); if (i >= 0) db.watch.splice(i, 1); else db.watch.push(s); save(); render(); };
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
  var BOND_FUNDS = [["IGLT.L", "UK gilts"], ["IGLS.L", "UK gilts 0-5y"], ["VGOV.L", "UK gilts (Vanguard)"], ["INXG.L", "UK index-linked"], ["SLXX.L", "Sterling corporates"], ["VAGS.L", "Global, GBP hedged"], ["SHY", "US 1-3y"], ["IEF", "US 7-10y"], ["TLT", "US 20y+"], ["TIP", "US inflation-linked"], ["LQD", "US corporates"], ["HYG", "US high yield"]];
  // Yields move in basis points (0.01%); bond funds move in price, the opposite way to yields.
  function bonds() {
    function bp(a, b) { if (a == null || b == null) return "—"; var v = Math.round(100 * (a - b)); return (v > 0 ? "+" : "") + v + "bp"; }
    var yields = ["^IRX", "^FVX", "^TNX", "^TYX"].map(function (s) {
      var q = F.quotes[s]; if (!q) return "";
      var m = q.s.length > 21 ? q.s[q.s.length - 22] : null;
      return '<tr data-go="' + s + '"><td class="amb">' + label(s).replace(" %", "") + "</td><td>" + q.p.toFixed(2) + "%</td><td>" + bp(q.p, q.pc) + "</td><td>" + bp(q.p, m) + "</td></tr>";
    }).join("");
    var funds = BOND_FUNDS.map(function (b) {
      var q = F.quotes[b[0]]; if (!q) return "";
      return '<tr data-go="' + b[0] + '"><td class="amb">' + b[1] + ' <span class="dim">' + b[0] + "</span></td><td>" + num(q.p) + '</td><td class="' + tone(chg(q)) + '">' + pc(chg(q)) + '</td><td class="' + tone(q.m) + '">' + pc(q.m) + "</td></tr>";
    }).join("");
    return "<table><tr><th>US Treasury yield</th><th>Now</th><th>Day</th><th>1m</th></tr>" + (yields || '<tr><td class="dim">Waiting for prices</td></tr>') + "</table><table><tr><th>Bond fund price</th><th>Last</th><th>Day</th><th>1m</th></tr>" + funds + "</table>";
  }
  V.mkts = function () {
    main.innerHTML = panel("HEATMAP", 8, 4, "mh", mapSrc === "funds" ? "one tile per fund, from the feed" : "TradingView", true) + panel("OVERVIEW", 4, 3, "mo", "TradingView", true) + panel("FEED PRICES", 8, 2, "mf", "delayed") + panel("BONDS", 4, 3, "mb", "from the feed");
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
    $("#mb").innerHTML = bonds();
    $("#mf").innerHTML = quoteTable(Object.keys(NAMES).filter(function (s) { return F.quotes[s]; })); wireRows();
  };

  V.cal = function () {
    main.innerHTML = panel("ECONOMIC CALENDAR", 7, 6, "ce", "TradingView", true) + panel("YOUR EVENT SCREEN", 5, 6, "cs", '<a href="../">open the screen ↗</a>');
    widget($("#ce"), "events", { importanceFilter: "0,1", countryFilter: "us,gb,eu,de,cn,jp" });
    $("#cs").innerHTML = catalysts(30); wireRows();
  };

  V.help = function () {
    main.innerHTML = panel("COMMANDS", 6, 6, "hl") + panel("PUT IT IN YOUR DOCK", 6, 6, "hd");
    $("#hl").innerHTML = "<table>" + [["NVDA, BBY.L …", "Research any ticker (London ends .L)"], ["ADD NVDA", "Add to watchlist"], ["HOME or 1", "Overview"], ["PORT or 2", "Portfolio"], ["RESEARCH or 3", "Research: numbers, what is priced in, your view"], ["NEWS or 4", "Headlines"], ["NEWS OIL", "Search headlines"], ["MKTS or 5", "Heatmap and markets"], ["CAL or 6", "Economic calendar and your catalysts"], ["R", "Check for new data"], ["/", "Jump to the command line"]].map(function (r) { return '<tr><td class="amb">' + r[0] + '</td><td style="text-align:left">' + r[1] + "</td></tr>"; }).join("") + "</table>";
    $("#hd").innerHTML = "<p><b>Safari:</b> open this page, then File → Add to Dock.</p><p><b>Chrome:</b> the install icon in the address bar, or ⋮ → Cast, save and share → Install.</p><p>Add it first, then enter your portfolio inside the Dock app. The app and the browser may keep separate storage.</p><p class='dim'>CNBC headlines and feed prices are rebuilt by GitHub about every 10 minutes. The age at the top shows if that has stopped. TradingView panels update on their own; some exchanges are delayed and some symbols are not available in free widgets. Check Trading 212 before you trade.</p>";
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
    var alias = { "1": "home", "2": "port", "3": "chart", "4": "news", "5": "mkts", "6": "cal", "7": "help", HOME: "home", PORT: "port", CHART: "chart", RESEARCH: "chart", NEWS: "news", MKTS: "mkts", CAL: "cal", HELP: "help" };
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
  // A phone pauses timers in the background, so reload on return.
  document.addEventListener("visibilitychange", function () { if (!document.hidden) load(); });
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(function () {});
})();
