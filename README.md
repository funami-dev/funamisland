# Funamisland

Isometrische Pixelwelt im Browser, in vier Stufen drehbar. Allein läuft sie ohne Build-Schritt und ohne Abhängigkeiten.

## Starten

ES-Module brauchen einen Webserver, ein Doppelklick auf `index.html` reicht nicht:

```
python3 -m http.server 8000
```

Dann http://localhost:8000 öffnen. Der Browser braucht WebGL 2.

Steuerung: Antippen, Pfeiltasten oder `WASD` lassen die Figur laufen, Ziehen schaut sich um, `Q`/`E` dreht, Mausrad, zwei Finger oder `+`/`-` zoomt.

In den Ecken sitzen vier kleine Bedienelemente: oben links das Menü (Figur, Zusammen spielen, Ton, neue Welt), oben rechts Karte und Zoom, unten links die Uhr mit Tageszeit, Wind, Wetter und Jahreszeit, unten rechts die Drehung. Es ist immer nur ein Kasten offen; `Esc` oder ein Tipp in die Welt schließt ihn, nur die Karte bleibt offen.
Ein Klick auf die Karte springt an die Stelle.

Ausführlicher steht alles im [Entwicklerhandbuch](docs/Funamisland-Entwicklerhandbuch.pdf): Aufbau des Codes, Anleitungen, Funktionen.

## Testen

```
npm install
npm test             # unter einer halben Minute
INSELN=40 npm test   # 40 weitere Inseln
```

Die Tests in `test/` erzeugen Inseln, laufen sie ab, spielen ganze Tage durch und starten den Server lokal. Bild, Ton und Bedienung prüfen sie nicht.
Ändert sich die Insel, verlangt `insel.test.js` eine höhere Fassung `WORLD` und nennt die neue Prüfsumme.

## Welt

Die Welt ist eine Insel im Meer, angelegt auf 19 × 19 Feldern zu je 12 × 12 Kacheln. `generate(seed)` in `src/world.js` würfelt sie,
derselbe Startwert ergibt immer dieselbe Welt. Der Browser merkt sich den letzten Startwert.

`src/plan.js` legt die Siedlung an: zwei Dörfer um ihre Marktplätze, auf jeder Seite des Flusses eines, dazu drei bis vier Höfe, Hafen und Leuchtturm.
Das erste Dorf (`land.towns[0]`) hat Hafen, Rathaus und Schmiede. Jedes Dorf hat einen Namen, der unten links erscheint, sobald man dort ist. Märkte, Gasthäuser und Nachtwächter gibt es je Dorf (`parts` in `src/routine.js`).
`fits(x, y, w, d)` prüft, ob ein Bauplatz frei, trocken und eben ist, `add(gebäude)` belegt ihn. Den Rest füllen
Felder der Wildnis; ihre Arten stehen in `KINDS` in `src/world.js` (`flowers` = Blumen je Kachel, `grove` = Bäume).

`x` zeigt nach Osten, `y` nach Süden, eine Einheit ist eine Kachel (32 × 16 Pixel).

## Küste

`land.coast(x, y)` ist der Abstand zur Wasserlinie, `land.steep(x, y)` sagt, ob dort Strand (0) oder Klippe (1)
ist, `land.height(x, y)` liefert die Höhe zwischen Wiese (0) und Meer (`-SEA`). Gebaut wird nur auf ebenem Land:
`land.inland(x, y)` muss dafür größer als der Platzbedarf sein. Höhe und Breite der Küste stehen als `SEA`,
`BEACH` und `CLIFF` in `src/terrain.js`.

## Fluss, See und Wege

`src/terrain.js` legt das Gelände als Abstandsfelder an: `land.water(x, y)` und `land.path(x, y)` sind negativ
im Wasser oder auf dem Weg und geben sonst den Abstand zum Rand in Kacheln an. Neue Objekte können damit
prüfen, ob ihr Platz frei ist.

Der Fluss entspringt auf der Insel und fällt an einer Klippe ins Meer.

Reihenfolge beim Würfeln: Küste, Fluss und See, Siedlung, die Landstraße zwischen den Dörfern, Wege von jeder Haustür zum nächsten Weg
(kürzester Weg nach Dijkstra), Brücken an den Querungen, danach Bäume, Felsen und Seerosen in die Lücken.

Wellen, Uferschaum, Spiegelung und Wasserfall berechnet der Shader `COMPOSE` in `src/shaders.js`.

## Bewohner und Tiere

Bewegungen folgen allein aus der Uhr (`env.time`). Nur Bewohner und Fischerboote merken sich, wo sie gerade sind.

- `villager({ route, step })` pendelt zwischen zwei Haustüren. `land.route(vonTür, zuTür)` liefert den Weg.
  Abends gehen die meisten schlafen, einige sind mit Laterne unterwegs.
- `ducks({ x, y, radius, adults, chicks })` zieht Runden auf dem See.
- `fireflies({ x, y, count })` leuchtet zwischen etwa 20 und 5 Uhr.

**Wilde Tiere:** `src/fauna.js` sucht ihnen Reviere und freie Wege, `src/objects/wild.js` zeichnet und bewegt sie. Sie reagieren auf niemanden.
Ihr Ort folgt aus der gemeinsamen Uhr der Insel, darum sehen alle Spieler dieselben Tiere an derselben Stelle. Beim Überfahren erscheint nur der Name.

