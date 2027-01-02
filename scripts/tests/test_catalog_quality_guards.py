"""Guards added after the December 2026 catalog audit: borrowed stars, homonyms, fake installers, guides."""

import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCRIPTS_DIR = ROOT / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import taxonomy  # noqa: E402
from crawl_github import targeted_queries_of_week  # noqa: E402
from merge_all_platforms import settle_registry_packages  # noqa: E402
from normalizers import is_own_repo  # noqa: E402


def package(name: str, homepage: str, stars: int, quality: float = 40.0, install: str = "npm install x") -> dict:
    return {
        "full_name": name, "platform": "packages", "platform_idx": taxonomy.PLATFORM_INDEX["packages"], "homepage": homepage,
        "stars": stars, "forks": 1, "stars_delta": 0, "quality": quality, "src_mask": 0, "install_cmd": install,
    }


def repo(name: str) -> dict:
    return {
        "full_name": name, "platform": "github", "platform_idx": 0, "homepage": "", "stars": 5, "forks": 0,
        "stars_delta": 0, "quality": 30.0, "src_mask": 0, "install_cmd": "",
    }


class BorrowedStarsTests(unittest.TestCase):
    def test_own_repo(self) -> None:
        self.assertTrue(is_own_repo("pypi:democracy-sim", "someone/democracy_sim"))
        self.assertFalse(is_own_repo("npm:@corsair-dev/geocodio", "corsairdev/corsair"))
        self.assertFalse(is_own_repo("npm:anything", None))

    def test_monorepo_stars_are_removed(self) -> None:
        out, stats = settle_registry_packages([package("npm:@corsair-dev/geocodio", "https://github.com/corsairdev/corsair", 5400)])
        self.assertEqual((out[0]["stars"], stats["unborrowed"]), (0, 1))
        self.assertLess(out[0]["quality"], 40.0)

    def test_package_folds_into_its_listed_repo(self) -> None:
        out, stats = settle_registry_packages(
            [repo("someone/democracy_sim"), package("pypi:democracy-sim", "https://github.com/someone/democracy_sim", 5, install="pip install democracy-sim")]
        )
        self.assertEqual(([r["full_name"] for r in out], stats["folded"]), (["someone/democracy_sim"], 1))
        self.assertEqual(out[0]["install_cmd"], "pip install democracy-sim")


class NoiseTests(unittest.TestCase):
    def verdict(self, name: str, desc: str, topics: list[str]) -> tuple[bool, str]:
        ok, _, reason = taxonomy.score_relevance(
            {"full_name": name, "platform": "github", "description": desc, "topics": topics, "stars": 200}, {"topic"}
        )
        return ok, reason

    def test_fake_installers_are_rejected(self) -> None:
        for name, desc, topics in [
            ("a/Render-In-2026", "Download the full version of Render In for Windows 10 and 11.", ["assyriology"]),
            ("a/Wayback-Machine-Latest-Version-2026", "Archive 2026 Access Activated Installer", ["wayback-machine"]),
            ("a/tango", "Route phone video", ["digital-preservation", "guide-tango-live", "install-tango-live"]),
        ]:
            self.assertEqual(self.verdict(name, desc, topics), (False, "trap:malware_lure"), name)

    def test_ordinary_downloaders_stay(self) -> None:
        self.assertTrue(self.verdict("a/ia-get", "Command-line downloader for the Internet Archive and the Wayback Machine", ["internet-archive", "wayback-machine", "web-archiving"])[0])

    def test_ai_output_checkers_are_not_fact_checking_of_politics(self) -> None:
        self.assertFalse(self.verdict("a/llm-guard", "Hallucination detection and fact-checking for LLM output", ["llm", "fact-checking"])[0])
        self.assertTrue(self.verdict("a/politifact-data", "Fact-checking dataset of political claims and misinformation", ["fact-checking", "misinformation"])[0])

    def test_weekly_audit_noise_families_are_rejected(self) -> None:
        cases = [
            ("liyf-code/reverse_practice", "python爬虫练习案例，汇总一些简单的js逆向案例。裁判文书数据，需要可联系。可代爬取xhs数据", []),
            ("strawberrynine/ZiWeiDouShu-Master", "紫微斗数大师级分析，基于古籍 希夷先生《紫微斗数》，含完整排盘算法与格局知识库", []),
            ("sofish/learn-js", "老婆想学 js 这件事就是一个政治任务", []),
            ("ammarmahmood1999/HeartHealthPrediction", "Machine learning techniques for heart disease prediction using authentic dataset", ["heart-health-prediction", "healthcare"]),
        ]
        for name, desc, topics in cases:
            self.assertFalse(self.verdict(name, desc, topics)[0], name)

    def test_new_subfields(self) -> None:
        for desc, topics, expected in [
            ("Fake news detection with BERT", ["fake-news-detection"], "fake-news-detection"),
            ("Oral history interview archive with time-coded transcripts", ["oral-history"], "oral-history-av"),
            ("Coordinated inauthentic behavior and influence operations on social media", ["influence-operations"], "influence-operations"),
        ]:
            subs = taxonomy.classify_repo({"full_name": "a/b", "description": desc, "topics": topics}, {"topic"})[2]
            self.assertIn(expected, subs)


class TargetedQueryTests(unittest.TestCase):
    def test_every_query_runs_once_in_four_weeks(self) -> None:
        queries = [f"q{i}" for i in range(281)]
        seen = [q for week in range(50, 54) for q in targeted_queries_of_week(queries, week)]
        self.assertEqual(sorted(seen), sorted(queries))


class GuideTests(unittest.TestCase):
    def test_guides_are_complete_and_point_into_the_catalog(self) -> None:
        guides = json.loads((ROOT / "public/data/guides.json").read_text(encoding="utf-8"))["guides"]
        names = {r[0].lower() for r in json.loads((ROOT / "public/data/repos.json").read_text(encoding="utf-8"))["rows"]}
        domains = {d["id"] for d in taxonomy.DOMAINS}
        self.assertEqual(len({g["id"] for g in guides}), len(guides))
        missing = []
        for g in guides:
            self.assertIn(g["domain"], domains, g["id"])
            for key in ("title_zh", "title_en", "summary_zh", "summary_en"):
                self.assertTrue(g[key].strip(), (g["id"], key))
            for step in g["steps"]:
                for key in ("title_zh", "title_en", "note_zh", "note_en"):
                    self.assertTrue(step[key].strip(), (g["id"], key))
                missing += [(g["id"], n) for n in step["items"] if n.lower() not in names]
        # The page skips an entry that a weekly sync has dropped (renamed or deleted upstream); more than a few need a fix
        self.assertLessEqual(len(missing), 4, missing)


if __name__ == "__main__":
    unittest.main()
