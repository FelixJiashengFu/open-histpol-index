import sys
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import crawl_ecosystems_ext as eco  # noqa: E402


def _pkg(name, ecosystem, **kw):
    base = {
        "name": name, "ecosystem": ecosystem, "description": "", "homepage": "", "repository_url": "",
        "keywords_array": [], "registry_url": f"https://{ecosystem}.example/{name}", "downloads": 0,
        "dependent_repos_count": 0, "latest_release_number": "1.0", "repo_metadata": {},
    }
    base.update(kw)
    return base


class CrawlEcosystemsTests(unittest.TestCase):
    def _run(self, keyword, packages):
        page = {"name": keyword, "packages": packages}

        def fake_json(url, **kw):
            return page if f"keywords/{keyword}?" in url and "page=1" in url else {"packages": []}

        with mock.patch.object(eco, "ECOSYSTEM_KEYWORDS", [keyword]), \
             mock.patch.object(eco, "http_get_json", side_effect=fake_json):
            return {r["id"]: r for r in eco.crawl_ecosystems("weekly")}

    def test_strict_keyword_maps_registries_and_filters_noise(self):
        by_id = self._run("elections", [
            _pkg("electionguard", "pypi", description="End-to-end verifiable election tallies",
                 repository_url="https://github.com/acme/electionguard", downloads=90000, keywords_array=["elections"],
                 repo_metadata={"stargazers_count": 260, "forks_count": 80, "language": "Python"}),
            _pkg("RankedChoice", "julia", description="Ranked-choice voting tabulation"),
            _pkg("electionr", "cran", description="Tidy constituency election results"),
            _pkg("placeholder", "pypi"),
            _pkg("etcd-leader", "go", description="Leader election for etcd clusters", downloads=500),
            _pkg("some-hf-model", "huggingface", description="model", downloads=999),
        ])
        self.assertIn("pypi:electionguard", by_id)
        self.assertIn("julia:rankedchoice", by_id)
        self.assertIn("cran:electionr", by_id)
        self.assertNotIn("pypi:placeholder", by_id)
        self.assertNotIn("go:etcd-leader", by_id)
        self.assertFalse(any(k.startswith("huggingface:") for k in by_id))
        eg = by_id["pypi:electionguard"]
        self.assertEqual(eg["platform"], "packages")
        self.assertEqual(eg["source"], "pypi")
        self.assertEqual(eg["github_url"], "https://github.com/acme/electionguard")
        self.assertEqual(eg["install_cmd"], "pip install electionguard")
        self.assertEqual(by_id["cran:electionr"]["platform"], "cran")

    def test_ambiguous_keyword_requires_domain_text(self):
        by_id = self._run("history", [
            _pkg("histmaps", "pypi", description="Georeference historical maps and gazetteers", downloads=300),
            _pkg("zsh-history", "npm", description="Search your zsh shell history", downloads=5000),
            _pkg("history", "npm", description="Manage session history with JavaScript", downloads=900000),
        ])
        self.assertEqual(set(by_id), {"pypi:histmaps"})


if __name__ == "__main__":
    unittest.main()
