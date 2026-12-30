"""
Historical-period and world-region facets.

Each catalog entry gets two bitmasks, `eraMask` and `regionMask`, derived only from words that the
entry itself uses: its name, description and topics. The rules are deliberately literal:

- A period is set by a period word ("medieval", "清代"), a century ("18th-century", "XIXe siècle",
  "十九世纪"), an explicit year range ("1789-1815") or a year tied to an event ("2020 election").
  A bare year is not enough: it is usually the year of a paper, a course or a commit.
- A region is set by a place name, a demonym, a state institution or a script-specific term.
- Nothing is inferred. An entry with no such word has mask 0 and shows up as "not specified".

Regions group material by language and area for browsing. They say nothing about sovereignty.
"""

from __future__ import annotations

import re
from typing import Any

ERAS: list[dict[str, Any]] = [
    {"id": "prehistory", "name_zh": "史前", "name_en": "Prehistory", "span_zh": "约公元前 3000 年以前", "span_en": "before c. 3000 BCE", "start": -1000000, "end": -3000},
    {"id": "ancient", "name_zh": "古代", "name_en": "Ancient World", "span_zh": "约公元前 3000 年至公元 500 年", "span_en": "c. 3000 BCE to 500 CE", "start": -3000, "end": 500},
    {"id": "medieval", "name_zh": "中世纪", "name_en": "Medieval", "span_zh": "500 至 1500 年", "span_en": "500 to 1500", "start": 500, "end": 1500},
    {"id": "early-modern", "name_zh": "近代早期", "name_en": "Early Modern", "span_zh": "1500 至 1800 年", "span_en": "1500 to 1800", "start": 1500, "end": 1800},
    {"id": "nineteenth", "name_zh": "漫长的十九世纪", "name_en": "Long 19th Century", "span_zh": "1800 至 1914 年", "span_en": "1800 to 1914", "start": 1800, "end": 1914},
    {"id": "world-wars", "name_zh": "两次世界大战", "name_en": "World Wars Era", "span_zh": "1914 至 1945 年", "span_en": "1914 to 1945", "start": 1914, "end": 1945},
    {"id": "cold-war", "name_zh": "冷战", "name_en": "Cold War Era", "span_zh": "1945 至 1991 年", "span_en": "1945 to 1991", "start": 1945, "end": 1991},
    {"id": "contemporary", "name_zh": "当代", "name_en": "Contemporary", "span_zh": "1991 年至今", "span_en": "1991 to today", "start": 1991, "end": 2100},
]

REGIONS: list[dict[str, str]] = [
    {"id": "sinophone", "name_zh": "中文世界", "name_en": "Sinophone World"},
    {"id": "japan-korea", "name_zh": "日本与朝鲜半岛", "name_en": "Japan & Korea"},
    {"id": "south-southeast-asia", "name_zh": "南亚与东南亚", "name_en": "South & Southeast Asia"},
    {"id": "middle-east", "name_zh": "中东与北非", "name_en": "Middle East & North Africa"},
    {"id": "russia-eurasia", "name_zh": "俄罗斯与欧亚", "name_en": "Russia & Eurasia"},
    {"id": "europe", "name_zh": "欧洲大陆", "name_en": "Continental Europe"},
    {"id": "britain-ireland", "name_zh": "不列颠与爱尔兰", "name_en": "Britain & Ireland"},
    {"id": "united-states", "name_zh": "美国", "name_en": "United States"},
    {"id": "canada", "name_zh": "加拿大", "name_en": "Canada"},
    {"id": "latin-america", "name_zh": "拉丁美洲与加勒比", "name_en": "Latin America & Caribbean"},
    {"id": "africa", "name_zh": "撒哈拉以南非洲", "name_en": "Sub-Saharan Africa"},
    {"id": "oceania", "name_zh": "大洋洲", "name_en": "Oceania"},
    {"id": "global", "name_zh": "全球与跨国比较", "name_en": "Global & Cross-National"},
]