- Je Insel ein Rudel aus drei Wölfen. Es lagert, wo Baumkronen es aus allen vier Blickrichtungen verdecken (`veiled()`).
- Eine oder zwei Rotten Wildschweine: je ein Keiler, vier Bachen, sieben Frischlinge.
- Höchstens zwei Gruppen Rehe an Waldrändern.
- Eichhörnchen und Vögel (Spatz, Amsel, Blaumeise, Rotkehlchen) am Tag, Igel nur nachts, Frösche am Ufer, Maulwürfe in ihren Hügeln. Igel und Frösche fehlen im Winter.

Figuren sind Pixelbilder aus Textzeilen, gezeichnet mit `sprite()` aus `src/sprite.js`.

## Neues Objekt

Eine Funktion in `src/objects/`, die ein Objekt mit `x`, `y`, `r` (Radius), `h` (Höhe)
und den Methoden zurückgibt, die es braucht:

| Methode | Wann | Wofür |
| --- | --- | --- |
| `build(b)` | einmal pro Welt | Unbewegtes und alles, was nur im Wind schwankt |
| `live(g, env)` | jedes Bild | Bewegtes: `g.put()` (ein Pixel), `g.ball()` und `g.quad()` |
| `shadow(g, env)` | jedes Bild | Schatten von Bewegtem mit `g.cast()` |
| `update(env)` | jedes Bild, auch außerhalb des Ausschnitts | eigene Position `x`, `y` nachführen |
| `lamps(env)` | bei neuer Tageszeit | Liste der Lampen: `{ p: Ort, n: Richtung, r: Reichweite }` |
| `lampsLive(env)` | nachts jedes Bild | bewegte Lampen, Format wie `lamps` |

In `build(b)` stehen `b.addQuad()` (Fläche, einfarbig oder mit Bild aus einer Funktion), `b.addBall()`,
`b.addLeaf()` und `b.addBlade()` bereit, beschrieben in `src/scene.js`. Flächen und Kugeln
werfen ihren Schatten von selbst.

`env` enthält `time`, `travel` (Weg des Windes), `wind` (0 bis 1),
`hour` (Uhrzeit), `day` (Tage seit dem Start) und `calm` (reduzierte Bewegung gewünscht). Die vier Ansichten, Verdeckung, Licht,
Konturen und Tageszeit ergeben sich von selbst. Farben kommen als Rampe aus `src/palette.js`.

## Grafik

Gezeichnet wird auf der Grafikkarte, in niedriger Auflösung und ohne Glättung:

1. `src/scene.js` sammelt beim Bau der Welt alles Unbewegte in Puffern, geordnet nach Feldern.
2. `src/gpu.js` zeichnet pro Bild die sichtbaren Felder und die bewegten Figuren: erst die Schattenkarte (sie reicht 64 Kacheln weit und folgt dem Bildausschnitt),
   dann Rampe, Helligkeit und Tiefe je Pixel, dann den Lampenschein.
3. Der Shader `COMPOSE` macht daraus Farben: Schatten, Wolken, Konturen, Wasser, Dithering, Tageszeit.

Wind, Flattern und Böen berechnen die Shader in `src/shaders.js`. Die Kamera steht in `src/camera.js`.

## Tag und Wetter

Die Uhr läuft von selbst, ein Tag dauert acht Minuten (`HOURS` in `src/main.js`). Wer im System reduzierte Bewegung
eingestellt hat, startet mit stehender Uhr. Die Wetterlagen stehen in `WEATHER` in `src/weather.js`:

| Wert | Bedeutung (0 bis 1) |
| --- | --- |
| `cover` | Bewölkung: weiches Licht, matte Farben |
| `rain` | Regen, Pfützen, Ringe auf dem Wasser, Schirme |
| `fog` | Nebel in Bodennähe |
| `storm` | hohe Wellen, auffrischender Wind, Wetterleuchten |

`forecast(stunden, seed)` sagt die Lage im Modus „Auto“ voraus. Objekte lesen den aktuellen Himmel aus `env.sky`.

## Jahreszeiten

Jede Insel beginnt im Sommer, nach zwei Spieltagen (`DAYS` in `src/season.js`, 16 Minuten) folgt die nächste Jahreszeit. `seasonAt(stunden)` rechnet sie aus der Uhr, auf einer gemeinsamen Insel ist sie also für alle gleich. Allein lässt sie sich im Kasten der Uhr umstellen.

| Wert in `env.season` | Bedeutung (0 bis 1) |
| --- | --- |
| `bloom` | Obstbäume und Krokusse blühen |
| `turn` | Herbstfärbung, jeder Baum zu seiner Zeit |
| `bare` | kahle Bäume |
| `snow` | Schneedecke; ab 0,5 schneit es statt zu regnen |

Die Shader bekommen dieselben Werte als `year`. `snowy()` in `src/shaders.js` entscheidet, wo Schnee liegen bleibt.

## Wer ist das?

Zeigt die Maus auf etwas, erscheint ein Kärtchen; am Handy lange drücken. Bei Bewohnern stehen dort Name, Beruf, was sie gerade tun, wo sie wohnen und wie gut man sich kennt.

- `src/people.js` vergibt Namen und Berufe (`introduce`) und schreibt die Texte. Sie folgen aus dem Startwert, alle sehen also dieselben Leute.
- `src/inspect.js` findet, was unter dem Zeiger liegt (`under`), und beschreibt es (`describe`).
- Orte in `src/routine.js` bringen ihre Worte mit: `say: ['auf dem Markt', 'auf dem Weg zum Markt']`.
- Begegnungen zählt `acquaintances()`, höchstens eine je Spieltag. Sie bleiben im Browser, der Server erfährt davon nichts.

