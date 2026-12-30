/* Erzeugt aus score-anzeige.js (Australien_Dashboard_Seiten.py). */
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
    "zins": {
      "titel": "Zins-Score Australien",
      "gesamt": "zins",
      "gruppen": [
        {
          "k": "a",
          "n": "Leitzins und Notenbank",
          "gew": 33.0,
          "teile": [
            {
              "k": "n12",
              "n": "Richtung des Leitzinses",
              "w": 100.0
            }
          ]
        },
        {
          "k": "b",
          "n": "Zinserwartungen",
          "gew": 35.0,
          "teile": [
            {
              "k": "n13",
              "n": "2-jährige Rendite, Richtung",
              "w": 50.0
            },
            {
              "k": "n14",
              "n": "2-jährige Rendite zum Leitzins",
              "w": 50.0
            }
          ]
        },
        {
          "k": "c",
          "n": "Anleihen und Renditen",
          "gew": 32.0,
          "teile": [
            {
              "k": "n18",
              "n": "Lange Realrendite",
              "w": 44.11764705882353
            },
            {
              "k": "n19",
              "n": "Lange Breakeven-Inflation",
              "w": 32.35294117647059
            },
            {
              "k": "n24",
              "n": "10-jährige Rendite mit AUDUSD",
              "w": 23.529411764705884
            }
          ]
        }
      ],
      "kacheln": {
        "LEIT": "n12",
        "Y2": "n13",
        "Y2_ABSTAND": "n14",
        "REAL": "n18",
        "BE": "n19",
        "LANG": "n24"
      },
      "teilVon": {}
    },
    "infl": {
      "titel": "Inflations-Score Australien",
      "gesamt": "infl",
      "gruppen": [
        {
          "k": "b1",
          "n": "Verbraucherpreise",
          "gew": 24.0,
          "teile": [
            {
              "k": "cpi",
              "n": "CPI gesamt",
              "w": 45.5
            },
            {
              "k": "core",
              "n": "Kern-CPI",
              "w": 54.50000000000001
            }
          ]
        },
        {
          "k": "b2",
          "n": "Erzeugerpreise",
          "gew": 17.0,
          "nur": true
        },
        {
          "k": "b3",
          "n": "Ai Group Einkaufspreise",
          "gew": 18.5,
          "nur": true
        },
        {
          "k": "b4",
          "n": "Erwartungen",
          "gew": 13.5,
          "teile": [
            {
              "k": "erw5",
              "n": "Marktökonomen, 2 Jahre",
              "w": 72.72727272727272
            },
            {
              "k": "erw1",
              "n": "Haushalte, 1 Jahr",
              "w": 27.27272727272727
            }
          ]
        },
        {
          "k": "b5",
          "n": "Lieferketten (GSCPI)",
          "gew": 7.0,
          "nur": true
        },
        {
          "k": "b6",
          "n": "Ölpreis Brent",
          "gew": 20.0,
          "nur": true
        }
      ],
      "kacheln": {
        "CPI": "cpi",
        "CORE": "core",
        "PPI": "ppi",
        "AIG_PREIS": "aig_preis",
        "ERW5": "erw5",
        "ERW1": "erw1",
        "GSCPI": "gscpi",
        "BRENT": "brent"
      },
      "teilVon": {}
    },
    "arbeit": {
      "titel": "Arbeitsmarkt-Score Australien",
      "gesamt": "arbeit",
      "gruppen": [
        {
          "k": "g1",
          "n": "Vorlaufend",
          "gew": 37.0,
          "teile": [
            {
              "k": "aig_besch",
              "n": "Ai Group Beschäftigung",
              "w": 64.0
            },
            {
              "k": "jobseeker",
              "n": "JobSeeker (Daten fehlen noch)",
              "w": 36.0
            }
          ]
        },
        {
          "k": "g2",
          "n": "Angebot und Nachfrage",
          "gew": 30.0,
          "teile": [
            {
              "k": "paar_a",
              "n": "Offene-Stellen-Quote",
              "w": 33.33333333333333
            },
            {
              "k": "paar_b",
              "n": "Trennungen mit Kündigungen (Daten fehlen noch)",
              "w": 33.33333333333333
            },
            {
              "k": "paar_c",
              "n": "Kündigungen mit Löhnen (Daten fehlen noch)",
              "w": 33.33333333333333
            }
          ]
        },
        {
          "k": "g3",
          "n": "Beschäftigung",
          "gew": 33.0,
          "teile": [
            {
              "k": "beschaeftigung",
              "n": "Beschäftigung zum Vormonat",
              "w": 50.0
            },
            {
              "k": "alq",
              "n": "Arbeitslosenquote",
              "w": 50.0
            }
          ]
        }
      ],
      "kacheln": {
        "AIG_BESCH": "aig_besch",
        "VAC": "paar_a",
        "LOHN": "paar_c",
        "NFP": "beschaeftigung",
        "URATE": "alq"
      },
      "teilVon": {}
    },
    "wachstum": {
      "titel": "Wachstums-Score Australien",
      "gesamt": "wachstum",
      "gruppen": [
        {
          "k": "gA",
          "n": "Bruttoinlandsprodukt",
          "gew": 33.6,
          "nur": true
        },
        {
          "k": "gB",
          "n": "Aufträge und Aktivität",
          "gew": 17.6,
          "teile": [
            {
              "k": "neuauftr",
              "n": "Ai Group Neuaufträge",
              "w": 50.0
            },
            {
              "k": "aktivitaet",
              "n": "NAB Geschäftslage",
              "w": 50.0
            }
          ]
        },
        {
          "k": "gD",
          "n": "Stimmung",
          "gew": 25.2,
          "teile": [
            {
              "k": "verbraucher",
              "n": "Verbraucherstimmung (OECD)",
              "w": 44.89795918367347
            },
            {
              "k": "kleine_firmen",
              "n": "Kleinfirmen (Xero)",
              "w": 36.734693877551024
            },
            {
              "k": "firmenstimmung",
              "n": "Firmenstimmung (OECD)",
              "w": 18.367346938775512
            }
          ]
        },
        {
          "k": "gE",
          "n": "OECD Frühindikator",
          "gew": 11.2,
          "nur": true
        },
        {
          "k": "gF",
          "n": "Rohstoffe",
          "gew": 12.4,
          "teile": [
            {
              "k": "eisenerz",
              "n": "Eisenerz",
              "w": 50.0
            },
            {
              "k": "gold",
              "n": "Gold",
              "w": 50.0
            }
          ]
        }
      ],
      "kacheln": {
        "GDP": "gdp",
        "NEUAUFTR": "neuauftr",
        "NAB_LAGE": "aktivitaet",
        "VERBR": "verbraucher",
        "XERO": "kleine_firmen",
        "FIRMEN": "firmenstimmung",
        "CLI": "cli",
        "EISEN": "eisenerz",
        "GOLD": "gold"
      },
      "teilVon": {}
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
      var tip = "AUD-Score dieser Kennzahl: " + f1(v) + " von 100";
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
