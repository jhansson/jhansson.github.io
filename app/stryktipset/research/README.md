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
- `tip`: `{sign, why}`: ett enda tecken (1, X eller 2). `why` är en pratig, mänsklig spelanalys på 2–4 stycken (skilj stycken med en tom rad, `\n\n`): läget i matchen, vad som talar för och emot, skador/motivation/rotation och hur man bäst täcker upp om man inte spikar, t.ex. "Halvgardera med en 2:a" eller "Spik". Ingen jag-form och inget namn
- `goals`: målstatistik, `{home, away}` där `home` och `away` har (alla valfria, tal eller `null`): `xg` (förväntade mål), `xgc` (förväntade insläppta mål), `scored` (snitt gjorda mål hela säsongen), `conceded` (snitt insläppta), `h2h` (snitt gjorda mål i inbördes möten, 5 senaste), `venue` (snitt gjorda mål hemma för hemmalaget respektive borta för bortalaget). Rader där båda är `null` döljs. Saknas `goals` helt visas "Ingen data tillgänglig". Fyll bara i siffror du kan belägga; hitta aldrig på
- `summary`
- `form`: `{home, away}` med `{name, position, points, record, last, text}`
  - `position` (t.ex. "7:a") och `points` visas som rutor
  - `record`: skriv "7V 5O 3F" för en ruta, annan text visas som en rad under
  - `last`: senaste fem matcher som bokstäver, t.ex. "VVOFV" (nyast först, äldst sist (som hos Svenska Spel), V=vinst, O=oavgjort, F=förlust). Ska vara verkliga resultat i rätt ordning; lämna fältet tomt om det inte går att verifiera
- `injuries`: `{home[], away[]}`
- `news`: `{home[], away[], general[]}`, nyheter per lag (visas i varsin ruta) och övrigt som gäller matchen. Namn på spelare från ett annat lag än rutans ska följas av laget i parentes, och i `general` ska alla namn följas av lag, t.ex. "Mateta (Crystal Palace)". En vanlig lista (`news[]`) fungerar fortfarande men visas osorterad
- `h2h`, `upset`
- `market`: `{odds[3], implied[3], streck[3], note}`
- `sources[]` (strängar eller `{label, url}`)

Appen matchar på `no` och varnar om `match` inte stämmer med namnet på kupongen.

## Regler
- `sources` är bara sajtnamn, utan parenteser om vad de bidragit med. `goals` har ingen egen anteckning; appen visar ett allmänt förbehåll.
- Källor namnges bara i `sources` (sidfoten), aldrig i löptexten (inte "enligt Sports Mole", "xG från Svenska Spel" eller "avläst kl. 12:47"). Allmänna förbehåll som "uppgifterna går isär" är bra.
- Översikten beskriver vilka matcher som ser säkrast och mest osäkra ut. Den anger inget fast antal spikar eller garderingar och föreslår inget system. Det gör varje spelare själv.
- Skriv med egna ord. Kopiera inte text, tabeller eller bilder från andra sajter. Siffror och fakta (xG, odds, streck) får hämtas även från Svenska Spels öppna sidor, läst som en människa skulle göra, men ange alltid källan i `sources`.
- Nämn osäkerhet: motstridiga källor och sena skadebesked ska stå som det.
- Streck och odds ändras fram till spelstopp. Skriv tidpunkt i `updatedAt`.