## Soziales Leben

Bewohner sind verheiratet, Geschwister, befreundet oder gehen sich aus dem Weg. Freunde besuchen sich, Paare gehen abends zusammen aus, und wer sich unterwegs trifft, bleibt stehen und redet.

- `src/social.js` stiftet Beziehungen (`relate`), verabredet Besuche (`date`) und lässt Leute stehen bleiben (`mingle`, Teil des Takts in `routine.js`).
- `src/talk.js` enthält alle Sätze. `topics` sammelt, was gerade passt: Wetter, Vorhersage, Beruf, Fähre, Klatsch. `chatter` sagt, wer in diesem Moment was sagt.
- Neue Sätze kommen in die Listen oben in `talk.js`, höchstens 60 Zeichen. Jedes Thema in `topics` braucht eine eigene Nummer.
- Zu sehen sind höchstens drei Sprechblasen im Umkreis von elf Kacheln (`HEARD`, `VOICES` in `main.js`).

Antippen grüßt einen Bewohner, die Figur geht dafür zu ihm hin. `reply` in `src/greet.js` wählt die Antwort nach Bekanntschaft: fremd, vom Sehen, bekannt, gut bekannt. Gute Bekannte winken, wenn man vorbeikommt.
Gruß, Antwort und Winken gibt es nur auf dem eigenen Bildschirm. Niemand bleibt dafür stehen, sonst sähen andere ihn woanders.

## Feste

Jeder Spieltag hat seinen Anlass: Markttag, Musikabend, Erntefest oder Winterfest. Unter der Uhr steht, was heute los ist.

- `src/feast.js` ist der Kalender: `CALENDAR` nennt je Jahreszeit ihre Tage, `FEASTS` die Uhrzeiten. Er folgt nur aus Tag und Jahreszeit, auf einer gemeinsamen Insel feiern also alle zugleich.
- `festive` in `src/routine.js` legt das Fest über den Tagesablauf. Bei Regen geht es ins Gasthaus, im Schnee wird draußen weitergefeiert.
- `src/objects/feast.js` zeichnet den Schmuck auf dem Marktplatz, die Weisen stehen als Noten in `TUNES` in `src/sound.js`.

## Spuren im Schnee

`src/tracks.js` merkt sich Fußabdrücke von Spielern und Bewohnern in der Nähe. Sie halten zweieinhalb Minuten, bei Schneefall nur etwa eine halbe, und verschwinden bei Tauwetter.
Jeder sieht nur Spuren, die entstanden sind, seit er zuschaut. Die Formel in `cover` muss zu `snowy()` in `src/shaders.js` passen.

**Fährten wilder Tiere:** Die Wege der Tiere folgen aus der Uhr der Insel. `walks()` und `footfalls()` in `src/objects/wild.js` rechnen daraus, wo sie zuletzt gelaufen sind.
Darum liegen die Fährten der letzten sechs Minuten schon da, wenn man hinkommt, und alle sehen dieselben. Jede Art hat eine eigene Form (`SHAPES`):
Pfoten, Hufe, Vogelfüße oder die Sprünge der Eichhörnchen. Beim Überfahren steht dort zum Beispiel „Fährte: Wolf“.

## Hunde und Katzen

In jedem Dorf leben fünf Tiere, auf jedem Hof ein Hund (`src/pets.js`, `src/objects/pet.js`). Sie streifen zwischen Haustüren umher und schlafen nachts im eigenen Haus. Wo sie sind, folgt allein aus der Uhr, alle Mitspieler sehen sie also am selben Ort.
Antippen heißt streicheln: Die Figur kniet sich daneben (`petIt` und `crouch` in `main.js`), Katzen schnurren, gute Bekannte rollen sich auf den Rücken.
Läuft ein Hund mit, kann man im Freien Stöckchen werfen (`src/play.js`, Knopf oder Taste T). `aim` sucht eine Stelle, die der Hund erreicht, `fetch` in `pet.js` schickt ihn hin und zurück.
Ein waches Tier läuft nach dem Streicheln eine Weile mit, manche tun das auch von selbst. Läuft es von selbst mit, sieht das nur, wem es folgt; danach kehrt es an die gemeinsame Stelle zurück (`stroll`).

Gestreichelte Tiere und das Spiel mit dem Stöckchen sehen auf gemeinsamen Inseln alle. Jede Handlung geht als `tier` zum Server und gilt erst, wenn sie von dort zurückkommt, auch beim Absender (`withPet`, `petEvent`). So sehen alle dieselbe Reihenfolge, und jeder Browser rechnet den Weg des Tieres selbst. Spielen mehrere mit einem Hund, bringt er das Stöckchen reihum (`leader`, `team`).
Tiere werden mit einem eigenen Würfel verteilt und zählen nicht zum Fingerabdruck der Insel.

## Spielfigur

| Datei | Was |
| --- | --- |
| `src/look.js` | Aussehen: `PARTS` listet alles Einstellbare, `figure(look)` baut die Pixelbilder |
| `src/builder.js` | Baukasten-Dialog, entsteht aus `PARTS` |
| `src/walk.js` | Lauffläche: Hindernisse, Höhe, Wegsuche (`find`) und Antippen (`pick`) |
| `src/objects/player.js` | die Figur in der Welt; `go()` läuft in eine Richtung, `walkTo()` zu einem Ziel |

