import sys
import unittest
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import crawl_github as cgp  # noqa: E402


def _node(slug: str, stars: int = 2500, created: str = "2014-01-01T00:00:00Z") -> dict:
    return {
        "nameWithOwner": slug,
        "description": "OCR engine for historical documents and manuscripts",
        "stargazerCount": stars,
        "forkCount": 80,
        "isArchived": False,
        "isFork": False,
        "createdAt": created,
        "pushedAt": "2026-12-01T00:00:00Z",
        "homepageUrl": "http:/kraken.re",
        "primaryLanguage": {"name": "Python"},
        "licenseInfo": {"spdxId": "BSD-3-Clause"},
        "repositoryTopics": {"nodes": [{"topic": {"name": "digital-humanities"}}]},
        "latestRelease": {"tagName": "v5.6.0", "publishedAt": "2026-10-01T00:00:00Z"},
    }


class FakeGraphQLClient:
    def __init__(self):
        self.queries = []

    def graphql(self, query: str):
        self.queries.append(query)
        return {"data": {"r0": _node("mittagessen/kraken")}}


class GitHubCrawlerHardeningTests(unittest.TestCase):
    def test_valid_slug_filter_blocks_malformed_graphql_injection(self):
        client = FakeGraphQLClient()
        state = cgp.CrawlerState()
        cgp.hydrate_slugs_graphql(client, ['bad/slug"inject', "missing-slash", "mittagessen/kraken"], state, default_signal="seed")
        self.assertEqual(len(client.queries), 1)
        self.assertNotIn("inject", client.queries[0])
        self.assertIn("mittagessen/kraken", state.repos)
        self.assertEqual(state.repos["mittagessen/kraken"]["homepage"], "http://kraken.re")

    def test_mega_orgs_excluded_from_auto_expand(self):
        client = FakeGraphQLClient()
        state = cgp.CrawlerState()
        for idx in range(5):
            state.add_repo({"full_name": f"microsoft/tool-{idx}", "stars": 100, "topics": ["political-science"],
                            "description": "election data tool"}, "readme")
        called = []
        client.request_json = lambda *a, **kw: called.append(a)
        client.graphql = lambda *a, **kw: called.append(a) or {"data": {}}
        cgp.auto_expand_orgs(client, set(), state, set())
        self.assertEqual(called, [])

    def test_extract_github_slugs_from_abstract_text(self):
        text = ("Code at https://github.com/foo/bar-hist. and github.com/Baz/qux_v2), see also "
                "https://github.com/topics/history and https://github.com/foo/bar-hist/tree/main")
        slugs = cgp.extract_github_slugs(text)
        self.assertIn("foo/bar-hist", slugs)
        self.assertIn("Baz/qux_v2", slugs)
        self.assertEqual(len([s for s in slugs if s.lower() == "foo/bar-hist"]), 1)
        self.assertFalse(any(s.startswith("topics/") for s in slugs))

    def test_parse_arxiv_feed_rejoins_wrapped_urls(self):
        feed = """<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xmlns:opensearch="http://a9.com/-/spec/opensearch/1.1/"
      xmlns:arxiv="http://arxiv.org/schemas/atom">
  <opensearch:totalResults>1</opensearch:totalResults>
  <entry>
    <id>http://arxiv.org/abs/2401.00001v1</id>
    <summary>We release our corpus code at https://github.com/
      histcorp/ocr-gpu for reproducibility.</summary>
    <arxiv:primary_category term="cs.DL"/>
    <category term="cs.DL"/>
    <category term="cs.DC"/>
  </entry>
</feed>"""
        total, entries = cgp.parse_arxiv_feed(feed)
        self.assertEqual(total, 1)
        self.assertEqual(entries[0]["primary"], "cs.DL")
        self.assertIn("histcorp/ocr-gpu", entries[0]["slugs"])
        self.assertEqual(cgp.parse_arxiv_feed(""), (0, []))
        self.assertEqual(cgp.parse_arxiv_feed("<not xml"), (0, []))

    def test_exhaustive_search_shards_by_creation_date(self):
        """A query over the 1,000 cap is split into date windows until each window fits."""
        calls: list[str] = []

        def fake_search(client, q, max_pages=10, start_cursor=None):
            calls.append(q)
            if "created:" not in q:
                return 1500, [], "c1"  # whole range: over the cap
            if "2008-01-01..2016" in q or "2008-01-01..2017" in q:
                return 600, [{"full_name": f"a/early-{len(calls)}", "stars": 3, "description": "archive code"}], None
            return 900, [{"full_name": f"b/late-{len(calls)}", "stars": 3, "description": "archive code"}], None

        orig = cgp.run_graphql_search_all
        cgp.run_graphql_search_all = fake_search
        try:
            state = cgp.CrawlerState()
            cgp.exhaustive_search(object(), "topic:archives fork:false", state, "topic",
                                  lo=date(2008, 1, 1), hi=date(2026, 12, 1))
        finally:
            cgp.run_graphql_search_all = orig
        self.assertGreaterEqual(len(calls), 3)
        self.assertTrue(all("created:" in q for q in calls[1:]))
        self.assertGreaterEqual(len(state.repos), 2)


