/* ===========================================================================
   Konfiguration Australien (AUD), alle vier Bereiche
   Aufbau wie die Kanada-Konfiguration. Die Seite setzt vorher
   window.SCORE_BEREICH = "zins" | "infl" | "arbeit" | "wachstum".
   Daten: daten/aus.js (09_Trading_Plan/Pilot_Australien/Australien_Dashboard_Daten.py).
   Die Regeln stehen in 09_Trading_Plan/Festlegungen_AUD.md.
   =========================================================================== */
(function () {
  "use strict";

  window.QUELLEN = { aus: window.AUS_DATEN };

  // k(schluessel, gruppe, titel, untertitel, frage, einordnung, zusatz)
  function k(schluessel, gruppe, titel, untertitel, frage, einordnung, zusatz) {
    var o = { schluessel: schluessel, quelle: "aus", gruppe: gruppe, titel: titel, untertitel: untertitel,
      frage: frage, einordnung: einordnung, richtung: "neutral" };
    Object.keys(zusatz).forEach(function (a) { o[a] = zusatz[a]; });
    return o;
  }
  function tage(format, einheit) {
    return { format: format, einheitFest: einheit, vergleich: 20, vergleichName: "vor 20 Handelstagen" };
  }
  function monat(format, einheit, mehr) {
    var o = { format: format, einheitFest: einheit, vergleich: 1, vergleichName: "Vormonat" };
    Object.keys(mehr || {}).forEach(function (a) { o[a] = mehr[a]; });
    return o;
  }
  function quartal(format, einheit, mehr) {
    var o = monat(format, einheit, mehr);
    o.vergleichName = "Vorquartal";
    return o;
  }
  var NULL_LINIE = [{ wert: 0, text: "" }];

  var AIG = "Saldo der Firmenantworten, 0 = unverändert. Frühere Werte sind aus der Grafik im Bericht abgelesen und gerundet.";
  var HALB = "Score: Hälfte Niveau, Hälfte Veränderung über 1, 3 und 6 Monate. Die Niveau-Schwellen stammen aus dem eigenen Verlauf der Reihe.";
  var UMFRAGE = "Score: 40 % Niveau (Abstand zum 12-Monats-Mittel) und 60 % Veränderung über 1, 3 und 6 Monate.";
  var TAGE_STAND = "Die Tageswerte der Notenbank kommen aus einer Kopie (DBnomics) und hinken einige Wochen nach.";

  var BEREICHE = {
    zins: {
      gruppen: [
        { id: "a", titel: "Leitzins und Notenbank", hinweis: "Gruppe A des Zins-Scores (33 %): Richtung des Leitzinses der Reserve Bank of Australia. Einen Dot Plot gibt es für Australien nicht." },
        { id: "b", titel: "Zinserwartungen", hinweis: "Gruppe B (35 %): Die 2-jährige Rendite folgt dem erwarteten Leitzinspfad." },
        { id: "c", titel: "Anleihen und Renditen", hinweis: "Gruppe C (32 %): Realrendite, Breakeven und 10-jährige Rendite mit Wechselkurs. Ein Term Premium entfällt." }
      ],
      kacheln: [
        k("LEIT", "a", "Leitzins", "Cash Rate Target der Reserve Bank of Australia",
          "Wo steht der Leitzins, und in welche Richtung hat die Notenbank zuletzt bewegt?",
          "Im Score zählt die Richtung der letzten Zinsschritte, nicht das Niveau. Regel wie beim USD. " + TAGE_STAND, tage("faktor", "%")),
        k("Y2", "b", "2Y-Rendite", "2-jährige Staatsanleihe Australien",
          "Was erwarten Anleger von den nächsten Entscheidungen der Notenbank?",
          "Im Score zählt die Richtung über 3, 8, 14 und 20 Handelstage im Verhältnis zur üblichen Schwankung. " + TAGE_STAND, tage("faktor", "%")),
        k("Y2_ABSTAND", "b", "2Y-Rendite minus Leitzins", "Abstand in %-Punkten",
          "Preist der Markt höhere oder niedrigere Zinsen als heute ein?",
          "Liegt die 2Y-Rendite über dem Leitzins, rechnet der Markt mit Erhöhungen; darunter mit Senkungen.",
          { format: "faktor", einheitFest: "%-Punkte", vergleich: 20, vergleichName: "vor 20 Handelstagen",
            schwellen: [{ wert: 0, text: "Markt preist Senkungen ein" }] }),
        k("REAL", "c", "Lange Realrendite", "Inflationsindexierte Staatsanleihe",
          "Wie hoch ist die Verzinsung nach Inflation?",
          "Eine steigende Realrendite stützt im Score den australischen Dollar, eine fallende belastet ihn.", tage("faktor", "%")),
        k("BE", "c", "Lange Breakeven-Inflation", "10-jährige Rendite minus Realrendite",
          "Was preist der Anleihemarkt langfristig für Inflation ein?",
          "Regel wie beim USD (10-Jahres-Breakeven).", tage("faktor", "%")),
        k("LANG", "c", "10-jährige Rendite", "Staatsanleihe (Ersatz für den Anleihe-Future)",
          "Bewegen sich Anleihen und Wechselkurs gleichzeitig, und in welche Richtung?",
          "Im Score wird aus der Rendite ein Anleihekurs berechnet und mit AUDUSD verglichen (Regel wie ZB mit Dollar-Index). Der Wert enthält damit den Wechselkurs.", tage("faktor", "%")),
        k("AUDUSD", "c", "AUDUSD", "US-Dollar je australischem Dollar (keine eigene Score-Kennzahl)",
          "Wie bewegt sich der australische Dollar?",
          "Fließt nur über die Kachel 10-jährige Rendite in den Score ein.", tage("kurs", ""))
      ]
    },
    infl: {
      gruppen: [
        { id: "preise", titel: "Verbraucher- und Erzeugerpreise", hinweis: "Veränderung zum Vorjahr. Bewertet wird die Veränderung der Jahresrate, nicht ihre Höhe." },
        { id: "erwartung", titel: "Preisumfragen und Erwartungen", hinweis: "Ai Group Einkaufspreise ersetzen die ISM-Preise, Erwartungen aus Tabelle G3 der Notenbank die Breakevens und Michigan." },
        { id: "kosten", titel: "Lieferketten und Energie", hinweis: "Wie beim USD-Score." }
      ],
      kacheln: [
        k("CPI", "preise", "CPI", "Verbraucherpreise, Jahresrate", "Steigt oder fällt die Inflation?",
          "Regel wie beim USD. Die monatliche Reihe ist noch kurz, deshalb zählt sie im Score erst seit Ende Mai 2026.", monat("prozent", "%")),
        k("CORE", "preise", "Kern-CPI", "Ohne Nahrung und Energie, Jahresrate", "Wie entwickelt sich der Kern?",
          "Regel wie beim USD. Zählt im Score erst seit Ende Mai 2026.", monat("prozent", "%")),
        k("PPI", "preise", "Erzeugerpreise", "Endnachfrage, Jahresrate, vierteljährlich", "Wie stark steigen die Erzeugerpreise?",
          "Score: Veränderung gegenüber vor 1 und 2 Quartalen. Enthält auch den Anteil, der beim CAD auf die Preise ohne Energie entfällt.", quartal("prozent", "%")),
        k("AIG_PREIS", "erwartung", "Ai Group Einkaufspreise", "Firmenumfrage, über 0 = steigende Preise",
          "Melden die Firmen steigende Einkaufspreise?", AIG + " " + HALB + " Schwellen 60 / 50 / 39.",
          monat("punkte", "", { schwellen: NULL_LINIE })),
        k("ERW5", "erwartung", "Erwartungen Marktökonomen", "2 Jahre voraus (Platz der 5-Jahres-Erwartung)",
          "Sind die längerfristigen Erwartungen verankert?",
          "Score: gleitend nach Stärke der Veränderung gegenüber vor 1 und 2 Quartalen.", quartal("faktor", "%")),
        k("ERW1", "erwartung", "Inflationserwartung 1 Jahr", "Umfrage bei Haushalten",
          "Was erwarten Haushalte für die nächsten zwölf Monate?",
          "Score wie Michigan: nur die Richtung gegenüber vor 1 und 2 Quartalen.", quartal("faktor", "%")),
        k("GSCPI", "kosten", "Global Supply Chain Pressure Index", "Lieferketten weltweit, 0 = Durchschnitt",
          "Entsteht Preisdruck aus den Lieferketten?", "Derselbe Wert wie im USD-Score.",
          monat("faktor", "", { schwellen: NULL_LINIE })),
        k("BRENT", "kosten", "Ölpreis Brent", "US-Dollar je Fass", "Wie bewegt sich der Ölpreis?",
          "Score: Veränderung über 8, 14 und 30 Tage, wie beim USD. Ohne Niveau-Anteil.", tage("faktor", "USD"))
      ]
    },
    arbeit: {
      gruppen: [
        { id: "vor", titel: "Vorlaufend", hinweis: "Gruppe 1 des Arbeitsmarkt-Scores (37 %). JobSeeker-Zahlen fehlen noch, ihr Anteil verteilt sich vorerst auf die übrigen Werte." },
        { id: "angebot", titel: "Angebot und Nachfrage", hinweis: "Gruppe 2 (30 %). Die Daten zu Kündigungen und Trennungen sind noch nicht geprüft, deshalb zählen derzeit nur die offenen Stellen." },
        { id: "besch", titel: "Beschäftigung", hinweis: "Gruppe 3 (33 %)." }
      ],
      kacheln: [
        k("AIG_BESCH", "vor", "Ai Group Beschäftigung", "Firmenumfrage, über 0 = Aufbau",
          "Bauen die Unternehmen Personal auf?", AIG + " " + HALB + " Schwellen +4 / −4 / −13.",
          monat("punkte", "", { richtung: "hoch_gut", schwellen: NULL_LINIE })),
        k("VAC", "angebot", "Offene-Stellen-Quote", "Offene Stellen in % aller Stellen, vierteljährlich",
          "Suchen die Unternehmen Personal?", "Score: Stärke der Veränderung gegenüber vor 1 und 2 Quartalen.",
          quartal("prozent", "%", { richtung: "hoch_gut" })),
        k("LOHN", "angebot", "Löhne", "Wage Price Index, Veränderung zum Vorjahr",
          "Können Beschäftigte höhere Löhne durchsetzen?",
          "Im Score zusammen mit den Kündigungen. Zählt erst, wenn diese Daten vorliegen.",
          quartal("prozent", "%")),
        k("NFP", "besch", "Beschäftigung", "Veränderung zum Vormonat", "Wie entwickelt sich die Beschäftigung insgesamt?",
          "Die Nulllinie trennt Aufbau von Abbau.",
          monat("tausendDiff", "", { richtung: "hoch_gut", schwellen: NULL_LINIE, vergleichArt: "vorwert" })),
        k("URATE", "besch", "Arbeitslosenquote", "Saisonbereinigt", "Steigt oder sinkt die Quote?",
          "Nachlaufende Größe.", monat("prozent", "%", { richtung: "hoch_schlecht" }))
      ]
    },
    wachstum: {
      gruppen: [
        { id: "bip", titel: "Bruttoinlandsprodukt", hinweis: "Gruppe A (33,6 %). Ein GDPNow gibt es für Australien nicht." },
        { id: "auftraege", titel: "Aufträge und Aktivität", hinweis: "Gruppe B (17,6 %): Ersatz für die ISM-Auftragswerte. Auftragsbestand, künftige Verkäufe und die harten Auftragsdaten sind weggelassen." },
        { id: "stimmung", titel: "Stimmung", hinweis: "Gruppe D (25,2 %)." },
        { id: "frueh", titel: "Frühindikator", hinweis: "Gruppe E (11,2 %)." },
        { id: "rohstoffe", titel: "Rohstoffe", hinweis: "Gruppe F (12,4 %): Eisenerz und Gold je zur Hälfte (Platz des Öls beim CAD)." }
      ],
      kacheln: [
        k("GDP", "bip", "Reales BIP", "Veränderung zum Vorquartal, auf das Jahr hochgerechnet", "Wächst die Wirtschaft?",
          "Regel wie beim US-BIP.", quartal("prozent", "%", { richtung: "hoch_gut", schwellen: NULL_LINIE })),
        k("NEUAUFTR", "auftraege", "Ai Group Neuaufträge", "Firmenumfrage, über 0 = Zunahme",
          "Kommen mehr Aufträge herein?", AIG + " " + UMFRAGE,
          monat("punkte", "", { richtung: "hoch_gut", schwellen: NULL_LINIE })),
        k("NAB_LAGE", "auftraege", "NAB Geschäftslage", "Firmenumfrage der National Australia Bank",
          "Wie beurteilen die Firmen ihre aktuelle Lage?",
          HALB + " Schwellen 9 / 5 / −2. Werte aus Tabelle H3 der Notenbank; sie können von der Pressezahl abweichen.",
          monat("punkte", "", { richtung: "hoch_gut", schwellen: NULL_LINIE })),
        k("VERBR", "stimmung", "Verbraucherstimmung", "OECD-Index, 100 = langfristiger Durchschnitt",
          "Wie ist die Stimmung der Verbraucher?", UMFRAGE,
          monat("faktor", "", { richtung: "hoch_gut", schwellen: [{ wert: 100, text: "unter 100" }] })),
        k("XERO", "stimmung", "Umsatz der Kleinfirmen", "Xero, Veränderung zum Vorjahr",
          "Wie laufen die Geschäfte kleiner Firmen?",
          UMFRAGE + " Gemessene Umsätze, keine Stimmung. Erscheint vierteljährlich.",
          monat("prozent", "%", { richtung: "hoch_gut", schwellen: NULL_LINIE })),
        k("FIRMEN", "stimmung", "Firmenstimmung", "OECD-Index, 100 = langfristiger Durchschnitt",
          "Wie ist die Stimmung der Firmen?", UMFRAGE,
          monat("faktor", "", { richtung: "hoch_gut", schwellen: [{ wert: 100, text: "unter 100" }] })),
        k("CLI", "frueh", "OECD Frühindikator", "Über 100 = Wachstum über dem Trend", "Was zeigt der Frühindikator voraus?",
          "Regel wie beim US-CLI.", monat("faktor", "", { richtung: "hoch_gut", schwellen: [{ wert: 100, text: "unter 100" }] })),
        k("EISEN", "rohstoffe", "Eisenerz", "US-Dollar je Tonne (Future)", "Wie bewegt sich der Eisenerzpreis?",
          "Score: Veränderung über 8, 14 und 30 Tage mit den Marken 2,1 / 4,0 / 7,7 %.", tage("faktor", "USD")),
        k("GOLD", "rohstoffe", "Gold", "US-Dollar je Feinunze (Future)", "Wie bewegt sich der Goldpreis?",
          "Score: Veränderung über 8, 14 und 30 Tage mit den Marken 2,7 / 3,8 / 5,8 %.", tage("faktor", "USD"))
      ]
    }
  };

  var B = BEREICHE[window.SCORE_BEREICH];
  window.GRUPPEN = B ? B.gruppen : [];
  window.KACHELN = B ? B.kacheln : [];
})();