Ein Aussehen ist ein Objekt aus Zahlen und einem Namen. `cleanLook()` prüft es, auch wenn es von außen kommt.
Wer etwas Neues mit einem Hindernis in die Welt stellt, trägt es in `walk.js` ein.

## Zusammen spielen

„Zusammen“ macht aus der aktuellen Insel eine gemeinsame und erzeugt einen Einladungslink (`?insel=…`). Wer ihn hat, kann mitspielen, höchstens 20 gleichzeitig, ohne Konto. Uhrzeit, Wetter und Jahreszeit laufen dort für alle gleich, die Regler dafür gibt es nur allein.

Der Server (`server/`) läuft bei Cloudflare: ein Worker nimmt Anfragen an, jede Insel ist ein eigenes Durable Object. Er kennt nur Startwert, Uhr und Mitspieler. Welt, Wetter und Bewohner rechnet jeder Browser selbst aus, sie hängen nur von Startwert und Uhr ab. Dafür gelten drei Regeln:

- Alles, was Standorte bestimmt, nimmt `sin`, `cos`, `hypot` usw. aus `src/exact.js`, nicht aus `Math`. Dessen Ergebnisse dürfen sich je Browser unterscheiden.
- Bewohner ändern ihren Zustand nur in `advance()` und `reset()`, nie abhängig von Bildrate oder `Math.random()`.
- `fingerprint()` in `src/walk.js` vergleicht die Insel mit der des Servers. Weicht sie ab, steht eine Warnung in der Konsole.

Ändert sich die Gestaltung der Welt oder die Lauffläche (auch durch Möbel), muss `WORLD` in `src/protocol.js` um eins steigen. Der Server vermisst bestehende Inseln dann neu.

Nachrichten und gemeinsame Regeln stehen in `src/protocol.js`. Der Server prüft Lauftempo, begehbare Stellen, Aussehen, Größe und Zahl der Nachrichten. Gespeichert werden Startwert, Beginn und Vermessung einer Insel, laufende Besuche und die Häuser der Spieler: Name, geheime Kennung, Einrichtung, Garten, Topf und noch nicht abgeholte Zettel.

Mit dem Knopf oben links oder der Eingabetaste sagt man etwas (`sag`): bis zu 80 Zeichen, sie stehen ein paar Sekunden als Sprechblase über der Figur. Der Server säubert den Text mit `cleanText`, bremst Dauerreden und reicht ihn an alle im Umkreis von `HEAR` Kacheln weiter. Gespeichert wird nichts davon.

```
npm install
npm run dev      # Spiel und Server lokal
npm run deploy   # bei Cloudflare bereitstellen
```

Die einfache Adresse `funamisland.vercel.app` ist ein Vercel-Projekt ohne eigenen Bau: `vercel.json` reicht die Seite von Cloudflare durch. Inseln und Verbindungen laufen von dort direkt zum Server (`SERVER` und `HOME` in `src/protocol.js`).

## Tagesablauf

`src/routine.js` legt fest, wer wo wohnt und wann was tut. Jede Rolle (`trader`, `farmer`, `fisher`, `townsfolk`,
`watchman`) ist eine Funktion `(hour, date, wet)`, die ein Ziel nennt: einen Ort oder eine Gruppe von Orten
(`market`, `pub`, `pier`), von denen ein freier gewählt wird. `villager` geht dann zu Fuß dorthin.
Springt die Uhr, spielt er den Tag ab 4 Uhr nach, damit alle dort sind, wo sie hingehören.

## Fähre

Zwei Fähren fahren auf einem Rundkurs um die Insel, von Dorf zu Dorf. Alle sechs Spielstunden (zwei Minuten) legt an jedem Steg eine an und bleibt 20 Sekunden.
Fähre antippen oder Taste F: einsteigen. An einem Steg steigt man genauso wieder aus, unterwegs geht das nicht. Zwölf Leute passen auf eine Fähre.

- `src/ferry.js` ist der Fahrplan, reine Rechnung aus Strecke und Uhr. Spiel und Server nutzen dieselbe Datei, deshalb sehen alle dieselbe Fähre, ohne dass ihre Position übertragen wird.
- `src/plan.js` sucht vor beiden Dörfern einen Strand für den Steg und legt die Strecke mit Abstand zur Küste (`survey`, `lane`, `track`). Findet sich keine, hat die Insel nur den Hafen.
- `ferryboat` in `src/objects/harbor.js` zeichnet das Boot und nennt die Sitzplätze.
- Fünf Bewohner je Dorf reisen (`traveller` in `src/routine.js`): einen Tag hinüber, Nacht im Gasthaus, am nächsten Tag zurück.
- Der Server prüft beim Ein- und Aussteigen, ob die Fähre gerade an diesem Steg liegt.
- Wer allein spielt und die Tageszeit anhält, kann trotzdem fahren: Die Fähren haben dann ihre eigene Uhr (`state.sail`).

## Gebäude und Boote

| Funktion | Datei | Was |
| --- | --- | --- |
| `house` | `house.js` | Fachwerkhaus, mit Strohdach Bauernhaus, mit drei Stockwerken Gasthaus |
| `church`, `plaza`, `well`, `stall`, `table` | `village.js` | Kirche, Marktplatz, Brunnen, Marktstand, Gasthaustisch |
| `shed` | `farm.js` | Scheune (`barn: true`) oder Fischerhütte |
| `museum` | `museum.js` | Museum mit Säulen, Aquarien und Sockeln |
| `smithy`, `bakery`, `shop`, `townhall` | `trades.js` | Schmiede mit offener Esse, Bäckerei mit Backofen, Laden, Rathaus |
| `watermill`, `cabin`, `greenhouse`, `ruin` | `outskirts.js` | Wassermühle am Fluss, Blockhaus, Gewächshaus, begehbare Burgruine |
| `windmill`, `acre`, `fence`, `hay`, `herd` | `farm.js` | Mühle, Acker, Koppel, Stroh, Vieh |
| `pier`, `boat`, `ferryboat`, `lighthouse`, `gulls`, `driftwood` | `harbor.js` | Steg, Ruder- und Segelboote, Fähre, Leuchtturm, Möwen, Treibholz |

