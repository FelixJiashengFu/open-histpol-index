import sys
import unittest
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parents[1]
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

from facets import ERAS, REGIONS, detect_facets, era_ids, region_ids  # noqa: E402


def facets(name: str, desc: str = "", topics: list[str] | None = None, **extra) -> tuple[list[str], list[str]]:
    era, region = detect_facets({"full_name": name, "description": desc, "topics": topics or [], **extra})
    return era_ids(era), region_ids(region)


class FacetTests(unittest.TestCase):
    def test_ids_are_unique_and_fit_a_32_bit_mask(self) -> None:
        for facet in (ERAS, REGIONS):
            ids = [f["id"] for f in facet]
            self.assertEqual(len(ids), len(set(ids)))
            self.assertLess(len(ids), 31)

    def test_stated_periods_and_places_are_found(self) -> None:
        self.assertEqual(facets("x/charters", "Medieval charters from England"), (["medieval"], ["britain-ireland"]))
        eras, regions = facets("x/cbdb", "中国历代人物传记资料库，唐宋明清")
        self.assertIn("sinophone", regions)
        self.assertIn("medieval", eras)
        self.assertIn("cold-war", facets("x/y", "Cold War diplomatic cables")[0])
        self.assertIn("latin-america", facets("x/y", "Resultados electorales de México")[1])

    def test_no_evidence_means_no_label(self) -> None:
        self.assertEqual(facets("x/stm", "Structural topic models in R"), ([], []))

    def test_known_false_friends(self) -> None:
        self.assertNotIn("nineteenth", facets("x/y", "Victorian state election results")[0])
        self.assertNotIn("south-southeast-asia", facets("x/y", "Map of the Six Nations Indian Reserve, Ontario")[1])

    def test_historical_stages_of_english_are_medieval(self) -> None:
        self.assertEqual(facets("sshoc:Parsed Corpus of Old English Poetry", "Poetic texts from the Old English period")[0], ["medieval"])
        self.assertEqual(facets("x/y", "A dictionary of Middle English")[0], ["medieval"])
        self.assertEqual(facets("x/y", "English tokenizer"), ([], []))

    def test_curated_labels_win(self) -> None:
        eras, regions = facets("x/y", "Medieval charters from England", eras=["ancient"], regions=["africa"])
        self.assertEqual((eras, regions), (["ancient"], ["africa"]))


if __name__ == "__main__":
    unittest.main()
