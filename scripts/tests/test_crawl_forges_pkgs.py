import sys
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import crawl_forges_pkgs as cfp  # noqa: E402


class CrawlForgesTests(unittest.TestCase):
    def test_gitlab_record_prefixes_host_and_skips_forks(self):
        proj = {"path_with_namespace": "huma-num/nakala", "description": "Repository service for humanities research data",
                "web_url": "https://gitlab.huma-num.fr/huma-num/nakala", "star_count": 12, "forks_count": 4,
                "topics": ["archives"], "created_at": "2015-01-01T00:00:00Z", "last_activity_at": "2026-12-01T00:00:00Z",
                "http_url_to_repo": "https://gitlab.huma-num.fr/huma-num/nakala.git"}
        rec = cfp._gitlab_record(proj, "gitlab.huma-num.fr", label="Huma-Num")
        self.assertEqual(rec["id"], "gitlab.huma-num.fr:huma-num/nakala")
        self.assertEqual(rec["full_name"], "gitlab.huma-num.fr:huma-num/nakala")
        self.assertEqual(rec["platform"], "gitlab")
        self.assertIn("huma-num", rec["topics"])
        self.assertEqual(rec["install_cmd"], "git clone https://gitlab.huma-num.fr/huma-num/nakala.git")
        self.assertIsNone(cfp._gitlab_record({**proj, "forked_from_project": {"id": 1}}, "gitlab.huma-num.fr"))
        com = cfp._gitlab_record({**proj, "path_with_namespace": "acme/tei-tools", "web_url": "https://gitlab.com/acme/tei-tools"}, "gitlab.com")
        self.assertEqual(com["full_name"], "gitlab:acme/tei-tools")

    def test_gitlab_com_filters_unstarred_and_off_topic(self):
        page = [
            {"path_with_namespace": "acme/tei-tools", "description": "Convert TEI XML scholarly editions to HTML", "star_count": 30, "forks_count": 5},
            {"path_with_namespace": "me/empty", "description": "scratch", "star_count": 0, "forks_count": 0},
            {"path_with_namespace": "x/zsh-history-search", "description": "Shell history search for zsh", "star_count": 5, "forks_count": 1},
        ]
        with mock.patch.object(cfp, "GITLAB_COM_TOPICS", ["tei"]), \
             mock.patch.object(cfp, "http_get_json", return_value=page):
            recs = cfp.crawl_gitlab_com("weekly")
        self.assertEqual([r["full_name"] for r in recs], ["gitlab:acme/tei-tools"])

    def test_sourceforge_directory_parsing(self):
        block = (
            '<li itemprop="itemListElement" class="project-oss  ">'
            '<a href="/projects/gramps/" class="result-heading-title"><h3>Gramps</h3></a>'
            '<p class="subtitle">Genealogical research software</p>'
            '<div class="description">Gramps helps you track your family history and genealogy records.</div>'
            '<span class="count">1,234 weekly downloads</span>'
            '</li>'
        )
        with mock.patch.object(cfp, "SOURCEFORGE_DIRS", {"genealogy": 1}), \
             mock.patch.object(cfp, "http_get_text", return_value=f"<ul>{block}</ul>"):
            recs = cfp.crawl_sourceforge("full")
        self.assertEqual(recs[0]["id"], "sf:gramps")
        self.assertEqual(recs[0]["platform"], "sourceforge")
        self.assertEqual(recs[0]["full_name"], "sf:Gramps")
        self.assertEqual(recs[0]["downloads"], 1234)
        self.assertIn("family history", recs[0]["description"])

    def test_institutional_gitlabs_concurrent_preserves_order_and_isolates_failures(self):
        fake_hosts = {
            "gitlab.alpha.example": ("Alpha", 4, False),
            "gitlab.broken.example": ("Broken", 4, False),
            "gitlab.beta.example": ("Beta", 4, False),
        }

        def fake_get_json(url, **kwargs):
            if "gitlab.broken.example" in url:
                raise RuntimeError("host timeout")
            if "gitlab.alpha.example" in url:
                return [{
                    "path_with_namespace": "grp/tool-a",
                    "description": "Historical archive corpus analysis toolkit",
                    "web_url": "https://gitlab.alpha.example/grp/tool-a",
                    "star_count": 10,
                    "forks_count": 3,
                }]
            return [{
                "path_with_namespace": "grp/tool-b",
                "description": "Political science parliamentary roll-call analyzer",
                "web_url": "https://gitlab.beta.example/grp/tool-b",
                "star_count": 7,
                "forks_count": 2,
            }]

        with mock.patch.object(cfp, "INSTITUTIONAL_GITLABS", fake_hosts), \
             mock.patch.object(cfp, "http_get_json", side_effect=fake_get_json):
            recs = cfp.crawl_institutional_gitlabs("weekly")
        self.assertEqual(
            [r["id"] for r in recs],
            ["gitlab.alpha.example:grp/tool-a", "gitlab.beta.example:grp/tool-b"],
        )


if __name__ == "__main__":
    unittest.main()