ERA_INDEX = {e["id"]: i for i, e in enumerate(ERAS)}
REGION_INDEX = {r["id"]: i for i, r in enumerate(REGIONS)}


def _latin(words: str) -> re.Pattern[str]:
    """Word-bounded, case-insensitive alternation for Latin, Greek and Cyrillic scripts."""
    return re.compile(r"(?<![^\W_])(?:" + words + r")(?![^\W_])", re.IGNORECASE)


# ---------------------------------------------------------------------------
# Periods
# ---------------------------------------------------------------------------

_ERA_WORDS: dict[str, re.Pattern[str]] = {
    "prehistory": _latin(
        r"prehistor(?:y|ic)|pal(?:a)?eolithic|mesolithic|neolithic|chalcolithic|megalith(?:s|ic)|ice age|"
        r"stone age|lithics?|hunter-gatherers?|préhistoire|vorgeschichte|prehistoria"
    ),
    "ancient": _latin(
        r"antiquity|late antiquity|ancient (?!manuscripts of)\w+|classical (?:antiquity|philology|archaeology|greek|latin|studies)|"
        r"graeco-roman|greco-roman|roman (?:empire|republic|emperors?|roads?|provinces?|coins?|inscriptions?|britain|law|army|amphorae?)|"
        r"hellenistic|mycenaean|minoan|etruscans?|pompeii|egyptolog\w*|pharaohs?|pharaonic|hieroglyph\w*|cuneiform|"
        r"sumerian|akkadian|babylonian|assyrian|mesopotamia\w*|hittites?|ugaritic|papyr(?:i|us|ology|ological)|"
        r"bronze[- ]age|iron[- ]age|achaemenid|parthian|sasanian|epigraph(?:y|ic)|nomisma|pleiades|"
        r"homer(?:ic)?|iliad|odyssey|cicero|virgil|vergil|septuagint|dead sea scrolls|new testament|patristic\w*|"
        r"antiquité|altertum|antike|antigüedad|antichità|digital classics|digital-classics|dfhg|epidoc"
    ),
    "medieval": _latin(
        r"medieval|mediaeval|middle ages|moyen[- ]âge|moyen[- ]age|mittelalter\w*|medioevo|edad media|idade média|medievalis\w*|"
        r"byzanti(?:ne|um)|carolingian|merovingian|viking(?:s| age)?|anglo-saxon|old english|middle english|old norse|"
        r"old french|middle high german|crusad(?:e|es|er|ers)|feudal\w*|abbasid|umayyad|mamluk|ayyubid|"
        r"(?:medieval|royal|monastic|feudal|latin|papal|imperial|anglo-saxon) charters?|magna carta|cartular(?:y|ies)|black death|hanseatic|chaucer|beowulf|dante|domesday"
    ),
    "early-modern": _latin(
        r"early[- ]modern|renaissance|reformation|enlightenment|ancien régime|frühe neuzeit|siglo de oro|"
        r"elizabethan|tudor|stuart|jacobean|shakespeare\w*|republic of letters|emlo|eebo|ecco|"
        r"thirty years'? war|french revolution|révolution française|american revolution|revolutionary war|"
        r"founding fathers|federalist papers|colonial america|mughal|safavid|edo period|tokugawa|joseon|"
        r"east india company|dutch golden age|sound toll|old bailey|holy roman empire|transatlantic slave trade"
    ),
    "nineteenth": _latin(
        r"nineteenth[- ]century|victorian(?! (?:state|government|parliament|elections?|electoral|legislat))|napoleon(?:ic)?|industrial revolution|american civil war|u\.?s\.? civil war|"
        r"antebellum|reconstruction era|habsburg|austro-hungarian|risorgimento|meiji|gilded age|belle époque|"
        r"vormärz|kaiserreich|scramble for africa|freedmen'?s|plantation records|darwin correspondence"
    ),
    "world-wars": _latin(
        r"world war (?:i{1,2}|one|two|1|2)|(?:first|second) world war|ww(?:1|2|i|ii)|great war|interwar|inter-war|"
        r"holocaust|shoah|nazi(?:s|sm)?|third reich|weimar|gulag|spanish civil war|great depression|new deal|"
        r"erster weltkrieg|zweiter weltkrieg|première guerre mondiale|seconde guerre mondiale|1914-1918|1939-1945|"
        r"seconda guerra mondiale|league of nations|d-day|resistance fighters|hiroshima"
    ),
    "cold-war": _latin(
        r"cold war|soviet(?:s| union| era)?|ussr|(?:die|der) ddr|ddr[- ](?:geschichte|presse\w*|zeit\w*|forschung|archiv\w*|literatur|staat|regime|bürger\w*|opfer|kultur|alltag|wende|mauer)|deutsche demokratische republik|gdr|east german\w*|stasi|berlin wall|vietnam war|korean war|"
        r"cuban missile|civil rights movement|apartheid|decoloni[sz]ation|warsaw pact|postwar|post-war|"
        r"iron curtain|watergate|cultural revolution|marshall plan|suez crisis|mccarthy(?:ism)?"
    ),
    "contemporary": _latin(
        r"covid(?:-19)?|sars-cov-2|brexit|arab spring|september 11|9/11|war on terror|euromaidan|january 6(?:th)?|"
        r"trump|biden|obama|macron|merkel|bolsonaro|modi|zelensky|"
        r"(?:russia-ukraine|russo-ukrainian|ukraine) war|black lives matter|occupy wall street|yellow vests|gilets jaunes"
    ),
}