Neue Gebäude entstehen aus dem Baukasten `src/kit.js`: `box` (Quader), `hall` (Halle mit Satteldach), `round`
(runder Turm), `spire` (Pyramidendach) und fertige Oberflächen wie `masonry`, `boards`, `shingles`. Gebaut wird
mit der Front nach vorn, `frame(x, y, richtung)` dreht alles an seinen Platz. Damit Wege die Tür finden, gibt ein
Gebäude `w`, `d`, `door` (Ort) und `out` (Richtung) zurück. `work` ist ein Arbeitsplatz im Freien, `rails` sind einzelne Mauerstücke, zwischen denen man hindurchgehen kann. Bewegte Flächen zeichnet `g.quad()` in `live`.

## Innenräume

`src/objects/room.js` gibt jedem rechteckigen Haus einen Innenraum in der Welt selbst, ohne Szenenwechsel. Ein Klick
aufs Haus führt hinein. Solange die eigene Figur drin ist, zeichnet der Renderer statt der Hülle den Raum (`g.enter`),
und der Shader schneidet weg, was den Blick verdeckt (`covers`): vordere Wände bis auf einen Sockel, Bäume und
Nachbarhäuser. Hohe Möbel an den vorderen Wänden bleiben bis `CUT` stehen.

Eine neue Einrichtung ist ein Eintrag in `KINDS` und eine Funktion, die Möbel verteilt: `p.bed`, `p.table`, `p.stool`,
`p.shelf`, `p.hearth`, `p.barrel`, `p.solid`. Die Tür liegt bei `(0, 0)`, die Rückwand bei `p.B`. Möbel sperren die
Lauffläche von selbst, `p.spot` und `p.stool` sind Plätze für Bewohner. Wer zu Hause ist, sitzt, arbeitet oder schläft
dort. Ist die Hülle schmaler als die Grundfläche, nennt das Gebäude sie in `hall`. Leuchtturm und Windmühle haben
keinen Raum.

## Eigenes Haus

In jedem Dorf stehen zwei leere Häuser (`type: 'home'`, Schild und gelber Punkt auf der Karte). Beim Alleinspielen kann man in eines einziehen
und es einrichten. Man hat ein Haus für alle Inseln, wer umzieht, nimmt die Möbel mit. Gemerkt wird es im Browser (`funamisland.haus`).

Auf gemeinsamen Inseln merkt sich der Server die Häuser (`homes` in `server/island.js`, Regeln `claim` und `vacate` in `src/home.js`). Jeder kann
eines haben, alle sehen die Einrichtung, umräumen darf nur der Besitzer. Er weist sich mit einer geheimen Kennung aus, die im Browser liegt
(`funamisland.kennung`) und die andere nie zu sehen bekommen. Wer 30 Tage nicht da war (`AWAY_DAYS`), dessen Haus wird frei, sobald wieder jemand die
Insel betritt. Die Lauffläche des Servers kennt die Möbel nicht, er lässt also auch Schritte durch einen Tisch zu.

- `src/objects/furniture.js`: der Katalog. Ein neues Möbel ist ein Eintrag mit Stellfläche, Höhe und `draw`, mehr braucht es nicht. Farben nur ans Ende setzen.
- `src/home.js`: wo etwas hinpasst, Raster, Prüfen von Gespeichertem. Ohne Bild, deshalb gut zu testen.
- `src/decor.js`: Leiste, Ziehen, Tasten (Pfeile, R drehen, C Farbe, N nächstes, Entf, Esc).

Nach jeder Änderung bauen `room.arrange`, `map.refit`, `scene.refit` und `gpu.refit` nur diesen Raum neu. Er liegt dafür am Ende der Puffer,
dort ist Platz für einen. Stehen in mehreren Häusern Möbel, kommt der Raum erst beim Betreten dorthin (`fit` in `main.js`).

Ein Hund oder eine Katze, die einen sehr gern hat, kann einziehen (Knopf „… aufnehmen“, `adopt` in `main.js`). Das Tier bleibt dasselbe, nur seine
Lieblingsplätze liegen dann um das eigene Haus, und nachts schläft es im Körbchen (`lodge` in `src/pets.js`, `settle` in `src/objects/pet.js`).
Kommt man heim, läuft es einem entgegen (`petNote`). Es wohnt nur da, solange ein Körbchen im Haus steht. Gemerkt werden Insel und Name im selben
Eintrag wie das Haus, auf gemeinsamen Inseln beim Haus auf dem Server: Dort sehen es alle, und jedes Tier wohnt nur bei einem. Zieht man auf eine andere Insel, bleibt es zurück und wartet dort.

### Garten

