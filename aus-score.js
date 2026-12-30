/* Erzeugt aus usd-score.js (Australien_Dashboard_Seiten.py). */
/* ===========================================================================
   USD-Score-Seite: ein Graph mit sechs schaltbaren Linien und die Regler
   fuer die Saeulen-Gewichtung. Bedienung des Graphen wie in den Detail-Charts
   (motor.js): Mausrad zoomt um die Mausposition, Ziehen verschiebt,
   Doppelklick oder "Zoom zuruecksetzen" zeigt wieder alles.
   =========================================================================== */
(function () {
  "use strict";

  var U = window.USDScore;
  if (!U) {
    document.getElementById("graphBehaelter").textContent = "Keine Score-Daten gefunden (daten/score.js).";
    return;
  }
  var D = U.daten;
  var gew = U.gewichte();

  // Standard: nur US-Dollar-Score und DXY an. Gilt bei jedem Oeffnen der Seite.
  var LINIEN = [
    { id: "usd",      name: "AUD-Score",    an: true,  breite: 2.6 },
    { id: "dxy",      name: "AUDUSD",                an: true,  breite: 2, dxy: true },
    { id: "arbeit",   name: "Arbeitsmarkt-Score", an: false, breite: 1.7 },
    { id: "infl",     name: "Inflations-Score",   an: false, breite: 1.7 },
    { id: "wachstum", name: "Wachstums-Score",    an: false, breite: 1.7 },
    { id: "zins",     name: "Zins-Score",         an: false, breite: 1.7 }
  ];
  var ZEITRAEUME = [["3", "3 Monate"], ["6", "6 Monate"], ["12", "1 Jahr"], ["alle", "Alles"]];
  var zeitraum = "alle";
  var zoomFenster = null;

  function farbe(l) { return "var(--usd-s-" + l.id + ")"; }
  function werte(l) { return l.id === "usd" ? U.reihe(gew) : D.reihen[l.id]; }
  function zahlText(l, v) {
    if (v === null || v === undefined) { return "–"; }
    var st = l.dxy ? 4 : 1;
    return v.toLocaleString("de-DE", { minimumFractionDigits: st, maximumFractionDigits: st });
  }
  function letzter(arr) {
    for (var i = arr.length - 1; i >= 0; i--) { if (arr[i] !== null) { return arr[i]; } }
    return null;
  }
  function el(tag, klasse, text) {
    var e = document.createElement(tag);
    if (klasse) { e.className = klasse; }
    if (text !== undefined && text !== null) { e.textContent = text; }
    return e;
  }

  // Erster Tag des gewaehlten Zeitraums (Index in D.tage)
  function ersterIndex() {
    if (zeitraum === "alle") { return 0; }
    var grenze = new Date(D.tage[D.tage.length - 1]);
    grenze.setMonth(grenze.getMonth() - parseInt(zeitraum, 10));
    for (var i = 0; i < D.tage.length; i++) { if (new Date(D.tage[i]) >= grenze) { return i; } }
    return 0;
  }

  /* --- Schalter fuer die Linien ------------------------------------------- */
  function baueSchalter() {
    var box = document.getElementById("usdSchalter");
    var fokus = document.activeElement && document.activeElement.getAttribute("data-linie");
    box.innerHTML = "";
    LINIEN.forEach(function (l) {
      var b = el("button", "usd-linie");
      b.type = "button";
      b.setAttribute("data-linie", l.id);
      b.setAttribute("aria-pressed", l.an ? "true" : "false");
      b.title = l.an ? "Linie ausblenden" : "Linie einblenden";
      var p = el("span", "usd-linie-farbe");
      p.style.setProperty("--f", farbe(l));
      b.appendChild(p);
      b.appendChild(el("span", null, l.name));
      b.appendChild(el("span", "usd-linie-wert", zahlText(l, letzter(werte(l)))));
      b.addEventListener("click", function () {
        var anzahl = LINIEN.filter(function (x) { return x.an; }).length;
        if (l.an && anzahl <= 1) { return; }   // mindestens eine Linie bleibt sichtbar
        l.an = !l.an;
        baueSchalter();
        zeichne();
      });
      box.appendChild(b);
    });
    if (fokus) { box.querySelector('[data-linie="' + fokus + '"]').focus(); }
  }

  function baueZeitraum() {
    var box = document.getElementById("zeitraum");
    ZEITRAEUME.forEach(function (o) {
      var b = el("button", null, o[1]);
      b.type = "button";
      b.setAttribute("aria-pressed", o[0] === zeitraum ? "true" : "false");
      b.addEventListener("click", function () {
        zeitraum = o[0];
        zoomFenster = null;
        Array.prototype.forEach.call(box.children, function (c) {
          c.setAttribute("aria-pressed", c === b ? "true" : "false");
        });
        zeichne();
      });
      box.appendChild(b);
    });
  }

  /* --- Graph -------------------------------------------------------------- */
  var NS = "http://www.w3.org/2000/svg";
  function svgEl(tag, attr) {
    var e = document.createElementNS(NS, tag);
    for (var a in attr) { e.setAttribute(a, attr[a]); }
    return e;
  }
  function spanne(arrs, unten, oben) {
    var alle = [];
    arrs.forEach(function (a) { a.forEach(function (v) { if (v !== null) { alle.push(v); } }); });
    if (!alle.length) { return { min: 0, max: 100 }; }
    var min = Math.min.apply(null, alle), max = Math.max.apply(null, alle);
    var luft = (max - min) * 0.12 || 1;
    min -= luft; max += luft;
    if (unten !== undefined) { min = Math.max(unten, min); max = Math.min(oben, max); }
    return { min: min, max: max };
  }

  function zeichne() {
    var behaelter = document.getElementById("graphBehaelter");
    var B = Math.max(300, Math.round(behaelter.clientWidth));
    var schmal = B < 620;
    var H = schmal ? 320 : 440;
    behaelter.innerHTML = "";

    var start = ersterIndex();
    var tage = D.tage.slice(start);
    var sichtbar = LINIEN.filter(function (l) { return l.an; }).map(function (l) {
      return { l: l, voll: werte(l).slice(start) };
    });

    var gesamtN = tage.length;
    var minAnz = Math.min(6, gesamtN);
    if (zoomFenster && zoomFenster.n !== gesamtN) { zoomFenster = null; }
    var von = zoomFenster ? zoomFenster.von : 0;
    var bis = zoomFenster ? zoomFenster.bis : gesamtN - 1;
    var gezoomt = von > 0 || bis < gesamtN - 1;
    var t = tage.slice(von, bis + 1);
    var n = t.length;
    sichtbar.forEach(function (s) { s.w = s.voll.slice(von, bis + 1); });

    var scores = sichtbar.filter(function (s) { return !s.l.dxy; });
    var dxy = sichtbar.filter(function (s) { return s.l.dxy; });
    var zwei = scores.length > 0 && dxy.length > 0;
    var sScore = spanne(scores.map(function (s) { return s.w; }), 0, 100);
    var sDxy = spanne(dxy.map(function (s) { return s.w; }));
    var links = scores.length ? sScore : sDxy;

    var randL = schmal ? 38 : 52, randR = zwei ? (schmal ? 42 : 58) : 14, randO = 30, randU = 32;
    var plotB = B - randL - randR, plotH = H - randO - randU;
    function x(i) { return randL + (i / (n - 1)) * plotB; }
    function y(v, s) { return randO + plotH - ((v - s.min) / (s.max - s.min)) * plotH; }
    function skalaVon(s) { return s.l.dxy ? sDxy : sScore; }

    var svg = svgEl("svg", { viewBox: "0 0 " + B + " " + H, role: "img",
      "aria-label": "Verlauf: " + sichtbar.map(function (s) { return s.l.name; }).join(", ") });

    function text(x0, y0, inhalt, anker, ton) {
      var e = svgEl("text", { x: x0, y: y0, "text-anchor": anker, "font-size": 11,
        fill: ton || "var(--text-stumm)", style: "font-variant-numeric: tabular-nums" });
      e.textContent = inhalt;
      svg.appendChild(e);
    }
    function achsZahl(v, s) {
      var st = (s.max - s.min) < 1 ? 3 : (s.max - s.min) < 6 ? 1 : 0;
      return v.toLocaleString("de-DE", { minimumFractionDigits: st, maximumFractionDigits: st });
    }

    var stufen = 5;
    for (var i = 0; i <= stufen; i++) {
      var yy = randO + plotH - (plotH / stufen) * i;
      svg.appendChild(svgEl("line", { x1: randL, x2: B - randR, y1: yy.toFixed(1), y2: yy.toFixed(1),
        stroke: "var(--raster)", "stroke-width": 1 }));
      text(randL - 8, yy + 4, achsZahl(links.min + (links.max - links.min) / stufen * i, links), "end");
      if (zwei) { text(B - randR + 8, yy + 4, achsZahl(sDxy.min + (sDxy.max - sDxy.min) / stufen * i, sDxy), "start"); }
    }
    text(randL - 8, 12, scores.length ? "Score" : "AUDUSD", "end", "var(--text-sekundaer)");
    if (zwei) { text(B - randR + 8, 12, "AUDUSD", "start", "var(--text-sekundaer)"); }

    var schritt = Math.max(1, Math.floor(n / (schmal ? 4 : 7)));
    for (var j = Math.floor(schritt / 2); j < n; j += schritt) {
      var d = t[j];
      text(x(j).toFixed(1), H - 10,
        n <= 90
          ? d.slice(8, 10) + "." + d.slice(5, 7) + "." + d.slice(2, 4)
          : d.slice(5, 7) + "/" + d.slice(0, 4), "middle");
    }

    // US-Dollar-Score zuletzt zeichnen, damit er oben liegt
    sichtbar.slice().reverse().forEach(function (s) {
      var sk = skalaVon(s), pfad = "", offen = false;
      for (var k = 0; k < n; k++) {
        var v = s.w[k];
        if (v === null) { offen = false; continue; }
        pfad += (offen ? "L" : "M") + x(k).toFixed(1) + " " + y(v, sk).toFixed(1);
        offen = true;
      }
      if (pfad) {
        svg.appendChild(svgEl("path", { d: pfad, fill: "none", stroke: farbe(s.l), "stroke-width": s.l.breite,
          "stroke-linejoin": "round", "stroke-linecap": "round" }));
      }
    });

    var kreuz = svgEl("line", { stroke: "var(--achse)", "stroke-width": 1, y1: randO, y2: randO + plotH, opacity: 0 });
    svg.appendChild(kreuz);
    var marken = sichtbar.map(function (s) {
      var c = svgEl("circle", { r: 4, fill: farbe(s.l), stroke: "var(--flaeche)", "stroke-width": 2, opacity: 0 });
      svg.appendChild(c);
      return c;
    });
    behaelter.appendChild(svg);
    var tooltip = el("div", "tooltip");
    tooltip.style.display = "none";
    behaelter.appendChild(tooltip);

    function zeige(klientX) {
      var kasten = svg.getBoundingClientRect();
      var rel = (klientX - kasten.left) / kasten.width * B;
      var idx = Math.max(0, Math.min(n - 1, Math.round((rel - randL) / plotB * (n - 1))));
      var px = x(idx);
      kreuz.setAttribute("x1", px); kreuz.setAttribute("x2", px); kreuz.setAttribute("opacity", 1);
      tooltip.innerHTML = "";
      tooltip.appendChild(el("div", "tooltip-datum", U.datumDe(t[idx])));
      sichtbar.forEach(function (s, m) {
        var v = s.w[idx];
        if (v === null) { marken[m].setAttribute("opacity", 0); return; }
        marken[m].setAttribute("cx", px);
        marken[m].setAttribute("cy", y(v, skalaVon(s)));
        marken[m].setAttribute("opacity", 1);
        var z = el("div", "tooltip-zeile");
        var strich = el("span", "legende-strich");
        strich.style.background = farbe(s.l);
        z.appendChild(strich);
        z.appendChild(el("span", "tooltip-wert", zahlText(s.l, v)));
        z.appendChild(el("span", "tooltip-name", s.l.name));
        tooltip.appendChild(z);
      });
      tooltip.style.display = "block";
      var l = px / B * behaelter.clientWidth + 14;
      if (l + tooltip.offsetWidth > behaelter.clientWidth) { l = px / B * behaelter.clientWidth - tooltip.offsetWidth - 14; }
      tooltip.style.left = Math.max(0, l) + "px";
      tooltip.style.top = (randO + 4) + "px";
    }
    function verstecke() {
      kreuz.setAttribute("opacity", 0);
      marken.forEach(function (m) { m.setAttribute("opacity", 0); });
      tooltip.style.display = "none";
    }
    svg.addEventListener("pointermove", function (e) { zeige(e.clientX); });
    svg.addEventListener("pointerleave", verstecke);
    svg.addEventListener("pointerdown", function (e) {
      zeige(e.clientX);
      if (!gezoomt || e.button > 0) { return; }
      var anfang = { x: e.clientX, von: von, bis: bis };
      var breitePx = svg.getBoundingClientRect().width * (plotB / B);
      function bewege(ev) {
        var anz = anfang.bis - anfang.von;
        var versatz = Math.round(-(ev.clientX - anfang.x) / breitePx * anz);
        var nv = Math.max(0, Math.min(gesamtN - 1 - anz, anfang.von + versatz));
        if (nv === (zoomFenster ? zoomFenster.von : 0)) { return; }
        zoomFenster = { n: gesamtN, von: nv, bis: nv + anz };
        zeichne();
      }
      function ende() {
        window.removeEventListener("pointermove", bewege);
        window.removeEventListener("pointerup", ende);
        window.removeEventListener("pointercancel", ende);
      }
      window.addEventListener("pointermove", bewege);
      window.addEventListener("pointerup", ende);
      window.addEventListener("pointercancel", ende);
    });
    svg.addEventListener("wheel", function (e) {
      if (gesamtN < 2) { return; }
      e.preventDefault();
      var kasten = svg.getBoundingClientRect();
      var rel = (e.clientX - kasten.left) / kasten.width * B;
      var anteil = Math.max(0, Math.min(1, (rel - randL) / plotB));
      var anz = bis - von;
      var mitte = von + anteil * anz;
      var neu = Math.round(anz * (e.deltaY < 0 ? 0.8 : 1.25));
      if (e.deltaY < 0 && neu >= anz) { neu = anz - 1; }
      if (e.deltaY > 0 && neu <= anz) { neu = anz + 1; }
      neu = Math.max(minAnz - 1, neu);
      if (neu >= gesamtN - 1) { zoomFenster = null; }
      else {
        var nv = Math.round(mitte - anteil * neu);
        nv = Math.max(0, Math.min(gesamtN - 1 - neu, nv));
        zoomFenster = { n: gesamtN, von: nv, bis: nv + neu };
      }
      zeichne();
    }, { passive: false });
    svg.addEventListener("dblclick", function () {
      if (!gezoomt) { return; }
      zoomFenster = null;
      zeichne();
    });
    svg.style.touchAction = "pan-y";
    if (gezoomt) {
      svg.style.cursor = "grab";
      var zurueck = el("button", "zoom-zurueck", "Zoom zurücksetzen");
      zurueck.type = "button";
      zurueck.addEventListener("click", function () { zoomFenster = null; zeichne(); });
      behaelter.appendChild(zurueck);
    }

    document.getElementById("graphHinweis").textContent =
      "Mausrad: zoomen · Ziehen: verschieben · Doppelklick: alles zeigen" +
      (zwei ? " · Score links, AUDUSD rechts" : "");
    if (!document.getElementById("tabelleBehaelter").hidden) { baueTabelle(); }
  }

  /* --- Tabelle: dieselben Linien und derselbe Zeitraum -------------------- */
  function baueTabelle() {
    var box = document.getElementById("tabelleBehaelter");
    box.innerHTML = "";
    var start = ersterIndex();
    var spalten = LINIEN.filter(function (l) { return l.an; }).map(function (l) { return { l: l, w: werte(l) }; });
    var tab = el("table"), kopf = el("thead"), kz = el("tr");
    kz.appendChild(el("th", null, "Tag"));
    spalten.forEach(function (s) { var th = el("th", null, s.l.name); th.style.textAlign = "right"; kz.appendChild(th); });
    kopf.appendChild(kz);
    tab.appendChild(kopf);
    var koerper = el("tbody");
    for (var i = D.tage.length - 1; i >= start; i--) {
      var z = el("tr");
      z.appendChild(el("td", null, U.datumDe(D.tage[i])));
      spalten.forEach(function (s) { z.appendChild(el("td", "zahl", zahlText(s.l, s.w[i]))); });
      koerper.appendChild(z);
    }
    tab.appendChild(koerper);
    box.appendChild(tab);
  }
  document.getElementById("ansichtSchalter").addEventListener("click", function () {
    var box = document.getElementById("tabelleBehaelter");
    box.hidden = !box.hidden;
    this.textContent = box.hidden ? "Tabelle anzeigen" : "Tabelle ausblenden";
    if (!box.hidden) { baueTabelle(); }
  });

  /* --- Gewichtungs-Regler ------------------------------------------------- */
  var reglerTeile = {};

  function proz(v) { return v.toLocaleString("de-DE", { maximumFractionDigits: 1 }); }

  function summeVon(g) {
    return Math.round(U.SAEULEN.reduce(function (a, s) { return a + g[s.id]; }, 0) * 10) / 10;
  }

  // Einen Regler setzen; die anderen bleiben stehen. Kurz vor 100 % rastet er genau auf den Rest ein
  // (noetig, weil die Standardwerte Nachkommastellen haben).
  function setze(id, v) {
    var rest = Math.round((100 - (summeVon(gew) - gew[id])) * 10) / 10;
    if (rest >= 0 && rest <= 100 && Math.abs(v - rest) < 0.6) { v = rest; }
    gew[id] = Math.max(0, Math.min(100, v));
    U.speichern(U.istStandard(gew) || summeVon(gew) === 0 ? null : gew);
    zeigeGewichte();
    baueSchalter();
    zeichne();
  }

  function baueRegler() {
    var box = document.getElementById("usdRegler");
    var a = U.aktuell(gew);
    U.SAEULEN.forEach(function (s) {
      var spalte = el("div", "usd-regler-spalte");
      var prozent = el("output", "usd-regler-prozent");
      var r = document.createElement("input");
      r.type = "range"; r.min = 0; r.max = 100; r.step = 0.1;
      r.className = "usd-regler-zug";
      r.setAttribute("aria-label", "Gewicht " + s.name + " in Prozent");
      r.setAttribute("aria-orientation", "vertical");
      r.addEventListener("input", function () { setze(s.id, Math.round(parseFloat(r.value))); });
      r.addEventListener("keydown", function (e) {
        var d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key];
        if (!d) { return; }
        e.preventDefault();
        // Pfeiltasten: ganze Schritte
        setze(s.id, Math.round(gew[s.id]) + d);
      });
      var score = el("div", "usd-regler-score");
      score.appendChild(document.createTextNode("Score "));
      score.appendChild(el("b", "zc" + U.zone(a.teile[s.id]), U.f1(a.teile[s.id])));
      var name = el("div", "usd-regler-name");
      name.appendChild(el("span", null, s.zeichen));
      name.appendChild(document.createTextNode(" " + s.name));
      spalte.appendChild(prozent);
      spalte.appendChild(r);
      spalte.appendChild(score);
      spalte.appendChild(name);
      box.appendChild(spalte);
      reglerTeile[s.id] = { r: r, prozent: prozent };
    });
  }

  function zeigeGewichte() {
    U.SAEULEN.forEach(function (s) {
      var t = reglerTeile[s.id];
      t.r.value = gew[s.id];
      t.r.setAttribute("aria-valuetext", proz(gew[s.id]) + " Prozent");
      t.r.style.setProperty("--stand", gew[s.id] + "%");
      t.prozent.textContent = proz(gew[s.id]) + " %";
    });
    var a = U.aktuell(gew);
    var f = document.getElementById("usdFormel");
    f.innerHTML = "";
    var summe = summeVon(gew);
    var z1 = el("p", "usd-formel-zeile");
    z1.appendChild(el("b", null, "Score"));
    if (summe === 0) {
      z1.appendChild(document.createTextNode(": noch nichts verteilt, ohne Gewicht gibt es keinen Score."));
    } else {
      z1.appendChild(document.createTextNode(" = Σ(Säulen-Score × Gewicht) ÷ Σ Gewicht = (" +
        U.SAEULEN.map(function (s) { return U.f1(a.teile[s.id]) + " · " + proz(gew[s.id]); }).join(" + ") +
        ") ÷ " + proz(summe) + " = "));
      z1.appendChild(el("b", "zc" + U.zone(a.wert), U.f1(a.wert) + " → " + U.ZNAMEN[U.zone(a.wert)]));
    }
    f.appendChild(z1);

    var kasten = document.getElementById("usdSumme");
    var offen = Math.round((100 - summe) * 10) / 10;
    kasten.className = "usd-summe " + (offen === 0 ? "voll" : offen > 0 ? "offen" : "zuviel");
    kasten.innerHTML = "";
    kasten.appendChild(el("b", null, proz(summe) + " % verteilt"));
    kasten.appendChild(el("span", null, offen === 0 ? "✓ genau 100 %"
      : offen > 0 ? "noch " + proz(offen) + " % bis 100 %"
      : proz(-offen) + " % zu viel"));
    f.appendChild(el("p", "usd-formel-hinweis",
      "0 bis 100, 50 = neutral. Zonen in 20er-Schritten: sehr schwach, schwach, neutral, stark, sehr stark. " +
      "Stand " + U.datumDe(a.datum) + " (je Säule der letzte vorhandene Wert)."));
    var knopf = document.getElementById("standardKnopf");
    var standardAktiv = U.istStandard(gew);
    knopf.textContent = (standardAktiv ? "✓ " : "↺ ") + "Standardeinstellungen";
    knopf.classList.toggle("aktiv", standardAktiv);
    var werte = U.standard();
    document.getElementById("standardWerte").textContent = "Deine Einteilung: " +
      U.SAEULEN.map(function (s) { return s.name + " " + proz(werte[s.id]) + " %"; }).join(" · ");
  }

  document.getElementById("standardKnopf").addEventListener("click", function () {
    gew = U.standard();
    U.speichern(null);
    zeigeGewichte();
    baueSchalter();
    zeichne();
  });

  /* --- Start --------------------------------------------------------------- */
  baueSchalter();
  baueZeitraum();
  baueRegler();
  zeigeGewichte();
  zeichne();
  document.getElementById("usdFuss").textContent =
    "Makro-Dashboard · Score-Daten berechnet am " + U.datumDe(D.erzeugt.slice(0, 10)) + ", " + D.erzeugt.slice(11) + " Uhr";

  var breite = document.getElementById("graphBehaelter").clientWidth, warte = null;
  window.addEventListener("resize", function () {
    clearTimeout(warte);
    warte = setTimeout(function () {
      var neu = document.getElementById("graphBehaelter").clientWidth;
      if (neu !== breite) { breite = neu; zeichne(); }
    }, 120);
  });
})();
