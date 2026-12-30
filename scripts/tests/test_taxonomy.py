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
    weekly_new_score,
    weekly_new_sort_key,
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

    def test_audited_off_topic_spotlight_cases_rejected(self):
        spotlight_cases = [
            {
                "full_name": "liyf-code/reverse_practice",
                "description": "python爬虫练习案例，汇总一些简单的js逆向案例。抖音接口：http://117.72.170.87:9191/docs 。专利数据、工商数据、裁判文书数据，需要可联系。可代爬取xhs数据",
                "topics": [],
                "stars": 298,
            },
            {
                "full_name": "strawberrynine/ZiWeiDouShu-Master",
                "description": "紫微斗数大师级分析，基于古籍 希夷先生《紫微斗数》，融合倪海厦《天纪》体系，含完整排盘算法、四化系统、格局知识库，可以算任意一年/月/日的感情/健康/财运/事业运/学业运/移民运。",
                "topics": [],
                "stars": 150,
            },
            {
                "full_name": "sofish/learn-js",
                "description": "老婆想学 js 这件事就是一个政治任务",
                "topics": [],
                "stars": 141,
            },
            {
                "full_name": "ammarmahmood1999/HeartHealthPrediction",
                "description": "The major reason for the death in worldwide is the heart disease in high and low developed countries. The data scientist uses distinctive machine learning techniques for modeling health diseases by using authentic dataset",
                "topics": ["heart-health-prediction", "healthcare", "data-science", "random-forest"],
                "stars": 115,
            },
        ]
        for repo in spotlight_cases:
            ok, _, reason = score_relevance(repo, {"topic"})
            self.assertFalse(ok, f"Expected {repo['full_name']} to be rejected, got accepted ({reason})")

    def test_noise_owner_handle_does_not_block_domain_repo(self):
        repo = {
            "full_name": "astrology-dev/historical-parliament-records",
            "description": "Dataset and parser for nineteenth-century parliamentary debates and legislative roll-call votes",
            "topics": ["parliament", "digital-history"],
            "stars": 25,
        }
        self.assertTrue(accepted(repo))

    def test_deep_past_protects_legitimate_historical_divination_study(self):
        repo = {
            "full_name": "bumpper/Sortes-Astrampsychi",
            "description": "A digital re-creation of the ancient Greek Sortes Astrampsychi oracle for historians",
            "topics": ["divination", "digital-humanities"],
            "stars": 12,
        }
        self.assertTrue(accepted(repo))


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

    def test_is_new_requires_freshness_and_non_archived(self):
        base = {
            "full_name": "org/tool",
            "platform": "github",
            "description": "Historical parliament dataset toolkit",
            "stars": 50,
            "license": "MIT",
            "release_tag": "",
            "is_archived": False,
        }
        # Created within 30 days -> is_new
        _, f_recent_created = compute_quality_and_flags(base, 50, 20, 25, {"topic"}, False)
        self.assertTrue(f_recent_created & 2)

        # Created within 30 days but archived -> not is_new
        _, f_recent_archived = compute_quality_and_flags({**base, "is_archived": True}, 50, 5, 10, {"topic"}, False)
        self.assertFalse(f_recent_archived & 2)

        # Newly discovered GitHub repo pushed within 180d -> is_new
        _, f_active_new = compute_quality_and_flags({**base, "newly_discovered": True}, 50, 120, 900, {"topic"}, False)
        self.assertTrue(f_active_new & 2)

        # Newly discovered GitHub repo stale (>180d) -> not is_new
        _, f_stale_gh = compute_quality_and_flags({**base, "newly_discovered": True}, 50, 200, 900, {"topic"}, False)
        self.assertFalse(f_stale_gh & 2)

        # Newly discovered GitHub repo archived -> not is_new
        _, f_arch_new = compute_quality_and_flags({**base, "newly_discovered": True, "is_archived": True}, 50, 5, 900, {"topic"}, False)
        self.assertFalse(f_arch_new & 2)

        # Non-GitHub academic platform: eligible up to 365d or with release
        non_gh = {**base, "full_name": "dataverse:dataset-1", "platform": "dataverse", "newly_discovered": True}
        _, f_non_gh_300 = compute_quality_and_flags(non_gh, 50, 300, 800, {"dataverse"}, False)
        self.assertTrue(f_non_gh_300 & 2)
        _, f_non_gh_rel = compute_quality_and_flags({**non_gh, "release_tag": "v2.0"}, 50, 9999, 800, {"dataverse"}, False)
        self.assertTrue(f_non_gh_rel & 2)
        _, f_non_gh_stale = compute_quality_and_flags(non_gh, 50, 500, 800, {"dataverse"}, False)
        self.assertFalse(f_non_gh_stale & 2)

    def test_weekly_new_ranking_prioritizes_recency_and_quality_over_old_stars(self):
        from datetime import datetime, timezone

        now = datetime(2026, 12, 29, tzinfo=timezone.utc)
        fresh_tool = {
            "full_name": "a/fresh-hist-tool",
            "created_date": "2026-12-20",
            "pushed_days": 2,
            "quality": 58.0,
            "stars": 18,
        }
        old_backfill = {
            "full_name": "b/old-high-star-backfill",
            "created_date": "2018-04-10",
            "pushed_days": 140,
            "quality": 74.0,
            "stars": 2500,
        }
        self.assertGreater(weekly_new_score(fresh_tool, now), weekly_new_score(old_backfill, now))
        ranked = sorted([old_backfill, fresh_tool], key=lambda r: weekly_new_sort_key(r, now))
        self.assertEqual([r["full_name"] for r in ranked], ["a/fresh-hist-tool", "b/old-high-star-backfill"])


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
        topics_vocab = payload.get("topicsVocab")
        rows = payload["rows"][:500]
        self.assertGreaterEqual(len(rows), 500)

        cases = [
            (
                {
                    "full_name": row[idx["fullName"]],
                    "description": row[idx["desc"]],
                    "topics": (
                        [topics_vocab[t] for t in (row[idx["topics"]] or []) if isinstance(t, int) and 0 <= t < len(topics_vocab)]
                        if isinstance(topics_vocab, list)
                        else (row[idx["topics"]] or [])
                    ),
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
