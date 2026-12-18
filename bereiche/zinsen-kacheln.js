/* ===========================================================================
   Konfiguration Zinsen
   Seit 2026-12-18 genau die Kennzahlen des USD-Zins-Scores (Gruppen A, B, C,
   siehe 09_Trading_Plan/05_USD_Score.md, Abschnitte 3e/3f). Die Leitzinsen der
   anderen Notenbanken, die 10Y-Rendite und der 10Y-2Y-Spread sind entfallen.
   Daten: daten/zinsen.js (Skript 02_Datenskripte/score/Zinsen_Abrufen.py).
   Der FOMC Dot Plot (Score-Nr. 3) ist KEINE Kachel, sondern ein eigener
   Abschnitt in zinsen.html (Zieljahr-Projektion, keine Zeitreihe).
   Richtung durchgehend "neutral": keine Farbbewertung von Zinsniveaus.
   =========================================================================== */

window.QUELLEN = {
  zinsen: window.ZINSEN_DATEN
};

window.GRUPPEN = [
  { id: "fed", titel: "Leitzins und Fed", hinweis: "Gruppe A des Zins-Scores: Richtung des Leitzinses und Dot Plot (Abschnitt direkt darunter). Das Niveau selbst zaehlt nicht, nur die Richtung." },
  { id: "erwartung", titel: "Zinserwartungen", hinweis: "Gruppe B des Zins-Scores: Was der Markt fuer die naechsten Fed-Entscheidungen einpreist. Die 2-jaehrige Rendite folgt dem erwarteten Leitzinspfad." },
  { id: "anleihen", titel: "Anleihen und Renditen", hinweis: "Gruppe C des Zins-Scores: Realrendite, Inflationserwartung, Laufzeitpraemie und die Bewegung von Anleihe-Future und Dollar-Index. Einordnungstabelle fuer den Breakeven steht als eigener Abschnitt unten." }
];

