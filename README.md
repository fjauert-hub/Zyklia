# Zyklia

Schlichtes Zyklus-Tagebuch als Web-App (PWA) im gleichen Stil wie Chronika, Kochkompass, Lingora und Rhythmo.
Nur Tracking und Übersicht: keine Empfehlungen, keine Erinnerungen, keine Verbindung zu Cloudflare oder anderen Diensten.

## Funktionen

- **Heute:** Zyklus-Ring mit Zyklustag und Phase, wann die nächste Periode zu erwarten ist (mit Spanne aus deinen bisherigen Zyklen), Blutung mit einem Tipp eintragen (Keine, Schmier, Leicht, Mittel, Stark), kurze biologische Beschreibung der aktuellen Phase
- **Kalender:** Monatsansicht mit eingetragener und erwarteter Periode, fruchtbarem Fenster und Eisprung (beides geschätzt, abschaltbar); jeden Tag antippen und eintragen
- **Verlauf:** Durchschnittliche Zyklus- und Periodenlänge, kürzester bis längster Zyklus, alle Zyklen als Balken; frühere Perioden nachtragen
- **Mehr:** Ausgangswerte, Anzeige von Eisprung und fruchtbarem Fenster, Sync, Sicherung als Datei, „So rechnet Zyklia“ mit Quellen

## So rechnet Zyklia

- Zyklustag 1 = erster Blutungstag. Schmierblutung allein beginnt keine neue Periode; ein einzelner fehlender Tag innerhalb einer Periode wird überbrückt.
- Nächste Periode = Durchschnitt der letzten bis zu 6 Zyklen (15–60 Tage). Vorher gelten die Ausgangswerte (Standard: 28 Tage Zyklus, 5 Tage Periode).
- Eisprung (geschätzt) = 13 Tage vor der erwarteten nächsten Periode, weil die Lutealphase vergleichsweise konstant ist (Ø 12,4 Tage, Bull et al. 2019).
- Fruchtbares Fenster = 5 Tage vor dem Eisprung plus Eisprungtag (Wilcox et al. 1995).
- Ist die Periode überfällig, zeigt Zyklia das neutral an und schätzt keine Phasen für den Folgezyklus.

Alle Werte außer den eingetragenen Blutungstagen sind Schätzungen und nicht zur Verhütung geeignet.

## Quellen

- Bull et al. (2019): Real-world menstrual cycle characteristics of more than 600,000 menstrual cycles. *npj Digital Medicine* – https://pmc.ncbi.nlm.nih.gov/articles/PMC6710244/
- Wilcox, Weinberg & Baird (1995): Timing of sexual intercourse in relation to ovulation. *NEJM* – https://www.nejm.org/doi/full/10.1056/NEJM199512073332301
- Wilcox, Dunson & Baird (2000): The timing of the "fertile window" in the menstrual cycle. *BMJ* – https://www.bmj.com/content/321/7271/1259
- ACOG Committee Opinion 651: Menstruation in Girls and Adolescents – https://pubmed.ncbi.nlm.nih.gov/26595586/
- FIGO-Normwerte (Munro et al. 2018), MSD Manual – https://www.msdmanuals.com/professional/multimedia/table/normal-menstrual-parameters
- StatPearls: Physiology, Menstrual Cycle – https://pubmed.ncbi.nlm.nih.gov/29763196/

## Daten & Sync

- Gespeichert im Browser (`localStorage`, Schlüssel `zy.v1`).
- Optionaler Sync über eine JSON-Datei in einem **privaten** GitHub-Repo (z. B. `zyklia-daten`, Datei `zyklia-daten.json`) mit Fine-grained Token („Contents: Read and write“, nur dieses Repo). Öffentliche Repos lehnt Zyklia ab.
- Jeder Tag wird einzeln zusammengeführt (neuere Änderung gewinnt), Löschungen über Löschvermerke. Jeder Sync ist ein Commit, „Frühere Stände“ holt alte Versionen zurück.
- Export und Import als JSON-Datei.

## Technik

Statische Seite ohne Build-Schritt (`index.html`, `style.css`, `icons.js`, `engine.js`, `sync.js`, `app.js`), Service Worker mit Network-first und Hinweis bei neuer Version. Bei Änderungen `CACHE` in `sw.js` und `VERSION` in `app.js` hochzählen.
