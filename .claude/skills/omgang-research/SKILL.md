---
name: omgang-research
description: Research the current Stryktipset or Europatipset omgång and write or update the research JSON that Reduceraren shows when a match is clicked, then validate, commit and push it. Run as /omgang-research stryktipset or /omgang-research europatipset.
disable-model-invocation: true
argument-hint: stryktipset | europatipset
---

# Omgångsresearch för Reduceraren

Du fyller i research för aktuell omgång av **$ARGUMENTS** (stryktipset eller europatipset) i appen under `app/stryktipset/`. Om argumentet saknas: välj den produkt vars `regCloseTime` i `fixtures.json` är närmast i framtiden och säg vilken du valde.

Att användaren startade den här skillen är deras uppdrag att researcha, skriva filen, committa och pusha den till master. Gör inget annat än det som står här.

## 1. Förbered
1. Kör `node scripts/update-stryktipset-fixtures.mjs` för att få aktuell omgång och aktuella matchnamn i `app/stryktipset/fixtures.json`. Misslyckas det: använd befintlig fil men säg det. Committa aldrig `fixtures.json`; kör `git checkout app/stryktipset/fixtures.json` när du är klar.
2. Läs `app/stryktipset/research/README.md` (formatet) och en befintlig fil som `_example.json` som exempel på stil och nivå.
3. Notera `drawNumber`, `regCloseTime` och de 13 matchnamnen för vald produkt. Har spelstopp redan passerat: stoppa och säg det.
4. Finns redan `app/stryktipset/research/<produkt>-<drawNumber>.json`: det är en **uppdatering**. Läs den först. Verifiera om allt tidskänsligt fortfarande stämmer (skador, avstängningar, tränaruttalanden, odds, streck, senaste resultat, tips) och behåll det som fortfarande är sant. Uppdatera `updatedAt`. Berätta i slutrapporten vad som ändrats och varför, särskilt om ett tips bytt tecken.

## 2. Research (en match i taget, 13 stycken)
Använd webbsökning och sidhämtning. Matcherna är oberoende, så du kan dela upp dem på några subagenter (till exempel 3–4 matcher var) och sedan själv sätta ihop och kvalitetsgranska resultatet. Läs det subagenterna skriver kritiskt: motstridiga uppgifter ska lösas eller markeras.

Per match, hitta och fyll i (se README för fältnamn):
- Tabellplacering och poäng för båda lagen, säsongsrekord, och **de fem senaste ligaresultaten i rätt ordning** (`last`, t.ex. `"VVOFV"`, nyast först, äldst sist (som hos Svenska Spel)). Hittar du inte verkliga resultat i verifierbar ordning: utelämna `last`, hitta aldrig på.
- Text om form och spelsätt (hemma/borta-siffror, målskillnad). Var inte för kortfattad: `summary` och `form.*.text` ska ge en läsare en riktig bild av läget, gärna 3–5 meningar var.
- **Målstatistik** (`goals`): xG och xGC, snitt gjorda/insläppta mål över säsongen, snitt gjorda mål i inbördes möten (5 senaste) och hemma/borta-snitt, för båda lagen. Siffrorna får bara komma från källor du faktiskt hittar (xG saknas ofta i lägre divisioner). Saknas en siffra: `null`. Saknas allt: utelämna `goals`, appen visar då "Ingen data tillgänglig". Räkna aldrig ut eller gissa en xG.
- Skador, avstängningar och sena besked för båda lagen.
- Relevanta nyheter och uttalanden (tränarkonferenser, byten, rotation, kalenderbelastning). Dela upp dem per lag i `news` som `{home[], away[], general[]}` så att varje lag får sina egna nyheter. `general` är bara för sådant som gäller matchen eller båda lagen. Läsaren kan inte förutsätta att hen vet vilket lag en spelare spelar i: nämner en rad en spelare eller tränare från motståndarlaget, skriv laget inom parentes efter namnet, t.ex. "Jean-Philippe Mateta (Crystal Palace) gjorde båda målen mot United". I `general` ska alla namn följas av lag i parentes.
- Tidigare möten.
- Marknaden: odds, oddsens implicita sannolikheter (marginal bortrensad) och streck (folkets procent) om du kan hitta dem ur offentligt publicerade siffror. Hittar du dem inte: utelämna `market`.
- Skrällvakt där det finns en tydlig skrällkandidat.
- **Tips**: exakt ett tecken (`1`, `X` eller `2`), det mest sannolika resultatet. I `why`: skriv en pratig, mänsklig spelanalys som en erfaren tipsskribent, 2–4 stycken (skilj med en tom rad), ungefär 600–1 000 tecken. Beskriv hur matchen troligen utvecklas, vad som talar för och emot tecknet, skador/rotation/motivation och oddsen mot streck. Avsluta med hur man bäst täcker upp om man inte spikar, t.ex. "Halvgardera med en 2:a" eller "Helgardera om möjligt, annars 1X". Känns matchen som en spik: skriv att det är en spik och varför. Ingen jag-form, inget namn, ingen signatur. Texten ska låta som en människa, inte som en punktlista.