# CJK period words: no word boundaries, matched as substrings
_ERA_CJK: dict[str, re.Pattern[str]] = {
    "prehistory": re.compile(r"史前|旧石器|新石器|縄文|弥生"),
    "ancient": re.compile(r"先秦|秦朝|秦代|秦汉|秦漢|两汉|兩漢|汉代|漢代|西汉|东汉|三国|三國|甲骨|竹简|竹簡|史记|史記|春秋|战国|戰國|魏晋|魏晉|古希腊|古罗马|古埃及|古代オリエント|古墳"),
    "medieval": re.compile(r"隋唐|唐宋|唐代|唐朝|全唐诗|唐诗|宋代|宋朝|宋元|元代|元朝|敦煌|中世纪|中世紀|平安時代|鎌倉|室町|高麗|资治通鉴|資治通鑑"),
    "early-modern": re.compile(r"明清|明代|明朝|大明|清初|江戸|安土桃山|朝鮮王朝|조선|大航海|文艺复兴|四库全书|四庫全書"),
    "nineteenth": re.compile(r"清代|清朝|晚清|大清|明清|明治|鸦片战争|太平天国|戊戌|十九世纪|十九世紀"),
    "world-wars": re.compile(r"民国|民國|抗日|抗战|抗戰|二战|二戰|一战|第一次世界大战|第二次世界大战|大正|戦時"),
    "cold-war": re.compile(r"冷战|冷戰|文革|文化大革命|改革开放|戦後|戰後|苏联|蘇聯"),
    "contemporary": re.compile(r"疫情|新冠|微博|当代中国|當代"),
}

_ORDINAL_CENTURY_RE = re.compile(r"(?<!\d)(\d{1,2})(?:st|nd|rd|th|\.|e|ème|º|o)?[\s-]*(?:century|centuries|cent\.|jahrhunderts?|jh\.?|siècles?|sec\.)(?![a-z])", re.IGNORECASE)
_BCE_RE = re.compile(r"\b(?:bce?|b\.c\.(?:e\.)?|v\.\s?chr\.?|av\.\s?j\.-c\.|a\.\s?c\.)(?![a-z])|公元前", re.IGNORECASE)
_WORD_CENTURY_RE = _latin(
    r"(?P<w>sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|thirteenth|fourteenth|fifteenth|sixteenth|seventeenth|"
    r"eighteenth|nineteenth|twentieth)[- ]centur(?:y|ies)"
)
_WORD_CENTURY = {w: i for i, w in enumerate(
    ["sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth",
     "sixteenth", "seventeenth", "eighteenth", "nineteenth", "twentieth"], start=6)}
