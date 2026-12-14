"""Remove person names from the training text. Training time only; nothing here is shipped.

A pre-trained spaCy NER model (en_core_web_sm, in the `ml` dependency group, never in the image)
tags PERSON spans in the resume text, restored to title case because the dataset is lowercased. Its
spans are noisy on resumes ("Jessica Claire Montgomery Street Data" comes back as one PERSON, and
"Sql" sometimes), so whole spans are never deleted. Instead each token is scored by how often NER
tags it as part of a person across the whole corpus, and only tokens tagged in at least half of
their occurrences (and at least three times) are removed everywhere. Any word that is part of a
skill name or alias is protected.

A second pass uses public name lists, so that names the NER missed are removed too: US first names
(the "baby names" counts, 1880-2008, from the hadley/data-baby-names repository) and surnames (US
Census 2010 surname file, public domain). A listed name is removed only if it is not part of a
skill name or alias, is not an English stop word, is at least 3 letters, and does not appear in
0.5% or more of all resumes (a word used that widely is a common word that happens to be a
surname, such as "manager" or "page"). The lists are downloaded into the git-ignored data folder
by `fetch_names()`.

The list of removed names is built from real people's resumes, so it is kept in memory and in the
git-ignored data folder only. Only counts reach the report.
"""

import csv
import io
import re
import urllib.request
import zipfile
from collections import Counter
from pathlib import Path

MIN_TAGGED = 3
MIN_SHARE = 0.5


def protected_words() -> set[str]:
    """Every word of every skill name and alias: these are never treated as names."""
    from app.data import load_data

    taxonomy, _ = load_data()
    words: set[str] = set()
    for skill in taxonomy.skills:
        for phrase in [skill.name, *skill.aliases]:
            words.update(re.findall(r"[a-z0-9]+", phrase.lower()))
    return words


def person_counts(texts: list[str], processes: int = 3) -> tuple[Counter[str], Counter[str]]:
    """(occurrences of each word, times NER tagged it inside a PERSON), across all texts."""
    import spacy

    nlp = spacy.load(
        "en_core_web_sm", exclude=["tagger", "parser", "attribute_ruler", "lemmatizer"]
    )
    nlp.max_length = 2_000_000
    titled = (" ".join(w.capitalize() for w in t.split()) for t in texts)
    total: Counter[str] = Counter()
    person: Counter[str] = Counter()
    for doc in nlp.pipe(titled, batch_size=16, n_process=processes):
        total.update(t.text.lower() for t in doc)
        for entity in doc.ents:
            if entity.label_ == "PERSON":
                person.update(t.text.lower() for t in entity)
    return total, person


def name_blacklist(total: Counter[str], person: Counter[str], protected: set[str]) -> set[str]:
    return {
        word
        for word, tagged in person.items()
        if tagged >= MIN_TAGGED
        and tagged / total[word] >= MIN_SHARE
        and word not in protected
        and len(word) > 1
        and word.isalpha()
    }


def strip_names(text: str, names: set[str]) -> str:
    return " ".join(t for t in text.split() if t not in names)


NAME_LISTS = Path(__file__).parent / "data" / "name_lists"
FIRST_NAMES_URL = "https://raw.githubusercontent.com/hadley/data-baby-names/master/baby-names.csv"
SURNAMES_URL = "https://www2.census.gov/topics/genealogy/2010surnames/names.zip"
MIN_NAME_LENGTH = 3
MAX_DOCUMENT_SHARE = 0.005
MIN_SURNAME_COUNT = 400  # people with the surname in the 2010 Census
MIN_FIRST_NAME_SHARE = 0.0005  # summed yearly share (percent of births) in the baby-names file


def fetch_names() -> dict[str, int]:
    """Download the two public name lists once (git-ignored) and return {name: how common}."""
    NAME_LISTS.mkdir(parents=True, exist_ok=True)
    first = NAME_LISTS / "first_names.csv"
    surnames = NAME_LISTS / "surnames.zip"
    for url, path in ((FIRST_NAMES_URL, first), (SURNAMES_URL, surnames)):
        if not path.exists():
            with urllib.request.urlopen(url, timeout=300) as response:  # noqa: S310
                path.write_bytes(response.read())
    names: dict[str, int] = {}
    shares: Counter[str] = Counter()
    with first.open(encoding="utf-8", newline="") as handle:
        for row in csv.DictReader(handle):
            shares[row["name"].lower()] += float(row["percent"])  # type: ignore[assignment]
    names.update({n: 1 for n, share in shares.items() if share >= MIN_FIRST_NAME_SHARE})
    with zipfile.ZipFile(surnames) as archive:
        rows = csv.DictReader(io.TextIOWrapper(archive.open("Names_2010Census.csv")))
        for row in rows:
            count = row["count"]
            if count.isdigit() and int(count) >= MIN_SURNAME_COUNT:
                names[row["name"].lower()] = int(count)
    return names


def listed_names(
    texts: list[str], protected: set[str], already: set[str], stop_words: set[str]
) -> set[str]:
    """Words that are on a public name list and safe to remove (see the module docstring)."""
    listed = fetch_names()
    documents: Counter[str] = Counter()
    for text in texts:
        documents.update(set(text.split()))
    limit = MAX_DOCUMENT_SHARE * len(texts)
    return {
        word
        for word in documents
        if word in listed
        and word.isalpha()
        and len(word) >= MIN_NAME_LENGTH
        and word not in protected
        and word not in stop_words
        and (documents[word] < limit or word in already)
    }