Neben jedem leeren Haus liegen sechs Beete (`gardens` in `src/objects/garden.js` sucht den Platz). Wer dort wohnt, pflanzt Blumen und Gemüse, gießt und
erntet (Knopf „Garten“, `gardenNote` in `main.js`). `src/garden.js` enthält Arten (`PLANTS`), Wachstum (`growth`) und wer was darf (`tend`). Eine Pflanze
wächst nur in feuchter Erde: Einmal gießen reicht für einen Spieltag, nach drei feuchten Tagen ist sie fertig. Sie verwelkt nie. Gespeichert werden nur
Pflanz- und Gießzeiten, den Stand rechnet jeder selbst aus. Auf gemeinsamen Inseln zählt auch der Regen, während man weg ist, und Nachbarn dürfen
gießen, aber nichts ernten. Der Garten zieht mit um.

Die Ernte kommt in einen Korb (`src/harvest.js`, gemerkt im Browser als `funamisland.korb`):

- **Vasen:** Sträuße stehen beim Einrichten in der Liste, solange welche im Korb sind (`bloom` in `furniture.js`). Sie passen auf den Boden oder auf den Tisch (`small`, `top`, `carries` in `home.js`) und gehen beim Wegräumen zurück in den Korb.
- **Verschenken:** Nach dem Grüßen eines Bewohners erscheint ein Knopf (`giftNote` in `main.js`). Einmal je Spieltag zählt das mehr als ein Gruß (`gift` in `people.js`).
- **Suppe:** Aus zwei Gemüsen wird am eigenen Ofen ein Topf für vier Teller (`stew`, `kitchenNote`). Der Topf gehört zum Haus, auf gemeinsamen Inseln können Gäste mitessen.

**Besuch** (`src/calls.js`): Ist man tagsüber zu Hause, kommt ab und zu ein guter Bekannter vorbei, höchstens etwa einmal je Spieltag. Er klopft, setzt sich auf einen freien Stuhl, isst Suppe mit und redet über das, was im Haus steht.

- Wer Zeit hat, sagt `visitors` am Taktgeber in `routine.js`. Dort führt ein Besuch `{v, n, from, to}` den Bewohner auch hin, danach geht sein gewohnter Tag weiter.
- Auf gemeinsamen Inseln prüft und merkt sich der Server die Besuche (Nachricht `besuch`). Jeder Browser spielt sie im selben Takt ab. Wer später dazukommt, spielt den Tag samt Besuchen nach.

**Gegenbesuch** (`src/invited.js`): Zum Abschied lädt ein Gast zu sich ein, sein Haus ist dann auf der Karte rosa markiert.

- Klopft man dort tagsüber an, kommt er heim (`host` in `calls.js`, Hausnummer `HOME`). Drinnen führt er herum und erzählt von Familie und Freunden (`tour`, `tourNote`, Stellen aus `sights` in `room.js`). Den Rundgang sieht nur, wer eingeladen ist.
- Manchmal schenkt er Samen für Mondblumen (`rare` in `garden.js`). Die gibt es nur so, und sie leuchten nachts, auch in der Vase.
- Einladung und Samen merkt sich der Browser als `funamisland.einladung` und `funamisland.samen`.

**Briefe** (`src/post.js`): Neben der Tür jedes bewohnten Hauses der Spieler steht ein gelber Briefkasten (`postbox`). Liegt Post darin, steht das Fähnchen hoch.

- Bewohner schreiben zum Einzug, als Dank für Blumen, Suppe und Besuche, vor einem Fest oder einfach so. Diese Briefe entstehen im Browser und bleiben dort (`funamisland.post`, höchstens 20).
- Auf gemeinsamen Inseln wirft man anderen Zettel ein, auch wenn sie nicht da sind (Nachricht `zettel`). Der Server hebt höchstens acht je Haus auf, drei je Absender, schickt sie nur dem Besitzer und vergisst sie, sobald dessen Browser sie hat (Nachricht `post`).

## Strandgut und Sternschnuppen

Jeden Morgen um fünf spült die Flut Neues an: Muscheln, Seesterne, Meerglas, Treibholz und manchmal eine Flaschenpost. Die Regeln stehen in `src/beach.js`, die Bilder in `src/objects/finds.js`.

- `washed()` würfelt aus Startwert und Tag, was wo liegt. Auf gemeinsamen Inseln liegt für alle dasselbe da, aber jeder findet seins: Der Server weiß nichts davon.
- Der Browser merkt sich den Beutel (`funamisland.fund`) und was schon aufgehoben ist (`funamisland.strand`). Allein beginnt jeder Besuch am ersten Tag, darum zählt `turn()` die Morgen selbst mit.
- Jeder Fund lässt sich zu Hause hinstellen (`find` in `furniture.js`). Ein neuer Fund braucht Einträge in `FINDS`, `LOOKS` und `BEACH`.
- Die Grüße in der Flaschenpost sind erfunden, sie kommen nicht von anderen Spielern.

**Sternschnuppen** (`src/stars.js`) ziehen in klaren Nächten durchs Bild, in jeder fünften Nacht besonders viele. Wer sich etwas wünscht, findet am nächsten Morgen einen leuchtenden Sternsplitter am Strand, höchstens drei je Nacht.

## Museum und Fische

Am Rand des ersten Dorfs steht das Museum (`src/objects/museum.js`, Regeln in `src/museum.js`). Es beginnt leer und füllt sich mit dem, was Spieler schenken: von jeder Art ein Stück, auf dem Kärtchen steht, von wem.

