# Landwirtschaft: Plan

Stand: Schritt 1 (Erprobung), Schritt 2 (Kern) und Schritt 3 (Pflege und Ernte) sind gebaut. Schritt 4 (Leben) ist offen.

Anders als geplant: Regen wässert die Felder nicht, das macht nur das Fass. Die Hofkasse bekommt Taler beim Abladen am Silo und beim Müller. Anhänger bringen Korn zur Mühle, nicht ins Dorf; ob eine Mühle erreichbar ist, hängt von der Insel ab, mindestens eine ist es auf allen geprüften.

## Ziel

Ein großes Gut, auf dem man selbst mit Traktor und Mähdrescher arbeitet: pflügen, säen, pflegen, ernten, abliefern. Es bleibt beim Ton des Spiels: keine Aufgaben, keine Schulden, nichts verdorrt oder verfault. Wer nur mitfahren oder zusehen will, kann das.

## Das Gut

- Eins je Insel, 40 x 30 Kacheln. Geprüft auf 105 Inseln: Überall findet sich ein Platz, kein Haus und kein Garten muss dafür weichen.
- Oben der Hofplatz: offene Maschinenhalle, Silo mit Füllanzeige, Wassertank, Misthaufen, Feldweg zum Wegenetz.
- Darunter drei Felder zu je 12 x 18 Kacheln, rundum ein Streifen zum Wenden. Ein Feld ist damit gut siebenmal so groß wie ein heutiger Acker. Die kleinen Höfe bleiben, wie sie sind.
- Das Gut wird nach allem anderen platziert. Häuser behalten so ihre Nummern, und Spieler auf bestehenden gemeinsamen Inseln ihr Zuhause. Nur Bäume und Wiese an der Stelle weichen. Weltfassung 12 wird 13, der Server vermisst alte Inseln neu.

## Felder

Jedes Feld besteht aus Zellen von einer Kachel, zusammen 648. Jede Zelle hat einen Zustand:

Stoppeln -> gepflügt -> gesät -> wächst (3 sichtbare Stufen) -> reif -> Stoppeln

- Sorten: Weizen, Raps (blüht gelb), Mais (höher als die Figur), Kartoffeln.
- Wachstum: zwei Spieltage (16 Minuten), es läuft auch weiter, wenn niemand da ist. Ohne Pflege wächst alles, nur langsamer.
- Pflege: Wasser (Regen oder Fass) beschleunigt, Mist bringt mehr Ertrag, Unkraut kostet etwas davon und lässt sich hacken.
- Im Winter ruht das Wachstum, Schnee liegt auf den Feldern.
- Beim ersten Besuch ist ein Feld reif, eins wächst, eins liegt in Stoppeln. So kann man jede Maschine sofort ausprobieren.

## Maschinen

| Maschine | Breite | Wofür |
|---|---|---|
| Traktor | | fährt allein oder mit Anbaugerät |
| Pflug | 2 | Stoppeln zu Furchen |
| Sämaschine | 3 | Sorte wählen, säen |
| Hacke | 3 | Unkraut |
| Wasserfass | 3 | wässern, am Tank füllen |
| Miststreuer | 3 | düngen |
| Anhänger | | Ernte zum Silo, zur Mühle oder ins Dorf bringen |
| Mähdrescher | 3 | ernten; Korn in den Tank, Stroh bleibt liegen |
| Ballenpresse | 3 | Stroh zu runden Ballen |

Alle Maschinen stehen von Anfang an in der Halle. Kaufen muss man nichts.

## Fahren

- Hingehen, „Einsteigen“. Tasten lenken wie beim Laufen, auf dem Handy tippt man das Ziel an.
- Traktor bis 5 Kacheln je Sekunde, mit Gerät im Boden 2,5. Räder drehen sich, Erde und Spreu fliegen, der Auspuff raucht, abends brennt Licht.
- Gerät wechseln: in der Halle daneben halten, „Ankuppeln“.
- „Bahn fahren“: Die Maschine zieht die angefangene Bahn allein bis zum Feldende und wendet. Das macht große Felder auf dem Handy angenehm. Lenken unterbricht sofort.
- Maschinen fahren nicht durch Bäume, Zäune, Häuser, Wasser oder Figuren. Brücken sind zu schmal für sie. Zu Fuß schiebt man Halme beiseite.
- Festgefahren gibt es nicht: „Zur Halle“ stellt die Maschine zurück.

## Ernte

