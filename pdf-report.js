/* ===========================================================================
   Makro-Dashboard - PDF-Report ("MakroReport")
   Fassung vom 2026-10-04: Kombi-Version nach Felix' Vorgaben (vierte Fassung;
   davor: Neuaufbau 2026-09-27, Sicherung in 05_Dashboard/pdf-report.js.alt-2026-09-27).

   AUFBAU (Entscheidung Felix, 2026-10-04, A4 hochkant, Hintergrund hellgrau):
   1. Kopf + "FIST 5 auf einen Blick": NFP, CPI Headline, US GDP, FED Leitzins,
      VIX - je Kennzahl, 3-Jahres-Kurve und Trend-Balken des Bereichs.
   2. Heatmap-Tabellen (duenne Trennlinien) mit ALLEN Kennzahlen von
      Arbeitsmarkt, Inflation, Wachstum. Zinsen: FED Leitzins, Realrendite,
      Breakeven. Farbe = Richtung der Veraenderung, Saettigung = relative
      Staerke innerhalb der Zeile (1M/3M/6M).
   3. Uebersicht: Trend-Verteilung (Donuts), Balance fallend/steigend,
      Datenfrische.
   4. Plumbing als reine Datenliste (keine Heatmap). SPAETER: Stress-Score als
      Barometer (Vorhaben Felix, 2026-10-04) - dafuer ist hier Platz.
   5. Kapitalrotation: vier Ratio-Charts im 2x2-Raster (XLY/XLP, IYT/XLU,
      HYG/TLT, VUG/VTV). Es liegen nur die Ratios vor, nicht SPX/Einzel-ETFs.
   6. Regime: ZSK-Chart mit Regime-Baendern (D1, 3 Monate), US02Y, US10Y,
      Renditen-Tabelle mit IPDA-Regime, IPDA- und 3-Tage-Regime-Kasten,
      darunter die Core Setups des aktuellen IPDA-Regimes (aus
      window.REGIME_LOGIK.core, gleiche Liste wie auf der Regime-Seite).
   Entfallen gegenueber der Fassung vom 2026-09-27: Datenfazit-Kaesten,
   Inflation-Kategorienseite, FOMC-Dot-Plot, Leitzinsen weiterer Notenbanken.

   Funktionsweise unveraendert: Pro Bereich werden die gleichen Datendateien
   und bereiche/*-kacheln.js nachgeladen wie auf der Unterseite; alle Werte
   werden mit window.MOTOR (motor.js) berechnet, die Regime-Einstufung kommt
   aus window.REGIME_LOGIK (regime-ansicht.js). Keine zweite Rechenlogik.
   Charts werden als PDF-Vektoren gezeichnet.

   Neutral: nur Daten und Zaehlungen, keine Bewertung (CLAUDE.md Abschnitt 5).
   =========================================================================== */