_ROMAN_CENTURY_RE = re.compile(r"(?<![A-Za-z])(X{0,2}(?:IX|IV|V?I{0,3}))(?:e|ème)?\s+(?:siècles?|secolo|wiek\w*)|(?:siglo|século|secolo)\s+(X{0,2}(?:IX|IV|V?I{0,3}))(?![A-Za-z])")
_ROMAN = {"I": 1, "II": 2, "III": 3, "IV": 4, "V": 5, "VI": 6, "VII": 7, "VIII": 8, "IX": 9, "X": 10, "XI": 11, "XII": 12,
          "XIII": 13, "XIV": 14, "XV": 15, "XVI": 16, "XVII": 17, "XVIII": 18, "XIX": 19, "XX": 20}
_CJK_CENTURY_RE = re.compile(r"(\d{1,2}|二十|十[一二三四五六七八九]|[一二三四五六七八九十])\s*世[纪紀]")
_CJK_NUM = {"一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9, "十": 10, "二十": 20,
            **{"十" + d: 10 + i for i, d in enumerate("一二三四五六七八九", start=1)}}

# "1789-1815", "1900 to 1945", "1816–present". Both ends must be plausible years.
_RANGE_RE = re.compile(
    r"(?<![\d./:-])(1[0-9]\d\d|20[0-2]\d)\s?(?:-|–|—|~|～|to|through|until|至|到)\s?"
    r"(1[0-9]\d\d|20[0-2]\d|present|today|now|至今)(?![\d-]|\.\d)",
    re.IGNORECASE,
)
_DECADE_RE = re.compile(r"(?<!\d)(1[5-9]\d0|20[0-2]0)'?s(?![a-z])")
_EVENT = (
    r"(?:presidential|general|federal|parliamentary|legislative|mayoral|gubernatorial|local|state|midterms?|primary|municipal|"
    r"european|national|population|us|u\.s\.)"
)
_EVENT_NOUN = (
    r"(?:elections?|referendum|census(?:es)?|midterms?|primar(?:y|ies)|campaign|ballots?|legislature|congress|protests?|war|"
    r"coup|invasion|uprising|revolution|famine|riots?|treaty|wahl(?:en)?|bundestagswahl|élections?|elecciones|eleições|elezioni)"
)
_EVENT_YEAR_RE = re.compile(
    rf"(?<!\d)(1[5-9]\d\d|20[0-2]\d)(?!\d)[\s-]+(?:{_EVENT}[\s-]+){{0,3}}{_EVENT_NOUN}(?![a-z])|"
    rf"(?<![a-z]){_EVENT_NOUN}(?:\s+(?:of|in|de|von))?[\s-]+(1[5-9]\d\d|20[0-2]\d)(?!\d)",
    re.IGNORECASE,
)


_MIN_SPAN_OVERLAP_YEARS = 5


def _eras_of_span(start: int, end: int) -> int:
    """Bitmask of periods that [start, end] overlaps by at least _MIN_SPAN_OVERLAP_YEARS (or best overlap for short spans)."""
    if end < start:
        start, end = end, start
    if start == end:
        mask = 0
        for i, era in enumerate(ERAS):
            if era["start"] <= start < era["end"]:
                mask |= 1 << i
        return mask

    mask = 0
    best_overlap = 0
    best_mask = 0
    for i, era in enumerate(ERAS):
        overlap = min(end, era["end"]) - max(start, era["start"])
        if overlap <= 0:
            continue
        if overlap >= _MIN_SPAN_OVERLAP_YEARS:
            mask |= 1 << i
        if overlap > best_overlap:
            best_overlap = overlap
            best_mask = 1 << i
        elif overlap == best_overlap:
            best_mask |= 1 << i
    return mask or best_mask


