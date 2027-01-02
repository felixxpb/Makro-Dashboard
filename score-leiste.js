/* ===========================================================================
   Score-Leiste auf der Startseite: alle acht Waehrungs-Scores nebeneinander.
   Die Daten-Dateien setzen alle window.SCORE_DATEN; index.html legt CAD und
   AUD deshalb vorher unter eigenem Namen ab (SCORE_CAD, SCORE_AUD).
   Rechnung wie in den Score-Kernen: letzter Stand je Saeule x Gewicht, mit den
   auf diesem Geraet eingestellten Reglern. Neues Land: in LAENDER ergaenzen.
   =========================================================================== */
(function () {
  "use strict";

  var ziel = document.getElementById("scoreLeiste");
  if (!ziel) { return; }

  var LAENDER = [
    { code: "USD", daten: window.SCORE_DATEN, speicher: "dashboard-usd-gewichte", seite: "usd-score.html" },
    { code: "EUR" },
    { code: "GBP" },
    { code: "JPY" },
    { code: "CHF" },
    { code: "CAD", daten: window.SCORE_CAD, speicher: "dashboard-cad-gewichte", seite: "can-score.html" },
    { code: "AUD", daten: window.SCORE_AUD, speicher: "dashboard-aud-gewichte", seite: "aus-score.html" },
    { code: "NZD" }
  ];
  var SAEULEN = ["arbeit", "infl", "wachstum", "zins"];
  var ZNAMEN = ["Sehr schwach", "Schwach", "Neutral", "Stark", "Sehr stark"];
  var NS = "http://www.w3.org/2000/svg";

  function zone(v) { return Math.min(4, Math.max(0, Math.floor(v / 20))); }
  function f1(v) { return v.toFixed(1).replace(".", ","); }
  function datumDe(iso) { return iso ? iso.split("-").reverse().join(".") : ""; }

  function gewichte(l) {
    var g = null;
    try { g = JSON.parse(localStorage.getItem(l.speicher)); } catch (e) { }
    if (g && SAEULEN.every(function (s) { return typeof g[s] === "number"; })) { return g; }
    return l.daten.gewichte;
  }

  function aktuell(l) {
    if (!l.daten || !l.daten.reihen) { return null; }
    var g = gewichte(l), summe = 0, summeG = 0;
    for (var i = 0; i < SAEULEN.length; i++) {
      var r = l.daten.reihen[SAEULEN[i]], v = null;
      for (var j = r.length - 1; j >= 0 && v === null; j--) {
        if (r[j] !== null && r[j] !== undefined) { v = r[j]; }
      }
      if (v === null) { return null; }
      summe += v * g[SAEULEN[i]];
      summeG += g[SAEULEN[i]];
    }
    if (!summeG) { return null; }
    var eigen = SAEULEN.some(function (s) { return Math.abs(g[s] - l.daten.gewichte[s]) >= 0.05; });
    return { wert: Math.round(summe / summeG * 10) / 10, datum: l.daten.tage[l.daten.tage.length - 1], eigen: eigen };
  }

  function sv(eltern, tag, attr) {
    var e = document.createElementNS(NS, tag);
    Object.keys(attr).forEach(function (a) { e.setAttribute(a, attr[a]); });
    eltern.appendChild(e);
    return e;
  }
  function pt(a, r) { var t = a * Math.PI / 180; return (50 + r * Math.cos(t)).toFixed(2) + " " + (46 - r * Math.sin(t)).toFixed(2); }

  // Halbkreis-Barometer wie auf der Score-Kachel; v = null zeichnet nur den leeren Bogen
  function barometer(v) {
    var s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", "0 0 100 52");
    s.setAttribute("aria-hidden", "true");
    for (var i = 0; i < 5; i++) {
      sv(s, "path", { d: "M" + pt(180 - i * 36 - 1.2, 40) + " A40 40 0 0 1 " + pt(180 - (i + 1) * 36 + 1.2, 40), fill: "none",
        stroke: v === null ? "var(--achse)" : "var(--z" + i + ")", "stroke-width": 9,
        opacity: v === null ? 0.35 : (i === zone(v) ? 1 : 0.4) });
    }
    if (v !== null) {
      var n = pt(180 - v * 1.8, 30).split(" ");
      sv(s, "line", { x1: 50, y1: 46, x2: n[0], y2: n[1], stroke: "var(--text-primaer)", "stroke-width": 2.6, "stroke-linecap": "round" });
      sv(s, "circle", { cx: 50, cy: 46, r: 3.8, fill: "var(--text-primaer)" });
    }
    return s;
  }

  function el(tag, klasse, text) {
    var e = document.createElement(tag);
    if (klasse) { e.className = klasse; }
    if (text !== undefined) { e.textContent = text; }
    return e;
  }

  function baue() {
    ziel.innerHTML = "";
    LAENDER.forEach(function (l) {
      var a = aktuell(l);
      var feld = el(a ? "a" : "div", "sl-feld" + (a ? "" : " sl-leer"));
      feld.appendChild(el("span", "sl-code", l.code));
      feld.appendChild(barometer(a ? a.wert : null));
      feld.appendChild(el("span", "sl-zahl" + (a ? " zc" + zone(a.wert) : ""), a ? f1(a.wert) : "–"));
      feld.appendChild(el("span", "sl-zone", a ? ZNAMEN[zone(a.wert)] : "folgt"));
      if (a) {
        var text = l.code + "-Score " + f1(a.wert) + " von 100, " + ZNAMEN[zone(a.wert)] + ", Stand " + datumDe(a.datum) +
          (a.eigen ? ", eigene Gewichtung" : "");
        feld.href = l.seite;
        feld.title = text;
        feld.setAttribute("aria-label", text);
      }
      ziel.appendChild(feld);
    });
  }

  baue();
  // Zurueck-Taste im Browser: mit den gespeicherten Gewichten neu zeichnen
  window.addEventListener("pageshow", baue);
})();
