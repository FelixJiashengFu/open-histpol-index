import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from taxonomy import (  # noqa: E402
    ARXIV_SUBCATEGORY,
    DOMAIN_INDEX,
    DOMAINS,
    PLATFORMS,
    SOURCE_BIT,
    SOURCES,
    SUBCATEGORY_LIST,
    arxiv_topic,
    classify_repo,
    compute_quality_and_flags,
    days_since,
    normalize_platform,
    normalize_source,
    score_relevance,
)


def accepted(repo, signals=("topic",), **kw):
    return score_relevance(repo, set(signals), **kw)[0]


class TaxonomyContractTests(unittest.TestCase):
    def test_fourteen_domains_seventy_two_subfields(self):
        self.assertEqual(len(DOMAINS), 14)
        self.assertEqual(len(SUBCATEGORY_LIST), 72)
        ids = [s["id"] for s in SUBCATEGORY_LIST]
        self.assertEqual(len(ids), len(set(ids)), "subcategory ids must be unique")
        for d in DOMAINS:
            self.assertTrue(d["name_zh"] and d["name_en"] and d["icon"])

    def test_platforms_and_sources_contract(self):
        self.assertEqual(len(PLATFORMS), 13)
        self.assertEqual(PLATFORMS[0]["id"], "github")
        self.assertEqual(len(SOURCES), 24)
        self.assertEqual(SOURCES[:8], ["topic", "readme", "org", "awesome", "joss", "crates", "npm", "seed"])
        for i, s in enumerate(SOURCES):
            self.assertEqual(SOURCE_BIT[s], 1 << i)
        self.assertEqual(normalize_source("programming-historian"), "proghist")
        self.assertEqual(normalize_source("ssh-open-marketplace"), "sshoc")
        self.assertEqual(normalize_platform("r-universe"), "cran")
        self.assertEqual(normalize_source("codeberg"), "gitlab")
        self.assertEqual(normalize_platform("github"), "github")

    def test_arxiv_categories_map_to_known_subfields(self):
        subs = {s["id"] for s in SUBCATEGORY_LIST}
        for cat, sub in ARXIV_SUBCATEGORY.items():
            self.assertIn(sub, subs, f"{cat} -> {sub}")
        self.assertEqual(arxiv_topic("cs.DL"), "arxiv-cs-dl")


class RelevanceTests(unittest.TestCase):
    def test_flagship_domain_repos_accepted(self):
        cases = [
            {"full_name": "mittagessen/kraken", "description": "OCR engine for all the languages, with handwritten text recognition for historical documents",
             "topics": ["ocr", "htr", "digital-humanities"], "stars": 800},
            {"full_name": "quanteda/quanteda", "description": "An R package for the Quantitative Analysis of Textual Data",
             "topics": ["text-as-data", "text-analysis", "political-science"], "stars": 800},
            {"full_name": "mggg/GerryChain", "description": "Use MCMC to analyze districting plans and gerrymanders",
             "topics": ["redistricting", "gerrymandering"], "stars": 600},
            {"full_name": "ProjectMirador/mirador", "description": "An open-source, web-based multi-window image viewing platform with IIIF support",
             "topics": ["iiif", "cultural-heritage"], "stars": 600},
            {"full_name": "openstates/openstates-scrapers", "description": "Source for Open States scrapers of state legislatures",
             "topics": ["legislative-data", "open-government"], "stars": 800},
        ]
        for repo in cases:
            self.assertTrue(accepted(repo), repo["full_name"])

    def test_zero_topic_repo_with_strong_description_accepted(self):
        repo = {"full_name": "someone/rollcall-ideal", "description": "Estimate legislators' ideal points from roll-call votes in parliament",
                "topics": [], "stars": 4}
        self.assertTrue(accepted(repo, ("readme",)))

    def test_homonym_traps_rejected(self):
        traps = [
            {"full_name": "hashicorp/raft", "description": "Golang implementation of the Raft consensus protocol",
             "topics": ["raft", "consensus"], "stars": 8000},
            {"full_name": "atuinsh/atuin", "description": "Magical shell history", "topics": ["history", "shell"], "stars": 20000},
            {"full_name": "electron/electron", "description": "Build cross-platform desktop apps with JavaScript, HTML, and CSS",
             "topics": ["electron"], "stars": 115000},
            {"full_name": "remix-run/history", "description": "Manage session history with JavaScript", "topics": ["history", "routing"], "stars": 8000},
            {"full_name": "acme/kingdom-sim", "description": "Fantasy kingdom strategy game with elections and armies", "topics": ["game", "unity"], "stars": 70},
            {"full_name": "acme/party-planner", "description": "Plan your birthday party with friends and invitations", "topics": ["party", "react"], "stars": 40},
            {"full_name": "acme/git-history-viewer", "description": "Browse your git commit history in the terminal", "topics": ["git", "history"], "stars": 30},
        ]
        for repo in traps:
            self.assertFalse(accepted(repo), repo["full_name"])

    def test_registry_record_counts_as_domain_evidence(self):
        rec = {"full_name": "sshoc:transkribus", "platform": "registries", "url": "https://marketplace.sshopencloud.eu/tool-or-service/transkribus",
               "description": "Platform for handwritten text recognition and transcription of historical documents", "topics": []}
        self.assertTrue(accepted(rec, ("sshoc",)))


