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

    def test_modern_charters_are_not_medieval(self) -> None:
        self.assertNotIn("medieval", facets("npm:@betanyc/nyc-charter-laws-rules", "MCP server for NYC Charter and Administrative Code")[0])
        self.assertNotIn("medieval", facets("x/un-charter", "UN Charter Chapter VII peacebuilding analysis")[0])
        self.assertNotIn("medieval", facets("x/school-choice", "Public, charter, private or homeschool student survey")[0])
        self.assertNotIn("medieval", facets("x/canadian-charter", "Supreme Court decisions referencing the Canadian Charter of Rights")[0])
        self.assertIn("medieval", facets("x/monastic", "Edition of royal charters and monastic charters")[0])

    def test_non_german_ddr_acronyms_are_not_cold_war(self) -> None:
        self.assertNotIn("cold-war", facets("dataverse:Judicial Voice", "Data on DDR (section 4) of the Judicial Voice of the Courts of Appeals")[0])
        self.assertNotIn("cold-war", facets("eRougemont/ddr-articles", "Denis de Rougemont, compilations d'articles de revue en XML/TEI")[0])
        self.assertNotIn("cold-war", facets("x/ddr4", "DDR memory timing benchmark")[0])
        self.assertIn("cold-war", facets("sshoc:OWID", "Sprachgebrauch der Wendezeit in der DDR und in der Bundesrepublik")[0])
        self.assertIn("cold-war", facets("x/ddr-geschichte", "Quellen zur DDR-Geschichte")[0])

    def test_short_edge_overlaps_do_not_trigger_cold_war(self) -> None:
        self.assertEqual(facets("x/y", "Historical statistics 1911-1949")[0], ["world-wars"])
        self.assertEqual(facets("x/y", "Parliamentary debates 1990-2025")[0], ["contemporary"])
        self.assertEqual(facets("x/y", "Election returns 1987-2020")[0], ["contemporary"])
        self.assertEqual(facets("x/y", "European politics in the 1990s")[0], ["contemporary"])
        # Genuine Cold War spans (both short intra-era and >=5-year multi-era) still match
        self.assertEqual(facets("x/y", "Diplomatic cables 1960-1962")[0], ["cold-war"])
        self.assertEqual(facets("x/y", "Diplomatic cables 1986-2020")[0], ["cold-war", "contemporary"])


if __name__ == "__main__":
    unittest.main()