def _century_mask(n: int, bce: bool = False) -> int:
    if bce:
        return 1 << ERA_INDEX["ancient"] if n <= 30 else 0
    if not 1 <= n <= 20:
        return 0
    if n == 19:
        return 1 << ERA_INDEX["nineteenth"]
    if n == 20:
        return (1 << ERA_INDEX["world-wars"]) | (1 << ERA_INDEX["cold-war"])
    return _eras_of_span((n - 1) * 100 + 1, n * 100)


def detect_eras(text: str) -> int:
    mask = 0
    for era_id, pat in _ERA_WORDS.items():
        if pat.search(text):
            mask |= 1 << ERA_INDEX[era_id]
    for era_id, pat in _ERA_CJK.items():
        if pat.search(text):
            mask |= 1 << ERA_INDEX[era_id]

    for m in _ORDINAL_CENTURY_RE.finditer(text):
        tail = text[m.end():m.end() + 8]
        mask |= _century_mask(int(m.group(1)), bce=bool(_BCE_RE.search(tail)))
    for m in _WORD_CENTURY_RE.finditer(text):
        mask |= _century_mask(_WORD_CENTURY[m.group("w").lower()])
    for m in _ROMAN_CENTURY_RE.finditer(text):
        n = _ROMAN.get((m.group(1) or m.group(2) or "").upper())
        if n:
            mask |= _century_mask(n)
    for m in _CJK_CENTURY_RE.finditer(text):
        raw = m.group(1)
        n = int(raw) if raw.isdigit() else _CJK_NUM.get(raw, 0)
        mask |= _century_mask(n, bce="公元前" in text[max(0, m.start() - 4):m.start()])
    if _BCE_RE.search(text) and re.search(r"\d", text):
        mask |= 1 << ERA_INDEX["ancient"]

    for m in _RANGE_RE.finditer(text):
        start = int(m.group(1))
        end = int(m.group(2)) if m.group(2).isdigit() else 2026
        if end >= start:
            mask |= _eras_of_span(start, end)
    for m in _DECADE_RE.finditer(text):
        y = int(m.group(1))
        mask |= _eras_of_span(y, y + 9)
    for m in _EVENT_YEAR_RE.finditer(text):
        y = int(m.group(1) or m.group(2))
        mask |= _eras_of_span(y, y)
    return mask


# ---------------------------------------------------------------------------
# Regions
# ---------------------------------------------------------------------------

_US_STATES = (
    r"alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|hawaii|idaho|illinois|indiana|iowa|"
    r"kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|"
    r"new hampshire|new jersey|new mexico|new york|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|"
    r"rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|wisconsin|wyoming|"
    r"los angeles|chicago|philadelphia|boston|san francisco|seattle|new orleans|detroit|baltimore|nyc|washington d\.?c\.?"
)