class ClassificationTests(unittest.TestCase):
    def test_classification_routes_to_expected_domains(self):
        cases = [
            ({"full_name": "x/tei-edit", "description": "Publish TEI XML scholarly digital editions", "topics": ["tei", "digital-edition"]}, "texts-editions"),
            ({"full_name": "x/redist", "description": "Simulate congressional redistricting plans and measure gerrymandering", "topics": ["redistricting"]}, "elections-voting"),
            ({"full_name": "x/ideal", "description": "Bayesian ideal point estimation from legislative roll-call votes", "topics": ["roll-call", "ideal-points"]}, "legislatures-parties"),
            ({"full_name": "x/oldmaps", "description": "Georeference and vectorize historical maps", "topics": ["historical-maps", "georeferencing"]}, "spatial-history"),
        ]
        for repo, want in cases:
            primary, doms, subs, _ = classify_repo(repo, {"topic"})
            self.assertIn(want, doms, f"{repo['full_name']}: {primary} {doms} {subs}")
            for s in subs:
                self.assertIn(s, {x["id"] for x in SUBCATEGORY_LIST})

    def test_seed_entry_overrides_domains(self):
        seed = {"repo": "x/y", "domains": ["conflict-ir"], "subcategories": ["conflict-events"], "note": ""}
        primary, doms, subs, _ = classify_repo({"full_name": "x/y", "description": "tool"}, {"seed"}, seed_entry=seed)
        self.assertEqual(primary, "conflict-ir")
        self.assertIn("conflict-events", subs)

    def test_awesome_list_flag(self):
        _, doms, _, is_awesome = classify_repo(
            {"full_name": "x/awesome-digital-history", "description": "A curated list of awesome digital history resources", "topics": ["awesome-list", "digital-history"]},
            {"awesome"},
        )
        self.assertTrue(is_awesome)
        self.assertIn(DOMAINS[DOMAIN_INDEX["infrastructure-education"]]["id"], doms)


class QualityTests(unittest.TestCase):
    def test_quality_bounds_archive_penalty_and_release_bonus(self):
        base = {"full_name": "x/y", "platform": "github", "description": "Historical census record linkage toolkit", "stars": 100,
                "license": "MIT", "release_tag": "v1.0.0", "is_archived": False}
        q0, f0 = compute_quality_and_flags(base, 60, 10, 200, {"topic"}, False)
        q_arch, f_arch = compute_quality_and_flags({**base, "is_archived": True}, 60, 10, 200, {"topic"}, False)
        q_norel, _ = compute_quality_and_flags({**base, "release_tag": ""}, 60, 10, 200, {"topic"}, False)
        self.assertTrue(1.0 <= q0 <= 100.0)
        self.assertAlmostEqual(q0 - q_arch, 18.0)
        self.assertAlmostEqual(q0 - q_norel, 8.0)
        self.assertTrue(f_arch & 1)
        self.assertFalse(f0 & 1)

    def test_days_since_accepts_date_only(self):
        self.assertGreater(days_since("2020-01-01"), 365)
        self.assertGreaterEqual(days_since(""), 0)


if __name__ == "__main__":
    unittest.main()