class CrawlerConcurrencyTests(unittest.TestCase):
    def test_hydrate_large_batches_concurrent_and_thread_safe(self):
        import re
        import threading
        import time

        self.assertGreater(cgp.HYDRATE_BATCH_SIZE, 40)
        self.assertGreaterEqual(cgp.HYDRATE_WORKERS, 3)

        slugs = [f"org/repo-{i}" for i in range(240)]
        state = cgp.CrawlerState()
        for s in slugs:
            state.queue_slug(s, "topic")
        state.add_arxiv_cat("org/repo-5", "cs.DL")

        lock = threading.Lock()
        inflight = [0]
        max_inflight = [0]
        batch_sizes = []

        class ConcurrentClient:
            gql_remaining = 4500

            def graphql(self, query: str):
                matches = re.findall(r'r(\d+): repository\(owner: "([^"]+)", name: "([^"]+)"\)', query)
                with lock:
                    batch_sizes.append(len(matches))
                    inflight[0] += 1
                    max_inflight[0] = max(max_inflight[0], inflight[0])
                time.sleep(0.02)
                data = {"rateLimit": {"remaining": 4500, "resetAt": "2026-12-28T00:00:00Z"}}
                for idx, owner, name in matches:
                    slug = f"{owner}/{name}"
                    if slug == "org/repo-3":
                        data[f"r{idx}"] = None
                    elif slug == "org/repo-5":
                        data[f"r{idx}"] = _node("neworg/repo-5-renamed")
                    else:
                        data[f"r{idx}"] = _node(slug)
                with lock:
                    inflight[0] -= 1
                return {"data": data}

        cgp.hydrate_slugs_graphql(ConcurrentClient(), slugs, state, batch_size=80, max_workers=3)
        self.assertEqual(batch_sizes, [80, 80, 80])
        self.assertGreaterEqual(max_inflight[0], 2)
        self.assertEqual(len(state.repos), 239)
        self.assertIn("org/repo-3", state.unresolved)
        self.assertEqual(state.aliases.get("org/repo-5"), "neworg/repo-5-renamed")
        self.assertIn("cs.DL", state.arxiv_cats.get("neworg/repo-5-renamed", set()))

    def test_hydrate_splits_failed_and_partial_batches_without_dropping_repos(self):
        import re

        slugs = [f"org/item-{i}" for i in range(24)]
        state = cgp.CrawlerState()
        calls = []

        class FlakyClient:
            gql_remaining = 4800

            def graphql(self, query: str):
                matches = re.findall(r'r(\d+): repository\(owner: "([^"]+)", name: "([^"]+)"\)', query)
                calls.append(len(matches))
                if len(matches) > 12:
                    return {"errors": [{"message": "Something went wrong while executing your query. Timeout"}]}
                if len(matches) == 12 and matches[0][2] == "item-0":
                    data = {f"r{idx}": _node(f"{owner}/{name}") for idx, owner, name in matches[:6]}
                    return {"data": data}
                data = {}
                for idx, owner, name in matches:
                    slug = f"{owner}/{name}"
                    data[f"r{idx}"] = None if slug == "org/item-23" else _node(slug)
                return {"data": data}

        cgp.hydrate_slugs_graphql(FlakyClient(), slugs, state, default_signal="seed", batch_size=24, max_workers=1)
        self.assertGreaterEqual(len(calls), 4)
        self.assertEqual(len(state.repos), 23)
        self.assertIn("org/item-23", state.unresolved)

    def test_http_client_adaptive_pacing_and_shared_backoff(self):
        from unittest.mock import patch

        client = cgp.HttpClient("fake-token")
        sleeps = []

        with patch.object(cgp.time, "sleep", side_effect=lambda s: sleeps.append(s)):
            client.update_gql_rate_limit({"remaining": 4000, "resetAt": "2026-12-28T00:00:00Z"})
            client.wait_for_gql_budget()
            self.assertEqual(sleeps, [])

            calls = [0]

            def fake_request_json(*args, **kwargs):
                calls[0] += 1
                if calls[0] == 1:
                    return {"errors": [{"message": "You have exceeded a secondary rate limit."}]}
                return {"data": {"rateLimit": {"remaining": 300, "resetAt": "2026-12-28T00:00:00Z"}}}

            client.request_json = fake_request_json
            res = client.graphql("query { viewer { login } }")
            self.assertIn("data", res)
            self.assertEqual(client.gql_remaining, 300)
            self.assertTrue(any(s >= 59.0 for s in sleeps))

    def test_weekly_topics_and_readme_use_thread_pool_and_honor_deadline(self):
        import threading
        import time

        lock = threading.Lock()
        inflight = [0]
        max_inflight = [0]
        paced = [0]

        class SearchClient:
            gql_remaining = 4900

            def search_pace(self, min_interval: float = 0.0):
                with lock:
                    paced[0] += 1

            def graphql(self, query: str, variables=None, is_search: bool = False):
                if is_search:
                    self.search_pace()
                with lock:
                    inflight[0] += 1
                    max_inflight[0] = max(max_inflight[0], inflight[0])
                time.sleep(0.02)
                q = (variables or {}).get("q", "")
                slug = f"org/hit-{abs(hash(q)) % 100000}"
                with lock:
                    inflight[0] -= 1
                return {
                    "data": {
                        "search": {
                            "repositoryCount": 1,
                            "pageInfo": {"hasNextPage": False, "endCursor": None},
                            "nodes": [_node(slug)],
                        }
                    }
                }

        cgp.set_discovery_budget(10.0)
        try:
            state = cgp.CrawlerState()
            client = SearchClient()
            cgp.channel_topics(client, {"strict_topics": [f"t{i}" for i in range(8)]}, state, mode="weekly")
            self.assertGreaterEqual(max_inflight[0], 2)
            self.assertGreaterEqual(paced[0], 8)

            max_inflight[0] = 0
            cgp.channel_readme_deep_scan(client, [f"q{i}" for i in range(8)], state, mode="weekly")
            self.assertGreaterEqual(max_inflight[0], 2)

            before_paced = paced[0]
            cgp._DISCOVERY_DEADLINE = time.monotonic() - 1.0
            cgp.channel_topics(client, {"strict_topics": ["after-deadline"]}, state, mode="weekly")
            cgp.channel_readme_deep_scan(client, ["after-deadline"], state, mode="weekly")
            self.assertEqual(paced[0], before_paced)
        finally:
            cgp.set_discovery_budget(0)

    def test_run_discovery_channels_executes_concurrently(self):
        import threading
        import time

        lock = threading.Lock()
        inflight = [0]
        max_inflight = [0]
        ran = []

        def make_task(name: str):
            def _fn():
                with lock:
                    inflight[0] += 1
                    max_inflight[0] = max(max_inflight[0], inflight[0])
                time.sleep(0.03)
                with lock:
                    ran.append(name)
                    inflight[0] -= 1
            return _fn

        cgp.run_discovery_channels([
            ("gh", make_task("gh")),
            ("ext", make_task("ext")),
            ("arxiv", make_task("arxiv")),
        ], max_workers=3)
        self.assertEqual(set(ran), {"gh", "ext", "arxiv"})
        self.assertGreaterEqual(max_inflight[0], 2)


if __name__ == "__main__":
    unittest.main()