_REGION_WORDS: dict[str, re.Pattern[str]] = {
    "sinophone": _latin(
        r"china|chinese|sinolog(?:y|ical)|sinophone|sinitic|mandarin|cantonese|beijing|shanghai|guangdong|sichuan|tibet(?:an)?|xinjiang|"
        r"hong[- ]?kong|macau|macao|taiwan(?:ese)?|taipei|qing|ming dynasty|tang dynasty|song dynasty|han dynasty|"
        r"cbdb|chgis|ctext|dunhuang|gazetteers of china|imperial china|confucian\w*|legislative yuan|classical-chinese|chinese-\w+"
    ),
    "japan-korea": _latin(
        r"japan(?:ese)?|tokyo|kyoto|osaka|edo period|meiji|heian|kuzushiji|aozora|korea(?:n)?|joseon|seoul|hangul|"
        r"national diet|kokkai|north korea|south korea|dprk"
    ),
    "south-southeast-asia": _latin(
        r"india|(?<!american )(?<!american-)indian(?![ -](?:ocean|reserves?|residential|affairs|act|nations?|band|tribes?|country))|hindi|sanskrit|bengal(?:i)?|bangladesh(?:i)?|pakistan(?:i)?|sri lanka(?:n)?|nepal(?:i|ese)?|"
        r"mughal|lok sabha|rajya sabha|tamil(?: nadu)?|kerala|karnataka|maharashtra|delhi|mumbai|marathi|telugu|gujarat(?:i)?|punjab(?:i)?|"
        r"indonesia(?:n)?|pemilu|pilkada|malaysia(?:n)?|singapore(?:an)?|philippin(?:e|es)|filipino|thai(?:land)?|vietnam(?:ese)?|"
        r"myanmar|burm(?:a|ese)|cambodia(?:n)?|khmer|lao(?:s|tian)|southeast asia(?:n)?|south asia(?:n)?|bhutan"
    ),
    "middle-east": _latin(
        r"middle east(?:ern)?|near east(?:ern)?|mena region|arab(?:ic|ian|s)?|islamic(?:ate)?|quran(?:ic)?|qur'an(?:ic)?|hadith|ottoman|"
        r"turk(?:ey|ish)|türkiye|istanbul|iran(?:ian)?|persia(?:n)?|iraq(?:i)?|syria(?:n)?|lebanon|lebanese|israel(?:i)?|knesset|hebrew|"
        r"palestin(?:e|ian)|gaza|jordanian|saudi|yemen(?:i)?|kuwait(?:i)?|qatar(?:i)?|uae|emirat(?:es|i)|"
        r"egypt(?:ian)?|morocc(?:o|an)|algeria(?:n)?|tunisia(?:n)?|libya(?:n)?|mesopotamia(?:n)?|cuneiform|sumerian|akkadian|assyrian|kurdish|kurdistan"
    ),
    "russia-eurasia": _latin(
        r"russia(?:n)?|soviet|ussr|gulag|kremlin|moscow|state duma|ukrain(?:e|ian)|verkhovna rada|kyiv|belarus(?:ian)?|"
        r"kazakh(?:stan)?|uzbek(?:istan)?|kyrgyz(?:stan)?|tajik(?:istan)?|turkmen(?:istan)?|armenia(?:n)?|azerbaijan(?:i)?|"
        r"central asia(?:n)?|caucasus|siberia(?:n)?|tatar|росси[яи]|украин\w*|україн\w*"
    ),
    "europe": _latin(
        r"europe(?:an)?|europarl|eurobarometer|eurostat|european union|german(?:y|s)?|deutsch(?:e|er|es|en|land)?|bundestag\w*|bundesrat|landtag\w*|"
        r"berlin|austria(?:n)?|österreich\w*|vienna|swiss|switzerland|schweiz\w*|france|french|français(?:e|es)?|paris|gallica|bnf|assemblée nationale|"
        r"ital(?:y|ian|iano|iana)|rom[ae] antica|roman (?:empire|republic)|venice|venetian|vatican|spain|spanish|españa|catal(?:an|onia|unya)|basque|"
        r"portugal|(?<!brazilian )(?<!brazilian-)portuguese|netherlands|dutch|nederlands\w*|tweede kamer|belgi(?:um|an|ë|que)|flemish|luxembourg|"
        r"sweden|swedish|sverige|svensk\w*|riksdag\w*|norw(?:ay|egian)|norge|norsk\w*|stortinget|denmark|danish|dansk\w*|folketing\w*|"
        r"finland|finnish|suomi|eduskunta|iceland(?:ic)?|nordic|scandinavia(?:n)?|"
        r"poland|polish(?! notation)|sejm|czech(?:ia)?|slovak(?:ia)?|slovenia(?:n)?|hungar(?:y|ian)|romania(?:n)?|bulgaria(?:n)?|croatia(?:n)?|"
        r"serbia(?:n)?|bosnia(?:n)?|kosovo|albania(?:n)?|macedonia(?:n)?|greek|greece|athens|byzantine|cyprus|malta|"
        r"estonia(?:n)?|latvia(?:n)?|lithuania(?:n)?|baltic|balkans?|habsburg|holy roman empire|moldova(?:n)?"
    ),
    "britain-ireland": _latin(
        r"uk|united kingdom|britain|british|england|english heritage|anglo-saxon|scotland|scottish|holyrood|wales|welsh|senedd|"
        r"northern ireland|ireland|irish|oireachtas|dáil|london|hansard|house of commons|house of lords|westminster|theyworkforyou|"
        r"victorian(?! (?:state|government|parliament|elections?|electoral|legislat))|elizabethan|tudor|old bailey|brexit|domesday|shakespeare\w*"
    ),
    "united-states": _latin(
        r"united states|u\.s\.a?\.?|usa|american (?:politics|history|elections?|civil war|revolution|presidents?|democracy|national election|community survey|states?|government|political|indian|cities|memory)|"
        r"americans|us (?:congress|elections?|presidential|presidents?|census|house|senate|constitution|states?|supreme court|federal|government|politics|counties|county|politicians|citizens|law)|"
        r"congress\.gov|congressional|u\.?s\.? congress|white house|scotus|govtrack|openstates|open states|opensecrets|fec|federal election commission|"
        r"gerrymander(?:ing|ed)?|state legislatures?|library of congress|chronicling america|electoral college|midterms?|"
        r"trump|biden|obama|democrats and republicans|anes|cces|voteview|ipums usa|native american|african[- ]american|us-congress|us-politics|us-elections|uscongress|" + _US_STATES
    ),
    "canada": _latin(
        r"canada|canadian|canadien(?:ne|s)?|québec(?:ois)?|quebec|ontario|toronto|montréal|montreal|vancouver|alberta|british columbia|"
        r"saskatchewan|manitoba|nova scotia|new brunswick|newfoundland|ottawa|openparliament|first nations|inuit|métis"
    ),
    "latin-america": _latin(
        r"latin america(?:n)?|latinoam[eé]rica\w*|south america(?:n)?|central america(?:n)?|caribbean|(?<!new )mexic(?:o|an)|méxico|brazil(?:ian)?|brasil(?:eir[oa]s?)?|"
        r"argentin(?:a|e|ian)|chile(?:an|no|na)?|colombia(?:n)?|per[uú](?:vian)?|venezuela(?:n)?|ecuador(?:ian)?|bolivia(?:n)?|uruguay(?:an)?|"
        r"paraguay(?:an)?|cuba(?:n)?|haiti(?:an)?|jamaica(?:n)?|guatemala(?:n)?|honduras|nicaragua(?:n)?|el salvador|costa rica(?:n)?|panam[aá]|"
        r"dominican republic|puerto ric(?:o|an)|câmara dos deputados|aztec|inca|maya(?:n)?|nahuatl|mesoamerica(?:n)?|eleições|pré-colombiano"
    ),
    "africa": _latin(
        r"africa(?!n[- ]american)(?:n(?![- ]american))?|afrobarometer|nigeria(?:n)?|kenya(?:n)?|ghana(?:ian)?|ethiopia(?:n)?|tanzania(?:n)?|uganda(?:n)?|"
        r"rwanda(?:n)?|congo(?:lese)?|zimbabwe(?:an)?|zambia(?:n)?|malawi|mozambique|angola(?:n)?|senegal(?:ese)?|mali empire|cameroon(?:ian)?|"
        r"somali(?:a|land)?|sudan(?:ese)?|botswana|namibia(?:n)?|madagascar|sierra leone|liberia(?:n)?|swahili|yoruba|apartheid|sahel"
    ),
    "oceania": _latin(
        r"australia(?:n)?|openaustralia|aussie|sydney|melbourne|queensland|new south wales|tasmania(?:n)?|new zealand|aotearoa|m[aā]ori|"
        r"papers past|trove api|pacific islands?|polynesia(?:n)?|papua new guinea|fiji"
    ),
    "global": _latin(
        r"cross[- ]national|cross[- ]country|worldwide|world[- ]wide|global (?:history|data(?:base|set)?|elections?|politics|governance|terrorism|survey|conflict|south|north|party survey|atlas)|"
        r"(?:all|every|1\d\d\+?|[5-9]\d\+?|2\d\d\+?) countries|countries (?:of|around|across) the world|world history|world (?:leaders|politics|bank|values survey|atlas)|"
        r"united nations|international relations|interstate|comparative politics|v-dem|varieties of democracy|correlates of war|acled|ucdp|gdelt|"
        r"polity (?:iv|5)|country[- ]year|country codes?|world development indicators|global-\w+"
    ),
}

