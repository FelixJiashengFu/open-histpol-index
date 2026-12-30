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
        self.assertEqual(len(SUBCATEGORY_LIST), 75)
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


class _ForbiddenSubcategoryPatterns:
    def items(self):
        raise AssertionError("classify_repo must use the inverted index, not SUBCATEGORY_PATTERNS")

    def __iter__(self):
        raise AssertionError("classify_repo must use the inverted index, not SUBCATEGORY_PATTERNS")

    def __getitem__(self, key):
        raise AssertionError("classify_repo must use the inverted index, not SUBCATEGORY_PATTERNS")


class InvertedIndexParityAndRegressionTests(unittest.TestCase):
    @staticmethod
    def _reference_score_subcategories(taxonomy_mod, topic_set, name_text, desc, query_hints, readme):
        sub_scores = {}
        for sub_id, pat_list in taxonomy_mod.SUBCATEGORY_PATTERNS.items():
            pts = 0.0
            for kw, pat in pat_list:
                if kw in topic_set:
                    pts += 5
                    continue
                if kw in taxonomy_mod.TOPIC_ONLY_KEYWORDS:
                    if pat.search(name_text):
                        pts += 2
                    continue
                if pat.search(name_text):
                    pts += 4
                elif pat.search(desc) or pat.search(query_hints):
                    pts += 3
                elif pat.search(readme):
                    pts += 1.5
            if pts > 0:
                if sub_id in taxonomy_mod.GENERIC_SUBCATEGORIES:
                    pts *= 0.4
                sub_scores[sub_id] = pts
        return sub_scores

    def test_inverted_index_parity_with_reference_loop_on_catalog_and_edge_cases(self):
        import json
        import re
        import taxonomy as taxonomy_mod

        repos_path = Path(__file__).resolve().parents[2] / "public" / "data" / "repos.json"
        with repos_path.open("r", encoding="utf-8") as f:
            payload = json.load(f)
        fields = payload["fields"]
        idx = {name: i for i, name in enumerate(fields)}
        rows = payload["rows"][:500]
        self.assertGreaterEqual(len(rows), 500)

        cases = [
            (
                {
                    "full_name": row[idx["fullName"]],
                    "description": row[idx["desc"]],
                    "topics": row[idx["topics"]] or [],
                    "url": row[idx["url"]],
                    "readme_snippet": "",
                },
                set(),
            )
            for row in rows
        ]
        # Edge cases: duplicate keywords (veraPDF/verapdf, correspSearch/correspsearch), mixed-case TOPIC_ONLY_KEYWORDS (conText), non-ASCII, trailing punct, #sat, Chinese text
        cases.extend([
            (
                {"full_name": "org/verapdf-correspsearch-context", "description": "veraPDF and correspSearch with leiden+ and jordà-schularick-taylor #sat 数学建模",
                 "topics": ["verapdf", "correspsearch", "context", "tei"], "readme_snippet": "eiCompare and democracyData tools"},
                {"topic:digital-humanities"},
            ),
            (
                {"full_name": "org/tei-edition", "description": "context analysis in tei manuscripts and leiden+2",
                 "topics": [], "readme_snippet": "correspsearch scholarly editions"},
                {"query:scholarly-editions"},
            ),
        ])

        for repo, signals in cases:
            full_name = (repo.get("full_name") or "").lower()
            desc = (repo.get("description") or "").lower()
            topic_set = {t.lower() for t in (repo.get("topics") or [])}
            readme = (repo.get("readme_snippet") or "").lower()
            query_hints = " ".join(s for s in signals if ":" in s).lower()
            name_text = re.sub(r"[/_.:]", " ", full_name)

            got = taxonomy_mod._score_subcategories(topic_set, name_text, desc, query_hints, readme)
            want = self._reference_score_subcategories(taxonomy_mod, topic_set, name_text, desc, query_hints, readme)
            self.assertEqual(got, want, f"Subcategory score mismatch for {repo['full_name']}")

    def test_classify_repo_uses_inverted_index_not_linear_patterns_loop(self):
        from unittest import mock
        import taxonomy as taxonomy_mod

        self.assertTrue(taxonomy_mod._SUBCATEGORY_TOKEN_INDEX)
        self.assertTrue(taxonomy_mod._TOPIC_TO_ENTRIES)
        self.assertEqual(set(taxonomy_mod.SUBCATEGORY_PATTERNS.keys()), set(taxonomy_mod.SUBCATEGORY_RULES.keys()))

        with mock.patch.object(taxonomy_mod, "SUBCATEGORY_PATTERNS", _ForbiddenSubcategoryPatterns()):
            primary, doms, subs, _ = classify_repo(
                {
                    "full_name": "org/iiif-viewer",
                    "description": "IIIF manifest viewer for digital archives and manuscripts",
                    "topics": ["iiif"],
                    "readme_snippet": "Supports TEI scholarly editions",
                },
                {"topic:iiif"},
            )
        self.assertEqual(primary, "archives-heritage")
        self.assertIn("archives-heritage", doms)
        self.assertTrue(subs)

    def test_non_ascii_fallback_regexes_skipped_on_pure_ascii_text(self):
        from unittest import mock
        import taxonomy as taxonomy_mod

        self.assertTrue(taxonomy_mod._SUBCATEGORY_NON_ASCII_FALLBACK_ENTRIES)
        self.assertEqual(
            taxonomy_mod._SUBCATEGORY_FALLBACK_ENTRIES,
            taxonomy_mod._SUBCATEGORY_ASCII_FALLBACK_ENTRIES
            + taxonomy_mod._SUBCATEGORY_NON_ASCII_FALLBACK_ENTRIES,
        )

        called = []

        class _ForbiddenNonAsciiPattern:
            def search(self, text):
                called.append(text)
                raise AssertionError(f"non-ASCII fallback regex must not run on pure-ASCII text: {text!r}")

        guarded = [
            (entry_id, sub_id, _ForbiddenNonAsciiPattern(), is_topic_only)
            for entry_id, sub_id, _, is_topic_only in taxonomy_mod._SUBCATEGORY_NON_ASCII_FALLBACK_ENTRIES
        ]
        with mock.patch.object(taxonomy_mod, "_SUBCATEGORY_NON_ASCII_FALLBACK_ENTRIES", guarded):
            primary, doms, subs, _ = classify_repo(
                {
                    "full_name": "org/iiif-viewer",
                    "description": "Pure ASCII description for IIIF digital archives and manuscripts",
                    "topics": ["iiif", "digital-humanities"],
                    "readme_snippet": "Supports TEI scholarly editions and archival metadata",
                },
                {"topic:iiif"},
            )
        self.assertEqual(called, [])
        self.assertEqual(primary, "archives-heritage")
        self.assertIn("archives-heritage", doms)
        self.assertTrue(subs)

        # Confirm the guard still runs non-ASCII fallback patterns when non-ASCII text is present.
        with mock.patch.object(taxonomy_mod, "_SUBCATEGORY_NON_ASCII_FALLBACK_ENTRIES", guarded):
            with self.assertRaises(AssertionError):
                taxonomy_mod._score_subcategories(set(), "org/repo", "古籍 数字化 档案", "", "")

    def test_fallback_parity_on_pure_ascii_mixed_cjk_and_ascii_punctuation_keywords(self):
        import re
        from unittest import mock
        import taxonomy as taxonomy_mod

        synthetic_rules = {
            "text-encoding": ["tei", ":::", "古籍"],
            "archives-heritage": ["iiif", "+++", "档案"],
        }
        synthetic_topic_only = {"+++"}
        token_idx, ascii_fb, non_ascii_fb, topic_map = taxonomy_mod._build_subcategory_index(
            synthetic_rules, synthetic_topic_only, lowercase_patterns=True
        )
        self.assertEqual(len(ascii_fb), 2)
        self.assertEqual(len(non_ascii_fb), 2)

        synthetic_patterns = {
            sub_id: [
                (kw, re.compile(rf"(?<![a-z0-9]){re.escape(kw.lower())}(?![a-z0-9])"))
                for kw in kws
            ]
            for sub_id, kws in synthetic_rules.items()
        }

        test_cases = [
            # Pure ASCII with ASCII-punctuation fallback keywords (including topic-only in name vs desc)
            (set(), "org/tool +++", "uses ::: delimiter and tei markup", "", ""),
            # Pure ASCII without matching fallback keywords
            (set(), "org/plain", "standard iiif viewer for manuscripts", "", "+++"),
            # Mixed ASCII and CJK
            (set(), "org/cjk-tool", "tei and 古籍 with ::: notation", "query:档案", "iiif"),
            # CJK only in readme
            ({"tei"}, "org/readme-cjk", "pure ascii description", "", "古籍 档案"),
        ]

        with (
            mock.patch.object(taxonomy_mod, "_SUBCATEGORY_TOKEN_INDEX", token_idx),
            mock.patch.object(taxonomy_mod, "_SUBCATEGORY_ASCII_FALLBACK_ENTRIES", ascii_fb),
            mock.patch.object(taxonomy_mod, "_SUBCATEGORY_NON_ASCII_FALLBACK_ENTRIES", non_ascii_fb),
            mock.patch.object(taxonomy_mod, "_TOPIC_TO_ENTRIES", topic_map),
            mock.patch.object(taxonomy_mod, "SUBCATEGORY_PATTERNS", synthetic_patterns),
            mock.patch.object(taxonomy_mod, "TOPIC_ONLY_KEYWORDS", synthetic_topic_only),
        ):
            for topic_set, name_text, desc, query_hints, readme in test_cases:
                got = taxonomy_mod._score_subcategories(topic_set, name_text, desc, query_hints, readme)
                want = self._reference_score_subcategories(taxonomy_mod, topic_set, name_text, desc, query_hints, readme)
                self.assertEqual(got, want)


if __name__ == "__main__":
    unittest.main()
