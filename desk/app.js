(function () {
  "use strict";
  var S = window.__SCREEN__ || { names: [], resolved: [] }, Q = S.quotes || {};
  var ST = window.__STUDY__ || { rows: [], missing: [], listed: 0 };
  var C = window.Core, main = document.getElementById("main");
  var KEY = "desk-v1";
  var DEFAULTS = { account: "", riskPct: 2, maxPosPct: 8, maxOpenPct: 6, maxOpen: 4 };
  var db = { trades: [], notes: {}, settings: {} }, storageOk = true;
  try { var raw = localStorage.getItem(KEY); if (raw) db = Object.assign(db, JSON.parse(raw)); localStorage.setItem(KEY + "-probe", "1"); }
  catch (e) { storageOk = false; }
  db.settings = Object.assign({}, DEFAULTS, db.settings);
  function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { storageOk = false; } }

  // ---------------------------------------------------------- helpers
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function $(s) { return main.querySelector(s); }
  function $$(s) { return Array.prototype.slice.call(main.querySelectorAll(s)); }
  function sg(v, d) { return v == null || isNaN(v) ? "—" : (v > 0 ? "+" : "") + v.toFixed(d == null ? 1 : d) + "%"; }
  function tone(v) { return v > 0 ? "pos" : v < 0 ? "neg" : ""; }
  function gbp(v) { return v == null || isNaN(v) ? "—" : "£" + v.toLocaleString("en-GB", { maximumFractionDigits: v < 100 ? 2 : 0 }); }
  function iso(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  var TODAY = iso(new Date());
  function days(d) { return d ? Math.round((Date.parse(d) - Date.parse(TODAY)) / 86400000) : null; }
  function nice(d) { return d ? new Date(d + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "2-digit" }) : "—"; }
  function stat(k, v, n, cls) { return '<div class="panel stat"><span class="k">' + k + '</span><span class="v ' + (cls || "") + '">' + v + '</span><span class="n">' + (n || "") + "</span></div>"; }
  function field(label, id, value, attrs) { return '<label class="f"><span>' + label + '</span><input id="' + id + '" value="' + esc(value) + '" ' + (attrs || 'type="number" step="any" min="0"') + "></label>"; }
  function head(t, s) { return "<h1>" + t + '</h1><p class="sub">' + s + "</p>" + (storageOk ? "" : '<div class="note bad">This browser is not saving data. Anything you enter will be lost when you close the page.</div>'); }
  function names() { return S.names || []; }
  function byId(id) { return names().filter(function (n) { return n.id === id; })[0]; }
  function quote(n) { var q = Q[n.symbol]; return q && q.price ? q.price : (n.snapshot || {}).price; }
  function level(l) {
    if (!l) return null; var v = l.v; if (typeof v === "number") return v;
    var fx = Q[v.fx] && Q[v.fx].price;
    if (v.usd != null && fx) return v.fx === "GBPUSD=X" ? v.usd / fx * (v.to === "GBp" ? 100 : 1) : v.usd / fx;
    if (v.cash != null && Q[v.of] && Q[v.of].price) return v.cash + v.ratio * Q[v.of].price;
    return null;
  }
  function gbpPer(unit) {
    var u = Q["GBPUSD=X"] && Q["GBPUSD=X"].price, a = Q["AUDUSD=X"] && Q["AUDUSD=X"].price;
    if (unit === "GBp") return 0.01; if (unit === "GBP") return 1;
    if (unit === "USD" && u) return 1 / u; if (unit === "AUD" && a && u) return a / u;
    return "";
  }
  function open() { return db.trades.filter(function (t) { return !t.closed; }); }
  function closed() { return db.trades.filter(function (t) { return t.closed && isFinite(t.ret); }).sort(function (a, b) { return a.closed < b.closed ? -1 : 1; }); }
  function atRisk() { return open().reduce(function (s, t) { return s + (+t.lose || 0); }, 0); }

  // ---------------------------------------------------------- charts
  function hist(vals, label) {
    if (!vals.length) return "";
    var edges = [-1e9, -50, -30, -20, -10, -5, 0, 5, 10, 20, 30, 50, 1e9];
    var names_ = ["<-50", "-50", "-30", "-20", "-10", "-5", "0", "5", "10", "20", "30", "50+"];
    var bins = names_.map(function () { return 0; });
    vals.forEach(function (v) { for (var i = 0; i < 12; i++) if (v > edges[i] && v <= edges[i + 1]) { bins[i]++; break; } });
    var max = Math.max.apply(null, bins) || 1, w = 40;
    return '<svg viewBox="0 0 480 160" role="img" aria-label="' + esc(label) + '">' + bins.map(function (b, i) {
      var h = b / max * 112;
      return '<rect x="' + (i * w + 3) + '" y="' + (130 - h) + '" width="' + (w - 6) + '" height="' + h + '" rx="3" fill="var(--' + (i < 6 ? "down" : "up") + ')"/>' +
        (b ? '<text x="' + (i * w + w / 2) + '" y="' + (125 - h) + '" text-anchor="middle">' + b + "</text>" : "") +
        '<text x="' + (i * w + w / 2) + '" y="148" text-anchor="middle">' + names_[i] + "</text>";
    }).join("") + '<text x="480" y="10" text-anchor="end">return bucket, % (lower edge)</text></svg>';
  }
  function curve(vals) {
    if (vals.length < 2) return "";
    var c = [0]; vals.forEach(function (v) { c.push(c[c.length - 1] + v); });
    var lo = Math.min.apply(null, c), hi = Math.max.apply(null, c), r = hi - lo || 1;
    function x(i) { return 4 + i / (c.length - 1) * 420; } function y(v) { return 12 + (hi - v) / r * 120; }
    return '<svg viewBox="0 0 480 145" role="img" aria-label="Cumulative return per trade, added up"><line x1="4" x2="424" y1="' + y(0) + '" y2="' + y(0) + '" stroke="var(--line)"/>' +
      '<polyline fill="none" stroke="var(--accent)" stroke-width="2.5" points="' + c.map(function (v, i) { return x(i) + "," + y(v); }).join(" ") + '"/>' +
      '<text x="430" y="' + (y(c[c.length - 1]) + 4) + '">' + sg(c[c.length - 1], 0) + "</text></svg>";
  }

  // ---------------------------------------------------------- views
  var V = {};
  var ticketSeed = null, researchId = null;

  V.today = function () {
    var up = names().filter(function (n) { return days(n.date) >= 0; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; }).slice(0, 8);
    var passed = names().filter(function (n) { return days(n.date) < 0; });
    var o = open(), acct = +db.settings.account, risk = atRisk(), limit = acct * db.settings.maxOpenPct / 100;
    var warn = [];
    if (!acct) warn.push('Set your account value in <a href="#rules">Rules &amp; data</a> so the Desk can size trades.');
    if (acct && risk > limit) warn.push("Money at risk on open trades (" + gbp(risk) + ") is over your limit of " + gbp(limit) + ".");
    if (o.length > db.settings.maxOpen) warn.push(o.length + " trades are open. Your limit is " + db.settings.maxOpen + ".");
    o.forEach(function (t) { if (t.eventDate && days(t.eventDate) <= 2) warn.push("<b>" + esc(t.name) + "</b>: " + (days(t.eventDate) < 0 ? "the event date has passed, so close it in the journal." : "event in " + days(t.eventDate) + " day(s). Your plan was to " + (t.plan === "hold" ? "hold through it." : "be out before it."))); });
    var age = days(S.asof);
    if (age != null && age < -8) warn.push("The screen's analysis is " + -age + " days old.");
    var n = closed().length;
    main.innerHTML = head("Today", new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }) + " · screen analysis as of " + nice(S.asof)) +
      warn.map(function (w) { return '<div class="note">' + w + "</div>"; }).join("") +
      '<div class="grid">' + stat("Open trades", o.length, "limit " + db.settings.maxOpen) + stat("At risk if all fail", gbp(risk), acct ? "limit " + gbp(limit) : "no account value set") +
      stat("Closed trades logged", n, n < 30 ? "too few to judge an edge" : "see My edge") + stat("Events in 14 days", names().filter(function (x) { var d = days(x.date); return d >= 0 && d <= 14; }).length, "on your screen") + "</div>" +
      "<h2>Open positions</h2>" + (o.length ? '<div class="panel scroll"><table><tr><th>Name</th><th>Event</th><th class="r">At risk</th><th>Get out if</th></tr>' + o.map(function (t) {
        return "<tr><td><b>" + esc(t.name) + "</b></td><td>" + nice(t.eventDate) + "</td><td class='r'>" + gbp(+t.lose) + "</td><td>" + esc(t.kill) + "</td></tr>"; }).join("") + "</table></div>"
        : '<div class="panel muted">Nothing open. Start from a catalyst below.</div>') +
      "<h2>Next catalysts</h2>" + '<div class="panel scroll"><table><tr><th>In</th><th>Name</th><th>What happens</th><th></th></tr>' + up.map(function (x) {
        return "<tr><td><b>" + days(x.date) + "d</b><br><span class='muted'>" + nice(x.date) + "</span></td><td><b>" + esc(x.name) + "</b><br><span class='tag'>" + esc(x.type) + "</span></td><td>" + esc(x.event) + "</td><td><button class='btn small' data-research='" + esc(x.id) + "'>Research</button></td></tr>"; }).join("") + "</table></div>" +
      (passed.length ? '<p class="muted">Date passed, outcome not yet recorded on the screen: ' + passed.map(function (x) { return esc(x.name); }).join(", ") + ".</p>" : "");
    $$("[data-research]").forEach(function (b) { b.onclick = function () { researchId = b.dataset.research; go("research"); }; });
  };

  var QUESTIONS = [
    ["priced", "What is the price already assuming?", "Work backwards from today's price. What has to be true?"],
    ["differ", "Where do you disagree with the market, and why are you the one who is right?", "If you cannot answer this there is no trade."],
    ["evidence", "What did the primary documents say?", "8-K, briefing documents, RNS. Quote the line that matters."],
    ["pre", "Pre-mortem: it is the day after and you lost. What happened?", ""],
    ["kill", "What specific fact would make you leave before the date?", "Something you can check."]];

  V.research = function () {
    var list = names().slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    if (!byId(researchId)) researchId = (list.filter(function (n) { return days(n.date) >= 0; })[0] || list[0] || {}).id;
    var n = byId(researchId);
    if (!n) { main.innerHTML = head("Research", "The screen's data did not load."); return; }
    var note = db.notes[n.id] || {}, px = quote(n), up = level(n.up), dn = level(n.down);
    var be = px && up > px && dn < px ? (px - dn) / (up - dn) : null;
    var us = n.market === "US", t = encodeURIComponent(n.symbol.split(".")[0]);
    var links = us ? [["SEC filings", "https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=" + t + "&type=8-K"], ["FDA advisory calendar", "https://www.fda.gov/advisory-committees/advisory-committee-calendar"], ["Trials", "https://clinicaltrials.gov/search?spons=" + encodeURIComponent(n.name)], ["Short interest", "https://finance.yahoo.com/quote/" + t + "/key-statistics/"]]
      : [["RNS (Investegate)", "https://www.investegate.co.uk/company/" + t], ["Takeover Panel", "https://www.thetakeoverpanel.org.uk/disclosure/disclosure-table"], ["Quote", "https://finance.yahoo.com/quote/" + encodeURIComponent(n.symbol)]];
    var answered = QUESTIONS.filter(function (q) { return (note[q[0]] || "").trim(); }).length;
    main.innerHTML = head("Research", "One name at a time. Answer in your own words; it saves as you type.") +
      '<label class="f"><span>Name</span><select id="pick">' + list.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === n.id ? " selected" : "") + ">" + esc(x.name) + " · " + nice(x.date) + "</option>"; }).join("") + "</select></label>" +
      '<div class="grid">' + stat("Price", px == null ? "—" : px.toFixed(2), esc(n.unit)) + stat("Days to event", days(n.date), esc(n.when)) +
      stat("Breakeven odds", be == null ? "—" : Math.round(be * 100) + "%", n.endpointBasis === "contractual" ? "contractual endpoints" : "indicative only: 52-week references", "wrn") +
      stat("Worksheet", answered + "/" + QUESTIONS.length, "answered") + "</div>" +
      '<div class="two" style="margin-top:14px"><div><div class="panel"><b>' + esc(n.event) + "</b>" +
      [["What it is", n.about], ["What the price implies", n.implied], ["Bull", n.bull], ["Bear", n.bear], ["Leave if", n.kill]].map(function (s) { return s[1] ? "<h2>" + s[0] + "</h2><div>" + esc(s[1]) + "</div>" : ""; }).join("") +
      "<h2>Primary sources</h2>" + links.map(function (l) { return '<a href="' + l[1] + '" target="_blank" rel="noopener">' + l[0] + " ↗</a>"; }).join(" · ") + "</div></div>" +
      '<div class="panel">' + QUESTIONS.map(function (q) { return '<label class="f"><span>' + q[1] + '</span><textarea data-q="' + q[0] + '" placeholder="' + esc(q[2]) + '">' + esc(note[q[0]]) + "</textarea></label>"; }).join("") +
      '<div class="btns"><button class="btn primary" id="toTicket">Take it to the ticket</button><button class="btn" id="copy">Copy a challenge prompt for Claude</button></div></div></div>';
    $("#pick").onchange = function () { researchId = this.value; V.research(); };
    $$("[data-q]").forEach(function (a) { a.oninput = function () { db.notes[n.id] = db.notes[n.id] || {}; db.notes[n.id][a.dataset.q] = a.value; save(); }; });
    $("#toTicket").onclick = function () { ticketSeed = n.id; go("ticket"); };
    $("#copy").onclick = function () {
      var me = db.notes[n.id] || {}, b = this;
      var text = "Act as a sceptical portfolio manager. Attack my thesis on " + n.name + " (" + n.ticker + "). Event: " + n.event + " on " + n.date + ". Price " + px + " " + n.unit + ".\n\n" +
        QUESTIONS.map(function (q) { return q[1] + "\n" + (me[q[0]] || "(not answered)"); }).join("\n\n") +
        "\n\nSearch primary sources. Tell me what I have wrong, what is already priced in, and the strongest reason not to do this. Do not give me a probability or a target.";
      (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { b.textContent = "Copied"; }, function () { window.prompt("Copy this:", text); });
    };
  };

  var CHECKS = ["I have read the primary source, not a headline", "I can say what the price already assumes", "I set the failure price myself, and it is not just the 52-week low", "I have checked cash runway or financing for a surprise raise", "I can afford the failure case overnight, with no stop to save me"];

  V.ticket = function () {
    var n = byId(ticketSeed), s = db.settings, note = n ? db.notes[n.id] || {} : {};
    var f = { name: n ? n.name : "", type: n ? n.type : "clin", px: n ? quote(n) : "", up: n ? level(n.up) : "", dn: n ? level(n.down) : "", fx: n ? gbpPer(n.unit) : gbpPer("USD"), date: n ? n.date : "", kill: note.kill || (n ? n.kill : ""), thesis: note.differ || "" };
    main.innerHTML = head("Trade ticket", "Size comes from what you lose if the event fails. Nothing is logged until the checklist is done.") +
      (n && n.endpointBasis !== "contractual" ? '<div class="note">These two prices are 52-week references, not outcomes of this event. Replace them with your own before you trust anything below.</div>' : "") +
      '<div class="two"><div class="panel">' +
      '<label class="f"><span>From the screen</span><select id="from"><option value="">Something else</option>' + names().map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === ticketSeed ? " selected" : "") + ">" + esc(x.name) + "</option>"; }).join("") + "</select></label>" +
      '<div class="row">' + field("Name", "name", f.name, 'type="text"') + '<label class="f"><span>Type</span><select id="type">' + [["clin", "Trial readout"], ["reg", "FDA / regulator"], ["bid", "Bid / merger"], ["earn", "Earnings"], ["other", "Other"]].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === f.type ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></label></div>" +
      '<div class="row">' + field("Price now", "px", f.px) + field("£ per 1 price unit", "fx", f.fx && +(+f.fx).toFixed(5)) + "</div>" +
      '<div class="row">' + field("Price if it works", "up", f.up) + field("Price if it fails", "dn", f.dn) + "</div>" +
      '<label class="f"><span>Your odds it works: <b id="pv">50%</b></span><input type="range" id="p" min="0" max="100" step="5" value="50"></label>' +
      '<div class="row">' + field("Event date", "date", f.date, 'type="date"') + '<label class="f"><span>Plan</span><select id="plan"><option value="before">Sell before the result</option><option value="hold">Hold through the result</option></select></label></div>' +
      '<label class="f"><span>Why the market is wrong, in one or two lines</span><textarea id="thesis">' + esc(f.thesis) + "</textarea></label>" +
      '<label class="f"><span>I get out early if</span><textarea id="kill">' + esc(f.kill) + "</textarea></label></div>" +
      '<div><div id="out"></div><div class="panel" style="margin-top:12px">' + CHECKS.map(function (c) { return '<label class="check"><input type="checkbox" class="ck">' + c + "</label>"; }).join("") +
      '<div class="btns"><button class="btn primary" id="log" disabled>Log the trade</button></div><p class="muted" id="why"></p></div></div></div>';
    var r = null;
    function calc() {
      $("#pv").textContent = $("#p").value + "%";
      r = C.ticket({ px: $("#px").value, up: $("#up").value, dn: $("#dn").value === "" ? NaN : $("#dn").value, p: $("#p").value, fx: $("#fx").value, account: s.account, riskPct: s.riskPct, maxPosPct: s.maxPosPct });
      var missing = [];
      if (!s.account) missing.push('set your account value in Rules &amp; data');
      if (!r && s.account) missing.push("need price, a higher success price, a lower failure price and the FX rate");
      $("#out").innerHTML = r ? '<div class="grid">' + stat("Position size", gbp(r.size), r.shares ? r.shares.toFixed(2) + " shares · capped by " + r.binds : r.binds) + stat("You lose if it fails", gbp(r.lose), sg(-r.d * 100) + " on the price", "neg") +
        stat("You make if it works", gbp(r.gain), sg(r.u * 100) + " on the price", "pos") + stat("Breakeven odds", Math.round(r.be * 100) + "%", "you say " + $("#p").value + "%", "wrn") + "</div>" +
        '<div class="note ' + (r.ev <= 0 ? "bad" : Math.abs(+$("#p").value / 100 - r.be) < 0.1 ? "" : "info") + '">' + (r.ev <= 0 ? "At your own odds this loses money on average. Pass." :
          Math.abs(+$("#p").value / 100 - r.be) < 0.1 ? "Your odds are within 10 points of breakeven. A small error in your judgement or your prices removes the edge." :
          "Expected move at your odds: " + sg(r.ev * 100) + ". It is only as good as your odds and your two prices.") + "</div>" +
        ($("#plan").value === "before" ? '<p class="muted">You plan to sell before the result, but this sizes for the failure case anyway, in case it lands early or you stay in.</p>' : "")
        : '<div class="panel muted">To size this: ' + missing.join("; ") + ".</div>";
      var ticks = $$(".ck").every(function (c) { return c.checked; });
      var why = [];
      if (!r || !r.size) why.push("a size above zero");
      if (!ticks) why.push("every box ticked");
      if (!$("#name").value.trim()) why.push("a name");
      if ($("#thesis").value.trim().length < 20) why.push("a thesis");
      if ($("#kill").value.trim().length < 10) why.push("an exit condition");
      if (r && s.account && atRisk() + r.lose > s.account * s.maxOpenPct / 100) why.push("room under your open-risk limit");
      if (open().length >= s.maxOpen) why.push("a free slot (max " + s.maxOpen + " open)");
      $("#log").disabled = why.length > 0;
      $("#why").textContent = why.length ? "Still needs: " + why.join(", ") + "." : "";
    }
    main.oninput = calc; main.onchange = calc;
    $("#from").onchange = function () { ticketSeed = this.value; V.ticket(); };
    $("#log").onclick = function () {
      db.trades.push({ id: "d" + Date.now(), name: $("#name").value.trim(), type: $("#type").value, opened: TODAY, closed: "", eventDate: $("#date").value, entry: +$("#px").value, exit: "", ret: null, p: +$("#p").value, worked: "", plan: $("#plan").value, thesis: $("#thesis").value.trim(), kill: $("#kill").value.trim(), cost: +r.size.toFixed(2), lose: +r.lose.toFixed(2), source: "desk" });
      save(); go("journal");
    };
    calc();
  };

  V.journal = function () {
    var o = open(), c = closed().slice().reverse();
    function typeSel(t) { return '<select data-type="' + esc(t.id) + '">' + [["untagged", "Not tagged"], ["clin", "Trial"], ["reg", "FDA"], ["bid", "Bid"], ["earn", "Earnings"], ["theme", "Long-term / pie"], ["other", "Other"]].map(function (x) { return '<option value="' + x[0] + '"' + (t.type === x[0] ? " selected" : "") + ">" + x[1] + "</option>"; }).join("") + "</select>"; }
    main.innerHTML = head("Journal", "Import your Trading 212 history to fill this in one go. The file is read in your browser and is not uploaded.") +
      '<div class="panel"><b>Import from Trading 212</b><p class="muted">In Trading 212: History, then the export button, choose orders, download the CSV. Importing the same file twice does not duplicate anything.</p><input type="file" id="csv" accept=".csv,text/csv"><div id="imp"></div></div>' +
      "<h2>Open</h2>" + (o.length ? o.map(function (t) {
        return '<div class="panel" style="margin-bottom:10px" data-row="' + esc(t.id) + '"><b>' + esc(t.name) + '</b> <span class="tag">' + esc(t.type) + '</span> <span class="muted">opened ' + nice(t.opened) + " at " + esc(t.entry) + " · event " + nice(t.eventDate) + "</span><p>" + esc(t.thesis) + '<br><span class="muted">Get out if: ' + esc(t.kill) + "</span></p>" +
          '<div class="row"><label class="f"><span>Exit price</span><input type="number" step="any" min="0" class="x"></label><label class="f"><span>Did the event go your way?</span><select class="w"><option value="">Not known yet / sold before</option><option value="yes">Yes</option><option value="no">No</option></select></label></div><div class="btns"><button class="btn primary small" data-close>Close trade</button><button class="btn small" data-del>Delete</button></div></div>'; }).join("")
        : '<div class="panel muted">No open trades. Log one from the trade ticket.</div>') +
      "<h2>Closed (" + c.length + ")</h2>" + (c.length ? '<div class="panel scroll"><table><tr><th>Closed</th><th>Name</th><th>Type</th><th class="r">Return</th><th>Went your way?</th><th></th></tr>' + c.map(function (t) {
        return "<tr><td>" + nice(t.closed) + "</td><td>" + esc(t.name) + "</td><td>" + typeSel(t) + "</td><td class='r " + tone(t.ret) + "'>" + sg(t.ret) + "</td><td>" + esc(t.worked || "—") + "</td><td><button class='btn small' data-rm='" + esc(t.id) + "' aria-label='Delete'>✕</button></td></tr>"; }).join("") + "</table></div>" : '<div class="panel muted">Nothing closed yet.</div>');
    $("#csv").onchange = function () {
      var file = this.files[0]; if (!file) return;
      file.text().then(function (text) {
        var r = C.fromT212(text);
        if (r.error) { $("#imp").innerHTML = '<div class="note bad">' + esc(r.error) + "</div>"; return; }
        var have = {}; db.trades.forEach(function (t) { have[t.id] = 1; });
        var add = r.trades.filter(function (t) { return !have[t.id]; });
        db.trades = db.trades.concat(add); save(); V.journal();
        $("#imp").innerHTML = '<div class="note good">Added ' + add.length + " closed trades." + (r.unmatched ? " " + r.unmatched + " sale(s) had no matching buy in this file; export a longer period to include them." : "") + " Tag the types below, and tag pie or long-term sales so they stay out of your event stats.</div>";
      });
    };
    $$("[data-type]").forEach(function (s) { s.onchange = function () { db.trades.forEach(function (t) { if (t.id === s.dataset.type) t.type = s.value; }); save(); }; });
    $$("[data-rm],[data-del]").forEach(function (b) { b.onclick = function () { var id = b.dataset.rm || b.closest("[data-row]").dataset.row; if (confirm("Delete this trade?")) { db.trades = db.trades.filter(function (t) { return t.id !== id; }); save(); V.journal(); } }; });
    $$("[data-close]").forEach(function (b) { b.onclick = function () {
      var box = b.closest("[data-row]"), x = parseFloat(box.querySelector(".x").value);
      if (!(x >= 0)) { alert("Enter the exit price."); return; }
      db.trades.forEach(function (t) { if (t.id === box.dataset.row) { t.exit = x; t.closed = TODAY; t.ret = +((x / t.entry - 1) * 100).toFixed(2); t.worked = box.querySelector(".w").value; } });
      save(); V.journal(); }; });
  };

  var edgeType = "events";
  V.edge = function () {
    var all = closed();
    var c = all.filter(function (t) { return edgeType === "all" ? true : edgeType === "events" ? t.type !== "theme" : t.type === edgeType; });
    var a = c.map(function (t) { return +t.ret; }), s = C.summary(a), need = C.tradesNeeded(a), cal = C.calibration(c);
    var pick = '<label class="f" style="max-width:280px"><span>Which trades</span><select id="et">' + [["events", "All except long-term / pie"], ["all", "Everything"], ["clin", "Trials"], ["reg", "FDA"], ["bid", "Bids"], ["earn", "Earnings"], ["untagged", "Not tagged"]].map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === edgeType ? " selected" : "") + ">" + x[1] + "</option>"; }).join("") + "</select></label>";
    var body;
    if (!a.length) body = '<div class="panel">No closed trades here yet. <a href="#journal">Import your Trading 212 history</a> and this page fills in.</div>';
    else {
      var verdict = !s.ci ? ["", "Fewer than five trades. Nothing can be said yet."] :
        s.ci[0] > 0 ? ["good", "Your average trade is positive and the 90% range stays above zero. Check it still holds without your best three, and remember this assumes trades are independent."] :
        s.ci[1] < 0 ? ["bad", "Your average trade is negative and the 90% range stays below zero. Stop adding size until you know why."] :
        ["", "Not proven either way. The 90% range for your average trade includes zero, so luck can explain the result." + (need ? " At this mix of wins and losses you would need roughly " + need + " trades to tell." : "")];
      body = '<div class="note ' + verdict[0] + '">' + verdict[1] + "</div>" +
        '<div class="grid">' + stat("Average per trade", sg(s.mean, 2), s.ci ? "90% range " + sg(s.ci[0]) + " to " + sg(s.ci[1]) : "", tone(s.mean)) + stat("Median trade", sg(s.median, 2), s.n + " trades", tone(s.median)) +
        stat("Hit rate", Math.round(s.hit * 100) + "%", "avg win " + sg(s.win) + " · avg loss " + sg(s.loss)) + stat("Profit factor", s.factor == null ? "—" : s.factor.toFixed(2), "gains ÷ losses, equal weight") +
        stat("Without best 3", sg(s.exTop, 2), "average of the rest", tone(s.exTop)) + stat("Worst trade", sg(s.worst), "best " + sg(s.best), "neg") + "</div>" +
        '<div class="two" style="margin-top:14px"><div class="panel"><b>Returns added up, in order</b>' + (curve(a) || '<p class="muted">Needs two trades.</p>') + '<p class="muted">Equal weight per trade. This is not your account return.</p></div><div class="panel"><b>Where your trades land</b>' + hist(a, "Histogram of your trade returns") + "</div></div>" +
        "<h2>Are your odds any good?</h2>" + (cal ? '<div class="grid">' + stat("Brier score", cal.brier.toFixed(3), "0 is perfect, 0.25 is always saying 50%") + stat("You said", Math.round(cal.said * 100) + "%", "average stated odds") + stat("It happened", Math.round(cal.got * 100) + "%", cal.n + " scored events") + "</div>" : '<div class="panel muted">Log trades through the ticket and mark whether the event went your way. After about 20 you will see whether you run optimistic.</div>');
    }
    main.innerHTML = head("My edge", "The question this page answers: is it skill yet, or could it be luck?") + pick + body;
    $("#et").onchange = function () { edgeType = this.value; V.edge(); };
  };

  var WIN = [["x_r40", "Buy 40 sessions before, sell before the result"], ["x_r20", "Buy 20 before, sell before"], ["x_r10", "Buy 10 before, sell before"], ["x_r5", "Buy 5 before, sell before"], ["x_react", "Hold only through the result"], ["x_hold", "Buy 20 before, hold to 5 sessions after"]];
  var studyWin = "x_r20";
  V.study = function () {
    var rows = ST.rows || [];
    if (!rows.length) { main.innerHTML = head("FDA study", "How small and mid-cap drug stocks moved around FDA decision dates.") + '<div class="note">The price data has not been built. The study fills in when the site is next rebuilt by GitHub.</div>'; return; }
    function col(k, f) { return rows.filter(f || function () { return true; }).map(function (r) { return r[k]; }).filter(function (v) { return v != null; }); }
    function line(label, a) { var s = C.summary(a); return "<tr><td>" + label + "</td><td class='r'>" + s.n + "</td><td class='r " + tone(s.median) + "'>" + sg(s.median) + "</td><td class='r " + tone(s.mean) + "'>" + sg(s.mean) + "</td><td class='r'>" + (s.hit == null ? "—" : Math.round(s.hit * 100) + "%") + "</td><td class='r neg'>" + sg(s.worst, 0) + "</td><td class='r'>" + (s.ci ? sg(s.ci[0]) + " to " + sg(s.ci[1]) : "—") + "</td></tr>"; }
    var th = '<tr><th></th><th class="r">Events</th><th class="r">Median</th><th class="r">Average</th><th class="r">Beat XBI</th><th class="r">Worst</th><th class="r">90% range of average</th></tr>';
    var run = C.summary(col("x_r20")), react = col("x_react"), big = react.filter(function (v) { return v <= -30; }).length;
    var say = run.ci && run.ci[0] > 0 ? "In this sample, buying 20 sessions ahead and selling before the result beat XBI on average, and the range stays above zero. The median (" + sg(run.median) + ") tells you what the typical trade did." :
      run.ci && run.ci[1] < 0 ? "In this sample, buying 20 sessions ahead and selling before the result lagged XBI on average. The run-up was not there to be had." :
      "In this sample the 20-session run-up is not reliably different from zero against XBI. Buying just because a date is coming has not been an edge on its own.";
    main.innerHTML = head("FDA study", rows.length + " decisions on small and mid-cap drug stocks, 2023 to 2026. All returns are relative to the XBI biotech ETF, before costs. \"Sell before\" means two sessions before the date.") +
      '<div class="note info"><b>What the numbers say.</b> ' + say + (react.length ? " Holding through the result, " + big + " of " + react.length + " lost 30% or more against XBI." : "") + "</div>" +
      '<div class="panel scroll"><table>' + th + WIN.map(function (w) { return line(w[1], col(w[0])); }).join("") + "</table></div>" +
      "<h2>Split by what the FDA decided</h2><p class='muted'>You do not know this when you buy. It shows what you are risking by staying in.</p>" +
      '<div class="panel scroll"><table>' + th + line("Result: approved", col("x_react", function (r) { return r.o === "a"; })) + line("Result: rejected (complete response letter)", col("x_react", function (r) { return r.o === "c"; })) + line("Run-up 20 before, later approved", col("x_r20", function (r) { return r.o === "a"; })) + line("Run-up 20 before, later rejected", col("x_r20", function (r) { return r.o === "c"; })) + "</table></div>" +
      "<h2>Does the share price matter?</h2>" + '<div class="panel scroll"><table>' + th + line("Run-up, price under $10", col("x_r20", function (r) { return r.px < 10; })) + line("Run-up, $10 and over", col("x_r20", function (r) { return r.px >= 10; })) + line("Result, price under $10", col("x_react", function (r) { return r.px < 10; })) + line("Result, $10 and over", col("x_react", function (r) { return r.px >= 10; })) + "</table></div>" +
      '<p class="muted">Prices are split-adjusted, so the $10 line is approximate for names that later split.</p>' +
      "<h2>Distribution</h2><div class='panel'><label class='f' style='max-width:420px'><span>Window</span><select id='sw'>" + WIN.map(function (w) { return '<option value="' + w[0] + '"' + (w[0] === studyWin ? " selected" : "") + ">" + w[1] + "</option>"; }).join("") + "</select></label>" + hist(col(studyWin), "Histogram of study returns") + "</div>" +
      "<h2>Every event</h2><div class='panel scroll'><table><tr><th>Date</th><th>Company</th><th>FDA</th><th class='r'>Run-up 20</th><th class='r'>Through result</th></tr>" + rows.slice().sort(function (a, b) { return a.d < b.d ? 1 : -1; }).map(function (r) { return "<tr><td>" + nice(r.d) + "</td><td>" + esc(r.n) + " <span class='muted'>" + esc(r.t) + "</span></td><td>" + (r.o === "a" ? "Approved" : "Rejected") + "</td><td class='r " + tone(r.x_r20) + "'>" + sg(r.x_r20) + "</td><td class='r " + tone(r.x_react) + "'>" + sg(r.x_react) + "</td></tr>"; }).join("") + "</table></div>" +
      "<h2>Read before using it</h2><div class='panel'><p>The event list is hand-compiled, mostly from CheckRare's orphan-drug calendars with approval dates from the FDA used where known. It was not checked event by event against company filings, and it is not every FDA decision.</p><p>" + (ST.listed - rows.length) + " of " + ST.listed + " listed events have no price history, mostly companies since bought or delisted. That biases the results, and the direction is not the same for both.</p><p>Where the date used is the target date and the FDA acted early, part of the reaction can sit in the run-up. Daily closes ignore spreads and FX. Events in the same months share market conditions, so the ranges are narrower than the true uncertainty.</p><p class='muted'>Missing: " + esc((ST.missing || []).join(", ") || "none") + ". Prices built " + nice((ST.built || "").slice(0, 10)) + ".</p></div>";
    $("#sw").onchange = function () { studyWin = this.value; V.study(); };
  };

  V.rules = function () {
    var s = db.settings;
    main.innerHTML = head("Rules & data", "Your limits. The ticket enforces them.") +
      '<div class="two"><div class="panel">' + field("Total account value (£)", "account", s.account) + field("Most to lose on one trade, % of account", "riskPct", s.riskPct) + field("Largest position, % of account", "maxPosPct", s.maxPosPct) + field("Most at risk across open trades, %", "maxOpenPct", s.maxOpenPct) + field("Most trades open at once", "maxOpen", s.maxOpen) +
      '<p class="muted">The starting numbers are suggestions. Change them to yours, then leave them alone while a trade is on.</p></div>' +
      '<div class="panel"><b>The routine</b><ol><li><b>Sunday:</b> read what the screen refresh changed. Pick at most two names.</li><li><b>Research:</b> fill the worksheet, then have it attacked.</li><li><b>Ticket:</b> set your own two prices and odds. If the size is zero, that is the answer.</li><li><b>Close:</b> log the exit and whether you were right.</li><li><b>Monthly:</b> open My edge. Change one rule at most.</li></ol>' +
      "<h2>Your data</h2><p class='muted'>Stored only in this browser. It does not sync between phone and computer, and clearing site data erases it. Back it up now and then.</p><div class='btns'><button class='btn' id='exp'>Download backup</button></div><label class='f' style='margin-top:12px'><span>Restore a backup</span><input type='file' id='rest' accept='.json'></label><p id='msg' class='muted'></p></div></div>";
    ["account", "riskPct", "maxPosPct", "maxOpenPct", "maxOpen"].forEach(function (k) { $("#" + k).oninput = function () { s[k] = this.value === "" ? "" : Math.max(0, +this.value); save(); }; });
    $("#exp").onclick = function () { var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(db, null, 1)], { type: "application/json" })); a.download = "desk-backup-" + TODAY + ".json"; a.click(); };
    $("#rest").onchange = function () {
      var f = this.files[0]; if (!f) return;
      f.text().then(function (t) {
        try { var j = JSON.parse(t); if (!Array.isArray(j.trades)) throw 0; if (!confirm("Replace everything in this browser with the backup?")) return; db = { trades: j.trades, notes: j.notes || {}, settings: Object.assign({}, DEFAULTS, j.settings) }; save(); V.rules(); }
        catch (e) { $("#msg").textContent = "That file is not a Desk backup."; }
      });
    };
  };

  // ---------------------------------------------------------- router
  function go(v) { if (location.hash === "#" + v) render(); else location.hash = v; }
  function render() {
    var v = location.hash.slice(1); if (!V[v]) v = "today";
    main.oninput = main.onchange = null;
    Array.prototype.forEach.call(document.querySelectorAll("nav button"), function (b) { if (b.dataset.view === v) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
    V[v](); window.scrollTo(0, 0);
  }
  Array.prototype.forEach.call(document.querySelectorAll("nav button"), function (b) { b.onclick = function () { go(b.dataset.view); }; });
  var theme = "dark"; try { theme = localStorage.getItem("desk-theme") || "dark"; } catch (e) {}
  document.documentElement.dataset.theme = theme;
  document.getElementById("theme").onclick = function (e) { e.preventDefault(); theme = theme === "dark" ? "light" : "dark"; document.documentElement.dataset.theme = theme; try { localStorage.setItem("desk-theme", theme); } catch (x) {} };
  window.addEventListener("hashchange", render);
  render();
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(function () {});
})();
