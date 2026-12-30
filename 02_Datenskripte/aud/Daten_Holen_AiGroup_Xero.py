# -*- coding: utf-8 -*-
"""Holt neue Ai-Group- und Xero-Werte fuer die AUD-Seiten (2026-12-31).

Laeuft auf dem PC und im GitHub-Workflow. Aufruf: python -I -B -X utf8 Daten_Holen_AiGroup_Xero.py

Ai Group: Die Uebersichtsseite nennt die Werte des neuesten Monats im Text (saisonbereinigt). Neue Monate
werden an die drei CSV angehaengt (Herkunft "gedruckt"), aeltere Zeilen bleiben unveraendert.
Xero: Die Seite verlinkt die Datei des letzten Quartals. Xero rechnet alte Monate neu, deshalb wird der
ganze Verlauf ersetzt. Geladen wird nur, wenn sich der Link geaendert hat.
Findet das Skript etwas nicht oder sieht es anders aus als erwartet, bleibt der alte Stand und das
Protokoll nennt den Grund.
"""
import html
import io
import os
import re
import urllib.request
import zipfile

HIER = os.path.dirname(os.path.abspath(__file__))
# Auf dem Server liegen die CSV neben dem Skript, auf dem PC eine Ebene hoeher (09_Trading_Plan)
PLAN = HIER if os.path.exists(os.path.join(HIER, "AUD_Xero_Umsatz.csv")) else os.path.normpath(os.path.join(HIER, ".."))
KENNUNG = "private-dashboard/1.0"
AIG_SEITE = "https://www.australianindustrygroup.com.au/resourcecentre/research-economics/australian-industry-index/"
XERO_SEITE = "https://www.xero.com/au/resources/small-business-insights/latest-australia/"
MONATE = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october",
          "november", "december"]
# CSV -> (Wort im Satz, kleinster, groesster moeglicher Wert)
AIG = {"Neuauftraege": (r"\bNew orders\b", -100, 100),
       "Beschaeftigung": (r"\bemployment indicator\b", -100, 100),
       "Einkaufspreise": (r"\binput price index\b", -100, 100)}


def laden(adresse, hoechstens=5_000_000):
    anfrage = urllib.request.Request(adresse, headers={"User-Agent": KENNUNG})
    with urllib.request.urlopen(anfrage, timeout=90) as antwort:
        inhalt = antwort.read(hoechstens + 1)
    if len(inhalt) > hoechstens:
        raise ValueError("Antwort groesser als erwartet")
    return inhalt


def aig_lesen(seite):
    """Seitentext -> (Monat "JJJJ-MM", {Name: Wert}). Nicht gefundene Werte fehlen im Ergebnis."""
    link = re.search(r'href="[^"]*/aii-(%s)-(\d{4})-[^"/]*\.pdf"' % "|".join(MONATE), seite, re.I)
    if not link:
        raise ValueError("Link zum Monatsbericht nicht gefunden")
    monat = "%s-%02d" % (link.group(2), MONATE.index(link.group(1).lower()) + 1)
    text = re.sub(r"<script.*?</script>|<style.*?</style>", " ", seite, flags=re.S)
    text = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", text)))
    text = re.sub(r"[\u2212\u2013](?=\d)", "-", text)
    if not re.search(r"\bin %s\b" % link.group(1), text, re.I):
        raise ValueError("Text passt nicht zum verlinkten Bericht " + monat)
    # Die Abschnitte zu PMI und PCI dahinter nennen aehnliche Begriffe
    text = re.split(r"Australian PMI\W{0,3} and PCI", text)[0]
    saetze = re.split(r"(?<=[.!?])\s+(?=[A-Z])", text)
    werte = {}
    for name, (wort, unten, oben) in AIG.items():
        for satz in saetze:
            if not re.search(wort, satz, re.I):
                continue
            # immer mit einer Nachkommastelle, damit Angaben wie "to 12 months" nicht als Wert zaehlen
            t = re.search(r"\b(?:to|at) (-?\d{1,3}\.\d)(?!\d|%)", satz)
            if t and unten <= float(t.group(1)) <= oben:
                werte[name] = float(t.group(1))
                break
    return monat, werte


