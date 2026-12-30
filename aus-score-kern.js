/* Erzeugt aus usd-score-kern.js (Australien_Dashboard_Seiten.py). */
/* ===========================================================================
   USD-Score: Rechenkern, Barometer und Kachel auf der Startseite
   ---------------------------------------------------------------------------
   Daten: daten/score.js (window.SCORE_DATEN). Der USD-Score ist je Tag die
   Summe aus "letzter Stand je Saeule x Gewicht" (wie im PDF-Report).
   Eigene Gewichte aus den Reglern liegen in localStorage, also je Geraet.
   =========================================================================== */
(function () {
  "use strict";

  var D = window.SCORE_DATEN;
  if (!D || !D.reihen) { return; }

  var SPEICHER = "dashboard-aud-gewichte";
  var SAEULEN = [
    { id: "arbeit",   name: "Arbeitsmarkt", zeichen: "👷" },
    { id: "infl",     name: "Inflation",    zeichen: "🔥" },
    { id: "wachstum", name: "Wachstum",     zeichen: "📈" },
    { id: "zins",     name: "Zinsen",       zeichen: "🏦" }
  ];
  var ZNAMEN = ["Sehr schwach", "Schwach", "Neutral", "Stark", "Sehr stark"];

  function zone(v) { return Math.min(4, Math.max(0, Math.floor(v / 20))); }
  function f1(v) { return v.toFixed(1).replace(".", ","); }
  function datumDe(iso) { return iso ? iso.split("-").reverse().join(".") : ""; }

  function standard() {
    var g = {};
    SAEULEN.forEach(function (s) { g[s.id] = D.gewichte[s.id]; });
    return g;
  }
  function gewichte() {
    var g = null;
    try { g = JSON.parse(localStorage.getItem(SPEICHER)); } catch (e) { }
    if (g && SAEULEN.every(function (s) { return typeof g[s.id] === "number"; })) { return g; }
    return standard();
  }
  function speichern(g) {
    try {
      if (g) { localStorage.setItem(SPEICHER, JSON.stringify(g)); }
      else { localStorage.removeItem(SPEICHER); }
    } catch (e) { }
  }
  function istStandard(g) {
    return SAEULEN.every(function (s) { return Math.abs(g[s.id] - D.gewichte[s.id]) < 0.05; });
  }

  // Letzter bekannter Wert je Tag (die Zinsreihe endet z. B. frueher als die anderen)
  function fortgeschrieben(spalte) {
    var letzter = null;
    return D.reihen[spalte].map(function (v) {
      if (v !== null && v !== undefined) { letzter = v; }
      return letzter;
    });
  }
  var fort = {};
  SAEULEN.forEach(function (s) { fort[s.id] = fortgeschrieben(s.id); });

  function reihe(g) {
    var summeG = SAEULEN.reduce(function (a, s) { return a + g[s.id]; }, 0);
    return D.tage.map(function (_, i) {
      if (!summeG) { return null; }
      var summe = 0;
      for (var j = 0; j < SAEULEN.length; j++) {
        var v = fort[SAEULEN[j].id][i];
        if (v === null) { return null; }
        summe += v * g[SAEULEN[j].id];
      }
      return Math.round(summe / summeG * 10) / 10;
    });
  }

  function aktuell(g) {
    var r = reihe(g), n = r.length - 1;
    var teile = {};
    SAEULEN.forEach(function (s) { teile[s.id] = fort[s.id][n]; });
    return { wert: r[n], datum: D.tage[n], teile: teile };
  }

  /* --- Halbkreis-Barometer (wie auf den Bereichsseiten) ------------------- */
  var NS = "http://www.w3.org/2000/svg";
  function sv(eltern, tag, attr) {
    var e = document.createElementNS(NS, tag);
    Object.keys(attr).forEach(function (a) { e.setAttribute(a, attr[a]); });
    eltern.appendChild(e);
    return e;
  }
  function pt(cx, cy, r, a) { var t = a * Math.PI / 180; return [cx + r * Math.cos(t), cy - r * Math.sin(t)]; }
  function bogen(cx, cy, r, a0, a1) {
    var p0 = pt(cx, cy, r, a0), p1 = pt(cx, cy, r, a1);
    return "M" + p0[0].toFixed(2) + " " + p0[1].toFixed(2) + " A" + r + " " + r + " 0 0 1 " +
      p1[0].toFixed(2) + " " + p1[1].toFixed(2);
  }
  function halbkreis(v) {
    var s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", "0 0 100 68");
    s.setAttribute("role", "img");
    s.setAttribute("aria-label", "AUD-Score " + f1(v) + " von 100, " + ZNAMEN[zone(v)]);
    for (var i = 0; i < 5; i++) {
      sv(s, "path", { d: bogen(50, 46, 38, 180 - i * 36 - 1.2, 180 - (i + 1) * 36 + 1.2), fill: "none",
        stroke: "var(--z" + i + ")", "stroke-width": 9, opacity: i === zone(v) ? 1 : 0.45 });
    }
    var n = pt(50, 46, 28, 180 - v * 1.8);
    sv(s, "line", { x1: 50, y1: 46, x2: n[0].toFixed(2), y2: n[1].toFixed(2), stroke: "var(--text-primaer)",
      "stroke-width": 2.4, "stroke-linecap": "round" });
    sv(s, "circle", { cx: 50, cy: 46, r: 3.4, fill: "var(--text-primaer)" });
    sv(s, "text", { x: 9, y: 56, "font-size": 6, fill: "var(--text-stumm)", "text-anchor": "middle" }).textContent = "0";
    sv(s, "text", { x: 91, y: 56, "font-size": 6, fill: "var(--text-stumm)", "text-anchor": "middle" }).textContent = "100";
    sv(s, "text", { x: 50, y: 66, "font-size": 16, "font-weight": 700, "text-anchor": "middle",
      fill: "var(--z" + zone(v) + "t)" }).textContent = f1(v);
    return s;
  }

  /* --- Kachel auf der Startseite ------------------------------------------ */
  function baueKachel() {
    var bild = document.getElementById("usdKachelBild");
    if (!bild) { return; }
    var g = gewichte(), a = aktuell(g);
    if (a.wert === null) { return; }
    bild.innerHTML = "";
    bild.appendChild(halbkreis(a.wert));
    var fuss = document.getElementById("usdKachelFuss");
    fuss.textContent = "";
    var z = document.createElement("b");
    z.className = "zc" + zone(a.wert);
    z.textContent = ZNAMEN[zone(a.wert)];
    fuss.appendChild(z);
    fuss.appendChild(document.createTextNode(" · Stand " + datumDe(a.datum) +
      (istStandard(g) ? "" : " · eigene Gewichtung")));
  }

  window.USDScore = {
    daten: D, SAEULEN: SAEULEN, ZNAMEN: ZNAMEN, zone: zone, f1: f1, datumDe: datumDe,
    standard: standard, gewichte: gewichte, speichern: speichern, istStandard: istStandard,
    reihe: reihe, aktuell: aktuell
  };

  baueKachel();
  // Zurueck-Taste im Browser: Kachel mit den gespeicherten Gewichten neu zeichnen
  window.addEventListener("pageshow", baueKachel);
})();