- Ausgestellt werden alle Strandfunde aus `FINDS` auf Sockeln und alle Fische aus `FISH` in zwei Aquarien. Was dort dazukommt, hat im Museum automatisch einen Platz; ab neun Strandfunden braucht `gallery()` weitere Sockel.
- Sockel und Becken stehen auch leer da. So bleiben Laufflächen und Prüfsumme gleich, egal was ausgestellt ist.
- Allein merkt sich der Browser den Bestand je Insel (`funamisland.museum`). Auf gemeinsamen Inseln liegt er beim Server und gehört allen (Nachricht `museum`).

**Fische** (`src/fish.js`, Bilder in `src/objects/fishes.js`): Im Meer beißen andere als in See und Fluss, Dorsch und Aal nur nachts. `bite()` hängt allein von Stelle und Uhr ab, damit Mitspieler denselben Fisch sehen. Was dem Museum fehlt, kommt in den Eimer (`funamisland.eimer`), alles andere darf wieder schwimmen.

## Schmetterlinge und Käfer

Elf Arten stehen in `src/bugs.js` (`BUGS`): wo sie vorkommen (Wiese, Baumstamm, Ufer), in welcher Jahreszeit und zu welcher Uhrzeit. Bei Regen und im Winter ist nichts unterwegs. Bilder und Zeichnen liegen in `src/objects/insects.js`.

- `haunts()` verteilt feste Stellen, `visitor()` sagt, wer dort gerade ist, `flutter()` wo genau. Alles folgt aus Startwert und Uhr, Mitspieler sehen also dieselben Tiere. Alle 90 Sekunden (`STAY`) wechselt der Besuch.
- Die Stellen kommen erst im Browser in die Welt (`hatch()` in `main.js`) und zählen nicht zur Prüfsumme.
- Gefangen wird mit dem Kescher: Insekt antippen oder den Knopf unten links drücken. Was fliegt, entwischt manchmal. Jeder fängt für sich, den Kescher sehen alle (`HELD`).
- Was dem Museum fehlt, kommt ins Glas (`funamisland.eimer`, zusammen mit den Fischen), alles andere wird wieder freigelassen. Im Museum gibt es dafür zwei Schaukästen.

## Händlerboot

An jedem zweiten Inseltag (`EVERY`) legt am Steg des zweiten Dorfs ein Segelboot an, morgens gegen acht bis abends. `src/trader.js` enthält Ware, Fahrplan und Tausch, `src/objects/trader.js` das Bild.

- `voyage()` sucht einen Liegeplatz neben dem Steg, einen Kurs durch tiefes Wasser und Uhrzeiten, zu denen keine Fähre im Weg ist. Hat eine Insel keine Fähre, liegt es vor dem Steg des ersten Dorfs.
- `offers()` stellt je Besuch vier Angebote zusammen: Möbel und ein Kleidungsstück, das man noch nicht hat. Bezahlt wird mit Strandfunden. Alle sehen dasselbe Angebot, tauschen kann jeder für sich, jedes Stück einmal je Besuch.
- Neue Ware: Eintrag in `WARES`, dazu ein Möbel in `TREASURE` (`objects/furniture.js`) oder ein Kleidungsstück hinter der Nummer `sold` in `PARTS` (`look.js`). `test/handel.test.js` prüft, dass beides zusammenpasst.
- Getauschtes merkt sich der Browser (`funamisland.handel`). Möbel erscheinen beim Einrichten, Kleidung zieht man sofort an.

## Bäume schütteln

Wer am Stamm steht, kann den Baum schütteln. `src/shake.js` enthält Sorten, Tagesernte und Taschen, `src/objects/fruit.js` die Bilder.

- Die Sorte folgt aus dem Standort (`sort()`): Apfel und Kirsche sind genau die Bäume, die im Frühling blühen, dazu kommen Nussbäume. Äpfel hängen im Sommer und Herbst, Kirschen im Sommer, Nüsse im Herbst. Äste gibt es immer, selten fällt ein Käfer für das Museum herunter.
- Jeder Baum gibt je Inseltag einmal etwas her, und zwar jedem Spieler für sich (`funamisland.baeume`, `funamisland.obst`). Der Tag wechselt mit dem Strandgut. Mitspieler sehen den Baum wackeln, dafür reicht `shake` in `HELD`.
- Obst kann man essen, nach einem Gruß verschenken oder auf dem Händlerboot gegen Strandfunde tauschen (`DEAL`, `swap`).
- Das Wackeln macht die Grafikkarte: `jolt` nennt Ort, Kennzahl und Ausschlag eines Baums. Es wackelt immer nur der zuletzt geschüttelte.

## Gut und Maschinen

Auf jeder Insel liegt ein Gut (40 x 30 Kacheln) mit Maschinenhalle, Silo und drei Feldern. Es gehört allen. Plan und nächste Schritte stehen in `docs/landwirtschaft.md`.

