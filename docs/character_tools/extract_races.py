"""Extracts the playable races from the core rulebook into client/src/character/data/races.json.

    py extract_races.py [path/to/core.pdf]

For each race: its Racial Tag rules (Basic Training, pp149-151) and the opening of its write-up
(the Fourth Population chapter, or The Homefront for Humans and the Altered), with page numbers.
The book's text is fixed, so this runs once; races.json is committed. The rules data each race
needs for character creation (free tags, Tag cost, choices) is in RULES below, not extracted.
Needs PyMuPDF (fitz).
"""
import json, os, re, sys
import fitz

PDF = sys.argv[1] if len(sys.argv) > 1 else 'F:/Roleplaying/Redemption-7x10-Ch1-13-interactive-v10-dtrpg.pdf'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'client', 'src', 'character', 'data', 'races.json')

# key: (name, racial tag, write-up page, the write-up's title on that page)
WRITEUPS = {
    'human': ('Human', 'Human', 87, 'Life in the Terran Sphere'),
    'abascian': ('Abascian', 'Abascian', 125, 'The Abascians'),
    'havenite': ('Havenite', 'Havenite', 111, 'Free Haven of Humanity'),
    'altered': ('Altered', 'Altered', 91, 'The Altered'),
    'thral': ('Thral', 'Thral', 132, 'Thral'),
    'chiron': ('Chiron', 'Chiron', 107, 'Chirons'),
    'mendicant': ('Mendicant', 'Mendicant', 121, 'Mendicants'),
    'hadiian': ('Hadiian', 'Hadiian', 115, 'Hadiians'),
    'kriak': ('Kriak', 'Kriak', 118, 'Kriak'),
    'sindir': ('Sindir', 'Sindir', 134, 'Sindir'),
    'teuthid': ('Teuthid', 'Teuthid', 128, 'Teuthid'),
}

# What character creation needs from each race (Basic Training pp149-151).
#   tagRank      the Racial Tag's rank (null: no rank)       tagCost  Tag Points it costs (Altered, Thral: 1)
#   freePsionic  [Psionic] rank it grants free                noPsionic  may not buy [Psionic] (Hadiian)
#   extraTags    other tags it grants                         choice   a choice made at creation
RULES = {
    'human': {'freePsionic': 1},
    'abascian': {},
    'havenite': {'choice': {'kind': 'skill', 'count': 1, 'label': 'One Skill the Racial Tag may also be freely invoked on'}},
    'altered': {'tagRank': 2, 'tagCost': 1},
    'thral': {'tagRank': 2, 'tagCost': 1, 'freePsionic': 1},
    'chiron': {},
    'mendicant': {},
    'hadiian': {'noPsionic': True, 'extraTags': ['Medium']},
    'kriak': {'choice': {'kind': 'option', 'options': ['Social', 'Technical'], 'label': 'Skill set the Racial Tag invokes freely (the other set is a Drawback)'}},
    'sindir': {'choice': {'kind': 'skill', 'count': 2, 'label': 'Two Skills to switch between freely (one with at least 1 rank)'}},
    'teuthid': {},
}

doc = fitz.open(PDF)
by_label = {doc[i].get_label(): i for i in range(len(doc))}


SPACES = {' ': ' ', '\xa0': ' '}


def clean(text):
    text = re.sub('­\\s*', '', text)              # soft hyphens, including at line ends
    text = re.sub(r'-\n(?=[a-z])', '', text)           # hyphenation across lines
    text = re.sub(r'\s*\n\s*', ' ', text)
    return re.sub(r'\s{2,}', ' ', text).strip()


def norm(text):
    for odd, plain in SPACES.items():
        text = text.replace(odd, plain)
    return re.sub(r'\s+', ' ', text).strip().lower()


def section(label, heading, limit=1800):
    """The write-up from the race's title on page `label`: its opening and the sections after it
    (subheadings skipped), up to the next race or chapter, trimmed at a sentence near `limit`."""
    out, started, done, drop_cap = [], False, False, False
    i = by_label[str(label)]
    for page in doc[i:i + 4]:
        for block in page.get_text('dict')['blocks']:
            for line in block.get('lines', []):
                for span in line['spans']:
                    t, size = span['text'], span['size']
                    if not started:
                        started = size >= 17 and norm(heading) == norm(t)
                        continue
                    if size >= 30 and len(t.strip()) == 1:
                        out.append(t.strip())                      # a drop cap: the paragraph's first letter
                        drop_cap = True
                    elif size >= 20 and t.strip() and len(''.join(out)) > 200:
                        done = True                                # the next race or chapter
                    elif 9 <= size < 13.5:                         # body text, not the running header
                        out.append(t)
                    if done:
                        break
                if drop_cap:
                    drop_cap = False                               # the letter joins the next line
                elif started and not done:
                    out.append('\n')
                if done:
                    break
            if done:
                break
        if done or len(''.join(out)) > limit * 2:
            break
    text = clean(''.join(out))
    if len(text) > limit:
        cut = text.rfind('. ', 0, limit)
        text = text[:cut + 1] if cut > 0 else text[:limit]
    return text


def racial_rules():
    """'[Human]: ...' paragraphs from Basic Training, keyed by tag name."""
    text = ''.join(doc[by_label[p]].get_text() for p in ('149', '150', '151'))
    text = text[text.index('[Human]:'):text.index('Special Tags')]
    text = re.sub(r'\n(Humanity and \nIts Descendents|The Imperial Chiron \nStar League and the \nMendicant Dominion|Nomads Among the Stars|Mysterious Newcomers)\n', '\n', text)
    text = re.sub(r'\n\d{3}\n(Chapter 6: Basic Training|Redemption: A Game of Tactics and Consequences)\n', '\n', text)
    rules = {}
    for m in re.finditer(r'\[(\w+)\]:(.*?)(?=\n\[\w+\]:|\Z)', text, re.S):
        rules[m.group(1)] = clean(m.group(2))
    return rules


# A drop cap that is a whole word ("A recent...") can't be told from one that starts a word ("Abascia's").
TEXT_FIXES = {'Arecent addition': 'A recent addition'}


def fixed(text):
    for wrong, right in TEXT_FIXES.items():
        text = text.replace(wrong, right)
    return text


rules = racial_rules()
races = []
for key, (name, tag, page, heading) in WRITEUPS.items():
    races.append({
        'key': key, 'name': name, 'tag': tag,
        'tagRules': rules[tag], 'tagRulesPage': 149 if key in ('human', 'abascian', 'havenite', 'altered') else (150 if key in ('thral', 'chiron', 'mendicant', 'hadiian', 'kriak', 'sindir') else 151),
        'description': fixed(section(page, heading)), 'descriptionPage': page,
        **{'tagRank': None, 'tagCost': 0, 'freePsionic': 0, 'noPsionic': False, 'extraTags': [], 'choice': None, **RULES[key]},
    })
os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True)
with open(OUT, 'w', encoding='utf-8', newline='\n') as fh:
    json.dump({'source': 'Redemption core rulebook (docs/character_tools/extract_races.py)', 'races': races}, fh, ensure_ascii=False, indent=1)
    fh.write('\n')
print(len(races), 'races ->', os.path.normpath(OUT))
for r in races:
    print(f"  {r['name']:10} rules {len(r['tagRules']):5} chars  description {len(r['description']):5} chars: {r['description'][:70]}")