def aig_anhaengen(name, monat, wert):
    datei = os.path.join(PLAN, "AUD_AiGroup_%s.csv" % name)
    s = open(datei, "rb").read().decode("utf-8")
    nl = "\r\n" if "\r\n" in s else "\n"
    letzter = s.rstrip().split(nl)[-1].split(";")[0]
    if monat <= letzter:
        print("Ai Group %-15s kein neuer Monat (Stand %s)" % (name, letzter))
        return
    j, m = int(letzter[:4]), int(letzter[5:])
    if monat != "%d-%02d" % (j + m // 12, m % 12 + 1):
        print("Ai Group %-15s ACHTUNG: Luecke zwischen %s und %s" % (name, letzter, monat))
    open(datei, "wb").write((s.rstrip() + nl + "%s;%.1f;gedruckt" % (monat, wert) + nl).encode("utf-8"))
    print("Ai Group %-15s neu: %s = %.1f" % (name, monat, wert))


def ai_group():
    monat, werte = aig_lesen(laden(AIG_SEITE).decode("utf-8", "replace"))
    for name in AIG:
        if name in werte:
            aig_anhaengen(name, monat, werte[name])
        else:
            print("Ai Group %-15s Wert fuer %s im Text nicht gefunden, bitte Seite pruefen" % (name, monat))


def xero_lesen(zip_inhalt):
    """Xero-Zip -> {"JJJJ-MM": Umsatz zum Vorjahr in %} aus dem Blatt 'National data' fuer Australien."""
    import openpyxl
    with zipfile.ZipFile(io.BytesIO(zip_inhalt)) as z:
        namen = [n for n in z.namelist() if re.fullmatch(r"AU_detailed_results_\d{4}_\d{2}\.xlsx", n)]
        if len(namen) != 1 or z.getinfo(namen[0]).file_size > 20_000_000:
            raise ValueError("australische Datei im Zip nicht eindeutig")
        blatt = openpyxl.load_workbook(io.BytesIO(z.read(namen[0])), read_only=True, data_only=True)["National data"]
        zeilen = list(blatt.iter_rows(values_only=True))
    kopf = next(i for i, r in enumerate(zeilen) if r and r[0] == "Month")
    spalte = list(zeilen[kopf]).index("Sales")
    werte = {}
    for r in zeilen[kopf + 1:]:
        t = re.fullmatch(r"(\d{2})/(\d{4})", str(r[0]).strip()) if r and r[0] is not None else None
        if t and r[spalte] is not None:
            werte["%s-%s" % (t.group(2), t.group(1))] = float(r[spalte])
    return werte


def xero_schreiben(werte, link):
    datei = os.path.join(PLAN, "AUD_Xero_Umsatz.csv")
    s = open(datei, "rb").read().decode("utf-8")
    nl = "\r\n" if "\r\n" in s else "\n"
    alt = [z.split(";")[0] for z in s.split(nl) if re.match(r"\d{4}-\d{2};", z)]
    if len(werte) < len(alt) - 3 or max(werte) < alt[-1]:
        raise ValueError("neue Datei ist kuerzer oder aelter als der Bestand")
    kopf = [z for z in s.split(nl) if z.startswith("#") and not z.startswith("# Datei:")]
    zeilen = kopf + ["# Datei: " + link, "monat;umsatz_yoy"]
    zeilen += ["%s;%s" % (m, round(werte[m], 1)) for m in sorted(werte)]
    open(datei, "wb").write((nl.join(zeilen) + nl).encode("utf-8"))
    print("Xero: Verlauf ersetzt, %d Monate bis %s" % (len(werte), max(werte)))


def xero():
    seite = laden(XERO_SEITE).decode("utf-8", "replace")
    links = sorted(set(re.findall(r'https://brandfolder\.xero\.com/[^"\'<> ]+?XSBI[^"\'<> ]*?release_spreadsheet[^"\'<> ]*?\.zip',
                                  seite)))
    if len(links) != 1:
        raise ValueError("%d Links zur Quartalsdatei statt 1" % len(links))
    if "# Datei: " + links[0] in open(os.path.join(PLAN, "AUD_Xero_Umsatz.csv"), encoding="utf-8").read():
        print("Xero: keine neue Quartalsdatei")
        return
    xero_schreiben(xero_lesen(laden(links[0])), links[0])


def main():
    for name, schritt in (("Ai Group", ai_group), ("Xero", xero)):
        try:
            schritt()
        except Exception as e:
            print("%s: nicht geholt, alter Stand bleibt (%s: %s)" % (name, type(e).__name__, e))


if __name__ == "__main__":
    main()