- **Kreislauf**: Stoppeln pflügen, säen (Weizen, Raps, Mais, Kartoffeln), nach einem Spieltag mähen, am Silo abladen. Im Winter ruht das Wachstum, nichts verdirbt. Alle Regeln ohne Bild und Netz stehen in `src/estate.js`.
- **Fahren**: Einsteigen mit `F` oder dem Knopf, lenken mit Pfeiltasten oder durch Antippen. Arbeit geschieht beim Überfahren. „Bahn fahren“ (`B`) zieht eine Bahn und stellt sich vor die nächste. Jede Maschine hat einen zweiten Sitz zum Mitfahren.
- **Pflege**: Hacke gegen Unkraut, Wasserfass (wächst schneller), Miststreuer (mehr Ertrag). Jede Zelle hat dafür ein Byte `gut.care` (`WET`, `FED`, `HOED`, `STRAW`). Fass und Streuer füllt man am Wassertank und am Misthaufen. Ohne Pflege wächst auch alles, es bringt nur weniger.
- **Stroh und Anhänger**: Hinter dem Mähdrescher bleibt bei Weizen und Raps Stroh liegen, die Ballenpresse macht Ballen daraus, der Anhänger sammelt sie ein („Ballen holen“). Er übernimmt auch Korn vom Mähdrescher und fährt Weizen zur Mühle. Dann backt die Bäckerei drei Spieltage lang Kuchen. Was gerade geht, sagt `chore` in `src/estate.js`, ausgeführt wird es in `yard`.
- **Hofkasse**: Abladen und Mahlen bringt Taler in die gemeinsame Kasse. Dafür gibt es Lack und Schmuck (`COATS`, `DECKS`), einmal bezahlt gehört es allen.
- **Festgefahren**: Kommt eine Maschine gut eine Sekunde lang nicht weiter, setzt sie auf ihrer eigenen Spur zurück (`withdraw` in `src/drive.js`). Auf einem gesuchten Weg sucht sie danach neu und setzt an derselben Stelle jedes Mal weiter zurück. „Zur Halle“ stellt sie heim.
- **Halme**: Jede Zelle hat feste Plätze im Puffer der Grafikkarte (`src/objects/crops.js`). Ändert sich eine Zelle, wird nur ihr Stück neu geschrieben.
- **Zusammen**: Der Server prüft Sitz, Tempo, Abstand und Gerät (`haul`, `farmyard` in `server/island.js`) und sichert den Stand gebündelt. Allein liegt er im Browser unter `funamisland.gut`.
- **Code**: `src/cab.js` verbindet Maschinen mit Spielfigur, Knöpfen und Netz, `src/objects/estate.js` und `src/objects/machines.js` zeichnen. Tests: `test/gut.test.js`, `test/server.test.js`.

## Bäckerei

In jeder Bäckerei kann man einkaufen, solange dort jemand verkauft. `src/bakery.js` enthält Waren (`GOODS`), Geldbeutel und die Sätze des
Bäckers, die Knöpfe stehen in `main.js` (`shopNote`), Brot und Brötchen in der Hand in `look.js` (`HELD`). Im Beutel sind zehn Taler, nach
acht Minuten, also einem Spieltag, ist er wieder voll. Verdienen muss man nichts. Beutel und Brot bleiben im Browser
(`funamisland.beutel`). Taler kennt der Server nicht. Was man in der Hand hat, meldet `hat`, damit Mitspieler es sehen.

## Ausruhen und Angeln

Bank, Stuhl oder Bett antippen: Die Figur geht hin und setzt oder legt sich. Wasser antippen: Sie geht ans Ufer oder auf den Steg und wirft die Angel aus. Ab und zu beißt ein Fisch, sie hält ihn kurz hoch und lässt ihn wieder frei; gezählt wird nichts. Jeder Schritt beendet die Pose.

Alles dazu steht in `src/objects/rest.js`: `bench` ist die Bank, `lookouts` verteilt Bänke an See und Küste, `places` listet alle Plätze der Insel in fester Reihenfolge, `cast` sucht die Stelle für den Schwimmer, `bite` sagt, was der Fisch gerade macht.

Beim Sitzen bleibt die Position der Figur die begehbare Stelle davor, nur gezeichnet wird sie auf dem Platz (`view`). Mitspieler bekommen die Nachricht `tut` mit der Nummer des Platzes oder dem Ort des Schwimmers.

## Klänge

Der Ton ist aus, bis man ihn im Menü oder mit `M` einschaltet; das Spiel merkt sich die Wahl. Es gibt
keine Tondateien, alles entsteht mit Web Audio aus Rauschen und Schwingungen.

- `src/listen.js` rechnet aus, was an einer Stelle zu hören ist: Pegel für Meer, Wind, Laub, Bach, Regen, Feuer,
  Grillen und Stimmen, dazu einzelne Quellen wie Vögel, Vieh, Schmiede und Kirchturm. Ohne Ton, also leicht zu prüfen.
- `src/sound.js` macht daraus Klang. Dauerklänge laufen in `loop`, einzelne Laute stehen in `CALLS`. Wer im Haus ist,
  hört draußen nur gedämpft und den Regen auf dem Dach.

**Tierstimmen:** Jedes wilde Tier außer dem Maulwurf hat einen eigenen Laut und ist nur zu hören, wo gerade eines wach ist (`beast()`).
Amseln singen morgens und abends am lautesten, Frösche nachts und bei Regen. Selten heult nachts das Rudel, auf der ganzen Insel,
aber ohne Richtung, damit das Versteck geheim bleibt.

Gehört wird, wo die Kamera ist. Ein neuer Laut ist ein Eintrag in `CALLS` und eine Quelle in `spots`.

## Haus

| Angabe | Bedeutung |
| --- | --- |
| `x`, `y`, `w`, `d` | Mitte, Breite (Ost-West) und Tiefe (Nord-Süd) in Kacheln |
| `floors` | Anzahl der Stockwerke |
| `roof` | `'tile'` (rote Ziegel), `'slate'` (Schiefer) oder `'straw'` (Stroh) |
| `front` | Seite mit der Tür: `'south'`, `'north'`, `'east'`, `'west'` |
| `ridge` | First Ost-West (`'x'`) oder Nord-Süd (`'y'`) |
| `smoke` | raucht der Schornstein? |
| `seed` | andere Verteilung von Fenstern, Streben und Lichtzeiten |