_REGION_CJK: dict[str, re.Pattern[str]] = {
    "sinophone": re.compile(r"中国|中國|中华|中華|古籍|文言|古汉语|古文(?!書)|全国人大|国务院|裁判文书|香港|澳门|澳門|台湾|臺灣|台灣|立法院|唐诗|宋词|诗经|史记|家谱|族谱|地方志|方志|清代|明代|宋代|唐代|汉代|民国|民國"),
    "japan-korea": re.compile(r"日本|国会議員|衆議院|参議院|江戸|明治|古文書|くずし字|青空文庫|선거|국회|한국|조선|족보|역사"),
    "global": re.compile(r"世界历史|全球史|世界史|各国|世界各地"),
}

_US_ABBR_RE = re.compile(r"(?<![A-Za-z])U\.?S\.?(?:A\.?)?(?![A-Za-z])")


def detect_regions(text: str) -> int:
    mask = 0
    for region_id, pat in _REGION_WORDS.items():
        if pat.search(text):
            mask |= 1 << REGION_INDEX[region_id]
    for region_id, pat in _REGION_CJK.items():
        if pat.search(text):
            mask |= 1 << REGION_INDEX[region_id]
    if _US_ABBR_RE.search(text):  # case-sensitive: "US" the country, not "us" the pronoun
        mask |= 1 << REGION_INDEX["united-states"]
    return mask