Därefter på omgångsnivå: `overview` (summary + points), `skrall[]`, `caveats[]` (motstridiga källor, sena besked), `sources[]`.

**Översikten ska beskriva kupongen, inte lägga ett system.** Appen är till för alla spelare, och de bygger sina system på olika sätt. Därför:
- Ange aldrig ett fast antal spikar, halvgarderingar eller helgarderingar och skriv inte "de tre spikarna", "fem halvgarderingar" eller liknande. Räkna inte rader och föreslå inte hur man ska spela.
- Nämn de matcher som verkligen ser säkrast ut, så många eller så få som det faktiskt finns (kan vara noll, två eller fem), med skälet och om de är över- eller underspelade. Exempel: "Tryggast ser Arsenal och Real Madrid ut, båda något överspelade."
- Nämn var osäkerheten och skrällriskerna finns på samma sätt, utan att säga hur man ska gardera.

## 3. Regler för innehållet
- Skriv på svenska och sakligt. Fullständiga meningar hellre än stolpar; var utförlig där det hjälper läsaren (tips, sammanfattning, form). Egna ord, inga kopierade stycken, tabeller eller bilder. Fakta (siffror, namn, resultat) får återges.
- Nämn aldrig "Claude" eller "AI" i texten, och skriv inte i jag-form.
- Svenska Spels publika matchsidor (stryktipset/europatipset, matchfakta, xG och liknande statistik) får läsas som en människa skulle göra, en match i taget, och är en bra källa för xG, målstatistik, tabeller, streck och odds. Läs bara sidor som är öppna utan inloggning. Gå inte runt inloggning, API-nycklar eller blockeringar och ladda inte ned sidor i bulk. Återge siffror och fakta med egna ord, kopiera aldrig deras analystexter, tabeller eller bilder, och skriv alltid ut Svenska Spel som källa i `sources` när du använt dem. Kommer du inte åt en sida: gå vidare med andra öppna källor eller lämna uppgiften tom.
- Hellre ingen uppgift än en gissad. Osäkert ska stå som osäkert i texten eller i `caveats`.
- Källor: lista sajtnamn (eller `{label,url}`), inte långa citat.
- **Nämn inte källor i löptexten.** Källorna listas bara i `sources` (sidfoten). Skriv aldrig i `note`, `caveats`, `summary`, skadelistor eller någon annan text vilken sajt en uppgift kommer från (inte "xG från Svenska Spel", inte "enligt Sports Mole", inte "avläst hos Svenska Spel kl. 12:47"). Berätta inte heller hur eller när siffror hämtats. Det kan misstolkas och behövs inte. Allmänna förbehåll är bra: "Streck och odds rör sig fram till spelstopp. Kontrollera den officiella kupongen", "Uppgifterna om skadeläget går isär", "Startelvor är inte kända". Uttalanden av en namngiven person (tränare, spelare) får återges som uttalanden.
- `sources[]` är en enkel lista med bara sajtnamn. Skriv inga parenteser eller förklaringar om vad varje sajt bidragit med (alltså "ESPN", inte "ESPN (resultat och tabell)").
- Skriv inget i `goals.note`. Appen visar själv ett allmänt förbehåll under målstatistiken. Lämna fältet tomt: inga anmärkningar om vilka matcher som ingår, hur snitt räknats eller var xG kommer ifrån.

## 4. Skriv, validera, publicera
1. Skriv `app/stryktipset/research/<produkt>-<drawNumber>.json` (UTF-8, ingen BOM, indrag 2 mellanslag).
2. Kör `python scripts/validate_research.py <produkt>`. Åtgärda alla **FEL**. Varningar om saknade `last` är tillåtna men ska nämnas i rapporten.
3. Valfritt men bra: starta `python -m http.server 8123` i repo-roten, öppna `http://localhost:8123/app/stryktipset/index.html`, klicka på en match och kontrollera att panelen visas utan fel i konsolen. Stoppa servern efteråt.
4. Återställ `fixtures.json`: `git checkout app/stryktipset/fixtures.json`.
5. Committa bara research-filen: `git add app/stryktipset/research/<produkt>-<drawNumber>.json`, commit-meddelande `Research omgång <drawNumber> (<Produkt>)` eller `Uppdatera research omgång <drawNumber> (<Produkt>)`. Pusha till master (det startar publiceringen på GitHub Pages).
6. Rapportera kort: produkt och omgång, ny fil eller uppdatering, vad som ändrats (vid uppdatering), matcher där data saknas eller källor spretar, tips per match i en rad var, och att det är pushat.