- Der Mähdrescher füllt seinen Korntank, daneben fährt jemand mit Anhänger, oder man lädt am Silo ab.
- Silo: gehört allen auf der Insel. Die Hofleute geben dafür Taler.
- Der Geldbeutel bleibt klein (heute 10 Taler). Für Erntetaler gibt es eine Hofkasse, mit der man Farben und Schmuck für die Maschinen aussucht. Kein Muss, keine Preisleiter.
- Mühle und Bäckerei bekommen Mehl: Nach einer Weizenernte liegt dort Kuchen in der Auslage.
- Mais und Kartoffeln kommen auch in den eigenen Korb und in die Suppe.

## Zusammen spielen

- Das Gut gehört allen gemeinsam. Alle sehen dieselben Felder und Maschinen.
- Wer einsteigt, fährt; auf Traktor und Mähdrescher passt ein zweiter mit.
- Der Server merkt sich Zellen, Standort und Ladung der Maschinen. Er prüft Tempo, Abstand und ob das richtige Gerät am Traktor hängt. Gemeldet werden bearbeitete Zellen gebündelt, nicht jede einzeln.
- Verlässt jemand die Insel, bleibt die Maschine stehen und ist frei.
- Allein liegt der Stand im Browser.

## Leben auf dem Gut

- Ein Bauernpaar wohnt dort. Liegt ein Feld lange unbearbeitet, fährt tagsüber einer von beiden selbst eine Runde, aber nur, wenn niemand die Maschine will.
- „Kannst du mir helfen?“ nach einem Gruß: Er übernimmt das nächste Feld.
- Karteikarten für Felder („Raps, blüht, trocken“), Maschinen und Silo; Felder in ihren Farben auf der Karte.
- Rehe und Wildschweine meiden fahrende Maschinen, Möwen folgen dem Pflug.

## Technik

- `src/estate.js` Regeln: Zellen, Wachstum, Bearbeitung, Ertrag, Prüfung von Nachrichten. Ohne Bild, läuft in Spiel und Server.
- `src/drive.js` Fahrverhalten: Lenken, Wenden, Gerät nachziehen, Zusammenstöße auf dem vorhandenen Raster.
- `src/objects/estate.js` Halle, Silo, Felder; `src/objects/machines.js` Fahrzeuge aus bewegten Flächen wie Fähre und Händlerboot, frei drehbar.
- Felder ändern sich laufend, heutige Äcker liegen fest im Grafikspeicher. Neu: je Feld Streifen, von denen nur die geänderten neu gebaut werden. Das ist das größte technische Wagnis und wird als Erstes erprobt.

## Reihenfolge

1. **Erprobung:** ein Feld mit wechselnden Zellen und ein fahrender Traktor; Bildzeit gegen heute messen.
2. **Kern:** Gut auf jeder Insel, Traktor, Pflug, Sämaschine, Mähdrescher, Silo, allein und zusammen.
3. **Pflege und Ernte:** Hacke, Wasser, Mist, Anhänger, Ballen, Taler, Mehl.
4. **Leben:** Bauernpaar, Helfer, Geräusche, Karte, Tiere, Handbuch.

Jeder Schritt endet spielbar auf dem Arbeitszweig. Öffentlich wird es erst nach ausdrücklicher Freigabe.

## Prüfung

- **Regeln:** jede Bearbeitung in jedem Zustand, Wachstum über Pausen, Regen und Winter, kaputte Speicherstände.
- **Welt:** Gut auf mindestens 100 Inseln: frei, eben, mit Anschluss ans Wegenetz, jede Halle befahrbar, Häuser behalten Nummer und Ort.
- **Fahren:** Zufallsfahrten über viele Inseln; nie durch Hindernisse, nie gefangen; „Bahn fahren“ bearbeitet jede Zelle eines Felds.
- **Server:** zwei greifen gleichzeitig nach einer Maschine, Verbindungsabbruch am Steuer, gefälschte Nachrichten (zu schnell, falsches Gerät, fremdes Feld), Nachrichtengröße.
- **Gleichlauf:** zwei Browser zeigen dieselben Zellen und Maschinen.
- **Bild und Bedienung:** kompletter Kreislauf im Browser, Computer und Handygröße, alle vier Jahreszeiten, Tag und Nacht, alle vier Blickrichtungen.
- **Tempo:** Bildzeit mit drei reifen Feldern höchstens 10 % über der heutigen Dorfansicht.
- **Bestehendes:** alle vorhandenen Testdateien.

Nicht prüfbar von hier: echte Handys, Safari und Firefox.
