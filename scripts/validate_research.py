"""Validate an omgång research file against the coupon in fixtures.json.

Usage: python scripts/validate_research.py stryktipset|europatipset
Exit code 0 = ok (warnings may still print), 1 = errors.
"""
import json, re, sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent / 'app' / 'stryktipset'
product = (sys.argv[1] if len(sys.argv) > 1 else '').lower()
if product not in ('stryktipset', 'europatipset'):
    sys.exit('Usage: validate_research.py stryktipset|europatipset')

fx = json.loads((root / 'fixtures.json').read_text(encoding='utf-8'))['products'][product.capitalize()]
path = root / 'research' / f"{product}-{fx['drawNumber']}.json"
if not path.exists():
    sys.exit(f'Missing {path}')
data = json.loads(path.read_text(encoding='utf-8'))
errors, warnings = [], []
norm = lambda s: re.sub(r'[^a-z0-9åäö]', '', str(s).lower())

if data.get('drawNumber') != fx['drawNumber']:
    errors.append(f"drawNumber {data.get('drawNumber')} != fixtures {fx['drawNumber']}")
if not data.get('updatedAt'):
    errors.append('updatedAt saknas')
if not data.get('overview'):
    warnings.append('overview saknas: ingen Omgångsöversikt-länk visas')

matches = data.get('matches', [])
if len(matches) != 13:
    errors.append(f'{len(matches)} matcher, ska vara 13')
for i, m in enumerate(matches):
    tag = f'match {i + 1}'
    if m.get('no') != i + 1:
        errors.append(f"{tag}: no={m.get('no')}")
    if i < len(fx['names']) and norm(m.get('match')) != norm(fx['names'][i]):
        errors.append(f"{tag}: '{m.get('match')}' != kupongen '{fx['names'][i]}'")
    tip = m.get('tip') or {}
    if tip.get('sign') not in ('1', 'X', '2'):
        errors.append(f"{tag}: tip.sign måste vara exakt 1, X eller 2 (är {tip.get('sign')!r})")
    if not tip.get('why'):
        warnings.append(f'{tag}: tip.why saknas')
    for side in ('home', 'away'):
        t = (m.get('form') or {}).get(side) or {}
        last = t.get('last')
        if last is not None and not re.fullmatch(r'[VOF]{5}', str(last)):
            errors.append(f"{tag}: form.{side}.last måste vara fem bokstäver V/O/F (är {last!r})")
        if not last:
            warnings.append(f'{tag}: form.{side}.last saknas (inga resultatbollar)')
    nw = m.get('news')
    if isinstance(nw, list) and nw:
        warnings.append(f'{tag}: news är en osorterad lista; dela upp i home/away/general så att läsaren ser vilket lag nyheten gäller')
    elif isinstance(nw, dict):
        for key in nw:
            if key not in ('home', 'away', 'general'):
                errors.append(f'{tag}: news.{key} är okänt fält (använd home, away, general)')
    g = m.get('goals')
    if g is None:
        warnings.append(f'{tag}: goals saknas (visas som "Ingen data tillgänglig")')
    else:
        for side in ('home', 'away'):
            for key, val in (g.get(side) or {}).items():
                if key not in ('xg', 'xgc', 'scored', 'conceded', 'h2h', 'venue'):
                    errors.append(f'{tag}: goals.{side}.{key} är okänt fält')
                elif val is not None and not isinstance(val, (int, float)):
                    errors.append(f'{tag}: goals.{side}.{key} ska vara ett tal eller null')
    if g and g.get('note'):
        warnings.append(f'{tag}: goals.note ska vara tom (appen visar ett allmänt förbehåll)')
    if len(str(tip.get('why') or '')) < 350:
        warnings.append(f'{tag}: tip.why är kort (under 350 tecken); skriv mer pratigt och utförligt')
    mk = m.get('market') or {}
    for key in ('odds', 'implied', 'streck'):
        if key in mk and len(mk[key]) != 3:
            errors.append(f'{tag}: market.{key} ska ha 3 värden')
    for key in ('implied', 'streck'):
        if key in mk and len(mk[key]) == 3 and not 97 <= sum(mk[key]) <= 103:
            warnings.append(f'{tag}: market.{key} summerar till {sum(mk[key])}')

blob = json.dumps(data, ensure_ascii=False)
for src in list(data.get('sources') or []) + [x for mm in data.get('matches') or [] for x in (mm.get('sources') or [])]:
    label = src.get('label') if isinstance(src, dict) else src
    if isinstance(label, str) and '(' in label:
        warnings.append(f'källan "{label}" har förklaring i parentes: skriv bara sajtnamnet')
_text = json.dumps(
    {**{k: v for k, v in data.items() if k not in ('sources', 'matches')},
     'matches': [{k: v for k, v in (mm or {}).items() if k != 'sources'} for mm in data.get('matches') or []]},
    ensure_ascii=False)
for mm in re.finditer(r'(från|hos|enligt|av)\s+(Svenska Spel|Sports Mole|Racing Post|DAZN|LaPresse|Eurosport|FotMob|Comunio|Sky|Transfermarkt|BBC|ESPN)\w*|avläst|hämtad[e]? (från|hos)', _text, re.I):
    warnings.append(f'källa nämns i löptexten ("{mm.group(0)}"): lista källor bara i sources')
for mm in re.finditer(r'\b(ett|två|tre|fyra|fem|sex|sju|\d+)\s+(spikar|spikarna|halvgarderingar|helgarderingar)\b|\bde\s+(två|tre|fyra|fem)\s+spikarna', blob, re.I):
    warnings.append(f'fast antal spikar/garderingar i texten ("{mm.group(0)}"): beskriv matcherna, lägg inget system')
if re.search(r'\bClaude', blob):
    errors.append('Ordet "Claude" ska inte förekomma i texten')
for u in re.findall(r'"url":\s*"([^"]+)"', blob):
    if not u.startswith(('http://', 'https://')):
        errors.append(f'Ogiltig url: {u}')

print(f'{path.name}: {len(errors)} fel, {len(warnings)} varningar')
for e in errors: print('FEL:', e)
for w in warnings: print('VARNING:', w)
sys.exit(1 if errors else 0)
