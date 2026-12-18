import sys
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import crawl_science_ai as csa  # noqa: E402


class SshocTests(unittest.TestCase):
    def test_sshoc_keeps_approved_domain_tools_only(self):
        def item(pid, label, desc, status="approved"):
            return {"persistentId": pid, "label": label, "description": desc, "status": status,
                    "accessibleAt": ["https://github.com/acme/" + pid],
                    "properties": [{"type": {"code": "keyword"}, "concept": {"label": "Digital Humanities"}},
                                   {"type": {"code": "license"}, "value": "MIT"}]}
        page = {"tools": [
            item("abc", "Transkribus", "Handwritten text recognition for historical documents"),
            item("def", "Draft tool", "Handwritten text recognition for archives", status="draft"),
            item("ghi", "Spreadsheet", "A general office spreadsheet application"),
        ], "datasets": [], "pages": 1}
        with mock.patch.object(csa, "http_get_json", return_value=page):
            recs = {r["full_name"]: r for r in csa.crawl_sshoc("weekly")}
        self.assertIn("sshoc:Transkribus", recs)
        self.assertNotIn("sshoc:Draft tool", recs)
        rec = recs["sshoc:Transkribus"]
        self.assertEqual(rec["platform"], "registries")
        self.assertEqual(rec["license"], "MIT")
        self.assertIn("acme/abc", rec["github_url"])


class ProgrammingHistorianTests(unittest.TestCase):
    def test_lesson_directory_parsing(self):
        page = (
            '<ul><li class="lesson" data-topics="data-manipulation mapping" data-activity="analyzing" data-date="2021-05-03">'
            '<h2><a href="/en/lessons/georeferencing-qgis">Georeferencing in QGIS</a></h2>'
            '<div class="abstract">Learn how to georeference historical maps.</div></li>'
            '<li><a href="/en/about">About</a></li></ul>'
        )
        recs = csa.parse_proghist_directory(page, "en", "lessons")
        self.assertEqual(len(recs), 1)
        rec = recs[0]
        self.assertEqual(rec["id"], "proghist:en:georeferencing-qgis")
        self.assertEqual(rec["platform"], "lessons")
        self.assertTrue(rec["is_peer_reviewed"])
        self.assertIn("historical maps", rec["description"])
        self.assertIn("analyzing", rec["topics"])


class StataTests(unittest.TestCase):
    def test_bocode_listing_uppercase_markup(self):
        html = ('<LI class="list-group-item downfree"><A HREF="/c/boc/bocode/s458010.html">'
                'RDROBUST: Stata module for regression discontinuity estimation</A></LI>')
        recs = csa.parse_bocode_listing(html)
        self.assertEqual([r["id"] for r in recs], ["ssc:s458010"])

    def test_bocode_listing_keeps_domain_commands(self):
        html = (
            '<li><a href="/c/boc/bocode/s458000.html">RDROBUST: Stata module for regression discontinuity estimation</a></li>'
            '<li><a href="/c/boc/bocode/s458001.html">KCOUNTRY: Stata module to convert country codes</a></li>'
            '<li><a href="/c/boc/bocode/s458002.html">FASTSORT: Stata module to sort large datasets quickly</a></li>'
        )
        recs = {r["id"]: r for r in csa.parse_bocode_listing(html)}
        self.assertEqual(set(recs), {"ssc:s458000", "ssc:s458001"})
        self.assertEqual(recs["ssc:s458000"]["install_cmd"], "ssc install rdrobust")
        self.assertEqual(recs["ssc:s458000"]["platform"], "stata")


class DataverseTests(unittest.TestCase):
    def test_dataverse_skips_replication_packages_and_off_topic(self):
        d = {"data": {"items": [
            {"global_id": "doi:10.7910/DVN/AAA", "name": "Constituency-level election results, 1950-2020",
             "description": "Candidate vote counts for national parliamentary elections in 60 countries.",
             "keywords": ["elections"], "subjects": ["Social Sciences"], "url": "https://doi.org/10.7910/DVN/AAA"},
            {"global_id": "doi:10.7910/DVN/BBB", "name": "Replication Data for: Voters and parties",
             "description": "Replication files for the article on parliamentary elections and voters."},
            {"global_id": "doi:10.7910/DVN/CCC", "name": "Soil moisture measurements",
             "description": "Daily soil moisture readings from agricultural field sensors in 2019."},
        ]}}
        with mock.patch.object(csa, "DATAVERSE_HOSTS", {"dataverse.harvard.edu": "Harvard Dataverse"}), \
             mock.patch.object(csa, "DATAVERSE_QUERIES", ["election results"]), \
             mock.patch.object(csa, "http_get_json", return_value=d):
            recs = csa.crawl_dataverse("weekly")
        self.assertEqual([r["full_name"] for r in recs], ["dataverse:Constituency-level election results, 1950-2020"])
        self.assertEqual(recs[0]["platform"], "dataverse")


class HuggingFaceTests(unittest.TestCase):
    def test_huggingface_drops_quantized_reuploads(self):
        items = [
            {"id": "acme/parliament-speeches-bert", "downloads": 5000, "likes": 12, "tags": ["political", "fill-mask"]},
            {"id": "someone/Politics-7B-GGUF", "downloads": 9000, "likes": 20, "tags": ["gguf", "political"]},
        ]
        with mock.patch.object(csa, "HF_QUERIES", ["political"]), mock.patch.object(csa, "http_get_json", return_value=items):
            recs = csa.crawl_huggingface("weekly")
        names = {r["full_name"] for r in recs}
        self.assertIn("hf:acme/parliament-speeches-bert", names)
        self.assertNotIn("hf:someone/Politics-7B-GGUF", names)


class OpenAlexTests(unittest.TestCase):
    def test_abstract_rebuilt_from_inverted_index(self):
        inv = {"A": [0], "gazetteer": [2], "historical": [1]}
        self.assertEqual(csa.openalex_abstract(inv), "A historical gazetteer")
        self.assertEqual(csa.openalex_abstract(None), "")


class DomainFilterTests(unittest.TestCase):
    def test_domain_term_filter(self):
        self.assertTrue(csa.is_domain("Named entity recognition for historical newspapers"))
        self.assertTrue(csa.is_domain("Estimate ideal points from roll-call votes"))
        self.assertFalse(csa.is_domain("Finite-element solver for elasticity"))
        self.assertFalse(csa.is_domain("Web framework for building REST APIs"))


if __name__ == "__main__":
    unittest.main()
