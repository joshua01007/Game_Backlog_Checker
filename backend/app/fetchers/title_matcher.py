import re
import unicodedata
from dataclasses import dataclass
from typing import Iterable, TypeVar

T = TypeVar("T")

_APOSTROPHE_RE = re.compile(r"[\u2018\u2019\u02bc'`]+")
_TRADEMARK_RE = re.compile(r"[™®©]")
_NON_ALNUM_RE = re.compile(r"[^a-z0-9]+")

# Standalone Roman numerals (ii..xv) normalized to Arabic digits so "IV" matches "4"
_ROMAN_TO_DIGIT = {
    "ii": "2",
    "iii": "3",
    "iv": "4",
    "v": "5",
    "vi": "6",
    "vii": "7",
    "viii": "8",
    "ix": "9",
    "x": "10",
    "xi": "11",
    "xii": "12",
    "xiii": "13",
    "xiv": "14",
    "xv": "15",
}

# Trailing platform/edition phrases that stores commonly append to the same base game
_TRAILING_PLATFORM_EDITION_PATTERNS = [
    r"(?:nintendo\s+)?switch\s*2\s+edition",
    r"(?:nintendo\s+)?switch\s+edition",
    r"ps4\s+(?:and\s+)?ps5",
    r"ps5\s+edition",
    r"ps4\s+edition",
    r"xbox\s+series\s+x\s*s",
    r"xbox\s+one\s+edition",
    r"for\s+nintendo\s+switch",
    r"game\s+of\s+the\s+year\s+edition",
    r"goty\s+edition",
    r"digital\s+deluxe\s+edition",
    r"deluxe\s+edition",
    r"ultimate\s+edition",
    r"definitive\s+edition",
    r"complete\s+edition",
    r"standard\s+edition",
    r"launch\s+edition",
    r"anniversary\s+edition",
    r"special\s+edition",
    r"collector\s*s\s+edition",
    r"gold\s+edition",
    r"goty",
    r"ps5",
    r"ps4",
    r"pc",
]
_TRAILING_PATTERN_RE = re.compile(
    r"(?:\s+(?:" + "|".join(_TRAILING_PLATFORM_EDITION_PATTERNS) + r"))+$"
)

# Non-game add-ons/upgrades/demos rejected unless explicitly requested in the query
_ADDON_KEYWORDS = {
    "upgrade",
    "dlc",
    "season pass",
    "expansion pass",
    "soundtrack",
    "ost",
    "artbook",
    "art book",
    "starter pack",
    "demo",
    "trial",
    "pack",
    "bundle",
    "add on",
    "addon",
    "skin",
    "costume",
}

# Suffixes like "Voidheart Edition" or "Tarnished Edition" allowed when extending a base title
_ALLOWED_EXTENSION_TAILS = {"edition", "remastered", "remake", "complete", "cut", "hd"}


def normalize_title(raw: str) -> str:
    """Normalize punctuation, accents, '&', trademarks, and Roman sequel numerals."""
    text = _TRADEMARK_RE.sub("", raw)
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii")
    text = _APOSTROPHE_RE.sub("", text)
    text = text.replace("&", " and ")
    text = _NON_ALNUM_RE.sub(" ", text.lower()).strip()
    if not text:
        return ""

    tokens = [_ROMAN_TO_DIGIT.get(tok, tok) for tok in text.split()]
    return " ".join(tokens)


def strip_edition_and_platform_tags(normalized: str) -> str:
    """Strip common trailing platform and edition suffixes repeatedly."""
    prev = None
    cur = normalized
    while cur and cur != prev:
        prev = cur
        cur = _TRAILING_PATTERN_RE.sub("", cur).strip()
    return cur


def _contains_disallowed_addon_keyword(query_norm: str, cand_norm: str) -> bool:
    for kw in _ADDON_KEYWORDS:
        kw_pattern = rf"\b{re.escape(kw)}\b"
        if re.search(kw_pattern, cand_norm) and not re.search(kw_pattern, query_norm):
            return True
    return False


def score_title_match(query: str, candidate: str) -> int | None:
    """
    Score how strictly `candidate` represents the exact same game as `query`.
    Returns an integer score (higher is better) or None if rejected.
    """
    q_norm = normalize_title(query)
    c_norm = normalize_title(candidate)
    if not q_norm or not c_norm:
        return None

    if _contains_disallowed_addon_keyword(q_norm, c_norm):
        return None

    # Exact full normalized title match (highest priority)
    if c_norm == q_norm:
        return 100

    q_core = strip_edition_and_platform_tags(q_norm)
    c_core = strip_edition_and_platform_tags(c_norm)
    if not q_core or not c_core:
        return None

    # Core title exact match (e.g. "Sekiro: Shadows Die Twice - GOTY Edition" vs "Sekiro: Shadows Die Twice")
    if c_core == q_core:
        # Slightly prefer candidate whose length/specificity is closer to the query
        return 92 if c_norm == q_core else 88

    # Allow base query matching a store-specific named edition (e.g. "Hollow Knight" -> "Hollow Knight: Voidheart Edition")
    # ONLY when the candidate appends tokens ending in an edition marker (never a sequel like "Silksong" or "2")
    if c_core.startswith(f"{q_core} "):
        remainder = c_core[len(q_core) :].strip()
        rem_tokens = remainder.split()
        if 1 <= len(rem_tokens) <= 4 and rem_tokens[-1] in _ALLOWED_EXTENSION_TAILS:
            # Guard against sequels disguised before "Edition", e.g. "Hades 2 Nintendo Switch Edition"
            if not any(tok.isdigit() for tok in rem_tokens[:-1]):
                return 76

    return None


@dataclass(slots=True)
class MatchedCandidate[T]:
    item: T
    title: str
    score: int


def pick_best_title_match(
    query: str,
    candidates: Iterable[tuple[str, T]],
) -> MatchedCandidate[T] | None:
    """Pick the highest-scoring strictly matched candidate, or None if none qualify."""
    best: MatchedCandidate[T] | None = None
    for cand_title, item in candidates:
        score = score_title_match(query, cand_title)
        if score is None:
            continue
        if best is None or score > best.score:
            best = MatchedCandidate(item=item, title=cand_title, score=score)
    return best