_BOILERPLATE_RE = re.compile(
    r"(?:Journal of Open Humanities Data|Research Data Journal for the Humanities and Social Sciences)\s*:?|"
    r"Hugging Face (?:model|dataset|space)|Harvard Dataverse|Programming Historian|Austrian National Library|"
    r"(?:American|British|European|Canadian|Scandinavian) (?:Journal of [A-Z][\w ]+|Political Science Review)|"
    r"Latin (?:script|alphabet)",
)


def facet_text(rec: dict[str, Any]) -> str:
    """The words a facet may be read from. The account name is left out: 'usa-dev/tool' is not about the USA."""
    full_name = str(rec.get("full_name") or "")
    name = full_name.split(":", 1)[1] if ":" in full_name else full_name.split("/")[-1]
    name = re.sub(r"[_./]|(?<=[a-z])-(?=[a-z])", " ", name)
    # SSH Open Marketplace keywords mix in demonyms that describe the catalogue, not the content
    raw_topics = [] if full_name.lower().startswith("sshoc:") else (rec.get("topics") or [])
    topics = " ; ".join(f"{t} ; {str(t).replace('-', ' ')}" for t in raw_topics)
    desc = str(rec.get("description") or rec.get("desc") or "")
    return _BOILERPLATE_RE.sub(" ", f"{name} . {desc} . {topics}")


def detect_facets(rec: dict[str, Any]) -> tuple[int, int]:
    """Return (era_mask, region_mask) for a catalog or crawler record."""
    curated_eras = [e for e in (rec.get("eras") or []) if e in ERA_INDEX]
    curated_regions = [r for r in (rec.get("regions") or []) if r in REGION_INDEX]
    text = facet_text(rec)
    era_mask = sum(1 << ERA_INDEX[e] for e in set(curated_eras)) if curated_eras else detect_eras(text)
    region_mask = sum(1 << REGION_INDEX[r] for r in set(curated_regions)) if curated_regions else detect_regions(text)
    return era_mask, region_mask


def era_ids(mask: int) -> list[str]:
    return [e["id"] for i, e in enumerate(ERAS) if mask >> i & 1]


def region_ids(mask: int) -> list[str]:
    return [r["id"] for i, r in enumerate(REGIONS) if mask >> i & 1]
