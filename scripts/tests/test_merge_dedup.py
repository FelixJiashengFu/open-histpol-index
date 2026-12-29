import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

SCRIPTS_DIR = Path(__file__).resolve().parents[1]
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import merge_all_platforms as map_mod  # noqa: E402
import taxonomy  # noqa: E402


class MergeDedupTests(unittest.TestCase):
    def test_reclassify_purges_leaks_and_deduplicates_across_doi_homepage_slug(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            data_dir = root / "data"
            state_dir = data_dir / "state"
            public_dir = root / "public" / "data"
            cache_dir = root / ".cache"
            for d in (data_dir, state_dir, public_dir, cache_dir):
                d.mkdir(parents=True, exist_ok=True)

            # Minimal sources_config, seeds, non_github_seeds
            (data_dir / "sources_config.json").write_text(
                json.dumps({"domain_orgs": ["quanteda", "mittagessen"]}),
                encoding="utf-8",
            )
            (data_dir / "seeds.json").write_text(
                json.dumps([
                    {
                        "repo": "quanteda/quanteda",
                        "domains": ["political-text"],
                        "subcategories": ["text-as-data"],
                        "note": "Quantitative analysis of textual data",
                    }
                ]),
                encoding="utf-8",
            )
            (data_dir / "non_github_seeds.json").write_text(
                json.dumps([
                    {
                        "id": "academic:parlgov",
                        "full_name": "academic:ParlGov",
                        "platform": "academic-web",
                        "source": "academic",
                        "url": "https://www.parlgov.org/",
                        "github_url": "",
                        "description": "Database of political parties, elections and cabinets in EU and OECD democracies.",
                        "language": "C++",
                        "license": "",
                        "topics": ["parties", "elections"],
                        "domains": ["legislatures-parties"],
                        "subcategories": ["parties-manifestos"],
                    }
                ]),
                encoding="utf-8",
            )

            # Seed an initial catalog containing 2 valid domain repos + 4 injected off-topic leaks
            langs = [{"name": "Python", "count": 4}, {"name": "Go", "count": 1}, {"name": "C++", "count": 1}]
            lics = [
                {"name": "Unspecified", "count": 1},
                {"name": "Apache-2.0", "count": 3},
                {"name": "MIT", "count": 1},
                {"name": "mit", "count": 1},
            ]
            qc_idx = taxonomy.DOMAIN_INDEX["political-text"]
            sub_idx = taxonomy.SUBCATEGORY_INDEX["text-as-data"]
            topic_mask = taxonomy.SOURCE_BIT["topic"]
            awesome_mask = taxonomy.SOURCE_BIT["awesome"]

            def mk_row(slug: str, desc: str, stars: int, lang_idx: int, lic_idx: int, mask: int, topics: list[str], hp: str = ""):
                return [
                    slug, desc, stars, 10, lang_idx, lic_idx, 5, "2024-01-01", 0,
                    qc_idx, 1 << qc_idx, [sub_idx], mask, topics, hp, "v1.0", 0, 75.0, 0, "", "",
                ]

            rows = [
                mk_row("quanteda/quanteda", "An R package for the quantitative analysis of textual data, widely used for political text.", 2000, 0, 1, topic_mask, ["text-as-data", "political-science"]),
                mk_row("mittagessen/htrtools", "Toolkit for training OCR and HTR models on historical manuscripts", 20, 0, 3, taxonomy.SOURCE_BIT["org"], []),
                mk_row("sindresorhus/awesome", "Awesome lists about all kinds of interesting topics", 350000, 0, 0, awesome_mask, ["lists"]),
                mk_row("ollama/ollama", "Get up and running with Llama, DeepSeek, Qwen", 180000, 1, 2, awesome_mask, ["llm"]),
                mk_row("electron/electron", "Build cross-platform desktop apps with JavaScript, HTML, and CSS", 115000, 2, 1, topic_mask, ["electron", "desktop"]),
                mk_row("atuinsh/atuin", "Magical shell history", 20000, 0, 1, topic_mask, ["history", "shell"]),
            ]
            (public_dir / "meta.json").write_text(
                json.dumps(
                    {
                        "v": 2,
                        "platforms": taxonomy.PLATFORMS,
                        "domains": taxonomy.DOMAINS,
                        "languages": langs,
                        "licenses": lics,
                        "sources": taxonomy.SOURCES,
                    }
                ),
                encoding="utf-8",
            )
            (public_dir / "repos.json").write_text(json.dumps({"v": 2, "fields": map_mod.V2_FIELDS, "rows": rows}), encoding="utf-8")

            # Add external connectors + install_cmd enrichment + cross-platform DOI & homepage duplicates
            (cache_dir / "ext_pkg_installs.json").write_text(
                json.dumps({"quanteda/quanteda": "install.packages(\"quanteda\")"}),
                encoding="utf-8",
            )
            (cache_dir / "ext_ecosystems.json").write_text(
                json.dumps([
                    {
                        "id": "pypi:parlspeech",
                        "full_name": "PyPI:parlspeech",
                        "platform": "packages",
                        "source": "pypi",
                        "url": "https://pypi.org/project/parlspeech/",
                        "github_url": "",
                        "description": "Python reader for ParlSpeech corpora of parliamentary speeches in national legislatures.",
                        "language": "python",
                        "license": "apache 2.0",
                        "topics": ["parliament", "political-science"],
                        "homepage": "https://parlspeech.readthedocs.io",
                        "install_cmd": "pip install parlspeech",
                        "is_peer_reviewed": True,
                    },
                    {
                        "id": "cran:quanteda",
                        "full_name": "CRAN:quanteda",
                        "platform": "cran",
                        "source": "cran",
                        "url": "https://cran.r-project.org/package=quanteda",
                        "github_url": "https://github.com/quanteda/quanteda",
                        "description": "Quantitative analysis of textual data",
                        "install_cmd": "install.packages(\"quanteda\")",
                        "topics": ["text-as-data"],
                    },
                ]),
                encoding="utf-8",
            )
            # Duplicate tool across Zenodo DOI + Academic Homepage
            (cache_dir / "ext_forges_pkgs.json").write_text(
                json.dumps([
                    {
                        "id": "gitlab:custom/histocr",
                        "full_name": "gitlab:custom/histocr",
                        "platform": "gitlab",
                        "source": "gitlab",
                        "url": "https://gitlab.com/custom/histocr",
                        "description": "OCR post-correction for historical newspapers with DOI 10.5334/johd.001",
                        "language": "FORTRAN",
                        "license": "BSD-3-Clause",
                        "homepage": "https://histocr-dh.org/docs",
                        "topics": ["ocr", "digital-humanities"],
                    }
                ]),
                encoding="utf-8",
            )
            (cache_dir / "ext_science_ai.json").write_text(
                json.dumps([
                    {
                        "id": "zenodo:999999",
                        "full_name": "zenodo:histocr-archive",
                        "platform": "zenodo",
                        "source": "zenodo",
                        "url": "https://doi.org/10.5334/johd.001",
                        "description": "Archived release of HistOCR post-correction for historical newspapers",
                        "topics": ["digital-humanities"],
                        "homepage": "http://invalid space url",
                        "license": "CC-BY",
                    }
                ]),
                encoding="utf-8",
            )

            with (
                mock.patch.object(map_mod, "DATA_DIR", data_dir),
                mock.patch.object(map_mod, "STATE_DIR", state_dir),
                mock.patch.object(map_mod, "PUBLIC_DATA_DIR", public_dir),
                mock.patch.object(map_mod, "CACHE_DIR", cache_dir),
            ):
                map_mod.merge_all_platforms(mode="weekly", reclassify=True)

            out_meta = json.loads((public_dir / "meta.json").read_text(encoding="utf-8"))
            out_repos = json.loads((public_dir / "repos.json").read_text(encoding="utf-8"))
            qreport = json.loads((state_dir / "quality_report.json").read_text(encoding="utf-8"))

            names = {r[0] for r in out_repos["rows"]}
            self.assertIn("quanteda/quanteda", names)
            self.assertIn("mittagessen/htrtools", names)
            self.assertIn("academic:ParlGov", names)
            self.assertIn("PyPI:parlspeech", names)

            # All 4 injected leaks purged!
            for leak in ("sindresorhus/awesome", "ollama/ollama", "electron/electron", "atuinsh/atuin"):
                self.assertNotIn(leak, names)

            # DOI dedup merged gitlab:custom/seqtool and zenodo:seqtool-archive into 1 row with both sources
            mole_rows = [r for r in out_repos["rows"] if "histocr" in r[0].lower()]
            self.assertEqual(len(mole_rows), 1)
            src_mask = int(mole_rows[0][12])
            self.assertTrue(bool(src_mask & taxonomy.SOURCE_BIT["gitlab"]))
            self.assertTrue(bool(src_mask & taxonomy.SOURCE_BIT["zenodo"]))

            # Canonical license & language checks + scanpy enriched with pypi install_cmd
            lic_names = [x["name"] for x in out_meta["licenses"]]
            self.assertEqual(len(lic_names), len({x.lower() for x in lic_names}), f"Duplicate license case: {lic_names}")
            lang_names = [x["name"] for x in out_meta["languages"]]
            self.assertNotIn("FORTRAN", lang_names)
            self.assertIn("Fortran", lang_names)

            quanteda_row = next(r for r in out_repos["rows"] if r[0] == "quanteda/quanteda")
            self.assertEqual(quanteda_row[20], 'install.packages("quanteda")')

            self.assertEqual(qreport["github_purged_count"], 4)
            self.assertEqual(qreport["hygiene"]["malformed_homepage_count"], 0)


if __name__ == "__main__":
    unittest.main()


class OwnerFloodCapTests(unittest.TestCase):
    def test_caps_prolific_low_star_owner_but_spares_orgs_seeds_and_starred_repos(self) -> None:
        recs: dict = {}
        for i in range(40):
            recs[f"farm/repo{i:02d}"] = {"stars": 0, "pushed_days": i}
        recs["farm/popular"] = {"stars": 50, "pushed_days": 900}
        recs["farm/seeded"] = {"stars": 0, "pushed_days": 900}
        for i in range(40):
            recs[f"cern/pkg{i:02d}"] = {"stars": 0, "pushed_days": i}

        kept, dropped = map_mod.cap_owner_floods(recs, {"cern"}, {"farm/seeded"})

        farm_low = [k for k in kept if k.startswith("farm/repo")]
        self.assertEqual(len(farm_low), map_mod.OWNER_FLOOD_CAP)
        self.assertIn("farm/repo00", kept)  # most recently pushed survive
        self.assertNotIn("farm/repo39", kept)
        self.assertIn("farm/popular", kept)
        self.assertIn("farm/seeded", kept)
        self.assertEqual(sum(k.startswith("cern/") for k in kept), 40)
        self.assertEqual(len(dropped), 40 - map_mod.OWNER_FLOOD_CAP)


class SpuriousGoModuleTests(unittest.TestCase):
    def test_go_proxy_entries_kept_only_for_go_repos(self) -> None:
        from merge_all_platforms import is_spurious_go_module

        self.assertTrue(is_spurious_go_module({"id": "go:github.com/quanteda/quanteda", "language": "Python"}))
        self.assertFalse(is_spurious_go_module({"id": "go:github.com/foo/bar", "language": "Go"}))
        self.assertFalse(is_spurious_go_module({"id": "go:github.com/foo/bar", "language": ""}))
        self.assertFalse(is_spurious_go_module({"id": "pypi:parlspeech", "language": "Python"}))


class ReclassifyFreshnessTests(unittest.TestCase):
    def test_reclassify_clears_stale_is_new_flag_but_keeps_recently_created(self) -> None:
        from datetime import datetime, timezone

        now = datetime(2026, 12, 29, tzinfo=timezone.utc)
        base = {
            "full_name": "org/parliament-analysis",
            "platform": "github",
            "desc": "Quantitative analysis of parliamentary debates and legislative roll-call votes",
            "stars": 120,
            "forks": 10,
            "language": "Python",
            "license": "MIT",
            "topics": ["parliament", "political-science"],
            "homepage": "",
            "release_tag": "",
            "src_mask": taxonomy.SOURCE_BIT["topic"],
            "dom_mask": 1 << taxonomy.DOMAIN_INDEX["legislatures-parties"],
            "primary_dom_idx": taxonomy.DOMAIN_INDEX["legislatures-parties"],
            "sub_idxs": [taxonomy.SUBCATEGORY_INDEX["legislative-data"]],
            "flags": 2,  # stale old is_new bit
        }

        ok_old, _, updated_old = map_mod._reclassify_existing_record(
            {**base, "created_date": "2019-05-01", "pushed_days": 400},
            is_github=True,
            now=now,
            domain_orgs=set(),
            seed_entry=None,
        )
        self.assertTrue(ok_old)
        self.assertFalse(updated_old["flags"] & 2, "stale old_flags & 2 must not be preserved on reclassify")

        ok_active_old, _, updated_active_old = map_mod._reclassify_existing_record(
            {**base, "created_date": "2019-05-01", "pushed_days": 5},
            is_github=True,
            now=now,
            domain_orgs=set(),
            seed_entry=None,
        )
        self.assertTrue(ok_active_old)
        self.assertFalse(updated_active_old["flags"] & 2, "old repo must not carry stale old_flags & 2 forever")

        ok_fresh, _, updated_fresh = map_mod._reclassify_existing_record(
            {**base, "created_date": "2026-12-15", "pushed_days": 2},
            is_github=True,
            now=now,
            domain_orgs=set(),
            seed_entry=None,
        )
        self.assertTrue(ok_fresh)
        self.assertTrue(updated_fresh["flags"] & 2, "repo created within 30 days should keep is_new")