window.KACHELN = [
  /* --- Gruppe A: Leitzins und Fed (Score Nr. 12) --------------------------- */
  {
    schluessel: "FED_LEITZINS", quelle: "zinsen", gruppe: "fed",
    titel: "FED Leitzins",
    untertitel: "Fed Funds Target Range, Mitte aus Ober- und Untergrenze",
    frage: "Wo steht der US-Leitzins gerade, und in welche Richtung hat die Fed zuletzt bewegt?",
    einordnung: "Im Score zaehlt die Richtung der letzten Zinsschritte, nicht das Niveau: Der Leitzins ist nur die Benchmark und im Markt schon eingepreist. Die Zinserwartung der Fed (Dot Plot) steht als eigener Abschnitt unten.",
    format: "faktor", einheitFest: "%", richtung: "neutral",
    vergleich: 20, vergleichName: "vor 20 Handelstagen"
  },

  /* --- Gruppe B: Zinserwartungen (Score Nr. 13, 14) ------------------------ */
  {
    schluessel: "DGS2", quelle: "zinsen", gruppe: "erwartung",
    titel: "2Y-Rendite",
    untertitel: "2-jaehrige US-Staatsanleihe, preist die Geldpolitik der Fed ein",
    frage: "Was erwarten Anleger von den naechsten Fed-Entscheidungen?",
    einordnung: "Erwarten Anleger Zinserhoehungen, steigt die 2Y-Rendite; erwarten sie Zinssenkungen, faellt sie. Im Score zaehlt die Richtung ueber 3, 8, 14 und 20 Handelstage im Verhaeltnis zur ueblichen Schwankung.",
    format: "faktor", einheitFest: "%", richtung: "neutral",
    vergleich: 20, vergleichName: "vor 20 Handelstagen"
  },
  {
    schluessel: "DGS2_ABSTAND", quelle: "zinsen", gruppe: "erwartung",
    titel: "2Y-Rendite minus Leitzins",
    untertitel: "Abstand der 2-jaehrigen Rendite zur Mitte der Fed-Zielspanne, in %-Punkten",
    frage: "Preist der Markt hoehere oder niedrigere Zinsen als heute ein?",
    einordnung: "Liegt die 2Y-Rendite ueber dem Leitzins, rechnet der Markt mit Erhoehungen; darunter mit Senkungen. Im Score wirkt der Abstand direkt (ueber 0 stuetzt den Dollar).",
    format: "faktor", einheitFest: "%-Punkte", richtung: "neutral",
    schwellen: [{ wert: 0, text: "Markt preist Senkungen ein" }],
    vergleich: 20, vergleichName: "vor 20 Handelstagen"
  },

  /* --- Gruppe C: Anleihen und Renditen (Score Nr. 18, 19, 23, 24) ---------- */
  {
    schluessel: "DFII10", quelle: "zinsen", gruppe: "anleihen",
    titel: "Realrendite (10 Jahre)",
    untertitel: "US-Staatsanleihe, inflationsindexiert (TIPS), 10 Jahre",
    frage: "Wie hoch ist die tatsaechliche Verzinsung nach Inflation?",
    einordnung: "Realrendite plus Breakeven ergibt laut Trading Plan die Nominalrendite. Eine steigende Realrendite stuetzt den Dollar, eine fallende belastet ihn.",
    format: "faktor", einheitFest: "%", richtung: "neutral",
    vergleich: 21, vergleichName: "vor rund einem Monat"
  },
  {
    schluessel: "T10YIE", quelle: "zinsen", gruppe: "anleihen",
    titel: "Breakeven-Inflation (10 Jahre)",
    untertitel: "Erwartete Inflation laut Anleihemarkt, 10 Jahre",
    frage: "Was preist der Anleihemarkt langfristig fuer Inflation ein?",
    einordnung: "Preis fuer Inflationsschutz. Einordnungstabelle aus dem Trading Plan (welcher Bereich als hoch/moderat/deflationaer gilt) steht als eigener Abschnitt unten auf der Seite.",
    format: "faktor", einheitFest: "%", richtung: "neutral",
    vergleich: 21, vergleichName: "vor rund einem Monat"
  },
  {
    schluessel: "THREEFYTP10", quelle: "zinsen", gruppe: "anleihen",
    titel: "Term Premium (10 Jahre)",
    untertitel: "Laufzeitpraemie der 10-jaehrigen Staatsanleihe (New York Fed)",
    frage: "Welche Zusatzrendite verlangen Anleger fuer das Halten langer Anleihen?",
    einordnung: "Ein Anstieg wirkt im Score negativ (Anleger verlangen mehr Praemie, Vertrauen in die Staatsfinanzen sinkt), ein Rueckgang positiv. Die Reihe der New York Fed erscheint mit einigen Tagen Verzug.",
    format: "faktor", einheitFest: "%", richtung: "neutral",
    vergleich: 21, vergleichName: "vor rund einem Monat"
  },
  {
    schluessel: "ZB_FUTURE", quelle: "zinsen", gruppe: "anleihen",
    titel: "30J-Anleihe-Future (ZB) und Dollar-Index",
    untertitel: "Kurs des 30-jaehrigen US-Anleihe-Futures, daneben der Dollar-Index",
    frage: "Bewegen sich Anleihen und Dollar gleichzeitig, und in welche Richtung?",
    einordnung: "Im Score zaehlt die schwaechere der beiden Bewegungen (Dollar und ZB, ueber 2 Standardabweichungen). Steigt der Dollar bei fallendem ZB (steigende Renditen), ist das ein klares Dollar-Signal; steigen beide, ist es eher Risk-Off; faellt der Dollar, ist es negativ.",
    format: "faktor", einheitFest: "", richtung: "neutral",
    vergleich: 20, vergleichName: "vor 20 Handelstagen",
    hauptName: "ZB (30J-Anleihe-Future)",
    zweitreihe: { schluessel: "DXY", name: "Dollar-Index (DXY)" }
  }
];
