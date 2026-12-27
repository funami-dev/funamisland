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
  tree({ x: -0.8, y: -0.6, size: 1.15, seed: 11 }),
];
```

`x` zeigt nach Osten, `y` nach Süden, eine Einheit ist eine Kachel (32 × 16 Pixel).

## Neues Objekt

Eine Funktion in `src/objects/`, die ein Objekt mit bis zu drei Methoden zurückgibt:

| Methode | Wann | Wofür |
| --- | --- | --- |
| `still(g, env)` | bei Drehung oder neuer Tageszeit | Unbewegtes: Boden, Wände, Stämme |
| `shadow(g, env)` | jedes Bild | Schattenwurf mit `g.cast()` |
| `live(g, env)` | jedes Bild | Bewegtes: Halme, Laub |

`env` enthält `time`, `travel` (Weg des Windes) und `wind` (0 bis 1). Gezeichnet wird in
Weltkoordinaten mit `g.quad()`, `g.ball()` und `g.put()`. Die vier Ansichten, Verdeckung, Licht,
Konturen und Tageszeit ergeben sich daraus von selbst. Farben kommen als Rampe aus `src/palette.js`.
