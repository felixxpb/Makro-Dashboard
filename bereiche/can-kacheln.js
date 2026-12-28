/* ===========================================================================
   Konfiguration Kanada (CAD), alle vier Bereiche
   Aufbau wie die USA-Konfigurationen. Die Seite setzt vorher
   window.SCORE_BEREICH = "zins" | "infl" | "arbeit" | "wachstum".
   Daten: daten/can.js (09_Trading_Plan/Pilot_Kanada/Kanada_Dashboard_Daten.py).
   Die Regeln stehen in 09_Trading_Plan/Pilot_Kanada/Festlegungen_Kanada.md.
   =========================================================================== */
(function () {
  "use strict";

  window.QUELLEN = { can: window.CAN_DATEN };

  // k(schluessel, gruppe, titel, untertitel, frage, einordnung, zusatz)
  function k(schluessel, gruppe, titel, untertitel, frage, einordnung, zusatz) {
    var o = { schluessel: schluessel, quelle: "can", gruppe: gruppe, titel: titel, untertitel: untertitel,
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

  var IVEY = "Wie beim ISM: Hälfte Niveau, Hälfte Veränderung. Ein hohes Niveau mit fallender Veränderung gibt nicht 100.";
  var AUFTRAG = "Score: 40 % Niveau (Abstand zum 12-Monats-Mittel) und 60 % Veränderung über 1, 3 und 6 Monate. Nicht preisbereinigt, wie beim USD.";
  var UMFRAGE = "Score: 40 % Niveau (Abstand zum Mittel der letzten 4 Quartale) und 60 % Veränderung über 1 und 2 Quartale.";

  var BEREICHE = {
    zins: {
      gruppen: [
        { id: "a", titel: "Leitzins und Notenbank", hinweis: "Gruppe A des Zins-Scores (33 %): Richtung des Leitzinses der Bank of Canada. Einen Dot Plot gibt es für Kanada nicht." },
        { id: "b", titel: "Zinserwartungen", hinweis: "Gruppe B (35 %): Die 2-jährige Rendite folgt dem erwarteten Leitzinspfad." },
        { id: "c", titel: "Anleihen und Renditen", hinweis: "Gruppe C (32 %): Realrendite, Breakeven und lange Rendite mit Wechselkurs. Ein Term Premium entfällt." }
      ],
      kacheln: [
        k("LEIT", "a", "Leitzins", "Target Rate der Bank of Canada",
          "Wo steht der Leitzins, und in welche Richtung hat die Bank of Canada zuletzt bewegt?",
          "Im Score zählt die Richtung der letzten Zinsschritte, nicht das Niveau. Regel wie beim USD.", tage("faktor", "%")),
        k("Y2", "b", "2Y-Rendite", "2-jährige Staatsanleihe Kanada",
          "Was erwarten Anleger von den nächsten Entscheidungen der Bank of Canada?",
          "Im Score zählt die Richtung über 3, 8, 14 und 20 Handelstage im Verhältnis zur üblichen Schwankung.", tage("faktor", "%")),
        k("Y2_ABSTAND", "b", "2Y-Rendite minus Leitzins", "Abstand in %-Punkten",
          "Preist der Markt höhere oder niedrigere Zinsen als heute ein?",
          "Liegt die 2Y-Rendite über dem Leitzins, rechnet der Markt mit Erhöhungen; darunter mit Senkungen.",
          { format: "faktor", einheitFest: "%-Punkte", vergleich: 20, vergleichName: "vor 20 Handelstagen",
            schwellen: [{ wert: 0, text: "Markt preist Senkungen ein" }] }),
        k("REAL", "c", "Lange Realrendite", "Inflationsindexierte Anleihe (Real Return Bond)",
          "Wie hoch ist die Verzinsung nach Inflation?",
          "Eine steigende Realrendite stützt im Score den kanadischen Dollar, eine fallende belastet ihn.", tage("faktor", "%")),
        k("BE", "c", "Lange Breakeven-Inflation", "Lange Rendite minus Realrendite",
          "Was preist der Anleihemarkt langfristig für Inflation ein?",
          "Regel wie beim USD (10-Jahres-Breakeven), hier mit der langen Laufzeit.", tage("faktor", "%")),
        k("LANG", "c", "Lange Rendite", "Langlaufende Staatsanleihe (Ersatz für den Anleihe-Future)",
          "Bewegen sich Anleihen und Wechselkurs gleichzeitig, und in welche Richtung?",
          "Im Score wird aus der Rendite ein Anleihekurs berechnet und mit CADUSD verglichen (Regel wie ZB mit Dollar-Index). Der Wert enthält damit den Wechselkurs.", tage("faktor", "%")),
        k("CADUSD", "c", "CADUSD", "US-Dollar je kanadischem Dollar (keine eigene Score-Kennzahl)",
          "Wie bewegt sich der kanadische Dollar?",
          "Fliesst nur über die Kachel Lange Rendite in den Score ein.", tage("kurs", ""))
      ]
    },
    infl: {
      gruppen: [
        { id: "preise", titel: "Verbraucher- und Erzeugerpreise", hinweis: "Veränderung zum Vorjahr. Bewertet wird die Veränderung der Jahresrate, nicht ihre Höhe." },
        { id: "erwartung", titel: "Preisumfragen und Erwartungen", hinweis: "Ivey Preise ersetzen die ISM-Preise, die Verbraucherbefragung der Bank of Canada die Breakevens und Michigan." },
        { id: "kosten", titel: "Lieferketten und Energie", hinweis: "Wie beim USD-Score." }
      ],
      kacheln: [
        k("CPI", "preise", "CPI", "Verbraucherpreise, Jahresrate", "Steigt oder fällt die Inflation?",
          "Regel wie beim USD.", monat("prozent", "%")),
        k("CORE", "preise", "Kern-CPI", "Ohne Lebensmittel und Energie, Jahresrate", "Wie entwickelt sich der Kern?",
          "Regel wie beim USD.", monat("prozent", "%")),
        k("PPI", "preise", "Industriegüterpreise", "IPPI gesamt, Jahresrate", "Wie stark steigen die Erzeugerpreise?",
          "Regel wie beim US-PPI: bewertet wird die Veränderung, nicht die Höhe der Rate.", monat("prozent", "%")),
        k("CPPI", "preise", "Industriegüterpreise ohne Energie", "IPPI ohne Energie und Ölprodukte, Jahresrate",
          "Wie laufen die Erzeugerpreise ohne Energie?", "Regel wie beim US-Kern-PPI.", monat("prozent", "%")),
        k("IVEY_PREIS", "erwartung", "Ivey Preise", "Einkäuferumfrage, über 50 = steigende Preise",
          "Melden die Einkäufer steigende Preise?", IVEY + " Niveau-Schwellen wie bei den ISM-Preisen.",
          monat("punkte", "", { schwellen: [{ wert: 50, text: "unter 50" }] })),
        k("ERW5", "erwartung", "Inflationserwartung 5 Jahre", "Verbraucherbefragung der Bank of Canada",
          "Sind die langfristigen Erwartungen verankert?",
          "Score: gleitend nach Stärke der Veränderung gegenüber vor 1 und 2 Quartalen.", quartal("faktor", "%")),
        k("ERW1", "erwartung", "Inflationserwartung 1 Jahr", "Verbraucherbefragung der Bank of Canada",
          "Was erwarten Verbraucher für die nächsten zwölf Monate?",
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
        { id: "vor", titel: "Vorlaufend", hinweis: "Gruppe 1 des Arbeitsmarkt-Scores (37 %). Challenger hat in Kanada kein Gegenstück." },
        { id: "angebot", titel: "Angebot und Nachfrage", hinweis: "Gruppe 2 (30 %): Ersatz für die JOLTS-Paare." },
        { id: "besch", titel: "Beschäftigung", hinweis: "Gruppe 3 (33 %)." }
      ],
      kacheln: [
        k("IVEY_BESCH", "vor", "Ivey Beschäftigung", "Einkäuferumfrage, über 50 = Aufbau",
          "Bauen die Unternehmen Personal auf?", IVEY + " Niveau-Schwellen 53 / 50 / 47.",
          monat("punkte", "", { schwellen: [{ wert: 50, text: "unter 50" }] })),
        k("CLAIMS", "vor", "Anträge Arbeitslosenversicherung", "Erst- und Folgeanträge je Monat",
          "Zeigt der Arbeitsmarkt Anzeichen von Stress?",
          "Score: Veränderung gegenüber vor zwei Monaten, umgekehrt. Erscheint rund sieben Wochen nach Monatsende (geschätzt).",
          monat("ganz", "", { richtung: "hoch_schlecht" })),
        k("VAC", "angebot", "Offene-Stellen-Quote", "Offene Stellen in % aller Stellen",
          "Suchen die Unternehmen Personal?", "Score: Stärke der Veränderung über 1, 3 und 6 Monate.",
          monat("prozent", "%", { richtung: "hoch_gut" })),
        k("TRENN", "angebot", "Trennungen und Eigenkündigungen", "Anteil an den Beschäftigten, Veränderung zum Vorjahr in %-Punkten",
          "Trennen sich Firmen von Personal, oder kündigen Beschäftigte selbst?",
          "Regel wie beim USA-Paar. Vergleich zum Vorjahr, weil die Reihe nicht saisonbereinigt ist.",
          monat("faktor", "%-Punkte", { hauptName: "Trennungen", schwellen: NULL_LINIE,
            zweitreihe: { schluessel: "KUEND", name: "Eigenkündigungen" } })),
        k("LOHN_STD", "angebot", "Löhne", "Stundenlohn und Wochenverdienst, Veränderung zum Vorjahr",
          "Können Beschäftigte höhere Löhne durchsetzen?",
          "Im Score zusammen mit den Eigenkündigungen, beide Lohnreihen je zur Hälfte.",
          monat("prozent", "%", { hauptName: "Stundenlohn", zweitreihe: { schluessel: "LOHN_WOCHE", name: "Wochenverdienst", luecken: true } })),
        k("NFP", "besch", "Beschäftigung", "Veränderung zum Vormonat", "Wie entwickelt sich die Beschäftigung insgesamt?",
          "Die Nulllinie trennt Aufbau von Abbau.",
          monat("tausendDiff", "", { richtung: "hoch_gut", schwellen: NULL_LINIE, vergleichArt: "vorwert" })),
        k("URATE", "besch", "Arbeitslosenquote", "Saisonbereinigt", "Steigt oder sinkt die Quote?",
          "Nachlaufende Größe.", monat("prozent", "%", { richtung: "hoch_schlecht" }))
      ]
    },
    wachstum: {
      gruppen: [
        { id: "bip", titel: "Bruttoinlandsprodukt", hinweis: "Gruppe A (27 %). Ein GDPNow gibt es für Kanada nicht." },
        { id: "auftraege", titel: "Aufträge und Aktivität", hinweis: "Gruppe B (24,75 %): Ersatz für die ISM-Auftragswerte." },
        { id: "harte", titel: "Harte Aufträge", hinweis: "Gruppe C (9 %)." },
        { id: "stimmung", titel: "Stimmung", hinweis: "Gruppe D (20,25 %)." },
        { id: "frueh", titel: "Frühindikator und Öl", hinweis: "Gruppen E (9 %) und F (10 %, nur bei Kanada)." }
      ],
      kacheln: [
        k("GDP", "bip", "Reales BIP", "Veränderung zum Vorquartal, auf das Jahr hochgerechnet", "Wächst die Wirtschaft?",
          "Regel wie beim US-BIP.", quartal("prozent", "%", { richtung: "hoch_gut", schwellen: NULL_LINIE })),
        k("NEUAUFTR", "auftraege", "Neue Aufträge", "Industrie, Mrd. CAD", "Kommen mehr Aufträge herein?",
          AUFTRAG, monat("faktor", "Mrd. CAD", { richtung: "hoch_gut" })),
        k("BESTAND", "auftraege", "Auftragsbestand", "Unerfüllte Aufträge der Industrie, Mrd. CAD",
          "Wächst der Bestand an offenen Aufträgen?", AUFTRAG, monat("faktor", "Mrd. CAD", { richtung: "hoch_gut" })),
        k("IVEY_AKT", "auftraege", "Ivey PMI", "Einkaufsaktivität, über 50 = Zunahme", "Nimmt die Aktivität zu?",
          IVEY + " Niveau-Schwellen 53 / 50 / 47.",
          monat("punkte", "", { richtung: "hoch_gut", schwellen: [{ wert: 50, text: "unter 50" }] })),
        k("FSI", "auftraege", "Verkaufs-Indikatoren", "Auftragsbücher, Vorbestellungen, Anfragen (Saldo)",
          "Sehen die Firmen mehr Nachfrage kommen?", UMFRAGE,
          quartal("ganz", "", { richtung: "hoch_gut", schwellen: NULL_LINIE })),
        k("DG", "harte", "Neue Aufträge zum Vormonat", "Industrie, Veränderung in %", "Wie stark schwanken die Aufträge?",
          "Score: nur die Veränderung über 1, 3 und 6 Monate.", monat("prozent", "%", { schwellen: NULL_LINIE, vergleichArt: "vorwert" })),
        k("RATIO", "harte", "Aufträge zu Lieferungen", "Verhältnis, über 1 = mehr Aufträge als Lieferungen",
          "Kommt mehr herein, als ausgeliefert wird?", "Regel wie beim USD.",
          monat("faktor", "", { richtung: "hoch_gut", schwellen: [{ wert: 1, text: "unter 1" }] })),
        k("CSCE", "stimmung", "Verbraucherstimmung", "CSCE-Indikator der Bank of Canada", "Wie ist die Stimmung der Verbraucher?",
          UMFRAGE, quartal("faktor", "", { richtung: "hoch_gut" })),
        k("CFIB", "stimmung", "CFIB Business Barometer", "Kleine und mittlere Firmen, 12-Monats-Ausblick",
          "Wie zuversichtlich sind kleine Unternehmen?",
          "Score: 40 % Niveau (Abstand zum 12-Monats-Mittel), 60 % Veränderung über 1, 3 und 6 Monate. Nutzungsrecht vor einer Veröffentlichung klären.",
          monat("punkte", "", { richtung: "hoch_gut", schwellen: [{ wert: 50, text: "unter 50" }] })),
        k("BOS", "stimmung", "Firmenstimmung (BOS)", "Business Outlook Survey Indicator", "Wie ist die Stimmung der Firmen?",
          UMFRAGE + " Die Bank of Canada berechnet die Reihe jedes Quartal neu.",
          quartal("faktor", "", { richtung: "hoch_gut", schwellen: NULL_LINIE })),
        k("CLI", "frueh", "OECD Frühindikator", "Über 100 = Wachstum über dem Trend", "Was zeigt der Frühindikator voraus?",
          "Regel wie beim US-CLI.", monat("faktor", "", { richtung: "hoch_gut", schwellen: [{ wert: 100, text: "unter 100" }] })),
        k("BRENT", "frueh", "Ölpreis Brent", "US-Dollar je Fass (nur bei Kanada im Wachstum)", "Wie bewegt sich der Ölpreis?",
          "Score: Veränderung über 8, 14 und 30 Tage; steigender Preis hebt den Wert.", tage("faktor", "USD"))
      ]
    }
  };

  var B = BEREICHE[window.SCORE_BEREICH];
  window.GRUPPEN = B ? B.gruppen : [];
  window.KACHELN = B ? B.kacheln : [];
})();