(function () {
  "use strict";

  /* =========================================================================
     1. Gestaltung
     ========================================================================= */

  var C = {
    papier:     [236, 239, 242],  // Seitenhintergrund (leichtes Hellgrau)
    karte:      [246, 247, 249],
    kartenRand: [211, 216, 222],
    tinte:      [27, 35, 45],
    matt:       [91, 102, 117],
    zart:       [128, 137, 150],
    linie:      [196, 202, 209],  // duenne Trennlinien in Tabellen
    linieDunkel:[139, 148, 160],
    raster:     [213, 218, 224],
    bandNull:   [190, 196, 203],
    akzent:     [31, 78, 121],
    akzentFlaeche: [214, 222, 232],
    gut:        [30, 122, 76],
    schlecht:   [179, 38, 30],
    neutralZelle: [223, 227, 232],
    neutralBalken: [201, 206, 214],
    weiss:      [255, 255, 255]
  };

  /* Heatmap-Farben (Flaeche, Textfarbe) in drei Staerkestufen */
  var HEAT_ROT  = [[[244, 199, 195], C.tinte], [[231, 137, 127], C.tinte], [[207, 74, 62], C.weiss]];
  var HEAT_GRUEN = [[[197, 228, 209], C.tinte], [[127, 194, 155], C.tinte], [[47, 157, 99], C.weiss]];

  /* Regime-Baender und Badges (auf hellgrauem Grund gut lesbar) */
  var REGIME_FARBE = {
    "Bull Steepener": [249, 228, 189],
    "Bear Steepener": [207, 233, 214],
    "Bull Flattener": [248, 214, 196],
    "Bear Flattener": [240, 196, 196],
    "Steepenertwist": [227, 230, 234],
    "Flattenertwist": [227, 230, 234],
    "Neutral":        [236, 239, 242]
  };
  var REGIME_AKZENT = {
    "Bull Steepener": [217, 140, 43],
    "Bear Steepener": [63, 154, 92],
    "Bull Flattener": [217, 105, 59],
    "Bear Flattener": [179, 38, 30]
  };
  var REGIME_INDEX = { "Bull Steepener": 0, "Bear Steepener": 1, "Bull Flattener": 2, "Bear Flattener": 3 };

  /* =========================================================================
     Farbwelten: Schieferblau aus dem Hintergrundbild, hell oder dunkel
     ========================================================================= */

  var HINTERGRUND = null;

  async function ladeHintergrund() {
    try {
      var antwort = await fetch("bilder/hg-report.jpg");
      if (!antwort.ok) { return null; }
      var blob = await antwort.blob();
      return await new Promise(function (fertig) {
        var leser = new FileReader();
        leser.onload = function () { fertig(leser.result); };
        leser.onerror = function () { fertig(null); };
        leser.readAsDataURL(blob);
      });
    } catch (e) { return null; }
  }

  function setzeThema(name, bild) {
    var d = name === "dunkel";
    HINTERGRUND = bild || null;
    var w = d ? {
      papier: [15, 19, 31], karte: [27, 33, 50], kartenRand: [62, 73, 106], feld: [38, 45, 68],
      tinte: [236, 239, 248], matt: [180, 189, 214], zart: [140, 151, 184],
      linie: [60, 70, 100], linieDunkel: [110, 123, 162], raster: [46, 54, 80], bandNull: [96, 108, 146],
      akzent: [177, 187, 214], band: [65, 75, 108], akzentFlaeche: [45, 54, 84], serie: [132, 155, 240],
      gut: [94, 200, 140], schlecht: [242, 114, 102], neutralZelle: [58, 66, 94], neutralBalken: [82, 91, 122],
      pillText: [255, 255, 255]
    } : {
      papier: [239, 241, 247], karte: [250, 251, 254], kartenRand: [202, 207, 223], feld: [255, 255, 255],
      tinte: [18, 23, 40], matt: [72, 81, 110], zart: [110, 120, 152],
      linie: [190, 196, 213], linieDunkel: [130, 140, 170], raster: [212, 216, 229], bandNull: [186, 192, 212],
      akzent: [38, 45, 68], band: [38, 45, 68], akzentFlaeche: [218, 222, 236], serie: [84, 104, 178],
      gut: [30, 122, 76], schlecht: [179, 38, 30], neutralZelle: [222, 225, 236], neutralBalken: [200, 204, 219],
      pillText: [18, 23, 40]
    };
    Object.keys(w).forEach(function (k) { C[k] = w[k]; });
    C.weiss = [255, 255, 255];
    C.aufHell = [18, 23, 40];

    function setze(ziel, werte) { werte.forEach(function (v, i) { ziel[i] = v; }); }
    function je(ziel, werte) { Object.keys(werte).forEach(function (k) { ziel[k] = werte[k]; }); }

    setze(HEAT_ROT, d ? [[[92, 46, 56], C.pillText], [[152, 60, 62], C.pillText], [[196, 70, 62], C.pillText]]
                      : [[[244, 199, 195], C.pillText], [[231, 137, 127], C.pillText], [[207, 74, 62], C.weiss]]);
    setze(HEAT_GRUEN, d ? [[[36, 74, 66], C.pillText], [[36, 112, 80], C.pillText], [[42, 148, 96], C.pillText]]
                        : [[[197, 228, 209], C.pillText], [[127, 194, 155], C.pillText], [[47, 157, 99], C.weiss]]);
    je(REGIME_FARBE, d ? {
      "Bull Steepener": [88, 68, 36], "Bear Steepener": [34, 76, 58], "Bull Flattener": [90, 56, 42],
      "Bear Flattener": [92, 40, 48], "Steepenertwist": [50, 58, 82], "Flattenertwist": [50, 58, 82], "Neutral": [36, 43, 64]
    } : {
      "Bull Steepener": [249, 228, 189], "Bear Steepener": [207, 233, 214], "Bull Flattener": [248, 214, 196],
      "Bear Flattener": [240, 196, 196], "Steepenertwist": [226, 229, 239], "Flattenertwist": [226, 229, 239], "Neutral": [236, 238, 245]
    });
    setze(SC_FARBE, d ? [[150, 32, 38], [208, 62, 62], [224, 162, 8], [118, 164, 44], [18, 122, 52]]
                      : [[122, 15, 15], [208, 59, 59], [224, 160, 0], [122, 168, 42], [0, 99, 0]]);
    setze(SC_TEXT, d ? [[240, 128, 128], [242, 114, 102], [240, 184, 44], [162, 208, 84], [86, 204, 112]]
                     : [[122, 15, 15], [181, 46, 46], [160, 106, 0], [74, 114, 14], [0, 99, 0]]);
    je(STRESS_FARBE, {
      niedrig: SC_FARBE[4], leicht: SC_FARBE[3], erhoeht: SC_FARBE[2], hoch: SC_FARBE[1], sehrhoch: SC_FARBE[0]
    });
    je(STRESS_TEXT, {
      niedrig: SC_TEXT[4], leicht: SC_TEXT[3], erhoeht: SC_TEXT[2], hoch: SC_TEXT[1], sehrhoch: SC_TEXT[0]
    });
    setze(TR_GRUEN, d ? [72, 184, 126] : [31, 122, 77]);
    setze(TR_ROT, d ? [232, 92, 82] : [179, 38, 30]);
  }

  var STRESS_TEXT = {};

  var SEITE_B = 210, SEITE_H = 297;
  var RAND = 16;
  var INHALT = SEITE_B - RAND * 2;
  var UNTERKANTE = SEITE_H - 20;

  /* Spalten der Heatmap-Tabelle (mm, gemessen ab RAND) */
  var T = {
    nameB: 50,
    spark: RAND + 50, sparkB: 24,
    akt: RAND + 74, aktRechts: RAND + 100,
    c1: RAND + 128, cw: 50 / 3
  };
  var ZEILE_H = 5.5;

  var zustand = { bereich: "", kw: "", erzeugt: "" };

  /* =========================================================================
     2. Skripte nachladen
     ========================================================================= */

  var geladeneTags = [];
  var laufStempel = "";   // haengt als ?v=... an jeder Datei: nie ein Cache-Stand

  function ladeSkript(pfad) {
    return new Promise(function (resolve, reject) {
      var tag = document.createElement("script");
      tag.src = pfad + (pfad.indexOf("?") >= 0 ? "&" : "?") + "v=" + laufStempel;
      tag.onload = function () { resolve(); };
      tag.onerror = function () { reject(new Error("Datei nicht gefunden: " + pfad)); };
      document.head.appendChild(tag);
      geladeneTags.push(tag);
    });
  }

  async function ladeDateien(dateien) {
    for (var i = 0; i < dateien.length; i++) { await ladeSkript(dateien[i]); }
  }

  function aufraeumen() {
    geladeneTags.forEach(function (tag) { if (tag.parentNode) { tag.parentNode.removeChild(tag); } });
    geladeneTags = [];
  }

  function findeKachel(schluessel) {
    var alle = window.KACHELN || [];
    for (var i = 0; i < alle.length; i++) {
      if (alle[i].schluessel === schluessel) { return alle[i]; }
    }
    return null;
  }

  /* Eintraege sind entweder Schluessel (String) oder fertige Kachel-Objekte */
  function kacheln(eintraege) {
    return eintraege.map(function (e) {
      return typeof e === "string" ? findeKachel(e) : e;
    }).filter(Boolean);
  }

  /* =========================================================================
     3. Datum, Kalenderwoche
     ========================================================================= */

  function montagDerWoche(datum) {
    var d = new Date(datum);
    var tag = d.getDay();
    d.setDate(d.getDate() + (tag === 0 ? -6 : 1 - tag));
    d.setHours(0, 0, 0, 0);
    return d;
  }

  function isoKw(datum) {
    var d = new Date(Date.UTC(datum.getFullYear(), datum.getMonth(), datum.getDate()));
    var tagNr = (d.getUTCDay() + 6) % 7;
    d.setUTCDate(d.getUTCDate() - tagNr + 3);
    var jahresBeginn = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
    return 1 + Math.round(((d - jahresBeginn) / 86400000 - 3 + ((jahresBeginn.getUTCDay() + 6) % 7)) / 7);
  }

  /* Handelswoche Montag bis Freitag; ab Samstag 0 Uhr die kommende Woche
     (Vorgabe Felix, 2026-09-27). */
  function berichtsWoche(heute) {
    var montag = montagDerWoche(heute);
    if (heute.getDay() === 6 || heute.getDay() === 0) {
      montag = new Date(montag);
      montag.setDate(montag.getDate() + 7);
    }
    var freitag = new Date(montag);
    freitag.setDate(freitag.getDate() + 4);
    return { montag: montag, freitag: freitag, kw: isoKw(montag) };
  }

  function datumKurz(d) {
    return String(d.getDate()).padStart(2, "0") + "." + String(d.getMonth() + 1).padStart(2, "0") + "." + d.getFullYear();
  }
  function isoKurz(iso) {
    var t = String(iso).split("-");
    return t[2] + "." + t[1] + "." + t[0];
  }
  function isoMonatJahr(iso) {
    var t = String(iso).split("-");
    return t[1] + "/" + t[0].slice(2);
  }

  /* =========================================================================
     4. Zeichenhelfer
     ========================================================================= */

  /* jsPDF-Kernschriften koennen nur WinAnsi: Minuszeichen und Delta ersetzen. */
  function sicher(t) {
    if (Array.isArray(t)) { return t.map(sicher); }
    if (typeof t !== "string") { return t; }
    return t.replace(/−/g, "-").replace(/Δ/g, "d ");
  }

  function schriftSicherMachen(doc) {
    var echtText = doc.text.bind(doc);
    doc.text = function (t, x, y, opt) { return echtText(sicher(t), x, y, opt); };
    var echteBreite = doc.getTextWidth.bind(doc);
    doc.getTextWidth = function (t) { return echteBreite(sicher(t)); };
  }

  function fuell(doc, f) { doc.setFillColor(f[0], f[1], f[2]); }
  function tinte(doc, f) { doc.setTextColor(f[0], f[1], f[2]); }
  function stift(doc, f) { doc.setDrawColor(f[0], f[1], f[2]); }

  function schrift(doc, groesse, stil) {
    doc.setFontSize(groesse);
    doc.setFont("helvetica", stil || "normal");
  }

  function haarlinie(doc, x1, y, x2, farbe, dicke) {
    stift(doc, farbe || C.linie);
    doc.setLineWidth(dicke || 0.15);
    doc.line(x1, y, x2, y);
  }

  function senkrechte(doc, x, y1, y2, farbe) {
    stift(doc, farbe || C.linie);
    doc.setLineWidth(0.12);
    doc.line(x, y1, x, y2);
  }

  function seitenGrund(doc) {
    fuell(doc, C.papier);
    doc.rect(0, 0, SEITE_B, SEITE_H, "F");
    if (HINTERGRUND) { doc.addImage(HINTERGRUND, "JPEG", 0, 0, SEITE_B, SEITE_H, "hintergrund", "FAST"); }
  }

  function karte(doc, x, y, b, h) {
    fuell(doc, C.karte);
    stift(doc, C.kartenRand);
    doc.setLineWidth(0.2);
    doc.saveGraphicsState();
    doc.setGState(new doc.GState({ opacity: 0.91 }));
    doc.roundedRect(x, y, b, h, 1.8, 1.8, "F");
    doc.restoreGraphicsState();
    doc.roundedRect(x, y, b, h, 1.8, 1.8, "S");
  }

  function dreieck(doc, mitteX, mitteY, diff, groesse) {
    if (!diff) { return; }
    fuell(doc, diff > 0 ? C.gut : C.schlecht);
    var h = groesse;
    if (diff > 0) {
      doc.triangle(mitteX, mitteY - h / 2, mitteX - h / 2, mitteY + h / 2, mitteX + h / 2, mitteY + h / 2, "F");
    } else {
      doc.triangle(mitteX, mitteY + h / 2, mitteX - h / 2, mitteY - h / 2, mitteX + h / 2, mitteY - h / 2, "F");
    }
  }

  function zahlKasten(doc, x, y, b, h, e) {
    fuell(doc, e.g > 0 ? HEAT_GRUEN[1][0] : e.g < 0 ? HEAT_ROT[1][0] : C.neutralZelle);
    doc.roundedRect(x, y, b, h, 1, 1, "F");
    var mitte = y + h / 2, cx = x + b / 2;
    tinte(doc, e.g ? C.pillText : C.matt);
    schrift(doc, 6.6, "bold");
    var tb = doc.getTextWidth(e.text);
    doc.text(e.text, cx + (e.g ? 1.3 : 0), mitte + 0.8, { align: "center" });
    if (!e.g) { return; }
    var px = cx + 1.3 - tb / 2 - 1.7, py = mitte - 0.1, r = 0.9;
    fuell(doc, C.pillText);
    if (e.g > 0) { doc.triangle(px, py - r, px - r, py + r, px + r, py + r, "F"); }
    else { doc.triangle(px, py + r, px - r, py - r, px + r, py - r, "F"); }
  }

  function farbeFuerDiff(diff) {
    if (diff > 0) { return C.gut; }
    if (diff < 0) { return C.schlecht; }
    return C.matt;
  }

  /* =========================================================================
     5. Seitenkopf, -fuss, Umbruch
     ========================================================================= */

  function zeichneTitelkopf(doc) {
    var heute = new Date();
    /* Mit Stichtag: Woche und Kopf beziehen sich auf diesen Tag, "erzeugt" bleibt die echte Zeit */
    var bezug = window.STICHTAG ? new Date(window.STICHTAG + "T12:00:00") : heute;
    var woche = berichtsWoche(bezug);
    zustand.kw = "KW " + woche.kw;
    zustand.erzeugt = "erzeugt " + datumKurz(heute) + ", " +
      heute.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) + " Uhr";

    tinte(doc, C.tinte);
    schrift(doc, 25, "bold");
    doc.text("MakroReport", RAND, 26);

    schrift(doc, 10, "bold");
    doc.text(zustand.kw, SEITE_B - RAND, 20.5, { align: "right" });
    tinte(doc, C.matt);
    schrift(doc, 7.5);
    doc.text("Handelswoche " + datumKurz(woche.montag) + " – " + datumKurz(woche.freitag),
      SEITE_B - RAND, 25.5, { align: "right" });

    stift(doc, C.akzent);
    doc.setLineWidth(0.6);
    doc.line(RAND, 30, RAND + INHALT, 30);

    tinte(doc, C.matt);
    schrift(doc, 7.5);
    doc.text("Makro-Wochenreport · FIST-Analyseprozess", RAND, 35);
    if (window.STICHTAG) {
      tinte(doc, C.schlecht);
      schrift(doc, 7.5, "bold");
      doc.text("STICHTAG " + isoKurz(window.STICHTAG) + " – alle Werte auf dem Datenstand dieses Tages",
        SEITE_B - RAND, 35, { align: "right" });
    }
    return 41;
  }

  function zeichneLaufkopf(doc) {
    tinte(doc, C.zart);
    schrift(doc, 6.5);
    doc.text("MakroReport · " + zustand.kw, RAND, 12);
    if (zustand.bereich) { doc.text(zustand.bereich, SEITE_B - RAND, 12, { align: "right" }); }
    haarlinie(doc, RAND, 14.5, RAND + INHALT, C.linie);
    return 22;
  }

  function neueSeite(doc) {
    doc.addPage();
    seitenGrund(doc);
    return zeichneLaufkopf(doc);
  }

  function platzPruefen(doc, y, hoehe) {
    if (y + hoehe > UNTERKANTE) { return neueSeite(doc); }
    return y;
  }

  function zeichneFuesse(doc) {
    var n = doc.getNumberOfPages();
    for (var i = 1; i <= n; i++) {
      doc.setPage(i);
      haarlinie(doc, RAND, SEITE_H - 15, RAND + INHALT, C.linie);
      tinte(doc, C.zart);
      schrift(doc, 6);
      doc.text("Makro-Dashboard · " + zustand.erzeugt + " · Daten wie auf der Website (gleiche Rechenlogik)",
        RAND, SEITE_H - 11);
      doc.text("Seite " + i + " von " + n, SEITE_B - RAND, SEITE_H - 11, { align: "right" });
    }
  }

  /* Kleine Abschnittsueberschrift in Grossbuchstaben */
  function abschnitt(doc, y, text) {
    tinte(doc, C.matt);
    schrift(doc, 6.6, "bold");
    doc.text(text.toUpperCase(), RAND, y);
    return y + 4;
  }

  /* =========================================================================
     6. Chart (Vektor)
     ========================================================================= */

  function letzteNJahre(punkte, jahre) {
    if (!punkte.length) { return punkte; }
    var letztes = new Date(punkte[punkte.length - 1].d + "T00:00:00");
    var grenze = new Date(letztes);
    grenze.setFullYear(grenze.getFullYear() - jahre);
    var teil = punkte.filter(function (p) { return new Date(p.d + "T00:00:00") >= grenze; });
    return teil.length >= 2 ? teil : punkte;
  }

  function letzteNMonate(punkte, monate) {
    if (!punkte.length) { return punkte; }
    var letztes = new Date(punkte[punkte.length - 1].d + "T00:00:00");
    var grenze = new Date(letztes);
    grenze.setMonth(grenze.getMonth() - monate);
    var teil = punkte.filter(function (p) { return new Date(p.d + "T00:00:00") >= grenze; });
    return teil.length >= 2 ? teil : punkte;
  }

  function zeitfenster(punkte, opt) {
    if (opt.monate) { return letzteNMonate(punkte, opt.monate); }
    return letzteNJahre(punkte, opt.jahre || 3);
  }

  /* Verdichtet lange Reihen, behaelt Hoch- und Tiefpunkt je Abschnitt */
  function verdichte(punkte, maxN) {
    if (punkte.length <= maxN) { return punkte; }
    var koerbe = Math.max(2, Math.floor(maxN / 2));
    var groesse = punkte.length / koerbe;
    var raus = [];
    for (var b = 0; b < koerbe; b++) {
      var von = Math.floor(b * groesse);
      var bis = Math.min(punkte.length, Math.floor((b + 1) * groesse));
      if (bis <= von) { continue; }
      var iMin = von, iMax = von;
      for (var i = von; i < bis; i++) {
        if (punkte[i].v < punkte[iMin].v) { iMin = i; }
        if (punkte[i].v > punkte[iMax].v) { iMax = i; }
      }
      var erst = Math.min(iMin, iMax), dann = Math.max(iMin, iMax);
      raus.push(punkte[erst]);
      if (dann !== erst) { raus.push(punkte[dann]); }
    }
    if (raus[raus.length - 1] !== punkte[punkte.length - 1]) { raus.push(punkte[punkte.length - 1]); }
    return raus;
  }

  /* opt: achsen, flaeche, format, art, bandKey(p), maxPunkte, monate/jahre,
          dick, farbe (Linienfarbe), flaecheFarbe, punktRadius                */
  function zeichneVerlauf(doc, x, y, breite, hoehe, punkte, opt) {
    opt = opt || {};
    var M = window.MOTOR;
    var achsenBreite = opt.achsen ? 13 : 0;
    var datumHoehe = opt.achsen ? 4.5 : 0;
    var plotB = breite - achsenBreite;
    var plotH = hoehe - datumHoehe;
    var linienFarbe = opt.farbe || C.akzent;

    if (!punkte || punkte.length < 2) {
      tinte(doc, C.zart);
      schrift(doc, 6);
      doc.text("keine Historie", x + 1, y + plotH / 2);
      return;
    }

    var teil = verdichte(zeitfenster(punkte, opt), opt.maxPunkte || 240);
    var werte = teil.map(function (p) { return p.v; });
    var min = Math.min.apply(null, werte), max = Math.max.apply(null, werte);
    if (min === max) { min -= 1; max += 1; }
    var luft = (max - min) * 0.10;
    var unten = min - luft, oben = max + luft;

    function px(i) { return x + (i / (teil.length - 1)) * plotB; }
    function py(v) { return y + plotH - ((v - unten) / (oben - unten)) * plotH; }

    /* Regime-Baender: jeder Tag bekommt seine Breite (halber Schritt links
       und rechts), damit keine Luecken zwischen den Baendern bleiben. */
    if (opt.bandKey) {
      var schritt = plotB / (teil.length - 1);
      var start = 0;
      for (var i = 1; i <= teil.length; i++) {
        var jetzt = i < teil.length ? opt.bandKey(teil[i]) : " ";
        if (jetzt === opt.bandKey(teil[start])) { continue; }
        var label = opt.bandKey(teil[start]);
        var farbe = label && REGIME_FARBE[label];
        if (farbe) {
          var xa = Math.max(x, px(start) - schritt / 2);
          var xb = Math.min(x + plotB, px(i - 1) + schritt / 2);
          fuell(doc, farbe);
          doc.rect(xa, y, Math.max(0.25, xb - xa), plotH, "F");
        }
        start = i;
      }
    }

    if (opt.achsen) {
      [max, (max + min) / 2, min].forEach(function (w) {
        haarlinie(doc, x, py(w), x + plotB, C.raster);
        tinte(doc, C.zart);
        schrift(doc, 5);
        doc.text(M.zahl(w, opt.format), x + plotB + 1.5, py(w) + 1.2);
      });
    }

    if (unten < 0 && oben > 0) { haarlinie(doc, x, py(0), x + plotB, C.bandNull, 0.2); }

    var seg = [];
    for (var s = 1; s < teil.length; s++) {
      seg.push([px(s) - px(s - 1), py(teil[s].v) - py(teil[s - 1].v)]);
    }

    if (opt.flaeche) {
      var basis = y + plotH;
      var fseg = seg.slice();
      fseg.push([0, basis - py(teil[teil.length - 1].v)]);
      fseg.push([px(0) - px(teil.length - 1), 0]);
      fuell(doc, opt.flaecheFarbe || C.akzentFlaeche);
      doc.lines(fseg, px(0), py(teil[0].v), [1, 1], "F", true);
    }

    stift(doc, linienFarbe);
    doc.setLineWidth(opt.dick || 0.35);
    doc.setLineJoin("round");
    doc.setLineCap("round");
    doc.lines(seg, px(0), py(teil[0].v), [1, 1], "S", false);

    var letzt = teil[teil.length - 1];
    fuell(doc, linienFarbe);
    doc.circle(px(teil.length - 1), py(letzt.v), opt.punktRadius || (opt.achsen ? 0.7 : 0.45), "F");

    if (opt.achsen) {
      var mitte = teil[Math.floor((teil.length - 1) / 2)];
      var yD = y + plotH + 3.4;
      tinte(doc, C.zart);
      schrift(doc, 5);
      var fmt = opt.art === "tag" || opt.art === "woche" ? isoKurz : isoMonatJahr;
      doc.text(fmt(teil[0].d), x, yD);
      doc.text(fmt(mitte.d), x + plotB / 2, yD, { align: "center" });
      doc.text(fmt(letzt.d), x + plotB, yD, { align: "right" });
    }
  }

  /* =========================================================================
     7. Datenaufbereitung je Kennzahl (nur ueber window.MOTOR)
     ========================================================================= */

  /* Farbe und Pfeil richten sich nach dem GERUNDETEN Wert (g). */
  function zeileBerechnen(k) {
    var M = window.MOTOR;
    var punkte = M.punkteVon(k);
    if (!punkte.length) { return { schluessel: k.schluessel, titel: k.titel, leer: true, d: [] }; }
    var art = M.frequenzArt(k);
    var letzter = punkte[punkte.length - 1];
    var d = [1, 3, 6].map(function (n) {
      var vp = M.trendVergleichspunkt(punkte, n);
      if (!vp) { return null; }
      var diff = letzter.v - vp.v;
      return { diff: diff, g: M.gerundet(diff, k.format), text: M.veraenderungText(diff, k.format) };
    });
    return {
      schluessel: k.schluessel,
      titel: k.titel,
      aktuell: M.zahl(letzter.v, k.format),
      einheit: M.einheitVon(k) || "",
      stand: M.datumText(letzter.d, art),
      standIso: letzter.d,
      v: letzter.v,
      format: k.format,
      d: d,
      punkte: verdichte(letzteNJahre(punkte, 3), 90),
      art: art
    };
  }

  var BEREICHE = {};

  function bereichBerechnenStandard(id, name, kachelListe) {
    var zeilen = kachelListe.map(zeileBerechnen);
    var t = { up: 0, down: 0, flat: 0 };
    var jung = null;
    zeilen.forEach(function (z) {
      if (z.standIso && (!jung || z.standIso > jung)) { jung = z.standIso; }
      var x = z.d && z.d[1];
      if (!x) { return; }
      if (x.g > 0) { t.up++; } else if (x.g < 0) { t.down++; } else { t.flat++; }
    });
    BEREICHE[id] = { name: name, zeilen: zeilen, trend: t, jung: jung };
  }

  /* =========================================================================
     7b. USD-Score
     ========================================================================= */

  var SC_FARBE = [[122, 15, 15], [208, 59, 59], [224, 160, 0], [122, 168, 42], [0, 99, 0]];
  var SC_TEXT  = [[122, 15, 15], [181, 46, 46], [168, 112, 0], [79, 122, 16], [0, 99, 0]];
  var SC_NAMEN = ["Sehr schwach", "Schwach", "Neutral", "Stark", "Sehr stark"];
  var SC_BEREICHE = [
    { id: "zins",     name: "Zinsen" },
    { id: "infl",     name: "Inflation" },
    { id: "arbeit",   name: "Arbeitsmarkt" },
    { id: "wachstum", name: "Wachstum" }
  ];

  /* Je Tabelle: Gruppen mit Gewicht; Zeile = [Kennzahl-Schluessel im Report, Score-Schluessel, Gewicht im Block].
     Zwei Kennzahlen in einem Block teilen sich Gewicht und Score. */
  function block(z, k, w) { return { zeilen: z, score: k, w: w }; }
  var SC_TABELLEN = {
    arbeit: { score: "arbeit", gruppen: [
      { n: "Vorlaufend", bloecke: [block(["ISM_MFG_EMP"], "ism_m", 37 * 0.14), block(["ISM_SVC_EMP"], "ism_s", 37 * 0.26),
        block(["CHALLENGER"], "chal", 37 * 0.375), block(["ICSA"], "claims", 37 * 0.225)] },
      { n: "Angebot und Nachfrage", bloecke: [block(["JTSJOR", "JTSHIR"], "ka", 10), block(["JTSTSR", "JTSQUR"], "kb", 10),
        block(["CES0500000003", "ECIALLCIV"], "kc", 10)] },
      { n: "Beschäftigung", bloecke: [block(["PAYEMS"], "nfp", 16.5), block(["UNRATE"], "urate", 16.5)] }
    ] },
    infl: { score: "infl", gruppen: [
      { n: "Verbraucherpreise", bloecke: [block(["CPIAUCSL"], "cpi", 10.92), block(["CPILFESL"], "core", 13.08)] },
      { n: "Erzeugerpreise", bloecke: [block(["PPIFIS"], "ppi", 7.735), block(["PPIFES"], "cppi", 9.265)] },
      { n: "ISM Preise", bloecke: [block(["ISM_MFG_PRICE"], "ism_m", 5.25), block(["ISM_SVC_PRICE"], "ism_s", 9.75)] },
      { n: "Erwartungen", bloecke: [block(["T5YIE"], "be", 8), block(["T5YIFR"], "ff", 6), block(["MICH"], "mich", 3)] },
      { n: "Lieferketten und Öl", bloecke: [block(["GSCPI"], "gscpi", 7), block(["DCOILBRENTEU"], "brent", 20)] },
      { n: "Ohne Score-Anteil", bloecke: [block(["M2SL"], null, 0), block(["ECIALLCIV"], null, 0)] }
    ] },
    wachs: { score: "wachstum", gruppen: [
      { n: "Bruttoinlandsprodukt", bloecke: [block(["A191RL1Q225SBEA"], "gdp", 12), block(["GDPNOW"], "gdpnow", 18)] },
      { n: "ISM Aufträge", bloecke: [block(["ISM_MFG_NO"], "no", 27.5 / 3), block(["ISM_MFG_BACKLOG"], "bl", 27.5 / 3),
        block(["ISM_SVC_BUSACT"], "ba", 27.5 / 3)] },
      { n: "Harte Aufträge", bloecke: [block(["DGORDER"], "dg", 5), block(["DG_ORDER_SHIP"], "ratio", 5)] },
      { n: "Stimmung", bloecke: [block(["CB_CCI"], "cb", 9), block(["MICH_ICE"], "mich", 3.375), block(["NFIB"], "nfib", 10.125)] },
      { n: "Frühindikator", bloecke: [block(["OECD_CLI"], "gE", 10)] },
      { n: "Ohne Score-Anteil", bloecke: [block(["PERMIT"], null, 0), block(["MORTGAGE30US"], null, 0)] }
    ] },
    zins: { score: "zins", gruppen: [
      { n: "Leitzins und Fed", bloecke: [block(["FED_LEITZINS"], "n12", 33 * 0.65), block(["DOTPLOT"], "n3", 33 * 0.35)] },
      { n: "Zinserwartungen", bloecke: [block(["DGS2"], "n13", 17.5), block(["DGS2_ABSTAND"], "n14", 17.5)] },
      { n: "Anleihen und Renditen", bloecke: [block(["DFII10"], "n18", 12), block(["T10YIE"], "n19", 8.8),
        block(["THREEFYTP10"], "n23", 4.8), block(["ZB_FUTURE"], "n24", 6.4)] }
    ] }
  };

  function scZone(v) { return Math.min(4, Math.max(0, Math.floor(v / 20))); }
  function sc1(v) { return v === null ? "–" : zahlDe(v, 1); }

  function isoPlus(iso, tage, monate) {
    var d = new Date(iso + "T12:00:00Z");
    if (tage) { d.setUTCDate(d.getUTCDate() + tage); }
    if (monate) { d.setUTCMonth(d.getUTCMonth() + monate); }
    return d.toISOString().slice(0, 10);
  }

  /* Juengster Wert einer Score-Reihe bis einschliesslich Tag (ohne Tag: juengster ueberhaupt) */
  function scoreAm(spalte, bis) {
    var D = window.SCORE_DATEN;
    var r = D && D.reihen && D.reihen[spalte];
    if (!r) { return null; }
    for (var i = D.tage.length - 1; i >= 0; i--) {
      if (bis && D.tage[i] > bis) { continue; }
      if (r[i] !== null && r[i] !== undefined) { return { v: r[i], d: D.tage[i] }; }
    }
    return null;
  }
  function wertAm(spalte, bis) { var e = scoreAm(spalte, bis); return e ? e.v : null; }

  /* Gesamtscore = juengster Wert je Bereich (bis zum Tag) x Gewicht, damit Seite 1 und Tabellen zusammenpassen */
  function gesamtAm(bis) {
    var g = window.SCORE_DATEN.gewichte, summe = 0;
    for (var i = 0; i < SC_BEREICHE.length; i++) {
      var v = wertAm(SC_BEREICHE[i].id, bis);
      if (v === null) { return null; }
      summe += v * g[SC_BEREICHE[i].id] / 100;
    }
    return Math.round(summe * 10) / 10;
  }

  /* Einzelwerte gibt es nur zum letzten Stand: bei einem Stichtag davor bleiben sie leer */
  function einzelScore(bereich, schluessel) {
    var D = window.SCORE_DATEN;
    var e = D && D.komp && D.komp[bereich] && D.komp[bereich][schluessel];
    if (!e || (window.STICHTAG && e.datum > window.STICHTAG)) { return null; }
    return e.wert;
  }

  function scoreBalken(doc, x, y, b, h, v) {
    fuell(doc, C.raster);
    doc.roundedRect(x, y, b, h, h / 2, h / 2, "F");
    if (v === null) { return; }
    fuell(doc, SC_FARBE[scZone(v)]);
    doc.roundedRect(x, y, Math.max(h, b * v / 100), h, h / 2, h / 2, "F");
  }

  function zeichneScore(doc, y) {
    var ges = { v: gesamtAm(window.STICHTAG) };
    if (ges.v === null) { return y; }
    var stand = SC_BEREICHE.map(function (b) { return scoreAm(b.id, window.STICHTAG).d; }).sort().pop();
    var zurueck = [
      { kurz: "1 WOCHE", spalte: "1 WOCHE", d: isoPlus(stand, -7, 0) },
      { kurz: "1 MONAT", spalte: "1 MONAT", d: isoPlus(stand, 0, -1) },
      { kurz: "3 MONATE", spalte: "3 MON.", d: isoPlus(stand, 0, -3) }
    ];

    y = abschnitt(doc, y, "USD-Score · Stand " + isoKurz(stand));
    var H = 64, lb = 72;
    karte(doc, RAND, y, lb, H);
    karte(doc, RAND + lb + 3, y, INHALT - lb - 3, H);

    /* Barometer */
    var cx = RAND + lb / 2, cy = y + 24, r1 = 13.5, r2 = 19;
    function winkel(v) { return -Math.PI / 2 + Math.PI * v / 100; }
    for (var i = 0; i < 5; i++) {
      ringSegment(doc, cx, cy, r1, r2, winkel(i * 20) + 0.012, winkel(i * 20 + 20) - 0.012, SC_FARBE[i]);
    }
    tinte(doc, C.zart);
    schrift(doc, 5.5);
    [0, 20, 40, 60, 80, 100].forEach(function (v) {
      var a = winkel(v), rr = r2 + 2.8;
      doc.text(String(v), cx + rr * Math.sin(a), cy - rr * Math.cos(a) + 0.8, { align: "center" });
    });
    var an = winkel(Math.min(100, ges.v));
    stift(doc, C.tinte);
    doc.setLineWidth(0.8);
    doc.line(cx, cy, cx + (r1 - 1.5) * Math.sin(an), cy - (r1 - 1.5) * Math.cos(an));
    fuell(doc, C.tinte);
    doc.circle(cx, cy, 1.5, "F");
    tinte(doc, SC_TEXT[scZone(ges.v)]);
    schrift(doc, 20, "bold");
    doc.text(sc1(ges.v), cx, cy + 9.5, { align: "center" });
    schrift(doc, 7.5, "bold");
    doc.text(SC_NAMEN[scZone(ges.v)], cx, cy + 14, { align: "center" });

    /* Stand vor 1 Woche, 1 Monat, 3 Monaten */
    var kb = (lb - 8 - 4) / 3;
    zurueck.forEach(function (z, i) {
      var x = RAND + 4 + i * (kb + 2), v = gesamtAm(z.d);
      fuell(doc, C.feld);
      stift(doc, C.kartenRand);
      doc.setLineWidth(0.2);
      doc.roundedRect(x, y + 45, kb, 15, 1.2, 1.2, "FD");
      tinte(doc, C.matt);
      schrift(doc, 5, "bold");
      doc.text("VOR " + z.kurz, x + kb / 2, y + 49.5, { align: "center" });
      tinte(doc, v === null ? C.zart : SC_TEXT[scZone(v)]);
      schrift(doc, 12, "bold");
      doc.text(sc1(v), x + kb / 2, y + 56.5, { align: "center" });
    });

    /* Bereiche */
    var x0 = RAND + lb + 7, xe = RAND + INHALT - 4;
    var sp = { gew: x0 + 33, balken: x0 + 38.5, heute: x0 + 60 };
    var alt = [xe - 23, xe - 11.5, xe];
    var trenn1 = x0 + 36, trenn2 = x0 + 63.5;
    tinte(doc, C.tinte);
    schrift(doc, 6.2, "bold");
    doc.text("BEREICH", x0, y + 7);
    doc.text("GEWICHT", sp.gew, y + 7, { align: "right" });
    doc.text("HEUTE", sp.heute, y + 7, { align: "right" });
    doc.text("STAND VOR", (trenn2 + xe) / 2, y + 4, { align: "center" });
    ["1 WO.", "1 MON.", "3 MON."].forEach(function (n, i) { doc.text(n, alt[i], y + 7, { align: "right" }); });
    haarlinie(doc, x0, y + 9.2, xe, C.tinte, 0.4);
    [trenn1, trenn2].forEach(function (x) {
      stift(doc, C.linieDunkel);
      doc.setLineWidth(0.45);
      doc.line(x, y + 3, x, y + 60.5);
    });

    var yy = y + 16.5;
    var gewichte = window.SCORE_DATEN.gewichte;
    SC_BEREICHE.concat([{ id: "kombi4", name: "Gesamt" }]).forEach(function (b) {
      var gesamt = b.id === "kombi4";
      var v = gesamt ? ges.v : wertAm(b.id, stand);
      tinte(doc, C.tinte);
      schrift(doc, gesamt ? 8 : 7.2, "bold");
      doc.text(b.name, x0, yy);
      if (!gesamt) {
        schrift(doc, 7.2, "bold");
        doc.text(zahlDe(gewichte[b.id], gewichte[b.id] % 1 ? 1 : 0) + " %", sp.gew, yy, { align: "right" });
        scoreBalken(doc, sp.balken, yy - 2.3, 11, 2.6, v);
      }
      tinte(doc, v === null ? C.zart : SC_TEXT[scZone(v)]);
      schrift(doc, gesamt ? 10 : 8.5, "bold");
      doc.text(sc1(v), sp.heute, yy, { align: "right" });
      zurueck.forEach(function (z, i) {
        var a = gesamt ? gesamtAm(z.d) : wertAm(b.id, z.d);
        tinte(doc, a === null ? C.zart : SC_TEXT[scZone(a)]);
        schrift(doc, 7.2);
        doc.text(sc1(a), alt[i], yy, { align: "right" });
      });
      /* vor der Gesamtzeile eine kraeftigere Linie */
      var vorGesamt = b.id === "wachstum";
      haarlinie(doc, x0, yy + 3.8, xe, vorGesamt ? C.tinte : C.linie, vorGesamt ? 0.4 : 0.12);
      yy += 10;
    });
    return y + H + 7;
  }

  /* =========================================================================
     8. FIST 5 auf einen Blick
     ========================================================================= */

  var FIST = [
    { bereich: "arbeit", schluessel: "PAYEMS", name: "Nonfarm Payrolls" },
    { bereich: "infl", schluessel: "CPIAUCSL", name: "CPI Headline" },
    { bereich: "wachs", schluessel: "A191RL1Q225SBEA", name: "US GDP" },
    { bereich: "zins", schluessel: "FED_LEITZINS", name: "FED Leitzins" },
    { bereich: "plumb", schluessel: "VIXCLS", name: "VIX" }
  ];

  function trendBalken(doc, x, y, b, h, t) {
    var summe = (t.up + t.down + t.flat) || 1;
    var luecke = 0.6;
    var teile = [[t.up, C.gut], [t.down, C.schlecht], [t.flat, C.neutralBalken]].filter(function (e) { return e[0] > 0; });
    var frei = b - luecke * (teile.length - 1);
    var xx = x;
    teile.forEach(function (e) {
      var w = frei * e[0] / summe;
      fuell(doc, e[1]);
      doc.roundedRect(xx, y, w, h, h / 2, h / 2, "F");
      xx += w + luecke;
    });
  }

  /* Halbkreis: links steigend (gruen), Mitte unveraendert, rechts fallend (rot) */
  function trendBogen(doc, cx, cy, r1, r2, t) {
    var summe = (t.up + t.flat + t.down) || 1;
    var teile = [[t.up, C.gut], [t.flat, C.neutralBalken], [t.down, C.schlecht]].filter(function (e) { return e[0] > 0; });
    var a = -Math.PI / 2;
    teile.forEach(function (e) {
      var spanne = Math.PI * e[0] / summe;
      var pad = teile.length > 1 ? 0.025 : 0;
      ringSegment(doc, cx, cy, r1, r2, a + pad, a + spanne - pad, e[1]);
      a += spanne;
    });
  }

  function zeichneFist(doc, y) {
    y = abschnitt(doc, y, "FIST 5 – auf einen Blick");
    var luecke = 3;
    var b = (INHALT - luecke * 4) / 5;
    var h = 42;
    var scoreSpalte = { arbeit: "arbeit", infl: "infl", wachs: "wachstum", zins: "zins" };
    FIST.forEach(function (f, i) {
      var bereich = BEREICHE[f.bereich];
      var z = bereich && bereich.zeilen.filter(function (r) { return r.schluessel === f.schluessel; })[0];
      var x = RAND + i * (b + luecke);
      karte(doc, x, y, b, h);
      tinte(doc, C.akzent);
      schrift(doc, 5.8, "bold");
      doc.text(bereich.name.toUpperCase(), x + 2.5, y + 5);
      tinte(doc, C.matt);
      schrift(doc, 6.4);
      doc.text(f.name, x + 2.5, y + 9.5);
      if (!z || z.leer) { return; }
      tinte(doc, C.tinte);
      schrift(doc, 13, "bold");
      doc.text(z.aktuell, x + 2.5, y + 16.5);
      tinte(doc, C.matt);
      schrift(doc, 5.4);
      if (z.einheit) { doc.text(z.einheit, x + 2.5, y + 20); }
      var sv = scoreSpalte[f.bereich] ? wertAm(scoreSpalte[f.bereich], window.STICHTAG) : null;
      if (sv !== null) {
        fuell(doc, C.feld);
        stift(doc, SC_FARBE[scZone(sv)]);
        doc.setLineWidth(0.3);
        doc.roundedRect(x + b - 12.3, y + 11.8, 10, 8.2, 1.2, 1.2, "FD");
        tinte(doc, SC_TEXT[scZone(sv)]);
        schrift(doc, 7.5, "bold");
        doc.text(sc1(sv), x + b - 7.3, y + 15.9, { align: "center" });
        tinte(doc, C.zart);
        schrift(doc, 4);
        doc.text("SCORE", x + b - 7.3, y + 18.7, { align: "center" });
      }
      var cx = x + b / 2, cy = y + 34.5;
      trendBogen(doc, cx, cy, 7.5, 12, bereich.trend);
      schrift(doc, 6.4, "bold");
      tinte(doc, C.gut);
      doc.text(String(bereich.trend.up), cx - 9.75, y + 39, { align: "center" });
      tinte(doc, C.matt);
      doc.text(String(bereich.trend.flat), cx, y + 39, { align: "center" });
      tinte(doc, C.schlecht);
      doc.text(String(bereich.trend.down), cx + 9.75, y + 39, { align: "center" });
    });
    y += h + 4;

    /* Legende */
    var lx = RAND;
    [[C.gut, "steigend (links)"], [C.neutralBalken, "unverändert (Mitte)"], [C.schlecht, "fallend (rechts)"]].forEach(function (e) {
      fuell(doc, e[0]);
      doc.rect(lx, y - 2, 2.2, 2.2, "F");
      tinte(doc, C.matt);
      schrift(doc, 5.8);
      doc.text(e[1], lx + 3.4, y);
      lx += 3.4 + doc.getTextWidth(e[1]) + 5;
    });
    doc.text("3-Monats-Trend aller Kennzahlen des Bereichs", lx, y);
    return y + 10;
  }

  /* =========================================================================
     8b. Bereichstabellen mit Einzel-Scores
     ========================================================================= */

  var SZ_H = 5.5, SG_H = 6;

  function scoreTabellenHoehe(id) {
    var h = 10.2;
    SC_TABELLEN[id].gruppen.forEach(function (g) {
      h += SG_H;
      g.bloecke.forEach(function (bl) { h += bl.zeilen.length * SZ_H; });
    });
    return h;
  }

  function dotPlotZeile() {
    var d = window.ZINSEN_DATEN && window.ZINSEN_DATEN.dotplot;
    if (!d || !d.ziele || !d.ziele.length || (window.STICHTAG && d.rundeDatum > window.STICHTAG)) {
      return { titel: "FOMC Dot Plot (Median)", leer: false, aktuell: "–", d: [null, null, null] };
    }
    return { titel: "FOMC Dot Plot (Median " + d.ziele[0].jahr + ")", aktuell: zahlDe(d.ziele[0].wert, 1), d: [null, null, null] };
  }

  function scoreZeile(doc, y, z) {
    var m = y + SZ_H / 2 + 0.9;
    tinte(doc, C.tinte);
    schrift(doc, 6.9);
    doc.text(doc.splitTextToSize(z.titel, 52)[0], RAND + 1.5, m);
    if (z.leer) {
      tinte(doc, C.zart);
      doc.text("keine Daten", RAND + 56, m);
      return;
    }
    tinte(doc, C.tinte);
    schrift(doc, 7.2, "bold");
    doc.text(z.aktuell, 82, m, { align: "right" });
    z.d.forEach(function (e, i) {
      var zx = 86 + i * 14.5;
      if (!e) {
        tinte(doc, C.zart);
        schrift(doc, 6.4);
        doc.text("–", zx + 6.5, m, { align: "center" });
        return;
      }
      fuell(doc, e.g > 0 ? HEAT_GRUEN[1][0] : e.g < 0 ? HEAT_ROT[1][0] : C.neutralZelle);
      doc.roundedRect(zx, y + 0.8, 13, SZ_H - 1.6, 0.8, 0.8, "F");
      tinte(doc, e.g ? C.pillText : C.matt);
      schrift(doc, 6.2, "bold");
      doc.text(e.text, zx + 6.5, m - 0.1, { align: "center" });
    });
  }

  function zeichneScoreTabelle(doc, y, id) {
    var bereich = BEREICHE[id];
    var cfg = SC_TABELLEN[id];
    zustand.bereich = bereich.name;
    y = platzPruefen(doc, y, scoreTabellenHoehe(id) + 1);

    /* ruhige Flaeche hinter der Tabelle, damit der Hintergrund nicht durch die Zahlen scheint */
    karte(doc, RAND - 3, y - 5.5, INHALT + 6, scoreTabellenHoehe(id) + 6);

    /* Bereichs-Ueberschrift als dunkles Band */
    var kopf = scoreAm(cfg.score, window.STICHTAG);
    fuell(doc, C.band);
    doc.roundedRect(RAND, y - 4.2, INHALT, 7.8, 1.2, 1.2, "F");
    tinte(doc, C.weiss);
    schrift(doc, 10.5, "bold");
    doc.text(bereich.name.toUpperCase(), RAND + 3.5, y + 1.1);
    if (kopf) {
      var text = "Score " + sc1(kopf.v) + " · " + SC_NAMEN[scZone(kopf.v)] + " · Stand " + isoKurz(kopf.d);
      schrift(doc, 7.2, "bold");
      var tb = doc.getTextWidth(text) + 5;
      fuell(doc, C.feld);
      doc.roundedRect(RAND + INHALT - tb - 1.5, y - 2.7, tb, 4.8, 1, 1, "F");
      tinte(doc, SC_TEXT[scZone(kopf.v)]);
      doc.text(text, RAND + INHALT - 4, y + 0.6, { align: "right" });
    }
    y += 7.8;

    /* Spaltenkoepfe */
    tinte(doc, C.tinte);
    schrift(doc, 6.6, "bold");
    doc.text("KENNZAHL", RAND + 1.5, y);
    doc.text("AKTUELL", 82, y, { align: "right" });
    ["1M", "3M", "6M"].forEach(function (n, i) { doc.text(n, 92.5 + i * 14.5, y, { align: "center" }); });
    doc.text("GEWICHT", 141, y, { align: "right" });
    doc.text("USD-SCORE", 145, y);
    haarlinie(doc, RAND, y + 1.8, RAND + INHALT, C.tinte, 0.45);
    y += 2.4;

    cfg.gruppen.forEach(function (g) {
      /* Gruppe als helles Band mit Akzentstrich */
      fuell(doc, C.akzentFlaeche);
      doc.rect(RAND, y + 1, INHALT, 4.8, "F");
      fuell(doc, C.akzent);
      doc.rect(RAND, y + 1, 1.4, 4.8, "F");
      tinte(doc, C.tinte);
      schrift(doc, 6.6, "bold");
      doc.text(g.n.toUpperCase(), RAND + 3.5, y + 4.4);
      y += SG_H;
      g.bloecke.forEach(function (bl) {
        var hb = bl.zeilen.length * SZ_H;
        bl.zeilen.forEach(function (schluessel, k) {
          var z = schluessel === "DOTPLOT" ? dotPlotZeile()
            : bereich.zeilen.filter(function (r) { return r.schluessel === schluessel; })[0];
          if (z) { scoreZeile(doc, y + k * SZ_H, z); }
        });
        var m = y + hb / 2;
        if (bl.score) {
          var v = einzelScore(cfg.score, bl.score);
          tinte(doc, C.zart);
          schrift(doc, 5.8);
          doc.text(zahlDe(bl.w, 1) + " %", 141, m + 0.9, { align: "right" });
          scoreBalken(doc, 145, m - 1.4, 33, 2.8, v);
          tinte(doc, v === null ? C.zart : SC_TEXT[scZone(v)]);
          schrift(doc, 8.2, "bold");
          doc.text(sc1(v), 193, m + 1.2, { align: "right" });
          if (bl.zeilen.length > 1) {
            stift(doc, C.zart);
            doc.setLineWidth(0.4);
            doc.line(129.5, y + 1, 129.5, y + hb - 1);
          }
        } else {
          tinte(doc, C.zart);
          schrift(doc, 5.8);
          doc.text("–", 141, m + 0.9, { align: "right" });
        }
        haarlinie(doc, RAND, y + hb, RAND + INHALT, C.linie, 0.15);
        y += hb;
      });
    });
    return y + 7;
  }

  function scoreLesart(doc, y) {
    y = platzPruefen(doc, y, 24);
    karte(doc, RAND, y, INHALT, 21);
    tinte(doc, C.matt);
    schrift(doc, 6, "bold");
    doc.text("LESART", RAND + 4, y + 5);
    tinte(doc, C.tinte);
    schrift(doc, 6.6);
    doc.text("Felder 1M / 3M / 6M: Richtung der Zahl (grün gestiegen, rot gefallen).", RAND + 4, y + 9.6);
    doc.text("USD-Score (0 schwach, 100 sehr stark): Wirkung auf den Dollar. Eine gefallene Zahl kann deshalb einen hohen Score haben.", RAND + 4, y + 13.8);
    doc.text("Gewicht = Anteil am Score des Bereichs. Senkrechter Strich = zwei Kennzahlen teilen sich einen Score.", RAND + 4, y + 18);
    return y + 27;
  }

  /* =========================================================================
     9. Heatmap-Tabellen
     ========================================================================= */

  function tabellenKopf(doc, y) {
    tinte(doc, C.matt);
    schrift(doc, 5.8, "bold");
    doc.text("KENNZAHL", RAND + 1.5, y);
    doc.text("VERLAUF 3J", T.spark + T.sparkB / 2, y, { align: "center" });
    doc.text("AKTUELL", T.aktRechts, y, { align: "right" });
    ["1M", "3M", "6M"].forEach(function (n, i) {
      doc.text(n, T.c1 + T.cw * i + T.cw / 2, y, { align: "center" });
    });
    haarlinie(doc, RAND, y + 1.8, RAND + INHALT, C.linieDunkel, 0.25);
    return y + 2.6;
  }

  function gruppenKopf(doc, y, bereich, fortsetzung) {
    tinte(doc, C.akzent);
    schrift(doc, 8, "bold");
    doc.text(bereich.name.toUpperCase() + (fortsetzung ? " (FORTSETZUNG)" : ""), RAND, y);
    if (!fortsetzung) {
      tinte(doc, C.zart);
      schrift(doc, 5.8);
      var t = bereich.trend;
      doc.text("3-Monats-Trend: " + t.up + " steigend · " + t.down + " fallend · " + t.flat + " unverändert",
        RAND + INHALT, y, { align: "right" });
    }
    stift(doc, C.akzent);
    doc.setLineWidth(0.4);
    doc.line(RAND, y + 1.8, RAND + INHALT, y + 1.8);
    return y + 6.2;
  }

  function spaltenLinien(doc, y, h) {
    [T.spark, T.akt, T.c1, T.c1 + T.cw, T.c1 + 2 * T.cw].forEach(function (x) { senkrechte(doc, x, y, y + h); });
  }

  /* mitHeat = true: Farbflaeche je Zelle (Heatmap), false: nur Pfeil + Zahl */
  function tabellenZeile(doc, y, z, mitHeat) {
    var mitte = y + ZEILE_H / 2;
    tinte(doc, C.tinte);
    schrift(doc, 6.9);
    doc.text(doc.splitTextToSize(z.titel, T.nameB - 2)[0], RAND + 1.5, mitte + 0.8);
    spaltenLinien(doc, y, ZEILE_H);

    if (z.leer) {
      tinte(doc, C.zart);
      schrift(doc, 6);
      doc.text("keine Daten", T.spark + 2, mitte + 0.8);
      haarlinie(doc, RAND, y + ZEILE_H, RAND + INHALT, C.linie, 0.12);
      return y + ZEILE_H;
    }

    zeichneVerlauf(doc, T.spark + 1.5, y + 1.1, T.sparkB - 3, ZEILE_H - 2.2, z.punkte, { maxPunkte: 70, dick: 0.22, punktRadius: 0.4 });

    tinte(doc, C.tinte);
    schrift(doc, 7.2, "bold");
    doc.text(z.aktuell, T.aktRechts, mitte + 0.8, { align: "right" });
    tinte(doc, C.zart);
    schrift(doc, 4.6);
    doc.text(doc.splitTextToSize((z.einheit ? z.einheit + " · " : "") + z.stand, T.c1 - T.aktRechts - 3)[0],
      T.aktRechts + 1.6, mitte + 0.8);

    var maxAbs = 0;
    z.d.forEach(function (e) { if (e && Math.abs(e.diff) > maxAbs) { maxAbs = Math.abs(e.diff); } });

    z.d.forEach(function (e, i) {
      var zx = T.c1 + T.cw * i;
      var cx = zx + T.cw / 2;
      if (!e) {
        tinte(doc, C.zart);
        schrift(doc, 6.5);
        doc.text("–", cx, mitte + 0.8, { align: "center" });
        return;
      }
      if (mitHeat) {
        var flaeche, text;
        if (e.g === 0) {
          flaeche = C.neutralZelle; text = C.matt;
        } else {
          var r = maxAbs ? Math.abs(e.diff) / maxAbs : 0;
          var stufe = r > 0.66 ? 2 : r > 0.25 ? 1 : 0;
          var paar = (e.g > 0 ? HEAT_GRUEN : HEAT_ROT)[stufe];
          flaeche = paar[0]; text = paar[1];
        }
        fuell(doc, flaeche);
        doc.roundedRect(zx + 0.7, y + 0.8, T.cw - 1.4, ZEILE_H - 1.6, 0.8, 0.8, "F");
        tinte(doc, text);
        schrift(doc, 6.4, "bold");
        doc.text(e.text, cx, mitte + 0.8, { align: "center" });
      } else {
        zahlKasten(doc, zx + 1.2, y + 0.7, T.cw - 2.4, ZEILE_H - 1.4, e);
      }
    });

    haarlinie(doc, RAND, y + ZEILE_H, RAND + INHALT, C.linie, 0.12);
    return y + ZEILE_H;
  }

  function zeichneTabelle(doc, y, id, mitHeat) {
    var bereich = BEREICHE[id];
    zustand.bereich = bereich.name;
    y = platzPruefen(doc, y, 6.2 + 4.4 + ZEILE_H * 2);
    karte(doc, RAND - 3, y - 3.8, INHALT + 6, Math.min(UNTERKANTE - y + 5, 16 + bereich.zeilen.length * ZEILE_H));
    y = gruppenKopf(doc, y, bereich, false);
    y = tabellenKopf(doc, y) + 0.4;
    bereich.zeilen.forEach(function (z) {
      var vorher = y;
      y = platzPruefen(doc, y, ZEILE_H);
      if (y < vorher) {
        y = gruppenKopf(doc, y + 2, bereich, true);
        y = tabellenKopf(doc, y) + 0.4;
      }
      y = tabellenZeile(doc, y, z, mitHeat);
    });
    return y + 4;
  }

  function heatLegende(doc, y) {
    y = platzPruefen(doc, y, 6);
    tinte(doc, C.matt);
    schrift(doc, 5.8);
    doc.text("Stärke:", RAND, y);
    var x = RAND + 9;
    function reihe(stufen, text) {
      stufen.forEach(function (s) { fuell(doc, s[0]); doc.roundedRect(x, y - 2.2, 6, 2.6, 0.5, 0.5, "F"); x += 7; });
      tinte(doc, C.matt);
      doc.text(text, x, y);
      x += doc.getTextWidth(text) + 5;
    }
    reihe(HEAT_ROT, "fallend");
    reihe(HEAT_GRUEN, "steigend");
    fuell(doc, C.neutralZelle);
    doc.roundedRect(x, y - 2.2, 6, 2.6, 0.5, 0.5, "F");
    doc.text("unverändert", x + 7.5, y);
    doc.text("Sättigung = Stärke relativ zur größten Veränderung der Zeile", RAND + INHALT, y, { align: "right" });
    return y + 6;
  }

  /* =========================================================================
     10. Trend: Score-Verlauf, Weg auf der Skala, Wochen-Streifen, Termine
     ========================================================================= */

  function ringSegment(doc, cx, cy, r1, r2, a0, a1, farbe) {
    var n = Math.max(2, Math.ceil((a1 - a0) / 0.08));
    var pts = [], i, a;
    for (i = 0; i <= n; i++) {
      a = a0 + (a1 - a0) * i / n;
      pts.push([cx + r2 * Math.sin(a), cy - r2 * Math.cos(a)]);
    }
    for (i = n; i >= 0; i--) {
      a = a0 + (a1 - a0) * i / n;
      pts.push([cx + r1 * Math.sin(a), cy - r1 * Math.cos(a)]);
    }
    var seg = [];
    for (i = 1; i < pts.length; i++) { seg.push([pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]]); }
    fuell(doc, farbe);
    doc.lines(seg, pts[0][0], pts[0][1], [1, 1], "F", true);
  }

  var REIHENFOLGE = ["arbeit", "infl", "wachs", "zins", "plumb"];
  var TR_BEREICHE = [{ id: "kombi4", name: "Gesamt" }].concat(SC_BEREICHE);
  var TR_GRUEN = [31, 122, 77], TR_ROT = [179, 38, 30];

  function mischen(a, b, t) {
    return [0, 1, 2].map(function (i) { return Math.round(a[i] * (1 - t) + b[i] * t); });
  }
  function wertTag(id, d) { return id === "kombi4" ? gesamtAm(d) : wertAm(id, d); }
  function vieleck(doc, pts, art) {
    var seg = [];
    for (var i = 1; i < pts.length; i++) { seg.push([pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]]); }
    doc.lines(seg, pts[0][0], pts[0][1], [1, 1], art, art === "F");
  }
  function skala(werte, rand) {
    var w = werte.filter(function (v) { return v !== null; });
    return {
      lo: Math.min(30, Math.floor((Math.min.apply(null, w) - rand) / 10) * 10),
      hi: Math.max(90, Math.ceil((Math.max.apply(null, w) + (rand ? 3 : 0)) / 10) * 10)
    };
  }
  function legendeZeile(doc, y, teile) {
    var x = RAND;
    schrift(doc, 5.8);
    teile.forEach(function (t) {
      if (t[0]) { fuell(doc, t[0]); doc.rect(x, y - 2.1, 2.2, 2.2, "F"); x += 3.4; }
      tinte(doc, C.matt);
      schrift(doc, 5.8);
      doc.text(t[1], x, y);
      x += doc.getTextWidth(t[1]) + 5;
    });
  }

  /* 1C: fuenf Verlaeufe, Flaeche um die 50-Punkte-Mitte */
  function trendVerlauf(doc, y, stand) {
    var D = window.SCORE_DATEN;
    var ab = isoPlus(stand, 0, -6);
    var tage = D.tage.filter(function (t) { return t >= ab && t <= stand; });
    var reihen = TR_BEREICHE.map(function (b) { return tage.map(function (t) { return wertTag(b.id, t); }); });
    var sk = skala([].concat.apply([], reihen), 0);
    var bw = 34, lue = 2, h = 56;
    y = abschnitt(doc, y, "USD-Score · Verlauf über 6 Monate (Skala " + sk.lo + " bis " + sk.hi + ")");
    TR_BEREICHE.forEach(function (b, p) {
      var x = RAND + p * (bw + lue);
      var werte = reihen[p];
      var v = wertTag(b.id, stand), alt = wertTag(b.id, isoPlus(stand, 0, -3));
      karte(doc, x, y, bw, h);
      if (b.id === "kombi4") {
        stift(doc, C.akzent);
        doc.setLineWidth(0.5);
        doc.roundedRect(x, y, bw, h, 1.8, 1.8, "S");
      }
      tinte(doc, C.akzent);
      schrift(doc, 6.5, "bold");
      doc.text(b.name.toUpperCase(), x + 2.5, y + 5);
      tinte(doc, v === null ? C.zart : SC_TEXT[scZone(v)]);
      schrift(doc, 17, "bold");
      doc.text(sc1(v), x + 2.5, y + 12);

      var px = x + 6, pw = bw - 8.5, py = y + 16, ph = 32;
      var Y = function (w) { return py + ph - (w - sk.lo) / (sk.hi - sk.lo) * ph; };
      var mitte = Y(50);
      [30, 50, 70, 90].forEach(function (s) {
        haarlinie(doc, px, Y(s), px + pw, s === 50 ? C.tinte : C.linie, s === 50 ? 0.25 : 0.15);
        tinte(doc, C.zart);
        schrift(doc, 4.8);
        doc.text(String(s), px - 0.8, Y(s) + 0.6, { align: "right" });
      });

      /* Verlauf an der 50 in Abschnitte teilen */
      var pts = [];
      werte.forEach(function (w, j) {
        if (w !== null) { pts.push([px + pw * j / Math.max(1, werte.length - 1), Y(w), w >= 50]); }
      });
      var laeufe = [], lauf = null;
      pts.forEach(function (pt, j) {
        if (!lauf) { lauf = { oben: pt[2], pts: [pt] }; return; }
        if (pt[2] !== lauf.oben) {
          var vor = pts[j - 1];
          var t = (mitte - vor[1]) / ((pt[1] - vor[1]) || 1);
          var s = [vor[0] + (pt[0] - vor[0]) * t, mitte];
          lauf.pts.push(s);
          laeufe.push(lauf);
          lauf = { oben: pt[2], pts: [s, pt] };
        } else {
          lauf.pts.push(pt);
        }
      });
      if (lauf) { laeufe.push(lauf); }
      laeufe.forEach(function (l) {
        if (l.pts.length < 2) { return; }
        var farbe = l.oben ? TR_GRUEN : TR_ROT;
        fuell(doc, mischen(C.karte, farbe, 0.28));
        vieleck(doc, [[l.pts[0][0], mitte]].concat(l.pts, [[l.pts[l.pts.length - 1][0], mitte]]), "F");
      });
      haarlinie(doc, px, mitte, px + pw, C.tinte, 0.25);
      laeufe.forEach(function (l) {
        if (l.pts.length < 2) { return; }
        stift(doc, l.oben ? TR_GRUEN : TR_ROT);
        doc.setLineWidth(0.45);
        doc.setLineJoin(1);
        vieleck(doc, l.pts, "S");
        doc.setLineJoin(0);
      });
      if (pts.length) {
        fuell(doc, C.tinte);
        stift(doc, C.karte);
        doc.setLineWidth(0.3);
        doc.circle(pts[pts.length - 1][0], pts[pts.length - 1][1], 0.9, "FD");
      }
      tinte(doc, C.zart);
      schrift(doc, 5);
      doc.text(ab.slice(5, 7) + "/" + ab.slice(2, 4), px, py + ph + 3);
      doc.text(stand.slice(5, 7) + "/" + stand.slice(2, 4), px + pw, py + ph + 3, { align: "right" });
      tinte(doc, C.matt);
      schrift(doc, 6);
      doc.text("vor 3 Mon. " + sc1(alt), x + 2.5, y + h - 2);
    });
    y += h + 4;
    legendeZeile(doc, y, [[TR_GRUEN, "über 50 Punkten (Dollar stützend)"], [TR_ROT, "unter 50 Punkten (belastend)"]]);
    return y + 9;
  }

  /* 2A: Weg auf der Skala, Keil rot (gefallen) oder gruen (gestiegen) */
  function trendSkala(doc, y, stand) {
    var m3 = isoPlus(stand, 0, -3);
    var zeilen = TR_BEREICHE.map(function (b) { return { name: b.name, v: wertTag(b.id, stand), a: wertTag(b.id, m3) }; });
    var sk = skala([].concat.apply([], zeilen.map(function (z) { return [z.v, z.a]; })), 5);
    y = abschnitt(doc, y, "USD-Score · Heute gegenüber vor 3 Monaten (Skala " + sk.lo + " bis " + sk.hi + ")");
    var h = 68, px = RAND + 36, pw = 134;
    var X = function (w) { return px + pw * (w - sk.lo) / (sk.hi - sk.lo); };
    var zonen = [];
    for (var i = 0; i < 5; i++) {
      var u = Math.max(i * 20, sk.lo), o = Math.min(i * 20 + 20, sk.hi);
      if (o > u) { zonen.push({ z: i, u: u, o: o }); }
    }
    karte(doc, RAND, y, INHALT, h);
    zonen.forEach(function (zo) {
      tinte(doc, SC_TEXT[zo.z]);
      schrift(doc, 5.4, "bold");
      doc.text(SC_NAMEN[zo.z].toUpperCase(), (X(zo.u) + X(zo.o)) / 2, y + 5, { align: "center" });
    });
    zeilen.forEach(function (z, p) {
      var yy = y + 14 + p * 11.3;
      zonen.forEach(function (zo) {
        fuell(doc, mischen(C.karte, SC_FARBE[zo.z], 0.09));
        doc.rect(X(zo.u), yy - 3.8, X(zo.o) - X(zo.u) - 0.4, 7.6, "F");
      });
      tinte(doc, C.tinte);
      schrift(doc, 8.2, "bold");
      doc.text(z.name, RAND + 4, yy + 1.1);
      if (p === 0) { haarlinie(doc, RAND + 4, yy + 5.6, RAND + INHALT - 4, C.tinte, 0.35); }
      if (z.v === null) { return; }
      var d = z.a === null || z.v >= z.a ? 1 : -1;
      if (z.a !== null) {
        var farbe = z.v > z.a ? TR_GRUEN : z.v < z.a ? TR_ROT : C.zart;
        var x0 = X(z.a), x1 = X(z.v), n = 90;
        for (var k = 0; k < n; k++) {
          var t0 = k / n, t1 = (k + 1) / n;
          var xa = x0 + (x1 - x0) * t0, xb = x0 + (x1 - x0) * t1 + d * (k < n - 1 ? 0.15 : 0);
          var ha = 0.5 + 1.6 * t0, hb = 0.5 + 1.6 * t1;
          fuell(doc, mischen(C.karte, farbe, 0.18 + 0.82 * t1));
          vieleck(doc, [[xa, yy - ha], [xb, yy - hb], [xb, yy + hb], [xa, yy + ha]], "F");
        }
        fuell(doc, C.karte);
        stift(doc, C.zart);
        doc.setLineWidth(0.6);
        doc.circle(x0, yy, 1.4, "FD");
        tinte(doc, C.matt);
        schrift(doc, 6.8);
        doc.text(sc1(z.a), x0 - d * 2.8, yy + 0.9, { align: d > 0 ? "right" : "left" });
      }
      fuell(doc, C.akzent);
      stift(doc, C.karte);
      doc.setLineWidth(0.45);
      doc.circle(X(z.v), yy, 2.1, "FD");
      /* heutige Zahl im Feld in Zonenfarbe */
      var bx = d > 0 ? X(z.v) + 3.4 : X(z.v) - 3.4 - 11;
      fuell(doc, SC_FARBE[scZone(z.v)]);
      doc.roundedRect(bx, yy - 2.6, 11, 5.2, 1.2, 1.2, "F");
      tinte(doc, scZone(z.v) === 2 ? C.aufHell : C.weiss);
      schrift(doc, 8.8, "bold");
      doc.text(sc1(z.v), bx + 5.5, yy + 1.15, { align: "center" });
    });
    y += h + 4;
    legendeZeile(doc, y, [[TR_ROT, "gefallen (heute links)"], [TR_GRUEN, "gestiegen (heute rechts)"],
      [null, "grauer Ring = vor 3 Monaten"], [null, "großer Punkt = heute"], [null, "Feldfarbe = Zone heute"]]);
    return y + 9;
  }

  /* 3A: 14 Wochen als volle Farbkacheln */
  function trendWochen(doc, y, stand) {
    var wochen = [];
    for (var i = 13; i >= 0; i--) { wochen.push(isoPlus(stand, -7 * i, 0)); }
    y = abschnitt(doc, y, "USD-Score · Die letzten 14 Wochen");
    var h = 54, x0 = RAND + 30, zw = 10.4;
    karte(doc, RAND, y, INHALT, h);
    wochen.forEach(function (d, j) {
      tinte(doc, C.tinte);
      schrift(doc, 5.4, "bold");
      doc.text(isoKurz(d).slice(0, 6), x0 + j * zw + zw / 2, y + 5, { align: "center" });
    });
    TR_BEREICHE.forEach(function (b, p) {
      var yy = y + 7.5 + p * 8.8 + (p ? 1.8 : 0);
      tinte(doc, C.tinte);
      schrift(doc, 7.4, "bold");
      doc.text(b.name, RAND + 3.5, yy + 4.9);
      wochen.forEach(function (d, j) {
        var v = wertTag(b.id, d);
        fuell(doc, v === null ? C.neutralZelle : SC_FARBE[scZone(v)]);
        doc.roundedRect(x0 + j * zw + 0.25, yy, zw - 0.5, 8, 0.8, 0.8, "F");
        tinte(doc, v === null ? C.matt : scZone(v) === 2 ? C.aufHell : C.weiss);
        schrift(doc, 7.9, "bold");
        doc.text(sc1(v), x0 + j * zw + zw / 2, yy + 5.1, { align: "center" });
      });
      if (p === 0) { haarlinie(doc, RAND + 3, yy + 9.2, RAND + INHALT - 3, C.tinte, 0.35); }
    });
    y += h + 4;
    legendeZeile(doc, y, SC_NAMEN.map(function (n, i) { return [SC_FARBE[i], n + " " + i * 20 + "–" + (i * 20 + 20)]; }));
    return y + 9;
  }

  /* Termine aus daten/termine.js (FRED + Behoerden), dazu die laufende Woche aus daten/kalender.js
     (Forex Factory) fuer ISM, Challenger, NFIB und Consumer Confidence */
  var FF_TERMINE = [
    [/ISM Manufacturing PMI/i, ["arbeit", "infl", "wachs"], "ISM Industrie"],
    [/ISM Services PMI/i, ["arbeit", "infl", "wachs"], "ISM Services"],
    [/Challenger/i, ["arbeit"], "Challenger Job Cuts"],
    [/NFIB/i, ["wachs"], "NFIB"],
    [/CB Consumer Confidence/i, ["wachs"], "Consumer Confidence"]
  ];

  function alleTermine() {
    var liste = ((window.TERMINE_DATEN || {}).termine || []).slice();
    ((window.KALENDER_DATEN || {}).termine || []).forEach(function (t) {
      if (t.waehrung !== "USD") { return; }
      FF_TERMINE.forEach(function (f) {
        if (f[0].test(t.titel)) {
          f[1].forEach(function (b) { liste.push({ d: t.d.slice(0, 10), b: b, n: f[2] }); });
        }
      });
    });
    return liste.sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; });
  }

  /* naechster Termin eines Bereichs und der erste spaetere mit einem anderen Namen */
  function naechsteTermine(liste, bereich, ab, mitAbTag) {
    var offen = liste.filter(function (t) { return t.b === bereich && (mitAbTag ? t.d >= ab : t.d > ab); });
    if (!offen.length) { return null; }
    var d = offen[0].d, namen = [];
    offen.forEach(function (t) { if (t.d === d && namen.indexOf(t.n) < 0) { namen.push(t.n); } });
    var danach = offen.filter(function (t) { return t.d > d && namen.indexOf(t.n) < 0; })[0] || null;
    return { d: d, namen: namen, danach: danach };
  }

  function zeichneTermine(doc, y) {
    y = platzPruefen(doc, y, 42);
    y = abschnitt(doc, y, "N\u00e4chste Ver\u00f6ffentlichungen" + (window.STICHTAG ? " nach dem Stichtag" : ""));
    var heute = new Date();
    var ab = window.STICHTAG || [heute.getFullYear(), String(heute.getMonth() + 1).padStart(2, "0"),
      String(heute.getDate()).padStart(2, "0")].join("-");
    var liste = alleTermine();
    var luecke = 3, b = (INHALT - luecke * 4) / 5, h = 27;
    REIHENFOLGE.forEach(function (id, i) {
      var x = RAND + i * (b + luecke), mitte = x + b / 2;
      var t = naechsteTermine(liste, id, ab, !window.STICHTAG);
      karte(doc, x, y, b, h);
      tinte(doc, C.akzent);
      schrift(doc, 6.2, "bold");
      doc.text(BEREICHE[id].name.toUpperCase(), mitte, y + 5, { align: "center" });
      tinte(doc, t ? C.tinte : C.zart);
      schrift(doc, 10, "bold");
      doc.text(t ? isoKurz(t.d) : "\u2013", mitte, y + 11, { align: "center" });
      if (t) {
        tinte(doc, C.matt);
        schrift(doc, 6);
        doc.splitTextToSize(t.namen.join(", "), b - 3).slice(0, 2).forEach(function (zeile, k) {
          doc.text(zeile, mitte, y + 15 + k * 2.6, { align: "center" });
        });
      }
      haarlinie(doc, x + 3, y + 19.7, x + b - 3, C.linie, 0.15);
      var unten = id === "plumb" ? ["VIX, SOFR, RRP:", "t\u00e4glich"]
        : t && t.danach ? ["danach " + isoKurz(t.danach.d).slice(0, 6), t.danach.n] : ["", ""];
      tinte(doc, C.zart);
      schrift(doc, 5.2);
      unten.forEach(function (zeile, k) {
        doc.text(doc.splitTextToSize(zeile, b - 2)[0] || "", mitte, y + 22.6 + k * 2.4, { align: "center" });
      });
    });
    y += h + 3.5;
    tinte(doc, C.zart);
    schrift(doc, 5.2);
    doc.text("Quellen: FRED, BLS, BEA, Census, Federal Reserve, Univ. Michigan. ISM, Challenger, NFIB und Consumer Confidence erscheinen nur in ihrer Ver\u00f6ffentlichungswoche.", RAND, y);
    return y + 6;
  }

  /* US-Dollar-Score und DXY unter den Terminen (2026-12-21). Gewichtung = Regler der USD-Score-Seite auf diesem Geraet,
     ohne eigene Einstellung die Standardgewichtung. Die uebrigen Score-Zahlen im Report bleiben beim Standard. */
  function usdGewichte() {
    var std = window.SCORE_DATEN.gewichte, g = null;
    try { g = JSON.parse(localStorage.getItem("dashboard-usd-gewichte")); } catch (e) { }
    var gueltig = g && SC_BEREICHE.every(function (b) { return typeof g[b.id] === "number"; });
    var eigen = gueltig && SC_BEREICHE.some(function (b) { return Math.abs(g[b.id] - std[b.id]) >= 0.05; });
    return { werte: eigen ? g : std, eigen: !!eigen };
  }
  /* In den Einstellungen gewaehlte Linienfarbe, sonst die Farbe passend zum Report-Thema */
  function linienFarbe(id, ersatz) {
    var f = document.documentElement.style.getPropertyValue("--usd-s-" + id).trim();
    var m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(f);
    return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : ersatz;
  }

  function zeichneUsdGraph(doc, y) {
    var D = window.SCORE_DATEN;
    if (!D || !D.reihen || !D.reihen.dxy) { return y; }
    var gew = usdGewichte(), g = gew.werte;
    var summeG = SC_BEREICHE.reduce(function (a, b) { return a + g[b.id]; }, 0) || 1;
    var letzte = {}, tage = [], score = [], dxy = [];
    D.tage.forEach(function (tag, i) {
      SC_BEREICHE.forEach(function (b) {
        var v = D.reihen[b.id][i];
        if (v !== null && v !== undefined) { letzte[b.id] = v; }
      });
      if (window.STICHTAG && tag > window.STICHTAG) { return; }
      var voll = SC_BEREICHE.every(function (b) { return letzte[b.id] !== undefined; });
      var summe = voll ? SC_BEREICHE.reduce(function (a, b) { return a + letzte[b.id] * g[b.id]; }, 0) : null;
      tage.push(tag);
      score.push(voll ? Math.round(summe / summeG * 10) / 10 : null);
      var d = D.reihen.dxy[i];
      dxy.push(d === undefined ? null : d);
    });
    function zuletzt(w) {
      for (var i = w.length - 1; i >= 0; i--) { if (w[i] !== null) { return w[i]; } }
      return null;
    }
    if (tage.length < 2 || zuletzt(score) === null || zuletzt(dxy) === null) { return y; }

    y = platzPruefen(doc, y, 72);
    y = abschnitt(doc, y, "US-Dollar-Score und DXY \u00b7 seit " + tage[0].slice(5, 7) + "/" + tage[0].slice(0, 4));
    var h = Math.max(60, Math.min(90, UNTERKANTE - y - 2));
    var dunkel = C.tinte[0] > 128;
    var fScore = linienFarbe("usd", dunkel ? [57, 135, 229] : [42, 120, 214]);
    var fDxy = linienFarbe("dxy", dunkel ? [235, 104, 52] : [224, 98, 31]);
    karte(doc, RAND, y, INHALT, h);

    /* Legende mit letztem Wert, darunter die verwendete Gewichtung */
    var x = RAND + 4;
    [[fScore, "US-Dollar-Score", sc1(zuletzt(score))], [fDxy, "DXY", zahlDe(zuletzt(dxy), 2)]].forEach(function (l) {
      fuell(doc, l[0]);
      doc.rect(x, y + 4.2, 4, 1.2, "F");
      tinte(doc, C.tinte);
      schrift(doc, 7.4, "bold");
      doc.text(l[1] + "  " + l[2], x + 5.5, y + 6);
      x += 5.5 + doc.getTextWidth(l[1] + "  " + l[2]) + 8;
    });
    tinte(doc, C.zart);
    schrift(doc, 5.6);
    doc.text("Score links \u00b7 DXY rechts", RAND + INHALT - 4, y + 6, { align: "right" });
    var namen = SC_BEREICHE.map(function (b) {
      return b.name + " " + String(Math.round(g[b.id] * 10) / 10).replace(".", ",") + " %";
    }).join(" \u00b7 ");
    tinte(doc, C.matt);
    schrift(doc, 5.8);
    if (Math.abs(summeG - 100) >= 0.05) { namen += "  \u00b7  Summe " + String(Math.round(summeG * 10) / 10).replace(".", ",") + " %, anteilig gerechnet"; }
    doc.text("Gewichtung: " + namen + (gew.eigen
      ? "  (eigene Einstellung; \u00fcbriger Report: Standard)"
      : "  (Standard)"), RAND + 4, y + 10.5);

    var px = RAND + 11, pb = INHALT - 23, py = y + 15, ph = h - 22;
    function bereich(w) {
      var z = w.filter(function (v) { return v !== null; });
      var lo = Math.min.apply(null, z), hi = Math.max.apply(null, z), rand = (hi - lo) * 0.08 || 1;
      return { lo: lo - rand, hi: hi + rand };
    }
    var bS = bereich(score), bD = bereich(dxy);
    function X(i) { return px + pb * i / (tage.length - 1); }
    function Y(v, b) { return py + ph - (v - b.lo) / (b.hi - b.lo) * ph; }
    for (var k = 0; k <= 4; k++) {
      var yy = py + ph - ph * k / 4;
      haarlinie(doc, px, yy, px + pb, C.linie, 0.15);
      tinte(doc, C.zart);
      schrift(doc, 5.4);
      doc.text(String(Math.round(bS.lo + (bS.hi - bS.lo) * k / 4)), px - 1.5, yy + 0.7, { align: "right" });
      doc.text(String(Math.round(bD.lo + (bD.hi - bD.lo) * k / 4)), px + pb + 1.5, yy + 0.7);
    }
    for (var m = 0; m < 6; m++) {
      var i = Math.round((tage.length - 1) * (m + 0.5) / 6);
      doc.text(tage[i].slice(5, 7) + "/" + tage[i].slice(0, 4), X(i), py + ph + 4, { align: "center" });
    }
    [[dxy, bD, fDxy, 0.35], [score, bS, fScore, 0.55]].forEach(function (l) {
      var pts = [];
      l[0].forEach(function (v, j) { if (v !== null) { pts.push([X(j), Y(v, l[1])]); } });
      stift(doc, l[2]);
      doc.setLineWidth(l[3]);
      doc.setLineJoin(1);
      vieleck(doc, pts, "S");
      doc.setLineJoin(0);
    });
    return y + h + 4;
  }

  function zeichneTrendSeite(doc) {
    var tage = SC_BEREICHE.map(function (b) { var e = scoreAm(b.id, window.STICHTAG); return e ? e.d : null; });
    if (tage.indexOf(null) >= 0) { return; }
    var stand = tage.sort().pop();
    zustand.bereich = "Trend";
    var y = neueSeite(doc);
    y = trendVerlauf(doc, y, stand);
    y = trendSkala(doc, y, stand);
    trendWochen(doc, y, stand);
  }

  /* =========================================================================
     10b. Stress-Barometer Plumbing (Rechenkern: stress-score.js, wie Website)
     ========================================================================= */

  var STRESS_FARBE = {
    niedrig:  [0, 99, 0],
    leicht:   [122, 168, 42],
    erhoeht:  [224, 160, 0],
    hoch:     [208, 59, 59],
    sehrhoch: [122, 15, 15]
  };

  function zahlDe(v, dez) {
    return Number(v).toLocaleString("de-DE", { minimumFractionDigits: dez, maximumFractionDigits: dez });
  }

  function zeichneBarometer(doc, y) {
    var S = window.STRESS;
    var erg = S && S.stand() ? S.berechne(S.stand()) : null;
    if (!erg) { return y; }
    var H = 61;
    y = platzPruefen(doc, y, H + 8);
    y = abschnitt(doc, y, "Stress-Barometer Plumbing · Stand " + isoKurz(S.stand()));
    karte(doc, RAND, y, INHALT, H);

    /* Halbkreis: Winkel 0 = oben, -PI/2 = links, +PI/2 = rechts */
    var cx = RAND + 36, cy = y + 29, r1 = 15, r2 = 22;
    function winkel(v) { return -Math.PI / 2 + Math.PI * v / 100; }
    S.ZONEN.forEach(function (z) {
      ringSegment(doc, cx, cy, r1, r2, winkel(z.von) + 0.012, winkel(z.bis) - 0.012, STRESS_FARBE[z.id]);
    });
    tinte(doc, C.zart);
    schrift(doc, 5.5);
    [0, 20, 40, 60, 80, 100].forEach(function (v) {
      var a = winkel(v), rr = r2 + 3.2;
      doc.text(String(v), cx + rr * Math.sin(a), cy - rr * Math.cos(a) + 1, { align: "center" });
    });
    var an = winkel(Math.min(100, erg.barometer));
    stift(doc, C.tinte);
    doc.setLineWidth(0.8);
    doc.line(cx, cy, cx + (r1 - 2) * Math.sin(an), cy - (r1 - 2) * Math.cos(an));
    fuell(doc, C.tinte);
    doc.circle(cx, cy, 1.6, "F");

    tinte(doc, STRESS_TEXT[erg.zone.id]);
    schrift(doc, 16, "bold");
    doc.text(zahlDe(erg.barometer, 0), cx, cy + 9.5, { align: "center" });
    schrift(doc, 6.6, "bold");
    doc.text(erg.zone.name, cx, cy + 14, { align: "center" });

    /* Balkenliste rechts */
    var x0 = RAND + 76, nameB = 27, balkenB = 46, zeile = 4.9;
    var yy = y + 8;
    tinte(doc, C.matt);
    schrift(doc, 5.6, "bold");
    doc.text("KENNZAHL (GEWICHT)", x0, yy - 2);
    doc.text("SCORE", RAND + INHALT - 4, yy - 2, { align: "right" });
    var letzteGruppe = "";
    erg.bereiche.forEach(function (b) {
      if (letzteGruppe && b.gruppe !== letzteGruppe) {
        haarlinie(doc, x0, yy - 1.4, RAND + INHALT - 4, C.linie, 0.12);
        yy += 1.2;
      }
      letzteGruppe = b.gruppe;
      tinte(doc, C.tinte);
      schrift(doc, 6.6, "bold");
      doc.text(b.name, x0, yy + 2.6);
      tinte(doc, C.zart);
      schrift(doc, 5.6);
      doc.text(b.gewicht + " %", x0 + nameB - 1, yy + 2.6, { align: "right" });
      var bx = x0 + nameB + 1;
      fuell(doc, C.raster);
      doc.roundedRect(bx, yy + 0.8, balkenB, 2.6, 1.3, 1.3, "F");
      if (b.verfuegbar) {
        var fz = STRESS_FARBE[S.zoneVon(b.score).id];
        fuell(doc, fz);
        doc.roundedRect(bx, yy + 0.8, Math.max(2.6, balkenB * b.score / 100), 2.6, 1.3, 1.3, "F");
        tinte(doc, STRESS_TEXT[S.zoneVon(b.score).id]);
        schrift(doc, 7, "bold");
        doc.text(zahlDe(b.score, 0), RAND + INHALT - 4, yy + 3, { align: "right" });
      } else {
        tinte(doc, C.zart);
        schrift(doc, 6);
        doc.text("–", RAND + INHALT - 4, yy + 3, { align: "right" });
      }
      yy += zeile;
    });

    /* Fusszeile der Karte: Stress-Kette und Verlauf */
    var fy = y + H - 13;
    haarlinie(doc, RAND + 3, fy - 3, RAND + INHALT - 3, C.linie, 0.12);
    tinte(doc, C.matt);
    schrift(doc, 5.6, "bold");
    doc.text("STRESS-KETTE · " + erg.kette.anzahl + " VON " + erg.kette.von + " (AB " + erg.kette.schwelle + " PUNKTEN)", RAND + 4, fy + 1);
    var kx = RAND + 4;
    erg.kette.liste.forEach(function (c) {
      fuell(doc, c.stress ? C.schlecht : C.neutralBalken);
      doc.circle(kx + 1, fy + 5.3, 1.1, "F");
      tinte(doc, c.stress ? C.tinte : C.zart);
      schrift(doc, 6.4, c.stress ? "bold" : "normal");
      doc.text(c.name, kx + 3.2, fy + 6.2);
      kx += 3.2 + doc.getTextWidth(c.name) + 5;
    });

    var zp = S.zeitpunkte();
    var hx = RAND + 76;
    var hb = (INHALT - 76 - 4) / zp.length;
    tinte(doc, C.matt);
    schrift(doc, 5.6, "bold");
    doc.text("VERLAUF DES BAROMETERS", hx, fy + 1);
    zp.forEach(function (z, i) {
      var e = S.berechne(z.datum);
      var x = hx + i * hb;
      tinte(doc, C.zart);
      schrift(doc, 5.4);
      doc.text(z.label, x, fy + 5);
      if (e) {
        var t = zahlDe(e.barometer, 0);
        tinte(doc, STRESS_TEXT[e.zone.id]);
        schrift(doc, 8, "bold");
        doc.text(t, x, fy + 9.6);
        var tb = doc.getTextWidth(t);
        schrift(doc, 5.4);
        doc.text(e.zone.name, x + tb + 1.4, fy + 9.4);
      }
    });
    return y + H + 5;
  }

  /* =========================================================================
     11. Kapitalrotation (2 x 2)
     ========================================================================= */

  /* Kapitalrotation: vier Linien (S&P 500, Ratio, Zaehler-ETF, Nenner-ETF),
     alle auf 100 am Anfang des Zeitraums normiert (unterschiedliche Skalen).
     Farben wie im TradingView-Vorbild: Zaehler gruen, Nenner rot. */
  function zeichneRotationsChart(doc, x, y, breite, hoehe, k, punkte) {
    var cfg = k.rotation;
    var quelle = (window.QUELLEN || {})[k.quelle];
    function map(schluessel) {
      var r = quelle && quelle.reihen && quelle.reihen[schluessel];
      var m = {};
      if (r && r.punkte) { r.punkte.forEach(function (p) { m[p.d] = p.v; }); }
      return m;
    }
    var fenster = letzteNMonate(punkte, 3);
    var linien = [
      { name: "S&P 500", farbe: C.tinte, m: map(cfg.spx), dick: 0.3 },
      { name: k.titel, farbe: C.serie, m: null, dick: 0.5 },
      { name: cfg.zaehlerName, farbe: C.gut, m: map(cfg.zaehler), dick: 0.3 },
      { name: cfg.nennerName, farbe: C.schlecht, m: map(cfg.nenner), dick: 0.3 }
    ];
    var alle = [];
    linien.forEach(function (l) {
      l.v = fenster.map(function (p) {
        var w = l.m ? l.m[p.d] : p.v;
        return (w === undefined || w === null) ? null : w;
      });
      var b0 = null;
      for (var i = 0; i < l.v.length; i++) { if (l.v[i] !== null) { b0 = l.v[i]; break; } }
      l.n = b0 === null ? null : l.v.map(function (w) { return w === null ? null : w / b0 * 100; });
      if (l.n) { l.n.forEach(function (w) { if (w !== null) { alle.push(w); } }); }
    });
    if (!alle.length || fenster.length < 2) { return; }

    var achsenB = 9, datumH = 4.5, plotB = breite - achsenB, plotH = hoehe - datumH;
    var min = Math.min.apply(null, alle), max = Math.max.apply(null, alle);
    var luft = (max - min) * 0.10 || 1;
    var unten = min - luft, oben = max + luft, n = fenster.length;
    function px(i) { return x + (i / (n - 1)) * plotB; }
    function py(v) { return y + plotH - ((v - unten) / (oben - unten)) * plotH; }

    [oben - luft, (min + max) / 2, unten + luft].forEach(function (w) {
      haarlinie(doc, x, py(w), x + plotB, C.raster);
      tinte(doc, C.zart);
      schrift(doc, 5);
      doc.text(zahlDe(w, 0), x + plotB + 1.5, py(w) + 1.2);
    });
    if (unten < 100 && oben > 100) {
      stift(doc, C.bandNull);
      doc.setLineWidth(0.2);
      if (doc.setLineDashPattern) { doc.setLineDashPattern([1, 1], 0); }
      doc.line(x, py(100), x + plotB, py(100));
      if (doc.setLineDashPattern) { doc.setLineDashPattern([], 0); }
    }
    linien.forEach(function (l) {
      if (!l.n) { return; }
      stift(doc, l.farbe);
      doc.setLineWidth(l.dick);
      doc.setLineJoin("round");
      doc.setLineCap("round");
      var offen = false, letzt = null;
      for (var i = 0; i < n; i++) {
        if (l.n[i] === null) { offen = false; continue; }
        if (offen && letzt !== null) { doc.line(px(letzt), py(l.n[letzt]), px(i), py(l.n[i])); }
        offen = true; letzt = i;
      }
    });
    var yD = y + plotH + 3.4;
    tinte(doc, C.zart);
    schrift(doc, 5);
    doc.text(isoKurz(fenster[0].d), x, yD);
    doc.text(isoKurz(fenster[Math.floor((n - 1) / 2)].d), x + plotB / 2, yD, { align: "center" });
    doc.text(isoKurz(fenster[n - 1].d), x + plotB, yD, { align: "right" });
  }

  /* Legende (farbige Striche) rechtsbuendig auf Hoehe yy */
  function zeichneRotationsLegende(doc, xRechts, yy, k) {
    var namen = [["S&P 500", C.tinte], [k.titel, C.serie], [k.rotation.zaehlerName, C.gut], [k.rotation.nennerName, C.schlecht]];
    schrift(doc, 5.8);
    var gesamt = 0;
    namen.forEach(function (e) { gesamt += 5.5 + doc.getTextWidth(e[0]) + 3.5; });
    var xx = xRechts - gesamt;
    namen.forEach(function (e) {
      stift(doc, e[1]);
      doc.setLineWidth(0.6);
      doc.line(xx, yy - 1, xx + 4.2, yy - 1);
      tinte(doc, C.matt);
      doc.text(e[0], xx + 5.5, yy);
      xx += 5.5 + doc.getTextWidth(e[0]) + 3.5;
    });
  }

  function zeichneKapitalrotation(doc, y, liste) {
    var M = window.MOTOR;
    y = platzPruefen(doc, y, 130);
    zustand.bereich = "Kapitalrotation";
    y = abschnitt(doc, y, "Kapitalrotation · Konjunkturzyklus-Frühindikatoren");
    var luecke = 4;
    var b = (INHALT - luecke) / 2;
    var h = 60;
    liste.forEach(function (k, i) {
      var x = RAND + (i % 2) * (b + luecke);
      var yy = y + Math.floor(i / 2) * (h + luecke);
      karte(doc, x, yy, b, h);
      var punkte = M.punkteVon(k);
      var z = zeileBerechnen(k);
      tinte(doc, C.tinte);
      schrift(doc, 8.5, "bold");
      doc.text(k.titel, x + 3, yy + 5.5);
      var tb = doc.getTextWidth(k.titel);
      tinte(doc, C.matt);
      schrift(doc, 6);
      doc.text(doc.splitTextToSize("· " + (k.untertitel || ""), b - tb - 8)[0], x + 4.5 + tb, yy + 5.5);
      if (z.leer) { return; }
      tinte(doc, C.tinte);
      schrift(doc, 14, "bold");
      doc.text(z.aktuell, x + 3, yy + 13.5);
      var w = doc.getTextWidth(z.aktuell);
      tinte(doc, C.zart);
      schrift(doc, 6);
      if (!k.rotation) { doc.text("Stand " + z.stand, x + 5 + w, yy + 13.5); }
      if (k.rotation) {
        zeichneRotationsLegende(doc, x + b - 3, yy + 13.5, k);
        zeichneRotationsChart(doc, x + 3, yy + 16.5, b - 6, 33, k, punkte);
      } else {
        zeichneVerlauf(doc, x + 3, yy + 16.5, b - 6, 33, punkte, {
          achsen: true, flaeche: true, format: k.format, art: "tag", monate: 3, maxPunkte: 160
        });
      }
      /* Trendzeile */
      var tx = x + 3;
      ["1M", "3M", "6M"].forEach(function (n, j) {
        var e = z.d[j];
        tinte(doc, C.zart);
        schrift(doc, 6);
        doc.text(n, tx, yy + 55.2);
        if (e) { zahlKasten(doc, tx + 4.8, yy + 52, 15, 4.6, e); }
        tx += 27;
      });
    });
    return y + 2 * h + luecke + 6;
  }

  /* =========================================================================
     12. Regime
     ========================================================================= */

  function regimeAnordnung() {
    var L = window.REGIME_LOGIK;
    var d1 = L && L.daten && L.daten.D1 ? L.daten.D1 : [];
    if (window.STICHTAG) { d1 = d1.filter(function (p) { return p.d <= window.STICHTAG; }); }
    return d1;
  }

  function zahl2(v) { return v.toFixed(2).replace(".", ","); }
  function delta2(v) {
    var g = Number(v.toFixed(2));
    var t = Math.abs(g).toFixed(2).replace(".", ",");
    return g > 0 ? "+" + t : g < 0 ? "-" + t : "±0,00";
  }

  function seitWann(reihe, feld) {
    var i = reihe.length - 1, reg = reihe[i][feld];
    while (i > 0 && reihe[i - 1][feld] === reg) { i--; }
    return { d: reihe[i].d, n: reihe.length - i };
  }

  function boxKopf(doc, x, y, b, h, titel, unter) {
    karte(doc, x, y, b, h);
    tinte(doc, C.tinte);
    schrift(doc, 6.4, "bold");
    doc.text(titel.toUpperCase(), x + 3, y + 5);
    if (unter) {
      tinte(doc, C.zart);
      schrift(doc, 5.6);
      doc.text(unter, x + 3, y + 8.6);
    }
  }

  function regimeKasten(doc, x, y, b, titel, regime, zeile1, zeile2, abweichung) {
    var L = window.REGIME_LOGIK;
    var akzent = REGIME_AKZENT[regime] || C.zart;
    var flaeche = REGIME_FARBE[regime] || C.karte;
    fuell(doc, flaeche);
    doc.roundedRect(x, y, b, 19, 1.8, 1.8, "F");
    fuell(doc, akzent);
    doc.rect(x, y + 1, 1.1, 17, "F");
    tinte(doc, C.matt);
    schrift(doc, 5.6, "bold");
    doc.text(titel.toUpperCase(), x + 4, y + 4.6);
    tinte(doc, C.tinte);
    schrift(doc, 11, "bold");
    doc.text(regime || "–", x + 4, y + 10.6);
    tinte(doc, C.matt);
    schrift(doc, 5.8);
    doc.text(zeile1, x + 4, y + 14.4);
    if (zeile2) {
      tinte(doc, abweichung ? C.schlecht : C.matt);
      doc.text(zeile2, x + 4, y + 17.4);
    }
  }

  function zeichneRegime(doc, y) {
    var M = window.MOTOR;
    var L = window.REGIME_LOGIK;
    var D1 = regimeAnordnung();
    zustand.bereich = "Regime";
    if (!D1.length) { return y; }
    var letzt = D1[D1.length - 1];

    y = abschnitt(doc, y - 1, "Regime");

    /* ZSK-Chart mit Baendern */
    var hChart = 64;
    boxKopf(doc, RAND, y, INHALT, hChart, "ZSK · 10Y – 2Y Spread · Tageschart D1, letzte 3 Monate",
      zahl2(letzt.sp) + " % · Stand " + isoKurz(letzt.d) + " · Hintergrund = 3-Handelstage-Regime");
    var punkteSp = D1.map(function (p) { return { d: p.d, v: p.sp, band: p.tag }; });
    zeichneVerlauf(doc, RAND + 3, y + 11, INHALT - 6, 41, punkteSp, {
      achsen: true, format: "faktor", art: "tag", monate: 3, maxPunkte: 200,
      bandKey: function (p) { return p.band; }, farbe: C.tinte, dick: 0.4, punktRadius: 0.8
    });
    /* Legende */
    var labels = ["Bull Steepener", "Bear Steepener", "Bull Flattener", "Bear Flattener", "Steepenertwist", "Neutral"];
    var spalte = (INHALT - 6) / 3;
    labels.forEach(function (label, i) {
      var lx = RAND + 3 + (i % 3) * spalte;
      var ly = y + 55.8 + Math.floor(i / 3) * 4.2;
      fuell(doc, REGIME_FARBE[label]);
      stift(doc, C.linieDunkel);
      doc.setLineWidth(0.1);
      doc.rect(lx, ly - 2.3, 2.8, 2.8, "FD");
      tinte(doc, C.matt);
      schrift(doc, 5.6);
      var q = L.stammdaten[label] && L.stammdaten[label].quadrant !== "–" ? " · " + L.stammdaten[label].quadrant.split(":")[0] : "";
      doc.text(label + q, lx + 4, ly);
    });
    y += hChart + 3;

    /* US02Y und US10Y */
    var halbB = (INHALT - 3) / 2;
    [["US02Y · 2-jährige Rendite", "y2"], ["US10Y · 10-jährige Rendite", "y10"]].forEach(function (cfg, i) {
      var x = RAND + i * (halbB + 3);
      boxKopf(doc, x, y, halbB, 38, cfg[0], zahl2(letzt[cfg[1]]) + " % · Stand " + isoKurz(letzt.d));
      var pts = D1.map(function (p) { return { d: p.d, v: p[cfg[1]] }; });
      zeichneVerlauf(doc, x + 3, y + 11, halbB - 6, 24, pts, {
        achsen: true, format: "faktor", art: "tag", monate: 3, maxPunkte: 160, farbe: C.tinte, dick: 0.35
      });
    });
    y += 41;

    /* Renditen-Tabelle */
    var zeilen = D1.slice(-11).reverse();
    var zh = 5;
    var hTab = 15 + zeilen.length * zh + 2;
    y = platzPruefen(doc, y, hTab);
    boxKopf(doc, RAND, y, INHALT, hTab, "Renditen, Veränderung und Regime",
      "Veränderung jeweils gegenüber 20 Handelstage davor (IPDA-Zyklus). Punkt rechts: stimmt das IPDA-Regime mit dem 3-Handelstage-Regime überein?");
    var sx = { dat: RAND + 3, y2: RAND + 48, y10: RAND + 64, sp: RAND + 82, dsp: RAND + 102, d10: RAND + 120, d2: RAND + 138, reg: RAND + 144, dot: RAND + INHALT - 4 };
    var ty = y + 13.5;
    tinte(doc, C.tinte);
    schrift(doc, 5.8, "bold");
    doc.text("Datum", sx.dat, ty);
    doc.text("2Y", sx.y2, ty, { align: "right" });
    doc.text("10Y", sx.y10, ty, { align: "right" });
    doc.text("10Y–2Y", sx.sp, ty, { align: "right" });
    doc.text("Änd. Spread", sx.dsp, ty, { align: "right" });
    doc.text("Änd. 10Y", sx.d10, ty, { align: "right" });
    doc.text("Änd. 2Y", sx.d2, ty, { align: "right" });
    doc.text("IPDA-Regime", sx.reg, ty);
    haarlinie(doc, RAND + 2, ty + 1.6, RAND + INHALT - 2, C.linieDunkel, 0.25);
    var ry = ty + 1.6;
    zeilen.forEach(function (r) {
      var m = ry + zh / 2 + 0.9;
      tinte(doc, C.tinte);
      schrift(doc, 6.2);
      doc.text(isoKurz(r.d), sx.dat, m);
      doc.text(zahl2(r.y2), sx.y2, m, { align: "right" });
      doc.text(zahl2(r.y10), sx.y10, m, { align: "right" });
      doc.text(zahl2(r.sp), sx.sp, m, { align: "right" });
      if (r.di) {
        [[sx.dsp, r.di.sp], [sx.d10, r.di.y10], [sx.d2, r.di.y2]].forEach(function (e) {
          tinte(doc, farbeFuerDiff(Number(e[1].toFixed(2))));
          doc.text(delta2(e[1]), e[0], m, { align: "right" });
        });
        var f = REGIME_FARBE[r.ipda] || C.karte;
        fuell(doc, f);
        doc.roundedRect(sx.reg, ry + 0.8, 24, zh - 1.6, 0.8, 0.8, "F");
        tinte(doc, C.tinte);
        schrift(doc, 5.6, "bold");
        doc.text(r.ipda || "–", sx.reg + 1.5, m - 0.2);
        fuell(doc, r.ipda === r.tag ? C.gut : C.schlecht);
        doc.circle(sx.dot, ry + zh / 2, 0.9, "F");
      }
      haarlinie(doc, RAND + 2, ry + zh, RAND + INHALT - 2, C.linie, 0.12);
      ry += zh;
    });
    y += hTab + 3;

    /* IPDA- und 3-Tage-Regime */
    y = platzPruefen(doc, y, 22);
    var sI = seitWann(D1, "ipda"), sT = seitWann(D1, "tag");
    var qI = L.stammdaten[letzt.ipda] ? L.stammdaten[letzt.ipda].quadrant : "";
    var qT = L.stammdaten[letzt.tag] ? L.stammdaten[letzt.tag].quadrant : "";
    var gleich = letzt.ipda === letzt.tag;
    regimeKasten(doc, RAND, y, halbB, "IPDA-Regime · " + L.fensterIpda + " Handelstage", letzt.ipda,
      qI + " · seit " + isoKurz(sI.d) + " (" + sI.n + " Handelstage)",
      gleich ? "stimmt mit dem " + L.fensterTag + "-Handelstage-Regime überein"
             : "weicht ab: " + L.fensterTag + "-Handelstage-Regime ist " + letzt.tag, !gleich);
    regimeKasten(doc, RAND + halbB + 3, y, halbB, "Regime · " + L.fensterTag + " Handelstage", letzt.tag,
      (qT && qT !== "–" ? qT + " · " : "– · ") + "seit " + isoKurz(sT.d) + " (" + sT.n + " Handelstage)", "", false);
    y += 22;

    /* Core Setups des aktuellen IPDA-Regimes */
    var qi = REGIME_INDEX[letzt.ipda];
    var core = L.core;
    if (qi === undefined || !core) {
      y = platzPruefen(doc, y, 14);
      karte(doc, RAND, y, INHALT, 12);
      tinte(doc, C.matt);
      schrift(doc, 6.4, "bold");
      doc.text("CORE SETUPS", RAND + 3, y + 5);
      schrift(doc, 6);
      doc.text("Für das aktuelle IPDA-Regime (" + (letzt.ipda || "–") + ") gibt es keine Core-Setups-Spalte.", RAND + 3, y + 9);
      return y + 14;
    }
    var lang = core.long[qi] || [], kurz = core.short[qi] || [];
    var zeilenN = Math.max(lang.length, kurz.length);
    var ch = 4.4;
    var hCore = 17 + zeilenN * ch + 2;
    y = platzPruefen(doc, y, hCore);
    boxKopf(doc, RAND, y, INHALT, hCore, "Core Setups · " + L.stammdaten[letzt.ipda].quadrant + " (" + letzt.ipda + ")",
      "Sharp Ratio je Paar aus der Core-Setups-Tabelle der Regime-Seite. Nachschlage-Daten, keine Empfehlung. Fett = im Original hervorgehoben.");
    [["LONG", lang], ["SHORT", kurz]].forEach(function (blk, i) {
      var bx = RAND + 3 + i * (halbB + 3 - 0.0);
      var bb = halbB - 6;
      tinte(doc, C.akzent);
      schrift(doc, 6, "bold");
      doc.text(blk[0], bx, y + 14.2);
      var cy = y + 15.4;
      blk[1].forEach(function (e) {
        if (e[2]) {
          fuell(doc, C.akzentFlaeche);
          doc.rect(bx - 0.5, cy, bb + 1, ch, "F");
        }
        tinte(doc, C.tinte);
        schrift(doc, 6.6, e[2] ? "bold" : "normal");
        doc.text(e[0], bx + 1, cy + 3.1);
        doc.text(e[1].toFixed(1).replace(".", ","), bx + bb - 1, cy + 3.1, { align: "right" });
        haarlinie(doc, bx - 0.5, cy + ch, bx + bb + 0.5, C.linie, 0.12);
        cy += ch;
      });
    });
    return y + hCore + 4;
  }

  /* =========================================================================
     13. Ablauf
     ========================================================================= */

  async function ladeAlleBereiche(knopf, handler) {
    var bereichBerechnen = handler || bereichBerechnenStandard;
    function schritt(name) { knopf.textContent = "Lade " + name + " …"; }

    var ahe = { schluessel: "CES0500000003", quelle: "fred", titel: "Average Hourly Earnings", format: "prozent", einheitFest: "% MoM" };

    await ladeDateien(["daten/score.js"]);
    /* Termine sind Zusatz: fehlt eine Datei, laeuft der Report trotzdem */
    for (var zusatz of ["daten/termine.js", "daten/kalender.js"]) {
      try { await ladeDateien([zusatz]); } catch (e) { /* ohne Termine weiter */ }
    }

    schritt("Arbeitsmarkt");
    await ladeDateien(["daten/arbeitsmarkt.js", "daten/webquellen.js", "bereiche/arbeitsmarkt-kacheln.js"]);
    bereichBerechnen("arbeit", "Arbeitsmarkt", kacheln(["PAYEMS", "UNRATE", ahe, "JTSJOR", "JTSHIR", "JTSTSR", "JTSQUR",
      "ISM_MFG_EMP", "ISM_SVC_EMP", "ECIALLCIV", "CHALLENGER", "ICSA"]));

    schritt("Inflation");
    await ladeDateien(["daten/inflation.js", "daten/webquellen.js", "daten/arbeitsmarkt.js",
      "daten/cpi-kategorien.js", "bereiche/inflation-kacheln.js"]);
    bereichBerechnen("infl", "Inflation", kacheln(["CPIAUCSL", "CPILFESL", "PPIFIS", "PPIFES", "ISM_MFG_PRICE",
      "ISM_SVC_PRICE", "GSCPI", "DCOILBRENTEU", "M2SL", "T5YIE", "T5YIFR", "MICH", "ECIALLCIV"]));

    schritt("Wachstum");
    await ladeDateien(["daten/wachstum.js", "daten/webquellen.js", "bereiche/wachstum-kacheln.js"]);
    bereichBerechnen("wachs", "Wachstum", kacheln(["A191RL1Q225SBEA", "GDPNOW", "ISM_MFG_NO", "ISM_MFG_BACKLOG",
      "ISM_SVC_BUSACT", "DGORDER", "DG_ORDER_SHIP", "CB_CCI", "MICH_ICE", "NFIB", "PERMIT", "MORTGAGE30US", "OECD_CLI"]));

    schritt("Zinsen");
    await ladeDateien(["daten/zinsen.js", "daten/regime.js", "bereiche/zinsen-kacheln.js"]);
    bereichBerechnen("zins", "Zinsen", kacheln(["FED_LEITZINS", "DGS2", "DGS2_ABSTAND", "DFII10", "T10YIE", "THREEFYTP10", "ZB_FUTURE"]));

    schritt("Plumbing");
    await ladeDateien(["daten/plumbing.js", "daten/zinsen.js", "stress-score.js", "bereiche/plumbing-kacheln.js"]);
    bereichBerechnen("plumb", "Plumbing", kacheln(["VIXCLS", "BAMLH0A0HYM2", "SOFR_RATE", "SOFR_VOLUME",
      "RPONTSYD", "RRPONTSYD", "STLFSI4"]));

    schritt("Regime");
    await ladeDateien(["daten/regime.js", "regime-ansicht.js", "bereiche/regime-kacheln.js"]);
    return kacheln(["XLY_XLP", "IYT_XLU", "HYG_TLT", "VUG_VTV"]);
  }

  async function erzeugeReport(knopf, optionen) {
    optionen = optionen || {};
    var textVorher = knopf.textContent;
    knopf.disabled = true;
    try {
      var jsPDF = window.jspdf && window.jspdf.jsPDF;
      if (!jsPDF) { throw new Error("PDF-Bibliothek (jsPDF) konnte nicht geladen werden – Internetverbindung prüfen."); }
      laufStempel = String(Date.now());
      BEREICHE = {};
      /* Stichtag aus dem Datumsfeld (leer = heute, wie bisher) */
      var feld = document.getElementById("pdfStichtag");
      var stichtag = optionen.stichtag || (feld && feld.value) || "";
      var heuteIso = new Date().toISOString().slice(0, 10);
      window.STICHTAG = (stichtag && stichtag < heuteIso) ? stichtag : null;

      var rotation = await ladeAlleBereiche(knopf, bereichBerechnenStandard);

      knopf.textContent = "Baue PDF …";
      var doc = new jsPDF({ unit: "mm", format: "a4" });
      doc.setFont("helvetica", "normal");
      schriftSicherMachen(doc);
      setzeThema(optionen.thema || "dunkel", optionen.hintergrund || await ladeHintergrund());
      seitenGrund(doc);

      var y = zeichneTitelkopf(doc);
      zustand.bereich = "";
      y = zeichneScore(doc, y);
      y = zeichneFist(doc, y);

      y = zeichneScoreTabelle(doc, y, "arbeit");
      y = zeichneScoreTabelle(doc, y, "infl");
      y = zeichneScoreTabelle(doc, y, "wachs");
      y = zeichneScoreTabelle(doc, y, "zins");
      y = scoreLesart(doc, y - 2);
      y = zeichneTermine(doc, y + 2);
      zeichneUsdGraph(doc, y);
      zeichneTrendSeite(doc);

      /* Plumbing und Kapitalrotation auf eigener Seite */
      zustand.bereich = "Plumbing";
      y = neueSeite(doc);
      y = zeichneBarometer(doc, y);
      y = zeichneTabelle(doc, y, "plumb", false);
      y = zeichneKapitalrotation(doc, y + 2, rotation);

      /* Regime auf eigener Seite */
      zustand.bereich = "Regime";
      y = neueSeite(doc);
      zeichneRegime(doc, y);

      zeichneFuesse(doc);
      if (optionen.alsDokument) { return doc; }
      doc.save("MakroReport-" + (window.STICHTAG || new Date().toISOString().slice(0, 10)) + ".pdf");
    } catch (fehler) {
      if (optionen.alsDokument) { throw fehler; }
      window.alert("PDF konnte nicht erzeugt werden.\n\n" + fehler.message);
    } finally {
      window.STICHTAG = null;
      aufraeumen();
      knopf.disabled = false;
      knopf.textContent = textVorher;
    }
  }


  /* =========================================================================
     14. Vergleichs-Report (Muster A mit Pfeilen, Entscheidung Felix 2026-11-09)
     Gleiche Kennzahlen wie der Report, 2 bis 4 Stichtage nebeneinander.
     Pfeil/Farbe je Wert = Veraenderung gegenueber der Spalte davor (gruen
     gestiegen, rot gefallen, Strich = unveraendert), rechts Heatmap mit der
     Gesamtveraenderung erster bis letzter Tag. Keine Bewertung, nur Richtung.
     ========================================================================= */

  var VERGLEICH = {};
  var VG_NAME = 50, VG_HEAT = 28;

  function vgFmt(f) { return f || "faktor"; }

  function vgZelle(z) {
    return (!z || z.leer) ? null : { v: z.v, text: z.aktuell };
  }

  /* Bereich fuer alle Stichtage berechnen (Daten sind gerade geladen) */
  function vergleichBereich(tage) {
    return function (id, name, kachelListe) {
      var rows = kachelListe.map(function (k) {
        var werte = tage.map(function (t) {
          window.STICHTAG = t;
          return vgZelle(zeileBerechnen(k));
        });
        var einheit = window.MOTOR.einheitVon(k) || "";
        return { titel: k.titel, einheit: einheit, format: k.format, werte: werte };
      });
      if (id === "plumb" && window.STRESS) {
        var S = window.STRESS;
        var baro = tage.map(function (t) {
          window.STICHTAG = t;
          var e = S.berechne(S.stand() || t);
          return e ? { v: e.barometer, text: zahlDe(e.barometer, 0), zusatz: e.zone.name } : null;
        });
        rows.unshift({ titel: "Stress-Barometer (0–100)", einheit: "Punkte", format: "ganz", werte: baro });
      }
      VERGLEICH[id] = { name: name, rows: rows };
    };
  }

  function vergleichRegime(tage) {
    var rows = [], L = window.REGIME_LOGIK;
    var tageRegime = tage.map(function (t) {
      window.STICHTAG = t;
      var d1 = regimeAnordnung();
      return d1.length ? d1[d1.length - 1] : null;
    });
    function zahlRow(titel, feld) {
      rows.push({ titel: titel, einheit: "%", format: "faktor", werte: tageRegime.map(function (r) {
        return r ? { v: r[feld], text: zahl2(r[feld]) } : null;
      }) });
    }
    zahlRow("US02Y · 2-jährige Rendite", "y2");
    zahlRow("US10Y · 10-jährige Rendite", "y10");
    zahlRow("ZSK · 10Y – 2Y Spread", "sp");
    rows.push({ titel: "IPDA-Regime (" + L.fensterIpda + " Handelstage)", textRegime: true,
      werte: tageRegime.map(function (r) { return r && r.ipda ? { text: r.ipda } : null; }) });
    rows.push({ titel: "Regime (" + L.fensterTag + " Handelstage)", textRegime: true,
      werte: tageRegime.map(function (r) { return r && r.tag ? { text: r.tag } : null; }) });
    VERGLEICH.regime = { name: "Regime", rows: rows };
  }

  function vgKopf(doc, y, tage, name, fortsetzung) {
    var n = tage.length, cw = (INHALT - VG_NAME - VG_HEAT) / n;
    tinte(doc, C.akzent);
    schrift(doc, 8, "bold");
    doc.text(name.toUpperCase() + (fortsetzung ? " (FORTSETZUNG)" : ""), RAND, y);
    stift(doc, C.akzent);
    doc.setLineWidth(0.4);
    doc.line(RAND, y + 1.8, RAND + INHALT, y + 1.8);
    y += 6.2;
    tinte(doc, C.matt);
    schrift(doc, 5.8, "bold");
    doc.text("KENNZAHL", RAND + 1.5, y);
    tage.forEach(function (t, i) {
      doc.text(isoKurz(t), RAND + VG_NAME + cw * (i + 1) - 3, y, { align: "right" });
    });
    doc.text("VERÄND. " + isoKurz(tage[0]).slice(0, 5) + " – " + isoKurz(tage[n - 1]).slice(0, 5),
      RAND + INHALT - 2, y, { align: "right" });
    haarlinie(doc, RAND, y + 1.8, RAND + INHALT, C.linieDunkel, 0.25);
    return y + 2.6;
  }

  function vgZeile(doc, y, row, tage, maxRel) {
    var M = window.MOTOR, n = tage.length, cw = (INHALT - VG_NAME - VG_HEAT) / n;
    var mitte = y + ZEILE_H / 2;
    tinte(doc, C.tinte);
    schrift(doc, 6.9);
    doc.text(doc.splitTextToSize(row.titel, VG_NAME - 2)[0], RAND + 1.5, mitte + 0.8);
    row.werte.forEach(function (w, i) {
      var xr = RAND + VG_NAME + cw * (i + 1) - 3;
      if (!w) {
        tinte(doc, C.zart);
        schrift(doc, 6.5);
        doc.text("–", xr, mitte + 0.8, { align: "right" });
        return;
      }
      if (row.textRegime) {
        var f = REGIME_FARBE[w.text] || C.karte;
        var br = Math.min(cw - 3, 24);
        fuell(doc, f);
        doc.roundedRect(xr - br, y + 0.8, br, ZEILE_H - 1.6, 0.8, 0.8, "F");
        tinte(doc, C.tinte);
        schrift(doc, 5.4, "bold");
        doc.text(w.text, xr - br / 2, mitte + 0.8, { align: "center" });
        return;
      }
      var vor = i > 0 ? row.werte[i - 1] : null;
      var g = (vor && w.v !== undefined && vor.v !== undefined) ? M.gerundet(w.v - vor.v, vgFmt(row.format)) : null;
      var farbe = (i === 0 || g === null) ? C.tinte : farbeFuerDiff(g);
      tinte(doc, farbe);
      schrift(doc, 7, i === 0 ? "normal" : "bold");
      doc.text(w.text, xr, mitte + 0.8, { align: "right" });
      if (i > 0 && g !== null) {
        var tb = doc.getTextWidth(w.text);
        if (g) {
          dreieck(doc, xr - tb - 2.2, mitte - 0.1, g, 1.9);
        } else {
          stift(doc, C.zart);
          doc.setLineWidth(0.3);
          doc.line(xr - tb - 3.2, mitte - 0.1, xr - tb - 1.2, mitte - 0.1);
        }
      }
    });

    /* Heatmap: Gesamtveraenderung erster bis letzter Tag */
    var a = row.werte[0], b = row.werte[n - 1];
    var hx = RAND + INHALT - VG_HEAT;
    if (row.textRegime) {
      var gleich = a && b && a.text === b.text;
      tinte(doc, gleich ? C.zart : C.schlecht);
      schrift(doc, 6, "bold");
      doc.text(a && b ? (gleich ? "unverändert" : "Wechsel") : "–", hx + VG_HEAT / 2, mitte + 0.8, { align: "center" });
    } else if (a && b && a.v !== undefined && b.v !== undefined) {
      var diff = b.v - a.v, gg = M.gerundet(diff, vgFmt(row.format));
      var flaeche, text;
      if (gg === 0) {
        flaeche = C.neutralZelle; text = C.matt;
      } else {
        var rel = Math.abs(diff) / (Math.abs(a.v) > 1e-9 ? Math.abs(a.v) : 1);
        var r = maxRel ? rel / maxRel : 0;
        var stufe = r > 0.66 ? 2 : r > 0.25 ? 1 : 0;
        var paar = (gg > 0 ? HEAT_GRUEN : HEAT_ROT)[stufe];
        flaeche = paar[0]; text = paar[1];
      }
      fuell(doc, flaeche);
      doc.roundedRect(hx + 0.7, y + 0.8, VG_HEAT - 1.4, ZEILE_H - 1.6, 0.8, 0.8, "F");
      tinte(doc, text);
      schrift(doc, 6.4, "bold");
      doc.text(M.veraenderungText(diff, vgFmt(row.format)), hx + VG_HEAT / 2, mitte + 0.8, { align: "center" });
    }
    [RAND + VG_NAME].concat(tage.map(function (_, i) { return RAND + VG_NAME + cw * (i + 1); })).forEach(function (x) {
      senkrechte(doc, x, y, y + ZEILE_H);
    });
    haarlinie(doc, RAND, y + ZEILE_H, RAND + INHALT, C.linie, 0.12);
    return y + ZEILE_H;
  }

  function vgTabelle(doc, y, id, tage) {
    var bereich = VERGLEICH[id];
    if (!bereich) { return y; }
    zustand.bereich = bereich.name;
    var maxRel = 0;
    bereich.rows.forEach(function (row) {
      var a = row.werte[0], b = row.werte[row.werte.length - 1];
      if (row.textRegime || !a || !b || a.v === undefined || b.v === undefined) { return; }
      var rel = Math.abs(b.v - a.v) / (Math.abs(a.v) > 1e-9 ? Math.abs(a.v) : 1);
      if (rel > maxRel) { maxRel = rel; }
    });
    y = platzPruefen(doc, y, 6.2 + 4.4 + ZEILE_H * 2);
    y = vgKopf(doc, y, tage, bereich.name, false) + 0.4;
    bereich.rows.forEach(function (row) {
      var vorher = y;
      y = platzPruefen(doc, y, ZEILE_H);
      if (y < vorher) { y = vgKopf(doc, y + 2, tage, bereich.name, true) + 0.4; }
      y = vgZeile(doc, y, row, tage, maxRel);
    });
    return y + 4;
  }

  function vgLegende(doc, y) {
    y = platzPruefen(doc, y, 14);
    var x = RAND;
    var t1 = "gestiegen gegenüber der Spalte davor";
    schrift(doc, 5.8);
    tinte(doc, C.matt);
    dreieck(doc, x + 1.2, y - 0.9, 1, 1.9);
    doc.text(t1, x + 3.6, y);
    x += 3.6 + doc.getTextWidth(t1) + 5;
    dreieck(doc, x + 1.2, y - 0.9, -1, 1.9);
    doc.text("gefallen", x + 3.6, y);
    x += 3.6 + doc.getTextWidth("gefallen") + 5;
    stift(doc, C.zart);
    doc.setLineWidth(0.3);
    doc.line(x, y - 0.9, x + 2, y - 0.9);
    tinte(doc, C.matt);
    doc.text("unverändert", x + 3.6, y);
    tinte(doc, C.zart);
    doc.text("Farbe und Pfeil zeigen nur die Richtung, keine Bewertung. Rechts: Veränderung erster bis letzter Tag, Sättigung = Stärke relativ zur größten Veränderung im Bereich.",
      RAND, y + 4.5);
    doc.text("Monats- und Quartalswerte stehen mit ihrem Berichtsdatum (letzter Wert bis zum Stichtag), nicht mit dem Veröffentlichungstag.", RAND, y + 8);
    return y + 12;
  }

  function vgTitelkopf(doc, tage) {
    var heute = new Date();
    zustand.kw = "Vergleich";
    zustand.erzeugt = "erzeugt " + datumKurz(heute) + ", " +
      heute.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) + " Uhr";
    tinte(doc, C.tinte);
    schrift(doc, 25, "bold");
    doc.text("MakroReport", RAND, 26);
    schrift(doc, 10, "bold");
    doc.text("Vergleich", SEITE_B - RAND, 20.5, { align: "right" });
    tinte(doc, C.matt);
    schrift(doc, 7.5);
    doc.text(tage.map(isoKurz).join("  ·  "), SEITE_B - RAND, 25.5, { align: "right" });
    stift(doc, C.akzent);
    doc.setLineWidth(0.6);
    doc.line(RAND, 30, RAND + INHALT, 30);
    tinte(doc, C.matt);
    schrift(doc, 7.5);
    doc.text("Makro-Vergleichsreport · " + tage.length + " Stichtage nebeneinander · FIST-Analyseprozess", RAND, 35);
    return 41;
  }

  async function erzeugeVergleich(knopf, tageRoh, optionen) {
    optionen = optionen || {};
    var textVorher = knopf.textContent;
    knopf.disabled = true;
    try {
      var jsPDF = window.jspdf && window.jspdf.jsPDF;
      if (!jsPDF) { throw new Error("PDF-Bibliothek (jsPDF) konnte nicht geladen werden – Internetverbindung prüfen."); }
      var heuteIso = new Date().toISOString().slice(0, 10);
      var tage = [];
      (tageRoh || []).forEach(function (t) {
        if (t && t <= heuteIso && tage.indexOf(t) < 0) { tage.push(t); }
      });
      tage.sort();
      tage = tage.slice(0, 4);
      if (tage.length < 2) { throw new Error("Bitte mindestens zwei verschiedene Tage (nicht in der Zukunft) wählen."); }

      laufStempel = String(Date.now());
      VERGLEICH = {};
      await ladeAlleBereiche(knopf, vergleichBereich(tage));
      vergleichRegime(tage);
      window.STICHTAG = null;

      knopf.textContent = "Baue PDF …";
      var doc = new jsPDF({ unit: "mm", format: "a4" });
      doc.setFont("helvetica", "normal");
      schriftSicherMachen(doc);
      setzeThema(optionen.thema || "dunkel", optionen.hintergrund || await ladeHintergrund());
      seitenGrund(doc);
      var y = vgTitelkopf(doc, tage);
      zustand.bereich = "";
      ["arbeit", "infl", "wachs", "zins"].forEach(function (id) { y = vgTabelle(doc, y, id, tage); });
      y = neueSeite(doc);
      y = vgTabelle(doc, y, "plumb", tage);
      y = vgTabelle(doc, y, "regime", tage);
      vgLegende(doc, y);
      zeichneFuesse(doc);
      if (optionen.alsDokument) { return doc; }
      doc.save("MakroReport-Vergleich-" + tage[0] + "_bis_" + tage[tage.length - 1] + ".pdf");
    } catch (fehler) {
      if (optionen.alsDokument) { throw fehler; }
      window.alert("Vergleichs-Report konnte nicht erzeugt werden.\n\n" + fehler.message);
    } finally {
      window.STICHTAG = null;
      aufraeumen();
      knopf.disabled = false;
      knopf.textContent = textVorher;
    }
  }

  /* Direkt aufrufbar (Testlauf ohne Klick): erzeuge(knopf, {alsDokument:true})
     liefert das jsPDF-Objekt statt zu speichern. */
  window.MAKRO_REPORT = {
    erzeuge: function (knopf, optionen) {
      return erzeugeReport(knopf || { textContent: "", disabled: false }, optionen);
    },
    vergleiche: function (tage, knopf, optionen) {
      return erzeugeVergleich(knopf || { textContent: "", disabled: false }, tage, optionen);
    }
  };

  document.addEventListener("DOMContentLoaded", function () {
    var knopf = document.getElementById("pdfKnopf");
    if (!knopf) { return; }
    knopf.addEventListener("click", function () { erzeugeReport(knopf); });

    var vk = document.getElementById("vergleichKnopf");
    if (vk) {
      vk.addEventListener("click", function () {
        var tage = [].slice.call(document.querySelectorAll(".vergleich-tag")).map(function (e) { return e.value; });
        erzeugeVergleich(vk, tage);
      });
    }
  });

})();
