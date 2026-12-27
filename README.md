# Funamisland

Isometrische Pixelwelt im Browser, in vier Stufen drehbar. Kein Build-Schritt, keine Abhängigkeiten.

## Starten

ES-Module brauchen einen Webserver, ein Doppelklick auf `index.html` reicht nicht:

```
python3 -m http.server 8000
```

Dann http://localhost:8000 öffnen.

Steuerung: Ziehen, Pfeiltasten oder `WASD` verschiebt, `Q`/`E` dreht, Mausrad, zwei Finger oder `+`/`-` zoomt.
Ein Klick auf die Karte springt an die Stelle.

## Welt

Die Welt besteht aus 9 × 9 Feldern zu je 12 × 12 Kacheln. `generate(seed)` in `src/world.js` würfelt sie,
derselbe Startwert ergibt immer dieselbe Welt. Der Browser merkt sich den letzten Startwert.

Feldarten stehen in `KINDS`: `wiese`, `hain`, `wald`, `hof`, `dorf` und `start` (das Mittelfeld mit dem ersten
Haus). Eine neue Art ist eine Funktion, die ein Feld relativ zu seiner Mitte beschreibt. `trees` und `houses`
stehen fest, `grove` ist die Zahl zufällig verteilter Bäume:

```js
allee: (r) => ({ flowers: 0.2, trees: [{ x: -3, y: 0, seed: 11 }, { x: 3, y: 0, seed: 12 }], grove: 2 }),
```

`x` zeigt nach Osten, `y` nach Süden, eine Einheit ist eine Kachel (32 × 16 Pixel).

## Fluss, See und Wege

`src/terrain.js` legt das Gelände als Abstandsfelder an: `land.water(x, y)` und `land.path(x, y)` sind negativ
im Wasser oder auf dem Weg und geben sonst den Abstand zum Rand in Kacheln an. Neue Objekte können damit
prüfen, ob ihr Platz frei ist.

Reihenfolge beim Würfeln: Fluss und See, Häuser auf trockenem Grund, Wege von jeder Haustür zum Wegenetz
(kürzester Weg nach Dijkstra), Brücken an den Querungen, danach Bäume, Felsen und Seerosen in die Lücken.

Wellen, Uferschaum und Spiegelung entstehen pro Bild in `Raster.water()`, der Wasserfall in `Raster.fall()`.

## Bewohner und Tiere

Alle Bewegungen folgen allein aus der Uhr (`env.time`), es gibt keinen gespeicherten Zustand.

- `villager({ route, step })` pendelt zwischen zwei Haustüren. `land.route(vonTür, zuTür)` liefert den Weg.
  Abends gehen die meisten schlafen, einige sind mit Laterne unterwegs.
- `ducks({ x, y, radius, adults, chicks })` zieht Runden auf dem See.
- `fireflies({ x, y, count })` leuchtet zwischen etwa 20 und 5 Uhr.

Figuren sind Pixelbilder aus Textzeilen, gezeichnet mit `sprite()` aus `src/sprite.js`.

## Neues Objekt

Eine Funktion in `src/objects/`, die ein Objekt mit `x`, `y`, `r` (Radius), `h` (Höhe)
und den Methoden zurückgibt, die es braucht:

| Methode | Wann | Wofür |
| --- | --- | --- |
| `still(g, env)` | wenn es neu ins Bild kommt | Unbewegtes: Boden, Wände, Stämme |
| `shadowStill(g)` | wenn die Schattenkarte nachrückt | Schatten von Unbewegtem |
| `shadow(g, env)` | jedes zweite Bild | Schattenwurf mit `g.cast()` und `g.castQuad()` |
| `update(env)` | jedes Bild, auch außerhalb des Ausschnitts | eigene Position `x`, `y` nachführen |
| `lampsLive(env)` | nachts jedes Bild | bewegte Lampen, Format wie `lamps` |
| `lamps(env)` | bei neuer Tageszeit | Liste der Lampen: `{ p: Ort, n: Richtung, r: Reichweite }` |
| `live(g, env)` | jedes Bild | Bewegtes: Halme, Laub |

`env` enthält `time`, `travel` (Weg des Windes), `wind` (0 bis 1),
`hour` (Uhrzeit) und `calm` (reduzierte Bewegung gewünscht). Gezeichnet wird in
Weltkoordinaten mit `g.quad()`, `g.ball()` und `g.put()`. Die vier Ansichten, Verdeckung, Licht,
Konturen und Tageszeit ergeben sich daraus von selbst. Farben kommen als Rampe aus `src/palette.js`.

## Haus

| Angabe | Bedeutung |
| --- | --- |
| `x`, `y`, `w`, `d` | Mitte, Breite (Ost-West) und Tiefe (Nord-Süd) in Kacheln |
| `floors` | Anzahl der Stockwerke |
| `roof` | `'tile'` (rote Ziegel) oder `'slate'` (Schiefer) |
| `front` | Seite mit der Tür: `'south'`, `'north'`, `'east'`, `'west'` |
| `ridge` | First Ost-West (`'x'`) oder Nord-Süd (`'y'`) |
| `smoke` | raucht der Schornstein? |
| `seed` | andere Verteilung von Fenstern, Streben und Lichtzeiten |
