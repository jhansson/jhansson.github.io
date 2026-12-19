# Research per omgång

Reduceraren visar research när man klickar på ett matchnamn. Datan ligger i en JSON-fil per omgång:

    research/stryktipset-<omgångsnummer>.json
    research/europatipset-<omgångsnummer>.json

Omgångsnumret hämtas från `fixtures.json`. Finns ingen fil för aktuell omgång visar appen "Ingen research inlagd" och fungerar som vanligt.

## Veckorutin

Öppna Claude Code i repot och skriv:

    /omgang-research stryktipset

(eller `europatipset`). Skillen i `.claude/skills/omgang-research/SKILL.md` hämtar aktuell omgång, researchar alla 13 matcher, skriver eller uppdaterar filen, validerar den med `scripts/validate_research.py`, committar och pushar. Finns filen redan uppdateras den. Kör den igen nära spelstopp för att fånga sena skador.

## Format

Se `_example.json` som exempel. Alla fält utom `no`, `match` och `matches` är valfria.

Överst:
- `product`, `drawNumber`, `updatedAt` (ISO-tid)
- `overview`: `{summary, points[]}` (utan `overview` visas ingen översiktslänk)
- `skrall[]`, `caveats[]`, `sources[]`

Per match i `matches[]`:
- `no` (1–13), `match` (samma namn som på kupongen), `league`, `kickoff`
- `tip`: `{sign, why}`: ett enda tecken (1, X eller 2). `why` förklarar och kan säga hur man täcker upp om man inte spikar, t.ex. "Halvgardera med en 2:a" eller "Spik"
- `summary`
- `form`: `{home, away}` med `{name, position, points, record, last, text}`
  - `position` (t.ex. "7:a") och `points` visas som rutor
  - `record`: skriv "7V 5O 3F" för en ruta, annan text visas som en rad under
  - `last`: senaste fem matcher som bokstäver, t.ex. "VVOFV" (nyast först, äldst sist (som hos Svenska Spel), V=vinst, O=oavgjort, F=förlust). Ska vara verkliga resultat i rätt ordning; lämna fältet tomt om det inte går att verifiera
- `injuries`: `{home[], away[]}`
- `news[]`, `h2h`, `upset`
- `market`: `{odds[3], implied[3], streck[3], note}`
- `sources[]` (strängar eller `{label, url}`)

Appen matchar på `no` och varnar om `match` inte stämmer med namnet på kupongen.

## Regler
- Skriv med egna ord. Kopiera inte text, tabeller eller bilder från andra sajter.
- Nämn osäkerhet: motstridiga källor och sena skadebesked ska stå som det.
- Streck och odds ändras fram till spelstopp. Skriv tidpunkt i `updatedAt`.
