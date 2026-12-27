# Funamisland

Isometrische Pixelwelt im Browser, in vier Stufen drehbar. Kein Build-Schritt, keine Abhängigkeiten.

## Starten

ES-Module brauchen einen Webserver, ein Doppelklick auf `index.html` reicht nicht:

```
python3 -m http.server 8000
```

Dann http://localhost:8000 öffnen.

Steuerung: `Q`/`E`, Pfeiltasten oder Wischen dreht, Mausrad oder `+`/`-` zoomt.

## Welt bauen

`src/world.js` ist eine Liste von Funktionsaufrufen:

```js
export const world = [
  grass({ w: 12, d: 12, seed: 4 }),
  tree({ x: -3.3, y: -0.6, size: 1.1, seed: 11 }),
  house({ x: 2.1, y: -1.5, w: 4.2, d: 3.2, floors: 2, roof: 'tile', front: 'south', seed: 3 }),
];
```

`x` zeigt nach Osten, `y` nach Süden, eine Einheit ist eine Kachel (32 × 16 Pixel).

## Neues Objekt

Eine Funktion in `src/objects/`, die ein Objekt mit bis zu vier Methoden zurückgibt:

| Methode | Wann | Wofür |
| --- | --- | --- |
| `still(g, env)` | bei Drehung oder neuer Tageszeit | Unbewegtes: Boden, Wände, Stämme |
| `shadow(g, env)` | jedes Bild | Schattenwurf mit `g.cast()` und `g.castQuad()` |
| `lamps(env)` | bei Drehung oder neuer Tageszeit | Liste der Lampen: `{ p: Ort, n: Richtung, r: Reichweite }` |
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
| `seed` | andere Verteilung von Fenstern, Streben und Lichtzeiten |
