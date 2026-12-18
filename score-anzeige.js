/* ===========================================================================
   USD-Score im Dashboard
   1) Ring oben rechts in jeder Kachel, die eine Kennzahl des Scores ist
   2) Uebersicht je Bereich (Halbkreis-Barometer + Liste aller Kennzahlen)

   Daten: daten/score.js (window.SCORE_DATEN, taeglich vom Server berechnet).
   Struktur und Gewichte stehen hier; sie spiegeln die Rechenregeln in
   09_Trading_Plan/05_USD_Score.md. Aendert man dort Gewichte, hier anpassen.
   Die Seite setzt window.SCORE_BEREICH = "arbeit" | "infl" | "wachstum" | "zins".
   =========================================================================== */
(function () {
  "use strict";

  var D = window.SCORE_DATEN;
  var BEREICH = window.SCORE_BEREICH;
  if (!D || !D.komp || !BEREICH) { return; }

  /* --- Struktur ---------------------------------------------------------- */
  // gew = Anteil der Gruppe am Bereichs-Score (%), w = Anteil der Kennzahl an ihrer Gruppe (%)
  // k = Schluessel in score.js (komp), n = Name. "nur" = Gruppe ohne Einzelkennzahlen.
  var STRUKTUR = {
    arbeit: {
      titel: "Arbeitsmarkt-Score", gesamt: "arbeit",
      gruppen: [
        { k: "g1", n: "Vorlaufend", gew: 37, teile: [
          { k: "ism_m",  n: "ISM Industrie · Beschäftigung", w: 14 },
          { k: "ism_s",  n: "ISM Dienste · Beschäftigung", w: 26 },
          { k: "chal",   n: "Challenger Kündigungen", w: 37.5 },
          { k: "claims", n: "Erstanträge Arbeitslosenhilfe", w: 22.5 }] },
        { k: "g2", n: "Angebot und Nachfrage", gew: 30, teile: [
          { k: "ka", n: "Offene Stellen mit Einstellungen", w: 100 / 3 },
          { k: "kb", n: "Entlassungen mit Kündigungen", w: 100 / 3 },
          { k: "kc", n: "Kündigungen mit Löhnen", w: 100 / 3 }] },
        { k: "g3", n: "Beschäftigung", gew: 33, teile: [
          { k: "nfp",   n: "Beschäftigte außerhalb Landwirtschaft", w: 50 },
          { k: "urate", n: "Arbeitslosenquote", w: 50 }] }
      ],
      kacheln: { ICSA: "claims", PAYEMS: "nfp", UNRATE: "urate", CES0500000003: "c_ahe",
                 JTSJOR: "ka", JTSHIR: "ka", JTSTSR: "kb", JTSQUR: "kb",
                 ISM_MFG_EMP: "ism_m", ISM_SVC_EMP: "ism_s", ECIALLCIV: "c_eci", CHALLENGER: "chal" },
      teilVon: { c_ahe: "Kündigungen mit Löhnen", c_eci: "Kündigungen mit Löhnen",
                 ka: "Offene Stellen mit Einstellungen", kb: "Entlassungen mit Kündigungen" }
    },
    infl: {
      titel: "Inflations-Score", gesamt: "infl",
      gruppen: [
        { k: "b1", n: "Verbraucherpreise", gew: 24, teile: [
          { k: "cpi",  n: "CPI gesamt", w: 10.92 / 24 * 100 },
          { k: "core", n: "Kern-CPI", w: 13.08 / 24 * 100 }] },
        { k: "b2", n: "Erzeugerpreise", gew: 17, teile: [
          { k: "ppi",  n: "PPI gesamt", w: 7.735 / 17 * 100 },
          { k: "cppi", n: "Kern-PPI", w: 9.265 / 17 * 100 }] },
        { k: "b3", n: "ISM Preise", gew: 15, teile: [
          { k: "ism_m", n: "ISM Industrie · Preise", w: 35 },
          { k: "ism_s", n: "ISM Dienste · Preise", w: 65 }] },
        { k: "b4", n: "Erwartungen", gew: 17, teile: [
          { k: "be",   n: "Breakeven 5 Jahre", w: 8 / 17 * 100 },
          { k: "ff",   n: "Breakeven 5y5y", w: 6 / 17 * 100 },
          { k: "mich", n: "Michigan Inflationserwartung", w: 3 / 17 * 100 }] },
        { k: "b5", n: "Lieferketten (GSCPI)", gew: 7, nur: true },
        { k: "b6", n: "Ölpreis Brent", gew: 20, nur: true }
      ],
      kacheln: { CPIAUCSL: "cpi", CPILFESL: "core", PPIFIS: "ppi", PPIFES: "cppi",
                 ISM_MFG_PRICE: "ism_m", ISM_SVC_PRICE: "ism_s", GSCPI: "gscpi", DCOILBRENTEU: "brent",
                 T5YIE: "be", T5YIFR: "ff", MICH: "mich" },
      teilVon: {}
    },
    wachstum: {
      titel: "Wachstums-Score", gesamt: "wachstum",
      gruppen: [
        { k: "gA", n: "Bruttoinlandsprodukt", gew: 30, teile: [
          { k: "gdp",    n: "Reales BIP", w: 40 },
          { k: "gdpnow", n: "GDPNow", w: 60 }] },
        { k: "gB", n: "ISM Aufträge", gew: 27.5, teile: [
          { k: "no", n: "ISM Industrie · Neue Aufträge", w: 100 / 3 },
          { k: "bl", n: "ISM Industrie · Auftragsbestand", w: 100 / 3 },
          { k: "ba", n: "ISM Dienste · Geschäftsaktivität", w: 100 / 3 }] },
        { k: "gC", n: "Harte Aufträge", gew: 10, teile: [
          { k: "dg",    n: "Auftragseingang langlebige Güter", w: 50 },
          { k: "ratio", n: "Aufträge zu Lieferungen", w: 50 }] },
        { k: "gD", n: "Stimmung", gew: 22.5, teile: [
          { k: "cb",   n: "Verbrauchervertrauen (Conference Board)", w: 40 },
          { k: "mich", n: "Verbrauchervertrauen (Michigan)", w: 15 },
          { k: "nfib", n: "Kleinunternehmer (NFIB)", w: 45 }] },
        { k: "gE", n: "OECD Frühindikator", gew: 10, nur: true }
      ],
      kacheln: { GDPNOW: "gdpnow", A191RL1Q225SBEA: "gdp", ISM_MFG_NO: "no", ISM_MFG_BACKLOG: "bl",
                 ISM_SVC_BUSACT: "ba", DGORDER: "dg", DG_ORDER_SHIP: "ratio", CB_CCI: "cb",
                 MICH_ICE: "mich", NFIB: "nfib", OECD_CLI: "gE" },
      teilVon: {}
    },
    zins: {
      titel: "Zins-Score", gesamt: "zins",
      gruppen: [
        { k: "a", n: "Leitzins und Fed", gew: 33, teile: [
          { k: "n12", n: "Richtung des Leitzinses", w: 65 },
          { k: "n3",  n: "Dot Plot", w: 35 }] },
        { k: "b", n: "Zinserwartungen", gew: 35, teile: [
          // Nr. 9 (Zinserwartung aus Futures) zaehlt im laufenden Score noch nicht, deshalb 50 / 50
          { k: "n13", n: "2-jährige Rendite, Richtung", w: 50 },
          { k: "n14", n: "2-jährige Rendite zum Leitzins", w: 50 }] },
        { k: "c", n: "Anleihen und Renditen", gew: 32, teile: [
          { k: "n18", n: "Realrendite 10 Jahre", w: 37.5 },
          { k: "n19", n: "Breakeven 10 Jahre", w: 27.5 },
          { k: "n23", n: "Term Premium", w: 15 },
          { k: "n24", n: "Anleihe-Future mit Dollar-Index", w: 20 }] }
      ],
      kacheln: { FED_LEITZINS: "n12", DGS2: "n13", DGS2_ABSTAND: "n14", DFII10: "n18", T10YIE: "n19",
                 THREEFYTP10: "n23", ZB_FUTURE: "n24" },
      teilVon: {}
    }
  };

  var S = STRUKTUR[BEREICH];
  var KOMP = D.komp[BEREICH] || {};
  if (!S) { return; }

  /* --- Zonen ------------------------------------------------------------- */
  var ZNAMEN = ["Sehr schwach", "Schwach", "Neutral", "Stark", "Sehr stark"];
  function zone(v) { return Math.min(4, Math.max(0, Math.floor(v / 20))); }
  function f1(v) { return v.toFixed(1).replace(".", ","); }
  function f0(v) { return String(Math.round(v)); }
  function wert(k) { var e = KOMP[k]; return e ? e.wert : null; }
  function datumDe(iso) { return iso ? iso.split("-").reverse().join(".") : ""; }

  /* --- SVG-Bausteine ------------------------------------------------------ */
  var NS = "http://www.w3.org/2000/svg";
  function svg(attr) {
    var s = document.createElementNS(NS, "svg");
    Object.keys(attr).forEach(function (a) { s.setAttribute(a, attr[a]); });
    return s;
  }
  function sv(eltern, tag, attr) {
    var e = document.createElementNS(NS, tag);
    Object.keys(attr).forEach(function (a) { e.setAttribute(a, attr[a]); });
    eltern.appendChild(e);
    return e;
  }
  function pt(cx, cy, r, a) { var t = a * Math.PI / 180; return [cx + r * Math.cos(t), cy - r * Math.sin(t)]; }
  function bogen(cx, cy, r, a0, a1) {
    var p0 = pt(cx, cy, r, a0), p1 = pt(cx, cy, r, a1);
    return "M" + p0[0].toFixed(2) + " " + p0[1].toFixed(2) + " A" + r + " " + r + " 0 " +
      ((a0 - a1) > 180 ? 1 : 0) + " 1 " + p1[0].toFixed(2) + " " + p1[1].toFixed(2);
  }

  // Offener Ring (270 Grad), links unten = 0, rechts unten = 100
  function ring(v, strich, zahlGroesse) {
    var s = svg({ viewBox: "0 0 100 100", role: "img", "aria-label": "Score " + f1(v) + " von 100" });
    var r = 50 - strich / 2 - 4;
    sv(s, "path", { d: bogen(50, 50, r, 225, -45), fill: "none", stroke: "var(--sc-bahn)", "stroke-width": strich, "stroke-linecap": "round" });
    if (v > 0) {
      sv(s, "path", { d: bogen(50, 50, r, 225, Math.max(225 - v * 2.7, -45)), fill: "none",
        stroke: "var(--z" + zone(v) + ")", "stroke-width": strich, "stroke-linecap": "round" });
    }
    var t = sv(s, "text", { x: 50, y: 50 + zahlGroesse * 0.36, "font-size": zahlGroesse, "font-weight": 700,
      "text-anchor": "middle", fill: "var(--z" + zone(v) + "t)" });
    t.textContent = f0(v);
    return s;
  }

  // Halbkreis wie das Plumbing-Barometer
  function halbkreis(v) {
    var s = svg({ viewBox: "0 0 100 68", role: "img", "aria-label": "Score " + f1(v) + " von 100" });
    for (var i = 0; i < 5; i++) {
      sv(s, "path", { d: bogen(50, 46, 38, 180 - i * 36 - 1.2, 180 - (i + 1) * 36 + 1.2), fill: "none",
        stroke: "var(--z" + i + ")", "stroke-width": 9, opacity: i === zone(v) ? 1 : 0.45 });
    }
    var n = pt(50, 46, 28, 180 - v * 1.8);
    sv(s, "line", { x1: 50, y1: 46, x2: n[0].toFixed(2), y2: n[1].toFixed(2), stroke: "var(--text-primaer)",
      "stroke-width": 2.4, "stroke-linecap": "round" });
    sv(s, "circle", { cx: 50, cy: 46, r: 3.4, fill: "var(--text-primaer)" });
    var a = sv(s, "text", { x: 9, y: 58, "font-size": 6, fill: "var(--text-stumm)", "text-anchor": "middle" }); a.textContent = "0";
    var b = sv(s, "text", { x: 91, y: 58, "font-size": 6, fill: "var(--text-stumm)", "text-anchor": "middle" }); b.textContent = "100";
    var t = sv(s, "text", { x: 50, y: 67, "font-size": 17, "font-weight": 700, "text-anchor": "middle",
      fill: "var(--z" + zone(v) + "t)" });
    t.textContent = f1(v);
    return s;
  }

  function el(tag, klasse, text) {
    var e = document.createElement(tag);
    if (klasse) { e.className = klasse; }
    if (text !== undefined && text !== null) { e.textContent = text; }
    return e;
  }

  /* --- 1) Ring in der Kachel --------------------------------------------- */
  window.ScoreAnzeige = {
    ecke: function (kachel) { return this.eckeFuer(S.kacheln[kachel.schluessel]); },
    // Ring fuer eine Kennzahl nach Score-Schluessel (auch fuer Abschnitte ohne Kachel, z.B. Dot Plot)
    eckeFuer: function (key) {
      var v = key ? wert(key) : null;
      if (v === null) { return null; }
      var box = el("div", "score-ecke");
      var tip = "USD-Score dieser Kennzahl: " + f1(v) + " von 100";
      if (S.teilVon[key]) { tip += " (Teil von „" + S.teilVon[key] + "“)"; }
      box.title = tip;
      var r = el("div", "score-ring");
      r.appendChild(ring(v, 11, 30));
      box.appendChild(r);
      box.appendChild(el("div", "score-label", "Score"));
      return box;
    }
  };

  /* --- 2) Uebersicht ----------------------------------------------------- */
  function baueUebersicht(ziel) {
    var gesamtE = D.letzte && D.letzte[S.gesamt];
    if (!gesamtE) { return; }
    var gesamt = gesamtE.wert;

    var u = el("section", "sc-ueb");
    u.setAttribute("aria-label", S.titel);

    var links = el("div", "sc-links");
    links.appendChild(el("p", "sc-titel", S.titel));
    var bild = el("div", "sc-halb");
    bild.appendChild(halbkreis(gesamt));
    links.appendChild(bild);
    links.appendChild(el("div", "sc-zone zc" + zone(gesamt), ZNAMEN[zone(gesamt)]));
    links.appendChild(el("div", "sc-stand", "Stand " + datumDe(gesamtE.datum)));
    u.appendChild(links);

    var liste = el("div", "sc-liste");
    S.gruppen.forEach(function (g) {
      var gv = wert(g.k);
      var kopf = el("div", "sc-gruppe");
      kopf.appendChild(el("b", null, g.n));
      kopf.appendChild(el("span", "sc-gew", g.gew.toLocaleString("de-DE") + " %"));
      kopf.appendChild(el("span", "sc-zahl zc" + (gv === null ? "x" : zone(gv)), gv === null ? "–" : f1(gv)));
      liste.appendChild(kopf);
      (g.teile || []).forEach(function (t) {
        var tv = wert(t.k);
        var z = el("div", "sc-zeile");
        var p = el("span", "sc-punkt");
        p.style.background = tv === null ? "var(--achse)" : "var(--z" + zone(tv) + ")";
        z.appendChild(p);
        z.appendChild(el("span", null, t.n));
        z.appendChild(el("span", "sc-gew", (t.w * g.gew / 100).toLocaleString("de-DE", { maximumFractionDigits: 1, minimumFractionDigits: 1 }) + " %"));
        z.appendChild(el("span", "sc-zahl zc" + (tv === null ? "x" : zone(tv)), tv === null ? "–" : f0(tv)));
        liste.appendChild(z);
      });
    });
    u.appendChild(liste);
    ziel.appendChild(u);
  }

  function start() {
    var ziel = document.getElementById("scoreUebersicht");
    if (ziel) { baueUebersicht(ziel); }
  }
  if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", start); } else { start(); }
})();
