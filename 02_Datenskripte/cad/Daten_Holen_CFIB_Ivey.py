# -*- coding: utf-8 -*-
"""Holt die neueste CFIB-Datei und die neuen Ivey-Werte fuer die CAD-Seiten (2026-12-28).

Laeuft auf dem PC und im GitHub-Workflow. Beide Seiten erlauben laut robots.txt den Abruf.
Lehnt eine Seite ab oder sieht sie anders aus als erwartet, bleibt der alte Stand, und das Protokoll nennt den Grund.
Wird von CAD_Aktualisieren.py aufgerufen, einzeln: python -I -B -X utf8 Daten_Holen_CFIB_Ivey.py
"""
import csv
import glob
import io
import os
import re
import shutil
import urllib.request

import openpyxl

HIER = os.path.dirname(os.path.abspath(__file__))
CFIB_ORDNER = os.path.join(HIER, "CFIB_Daten")
IVEY_CSV = os.path.join(HIER, "Ivey_Historie.csv")
CFIB_SEITE = "https://www.cfib-fcei.ca/en/research-economic-analysis/business-barometer"
IVEY_SEITE = "https://iveypmi.uwo.ca/historic-data/"
KENNUNG = "private-dashboard/1.0"
CFIB_ZEILE = "Canada - outlook on 12 months"


def laden(adresse, hoechstens=5_000_000):
    anfrage = urllib.request.Request(adresse, headers={"User-Agent": KENNUNG})
    with urllib.request.urlopen(anfrage, timeout=60) as antwort:
        inhalt = antwort.read(hoechstens + 1)
    if len(inhalt) > hoechstens:
        raise ValueError("Antwort groesser als erwartet")
    return inhalt


def cfib_werte(quelle):
    mappe = openpyxl.load_workbook(quelle, read_only=True, data_only=True)
    zeilen = list(mappe.worksheets[0].iter_rows(values_only=True))
    mappe.close()
    zeile = next(r for r in zeilen if r and str(r[0]).strip() == CFIB_ZEILE)
    werte = [float(v) for v in zeile[3:] if v not in (None, "")]
    if not werte or not all(0 <= v <= 100 for v in werte):
        raise ValueError("Werte ausserhalb von 0 bis 100")
    return werte


def cfib():
    seite = laden(CFIB_SEITE).decode("utf-8", "replace")
    treffer = re.findall(r'href="(https://www\.cfib-fcei\.ca/hubfs/research/mbb/[^"?]*/'
                         r'(CFIB_MBB-data-donnes-20\d\d-\d\d\.xlsx))"', seite)
    if not treffer:
        raise ValueError("kein Link zur Datei auf der Seite gefunden")
    adresse, name = max(treffer, key=lambda t: t[1])
    ziel = os.path.join(CFIB_ORDNER, name)
    if os.path.exists(ziel):
        return "CFIB: unveraendert (%s)" % name
    inhalt = laden(adresse)
    neu = cfib_werte(io.BytesIO(inhalt))
    alte = sorted(glob.glob(os.path.join(glob.escape(CFIB_ORDNER), "CFIB_MBB-data-donnes-*.xlsx")))
    if alte and len(neu) < len(cfib_werte(alte[-1])):
        raise ValueError("neue Datei hat weniger Monate als die alte")
    os.makedirs(CFIB_ORDNER, exist_ok=True)
    with open(ziel + ".teil", "wb") as f:
        f.write(inhalt)
    os.replace(ziel + ".teil", ziel)
    return "CFIB: neue Datei %s, letzter Wert %.1f" % (name, neu[-1])


def ivey_seite(html):
    """Erste Tabelle = saisonbereinigt. Liefert {Monat: (PMI, Beschaeftigung, Preise)}."""
    tabelle = re.search(r"<table.*?</table>", html, re.S)
    davor = re.sub(r"<[^>]+>|\s+", " ", html[max(0, tabelle.start() - 600):tabelle.start()])
    if "Seasonally Adjusted" not in davor or "Not Seasonally" in davor:
        raise ValueError("erste Tabelle ist nicht die saisonbereinigte")
    zeilen = [[re.sub(r"<[^>]+>|\s+", " ", z).strip() for z in re.findall(r"<t[hd][^>]*>(.*?)</t[hd]>", r, re.S)]
              for r in re.findall(r"<tr.*?</tr>", tabelle.group(0), re.S)]
    kopf = zeilen[0]
    spalten = [kopf.index(n) for n in ("Ivey PMI", "Employment Index", "Prices Index")]
    werte = {}
    for z in zeilen[1:]:
        monat, jahr = z[0].split("/")
        zahlen = tuple(float(z[i]) for i in spalten)
        if not all(0 <= v <= 100 for v in zahlen):
            raise ValueError("Werte ausserhalb von 0 bis 100")
        werte["%04d-%02d" % (int(jahr), int(monat))] = zahlen
    if len(werte) < 12:
        raise ValueError("weniger als 12 Monate in der Tabelle")
    return werte


def ivey():
    neu = ivey_seite(laden(IVEY_SEITE).decode("utf-8", "replace"))
    with open(IVEY_CSV, encoding="utf-8-sig", newline="") as f:
        kopf, *zeilen = list(csv.reader(f))
    alt = {z[0]: z for z in zeilen}
    dazu, geaendert = [], []
    for monat, zahlen in sorted(neu.items()):
        if monat not in alt:
            dazu.append(monat)
        elif tuple(float(x) for x in alt[monat][1:4]) != zahlen:
            geaendert.append(monat)
        else:
            continue
        alt[monat] = [monat] + ["%.1f" % v for v in zahlen] + ["aktuell"]
    if not dazu and not geaendert:
        return "Ivey: unveraendert (bis %s)" % max(alt)
    if not os.path.exists(IVEY_CSV + ".vor-auto"):
        shutil.copy2(IVEY_CSV, IVEY_CSV + ".vor-auto")
    with open(IVEY_CSV + ".teil", "w", encoding="utf-8", newline="") as f:
        schreiber = csv.writer(f, lineterminator="\n")
        schreiber.writerow(kopf)
        schreiber.writerows(alt[m] for m in sorted(alt))
    os.replace(IVEY_CSV + ".teil", IVEY_CSV)
    return "Ivey: neu %s, revidiert %d Monate" % (", ".join(dazu) or "-", len(geaendert))


def alles():
    """Beide Quellen holen. Ein Fehler bei einer Quelle haelt die andere nicht auf."""
    meldungen = []
    for name, holen in (("CFIB", cfib), ("Ivey", ivey)):
        try:
            meldungen.append(holen())
        except Exception as fehler:
            meldungen.append("%s: FEHLER, alter Stand bleibt (%s: %s)" % (name, type(fehler).__name__, str(fehler)[:120]))
    return meldungen


if __name__ == "__main__":
    print("\n".join(alles()))
