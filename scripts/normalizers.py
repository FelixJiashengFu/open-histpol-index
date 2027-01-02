"""
Canonical metadata normalizers for OpenHistPolIndex (Python 3.12 stdlib only).

Eliminates SPDX license case/truncation drift, language alias duplicates,
malformed homepage URLs, and inconsistent cross-platform dedup keys.
"""

from __future__ import annotations

import re
import urllib.parse
from typing import Iterable

_WS_RE = re.compile(r"\s+")

_GITHUB_URL_RE = re.compile(
    r"https?://(?:www\.)?github\.com/([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+)",
    re.IGNORECASE,
)

_DOI_RE = re.compile(r"(10\.\d{4,9}/[^\s\"'<>]+)", re.IGNORECASE)

_NON_REPO_OWNERS = {
    "topics", "orgs", "users", "marketplace", "sponsors", "features", "enterprise",
    "pricing", "about", "login", "signup", "settings", "explore", "trending",
    "collections", "events", "security", "solutions", "apps", "search",
    "notifications", "pulls", "issues", "actions", "codespaces", "copilot",
}

_NON_REPO_NAMES = {
    "issues", "pulls", "wiki", "releases", "actions", "blob", "tree", "archive",
}

_EMPTY_LICENSES = {
    "", "noassertion", "unspecified", "none", "other", "other license",
    "unknown", "not licensed", "custom", "file license", "other-at", "n/a",
    "notspecified", "not specified",
}

_LICENSE_EXACT_MAP: dict[str, str] = {
    "mit": "MIT",
    "mit-license": "MIT",
    "mit license": "MIT",
    "the mit license": "MIT",
    "mit-0": "MIT-0",
    "0bsd": "0BSD",
    "apache-2.0": "Apache-2.0",
    "apache2.0": "Apache-2.0",
    "apache 2.0": "Apache-2.0",
    "apache license 2.0": "Apache-2.0",
    "apache software license": "Apache-2.0",
    "apsl-2.0": "APSL-2.0",
    "gpl-3.0": "GPL-3.0",
    "gpl-3.0-only": "GPL-3.0",
    "gpl-3.0-or-later": "GPL-3.0",
    "gpl-v3": "GPL-3.0",
    "gplv3": "GPL-3.0",
    "gpl-2.0": "GPL-2.0",
    "gpl-2.0-only": "GPL-2.0",
    "gpl-2.0-or-later": "GPL-2.0",
    "gplv2": "GPL-2.0",
    "gpl-1.0": "GPL-1.0",
    "gpl-1.0-only": "GPL-1.0",
    "gpl-1.0-or-later": "GPL-1.0",
    "gpl": "GPL",
    "gnu general public license": "GPL",
    "lgpl-3.0": "LGPL-3.0",
    "lgpl-3.0-only": "LGPL-3.0",
    "lgpl-3.0-or-later": "LGPL-3.0",
    "lgpl-2.1": "LGPL-2.1",
    "lgpl-2.1-only": "LGPL-2.1",
    "lgpl-2.1-or-later": "LGPL-2.1",
    "lgpl": "LGPL",
    "agpl-3.0": "AGPL-3.0",
    "agpl-3.0-only": "AGPL-3.0",
    "agpl-3.0-or-later": "AGPL-3.0",
    "apgl-v3": "AGPL-3.0",
    "agplv3": "AGPL-3.0",
    "affero gnu public license": "AGPL-3.0",
    "bsd-3-clause-clear": "BSD-3-Clause-Clear",
    "bsd-3-clause": "BSD-3-Clause",
    "3-clause": "BSD-3-Clause",
    "3-clause bsd": "BSD-3-Clause",
    "new bsd": "BSD-3-Clause",
    "bsd-2-clause": "BSD-2-Clause",
    "2-clause": "BSD-2-Clause",
    "2-clause bsd": "BSD-2-Clause",
    "bsd": "BSD",
    "bsd license": "BSD",
    "bsd-like": "BSD",
    "cc-by": "CC-BY-4.0",
    "cc-by-4.0": "CC-BY-4.0",
    "cc by 4.0": "CC-BY-4.0",
    "creative commons attribution license": "CC-BY-4.0",
    "cc-by-sa": "CC-BY-SA-4.0",
    "cc-by-sa-4.0": "CC-BY-SA-4.0",
    "cc by-sa 4.0": "CC-BY-SA-4.0",
    "creative commons attribution sharealike": "CC-BY-SA-4.0",
    "cc-by-nc": "CC-BY-NC-4.0",
    "cc-by-nc-4.0": "CC-BY-NC-4.0",
    "cc by-nc 4.0": "CC-BY-NC-4.0",
    "cc-by-nc-sa-4.0": "CC-BY-NC-SA-4.0",
    "cc by-nc-sa 4.0": "CC-BY-NC-SA-4.0",
    "cc-by-nc-nd": "CC-BY-NC-ND-4.0",
    "cc-by-nc-nd-4.0": "CC-BY-NC-ND-4.0",
    "cc by-nc-nd 4.0": "CC-BY-NC-ND-4.0",
    "cc-by-nc-sa-3.0": "CC-BY-NC-SA-3.0",
    "cc-by-nc-3.0": "CC-BY-NC-3.0",
    "cc-by-sa-3.0": "CC-BY-SA-3.0",
    "cc-by-2.0": "CC-BY-2.0",
    "cc0-1.0": "CC0-1.0",
    "cc-zero": "CC0-1.0",
    "cc0": "CC0-1.0",
    "mpl-2.0": "MPL-2.0",
    "isc": "ISC",
    "isc-license": "ISC",
    "isc license": "ISC",
    "unlicense": "Unlicense",
    "artistic-2.0": "Artistic-2.0",
    "artistic license": "Artistic-2.0",
    "artistic license 2.0": "Artistic-2.0",
    "epl-2.0": "EPL-2.0",
    "eclipse public license": "EPL-2.0",
    "eclipse public license 2.0": "EPL-2.0",
    "epl-1.0": "EPL-1.0",
    "eclipse public license 1.0": "EPL-1.0",
    "bsl-1.0": "BSL-1.0",
    "boost software license 1.0": "BSL-1.0",
    "boost software license": "BSL-1.0",
    "cecill-2.1": "CeCILL-2.1",
    "cecill": "CeCILL",
    "cecill-b": "CeCILL",
    "eupl-1.2": "EUPL-1.2",
    "european union public license 1.2": "EUPL-1.2",
    "european union public license v1.2": "EUPL-1.2",
    "eupl-1.1": "EUPL-1.1",
    "odbl-1.0": "ODbL-1.0",
    "odbl": "ODbL-1.0",
    "odc-odbl": "ODbL-1.0",
    "odc-odbl-1.0": "ODbL-1.0",
    "odc open database license v1.0": "ODbL-1.0",
    "odc open database license 1.0": "ODbL-1.0",
    "etalab-2.0": "Etalab-2.0",
    "etalab open license 2.0": "Etalab-2.0",
    "licence ouverte 2.0": "Etalab-2.0",
    "icu": "ICU",
    "icu license": "ICU",
    "cnri-python-gpl-compatible": "CNRI-Python-GPL-Compatible",
    "cnri python open source gpl compatible l": "CNRI-Python-GPL-Compatible",
    "cnri python open source gpl compatible license": "CNRI-Python-GPL-Compatible",
    "cnri python open source gpl compatible license agreement": "CNRI-Python-GPL-Compatible",
    "pddl-1.0": "PDDL-1.0",
    "odc-pddl-1.0": "PDDL-1.0",
    "odc public domain dedication & license 1": "PDDL-1.0",
    "odc public domain dedication & license 1.0": "PDDL-1.0",
    "odc public domain dedication and license 1.0": "PDDL-1.0",
    "zlib": "Zlib",
    "ofl-1.1": "OFL-1.1",
    "ms-pl": "MS-PL",
    "afl-3.0": "AFL-3.0",
    "academic free license (afl)": "AFL-3.0",
    "cddl-1.0": "CDDL-1.0",
    "common development and distribution lice": "CDDL-1.0",
    "common development and distribution license": "CDDL-1.0",
    "osl-3.0": "OSL-3.0",
    "mulanpsl-2.0": "MulanPSL-2.0",
    "cern-ohl-w-2.0": "CERN-OHL-W-2.0",
    "cern-ohl-p-2.0": "CERN-OHL-P-2.0",
    "cern-ohl-s-2.0": "CERN-OHL-S-2.0",
    "wtfpl": "WTFPL",
    "lal-1.2": "LAL-1.2",
    "lppl-1.3c": "LPPL-1.3c",
    "open": "Open",
    "other-open": "Open",
    "open-source": "Open",
    "public-domain": "Public-Domain",
    "public domain": "Public-Domain",
    "academic-free": "Academic-Free",
    "academic": "Academic-Free",
    "free for academic use (research-only lic": "Academic-Free",
    "free for academic use": "Academic-Free",
    "proprietary": "Proprietary",
    "freeware": "Freeware",
    "commercial-academic": "Commercial-Academic",
    "commercial-nist": "Commercial-NIST",
    "commercial-sdk": "Commercial-SDK",
    "commercial-trial": "Commercial-Trial",
    "perl_5": "Artistic-2.0",
    "cc": "CC-BY-4.0",
}

_CANON_LICENSE_LOWER: dict[str, str] = {
    v.lower(): v for v in set(_LICENSE_EXACT_MAP.values())
}

_LANG_ALIAS_MAP: dict[str, str] = {
    "python": "Python",
    "python3": "Python",
    "python 3": "Python",
    "py": "Python",
    "c/python": "Python",
    "python/c++": "Python",
    "python/c/c++": "Python",
    "c++": "C++",
    "cpp": "C++",
    "vc++": "C++",
    "vc/vc++": "C++",
    "c++ (.net)": "C++",
    "c": "C",
    "c#": "C#",
    "csharp": "C#",
    "c# (.net)": "C#",
    "r": "R",
    "c, r": "R",
    "c#, r": "R",
    "s/r": "R",
    "perl/r": "R",
    "java": "Java",
    "java/jsp": "Java",
    "java, c/c++": "Java",
    "fortran": "Fortran",
    "fortran 90": "Fortran",
    "fortran90": "Fortran",
    "fortran 77": "Fortran",
    "fortran77": "Fortran",
    "matlab": "MATLAB",
    "octave": "MATLAB",
    "julia": "Julia",
    "rust": "Rust",
    "javascript": "JavaScript",
    "js": "JavaScript",
    "typescript": "TypeScript",
    "ts": "TypeScript",
    "shell": "Shell",
    "bash": "Shell",
    "sh": "Shell",
    "unix shell": "Shell",
    "wolfram language": "Mathematica",
    "mathematica": "Mathematica",
    "visual basic 6.0": "Visual Basic",
    "visual basic .net": "Visual Basic",
    "visual basic": "Visual Basic",
    "objective-c 2.0": "Objective-C",
    "objective-c": "Objective-C",
    "jupyter notebook": "Jupyter Notebook",
    "go": "Go",
    "golang": "Go",
    "html": "HTML",
    "css": "CSS",
    "php": "PHP",
    "ruby": "Ruby",
    "perl": "Perl",
    "swift": "Swift",
    "kotlin": "Kotlin",
    "scala": "Scala",
    "dart": "Dart",
    "tex": "TeX",
    "latex": "TeX",
    "cuda": "Cuda",
    "cython": "Cython",
    "zig": "Zig",
    "haskell": "Haskell",
    "ocaml": "OCaml",
    "clojure": "Clojure",
    "lua": "Lua",
    "groovy": "Groovy",
    "elixir": "Elixir",
    "erlang": "Erlang",
    "coq": "Coq",
    "rocq prover": "Coq",
    "lean": "Lean",
    "dockerfile": "Dockerfile",
    "powershell": "PowerShell",
    "nextflow": "Nextflow",
    "typst": "Typst",
    "vue": "Vue",
    "svelte": "Svelte",
    "astro": "Astro",
}

_TOPIC_LANG_HINTS: list[tuple[str, str]] = [
    ("python", "Python"),
    ("pypi", "Python"),
    ("rust", "Rust"),
    ("crates", "Rust"),
    ("julia", "Julia"),
    ("julialang", "Julia"),
    ("fortran", "Fortran"),
    ("c++", "C++"),
    ("cpp", "C++"),
    ("r-package", "R"),
    ("cran", "R"),
    ("r-universe", "R"),
    ("stata", "Stata"),
    ("java", "Java"),
    ("maven", "Java"),
    ("typescript", "TypeScript"),
    ("javascript", "JavaScript"),
    ("matlab", "MATLAB"),
]


def normalize_license(raw: str | None) -> str:
    """Normalize heterogeneous license strings to canonical SPDX or concise labels."""
    if not raw:
        return ""
    val = _WS_RE.sub(" ", str(raw)).strip()
    if not val:
        return ""
    # Strip trailing '| file LICENSE' / '+ file LICENSE' notes
    val = re.sub(r"\s*[|+]\s*file\s+license\b.*$", "", val, flags=re.IGNORECASE).strip()
    low = val.lower()
    if low in _EMPTY_LICENSES:
        return ""
    if low in _LICENSE_EXACT_MAP:
        return _LICENSE_EXACT_MAP[low]
    if low in _CANON_LICENSE_LOWER:
        return _CANON_LICENSE_LOWER[low]

    # Pattern fallbacks for minor variants / long names
    if "affero" in low or "apgl" in low or "agpl" in low:
        return "AGPL-3.0"
    if "lesser general public" in low or "lgpl" in low:
        if "3" in low:
            return "LGPL-3.0"
        if "2.1" in low:
            return "LGPL-2.1"
        return "LGPL"
    if "gnu general public license" in low or low.startswith("gpl"):
        if "3" in low:
            return "GPL-3.0"
        if "2" in low:
            return "GPL-2.0"
        if "1" in low:
            return "GPL-1.0"
        return "GPL"
    if low.startswith("apache") and "2" in low:
        return "Apache-2.0"
    if low == "mit" or ("mit" in low and "license" in low and not re.search(r"\bmit[- ]?0\b", low)):
        return "MIT"
    if "bsd" in low:
        if "clear" in low:
            return "BSD-3-Clause-Clear"
        if "3" in low:
            return "BSD-3-Clause"
        if "2" in low:
            return "BSD-2-Clause"
        return "BSD"
    if "mozilla public" in low or low.startswith("mpl-2"):
        return "MPL-2.0"
    if "eclipse public" in low:
        return "EPL-1.0" if "1.0" in low else "EPL-2.0"
    if "common development and distribution" in low:
        return "CDDL-1.0"
    if "free for academic" in low or "research-only" in low:
        return "Academic-Free"
    if "creative commons" in low:
        if "zero" in low or "cc0" in low:
            return "CC0-1.0"
        if "nc-nd" in low:
            return "CC-BY-NC-ND-4.0"
        if "nc-sa" in low:
            return "CC-BY-NC-SA-4.0"
        if "nc" in low:
            return "CC-BY-NC-4.0"
        if "sharealike" in low or "sa" in low:
            return "CC-BY-SA-3.0" if "3.0" in low else "CC-BY-SA-4.0"
        return "CC-BY-4.0"
    if "cecill" in low:
        return "CeCILL-2.1" if "2.1" in low else "CeCILL"
    if low.startswith("copyright"):
        return ""
    if "non-commercial" in low:
        return "Non-Commercial"
    return _truncate_word_boundary(val, 40)


def _truncate_word_boundary(val: str, limit: int = 40) -> str:
    """Truncate unknown license labels to <= limit chars without splitting a word."""
    if len(val) <= limit:
        return val
    if val[limit].isspace():
        return val[:limit].rstrip()
    cut = val[:limit].rfind(" ")
    if cut > 0:
        return val[:cut].rstrip()
    return val[:limit]


_LANG_LIST_SPLIT_RE = re.compile(r"\s*(?:;|,|\band\b|\s/\s)\s*", re.IGNORECASE)
_FORTRAN_DIALECT_RE = re.compile(r"^fortran[\s-]*(?:66|77|90|95|2003|2008|2018)?$")


def normalize_language(
    raw: str | None,
    platform: str | None = None,
    url: str | None = None,
    topics: Iterable[str] | None = None,
    install_cmd: str | None = None,
) -> str:
    """Normalize programming language strings and infer missing languages from context."""
    val = _WS_RE.sub(" ", str(raw or "")).strip()
    low = val.lower()

    if low and low not in ("other", "unknown", "none", "n/a", "unspecified"):
        if low in _LANG_ALIAS_MAP:
            return _LANG_ALIAS_MAP[low]
        # Registries list several languages in one field ("Fortran, Python", "C++; OpenFOAM"): keep the first
        first = _LANG_LIST_SPLIT_RE.split(val, maxsplit=1)[0].strip()
        if first and first != val:
            return normalize_language(first, platform, url, topics, install_cmd)
        if _FORTRAN_DIALECT_RE.match(low):
            return "Fortran"
        return val[:32]

    plat_l = (platform or "").strip().lower()
    if plat_l in ("cran", "r-universe", "runiverse"):
        return "R"
    if plat_l == "stata":
        return "Stata"
    if plat_l == "maven":
        return "Java"

    cmd_l = (install_cmd or "").strip().lower()
    if cmd_l:
        if cmd_l.startswith(("pip ", "pip3 ", "uv pip", "python -m pip")):
            return "Python"
        if cmd_l.startswith("cargo "):
            return "Rust"
        if cmd_l.startswith(("npm ", "pnpm ", "yarn ")):
            return "JavaScript"
        if cmd_l.startswith(("julia ", "pkg.add")) or "pkg.add(" in cmd_l:
            return "Julia"
        if cmd_l.startswith(("install.packages", "remotes::", "pak::")):
            return "R"
        if cmd_l.startswith(("ssc install", "net install")):
            return "Stata"
        if cmd_l.startswith(("implementation '", 'implementation "', "mvn ")):
            return "Java"

    url_l = (url or "").strip().lower()
    if url_l:
        if ".jl" in url_l or "juliahub.com" in url_l or "juliapackages.com" in url_l:
            return "Julia"
        if "cran.r-project.org" in url_l or ".r-universe.dev" in url_l:
            return "R"
        if "pypi.org" in url_l:
            return "Python"
        if "crates.io" in url_l:
            return "Rust"
        if "npmjs.com" in url_l:
            return "JavaScript"
        if "central.sonatype.com" in url_l or "mvnrepository.com" in url_l:
            return "Java"
        if "mathworks.com" in url_l:
            return "MATLAB"

    if topics:
        topic_set = {str(t).strip().lower() for t in topics if str(t).strip()}
        for tok, lang_name in _TOPIC_LANG_HINTS:
            if tok in topic_set:
                return lang_name

    return "Other"


def normalize_homepage(raw: str | None) -> str:
    """Sanitize malformed URLs and drop unsafe/non-http(s) links."""
    if not raw:
        return ""
    s = str(raw).strip().strip(".,;\"'<>()[]{}")
    if not s:
        return ""
    # Replace stray backslashes inside schemes/paths
    s = s.replace("\\", "/")
    # Reject explicitly unsafe or non-web schemes before adding https://
    low = s.lower()
    if low.startswith(("javascript:", "data:", "vbscript:", "mailto:", "file:", "ftp:", "tel:")):
        return ""
    # Fix single-slash scheme typos: http:/example.com -> http://example.com
    s = re.sub(r"^(https?):/+", r"\1://", s, flags=re.IGNORECASE)
    if not re.match(r"^https?://", s, flags=re.IGNORECASE):
        if re.match(r"^[a-z][a-z0-9+.-]*:", s, flags=re.IGNORECASE):
            return ""
        s = "https://" + s.lstrip("/")
    if any(ch.isspace() for ch in s):
        return ""
    try:
        parsed = urllib.parse.urlparse(s)
    except Exception:
        return ""
    if parsed.scheme.lower() not in ("http", "https"):
        return ""
    host = (parsed.hostname or "").strip().lower()
    if not host:
        return ""
    if host != "localhost" and "." not in host:
        return ""
    return f"{parsed.scheme.lower()}://{parsed.netloc}{parsed.path}" + (f"?{parsed.query}" if parsed.query else "") + (f"#{parsed.fragment}" if parsed.fragment else "")


def extract_github_slug(url: str | None) -> str | None:
    """Extract canonical lowercase owner/repo slug from a GitHub URL."""
    if not url:
        return None
    m = _GITHUB_URL_RE.search(str(url).strip())
    if not m:
        return None
    owner, repo = m.group(1), m.group(2)
    repo = repo.rstrip(".,);:]\"'/")
    if repo.lower().endswith(".git"):
        repo = repo[:-4]
    if not owner or not repo or owner.lower() in _NON_REPO_OWNERS:
        return None
    if repo.lower() in _NON_REPO_NAMES:
        return None
    return f"{owner}/{repo}".lower()


def extract_doi(text: str | None) -> str:
    """Extract canonical lowercase DOI (10.xxxx/...) from URL or DOI string."""
    if not text:
        return ""
    s = str(text).strip()
    m = _DOI_RE.search(s)
    if not m:
        return ""
    doi = m.group(1).rstrip(".,;)]}\"'/").lower()
    if "/" not in doi:
        return ""
    return doi


_GENERIC_PAGE_RE = re.compile(r"\.(?:html?|php|aspx?|cgi|jsp|pl)$|/(?:view|show|details?|package|project)$", re.IGNORECASE)


def normalize_url(url: str | None) -> str:
    """Canonical URL normalization for cross-platform deduplication."""
    if not url:
        return ""
    raw = str(url).strip()
    if not raw:
        return ""
    raw = raw.replace("\\", "/")
    raw = re.sub(r"^(https?):/+", r"\1://", raw, flags=re.IGNORECASE)
    try:
        p = urllib.parse.urlparse(raw)
        if not p.scheme or not p.netloc:
            return raw.lower().rstrip("/")
        host = p.netloc.lower()
        if host.startswith("www."):
            host = host[4:]
        path = re.sub(r"/+", "/", p.path).rstrip("/")
        if path.lower().endswith(".git"):
            path = path[:-4]
        # Strip tracking parameters while keeping short-path identifiers (e.g. ?id=...)
        query = ""
        if p.query:
            params = urllib.parse.parse_qsl(p.query, keep_blank_values=False)
            filtered = [(k, v) for k, v in params if not k.lower().startswith("utm_")]
            # Keep identifying params on bare hosts and on generic script pages (package.html?name=…,
            # index.php?id=…), where the query is the only thing that tells two records apart
            if filtered and (len(path) <= 2 or _GENERIC_PAGE_RE.search(path)):
                query = "?" + urllib.parse.urlencode(filtered)
        return f"https://{host}{path.lower()}{query}"
    except Exception:
        return raw.lower().rstrip("/")


_INSTALL_CMD_CTRL_RE = re.compile(r"[\x00-\x1f\x7f]")
_INSTALL_CMD_SHELL_META_RE = re.compile(r"[;&|`$><\\]")
_INSTALL_CMD_EXACT_TEMPLATES = (
    re.compile(r"""^julia -e 'using Pkg; Pkg\.add\("[A-Za-z][A-Za-z0-9_.-]*"\)'$"""),
    re.compile(r"""^using Pkg; Pkg\.add\("[A-Za-z][A-Za-z0-9_.-]*"\)$"""),
    re.compile(r"""^PackageManager: InstallPackage\("[A-Za-z0-9_.-]+"\);$"""),
    re.compile(r"""^isabelle build -d '\$AFP' [A-Za-z0-9_.-]+$"""),
)
_INSTALL_CMD_PATTERNS = (
    # Python (pip / pip3)
    re.compile(r"^pip3? install [A-Za-z0-9][A-Za-z0-9._-]*(?: [A-Za-z0-9][A-Za-z0-9._-]*)?(?: --index-url https://pypi\.org/simple)?$"),
    re.compile(r"^pip3? install -i https://pypi\.anaconda\.org/[A-Za-z0-9][A-Za-z0-9._-]*/simple [A-Za-z0-9][A-Za-z0-9._-]*$"),
    re.compile(r"^pip install (?:lhapdf \(or build from source\)|pyhepmc \(Python\) or build from source)$"),
    # Non-executable citations & references
    re.compile(r"^Cite: https://[A-Za-z0-9][A-Za-z0-9.-]*(?::\d+)?(?:/[A-Za-z0-9._~/%+:,@()=#?-]*)?$"),
    # Conda
    re.compile(r"^conda install(?: -c [A-Za-z0-9][A-Za-z0-9._-]*)? [A-Za-z0-9][A-Za-z0-9._-]*$"),
    # R (CRAN, r-universe, Bioconductor)
    re.compile(r'^install\.packages\("[A-Za-z][A-Za-z0-9_.-]*"\)$'),
    re.compile(r'^install\.packages\("[A-Za-z][A-Za-z0-9_.-]*", repos = c\("https://[A-Za-z0-9-]+\.r-universe\.dev", "https://cloud\.r-project\.org"\)\)$'),
    re.compile(r'^BiocManager::install\("[A-Za-z][A-Za-z0-9_.-]*"\)$'),
    # JavaScript / npm
    re.compile(r"^npm install (?:@[A-Za-z0-9._-]+/)?[A-Za-z0-9][A-Za-z0-9._-]*$"),
    # DOI
    re.compile(r"^DOI: 10\.\d{4,9}/[A-Za-z0-9._()/:+-]+$"),
    # Hugging Face CLI
    re.compile(r"^hf download [A-Za-z0-9][A-Za-z0-9._-]*/[A-Za-z0-9._-]+(?: --repo-type (?:dataset|model|space)| --repo-(?:t|ty|typ|type|type d|type da|type dat|type data|type datas))?$"),
    re.compile(r"^huggingface-cli download (?:[A-Za-z0-9][A-Za-z0-9._-]*/[A-Za-z0-9._-]+(?: --repo-type (?:dataset|model|space))?|--repo-type (?:dataset|model|space) [A-Za-z0-9][A-Za-z0-9._-]*/[A-Za-z0-9._-]+)$"),
    # Non-executable download / install hints
    re.compile(r"^Download from https?://[A-Za-z0-9][A-Za-z0-9.-]*(?::\d+)?(?:/[A-Za-z0-9._~/%+:,@()=#?-]*)?(?: \((?:or )?pip install [A-Za-z0-9][A-Za-z0-9._-]*\))?$"),
    re.compile(r"^Install from the Galaxy ToolShed: [A-Za-z0-9][A-Za-z0-9._-]*/[A-Za-z0-9._-]+$"),
    re.compile(r"^Install from MATLAB File Exchange #\d+ \([A-Za-z0-9 ._+/'-]+\)$"),
    re.compile(r"^Install from your distribution(?: or https://[A-Za-z0-9][A-Za-z0-9.-]*/[A-Za-z0-9._/-]*)?$"),
    re.compile(r"^Add-On Explorer in MATLAB, or download from File Exchange$"),
    re.compile(r"^See https://[A-Za-z0-9][A-Za-z0-9.-]*(?::\d+)?(?:/[A-Za-z0-9._~/%+:,@()=#?-]*)?(?: \((?:or )?pip install [A-Za-z0-9][A-Za-z0-9._-]*\))?$"),
    # Git clone
    re.compile(r"^git clone https://[A-Za-z0-9][A-Za-z0-9.-]*(?::\d+)?/[A-Za-z0-9._~/%+-]+(?: --recursive)?$"),
    # Rust / Spack / APT
    re.compile(r"^cargo (?:add|install) [A-Za-z0-9][A-Za-z0-9._-]*$"),
    re.compile(r"^spack install [A-Za-z0-9][A-Za-z0-9._-]*$"),
    re.compile(r"^(?:sudo )?apt(?:-get)? install [A-Za-z0-9][A-Za-z0-9._+-]*$"),
    re.compile(r"^apt install (?:gchempaint \(GNOME Chemistry Utils\)|cod-tools \(or query https://www\.crystallography\.net/cod/\))$"),
    # Lean / Netlib / Julia / NuGet / OCaml / Macaulay2
    re.compile(r'^require "[A-Za-z0-9._-]+" / "[A-Za-z0-9._ -]+"$'),
    re.compile(r"^curl -O https://www\.netlib\.org/[A-Za-z0-9._/-]+$"),
    re.compile(r'^Pkg\.add\("[A-Za-z][A-Za-z0-9_.-]*"\)$'),
    re.compile(r"^\] add [A-Za-z][A-Za-z0-9_.-]*$"),
    re.compile(r"^Install-Package [A-Za-z0-9][A-Za-z0-9._-]*$"),
    re.compile(r"^dotnet add package [A-Za-z0-9][A-Za-z0-9._-]*$"),
    re.compile(r"^opam install [A-Za-z0-9][A-Za-z0-9._-]*$"),
    re.compile(r'^needsPackage "[A-Za-z0-9._-]+"$'),
    # Go / Haskell / Nextflow / Galaxy shed-tools / Octave / Stata / Ruby / Gradle / Darcs
    re.compile(r"^go get [A-Za-z0-9][A-Za-z0-9.-]*(?:/[A-Za-z0-9._~@-]+)+$"),
    re.compile(r"^cabal install [A-Za-z0-9][A-Za-z0-9._-]*$"),
    re.compile(r"^nextflow run [A-Za-z0-9][A-Za-z0-9._-]*/[A-Za-z0-9._-]+(?: -profile [A-Za-z0-9][A-Za-z0-9._,-]*)?(?: -r [A-Za-z0-9][A-Za-z0-9._-]*)?$"),
    re.compile(r"^shed-tools install --name [A-Za-z0-9][A-Za-z0-9._-]* --owner [A-Za-z0-9][A-Za-z0-9._-]*$"),
    re.compile(r"^pkg install(?: -forge)? [A-Za-z0-9][A-Za-z0-9._-]*$"),
    re.compile(r"^ssc install [A-Za-z0-9][A-Za-z0-9._-]*$"),
    re.compile(r"^gem install [A-Za-z0-9][A-Za-z0-9._-]*(?: -s https://(?:rubygems\.org|gem\.coop))?$"),
    re.compile(r"""^implementation '[A-Za-z0-9._-]+:[A-Za-z0-9._-]+:[A-Za-z0-9._+-]+'$"""),
    re.compile(r"""^implementation "[A-Za-z0-9._-]+:[A-Za-z0-9._-]+:[A-Za-z0-9._+-]+"$"""),
    re.compile(r"^darcs get https?://[A-Za-z0-9][A-Za-z0-9.-]*/[A-Za-z0-9._/-]+$"),
)


def sanitize_install_cmd(raw: str | None) -> str:
    """Validate and sanitize an install command string against clipboard shell/argument injection.

    Rejects ASCII control characters (including CR/LF), disallowed shell metacharacters,
    and strings that do not match a strict full-string ecosystem template.
    """
    if not raw:
        return ""
    raw_str = str(raw)
    if _INSTALL_CMD_CTRL_RE.search(raw_str):
        return ""
    s = raw_str.strip()
    if not s or len(s) > 140:
        return ""
    for pat in _INSTALL_CMD_EXACT_TEMPLATES:
        if pat.fullmatch(s):
            return s
    if _INSTALL_CMD_SHELL_META_RE.search(s):
        return ""
    for pat in _INSTALL_CMD_PATTERNS:
        if pat.fullmatch(s):
            return s
    return ""



_PKG_AFFIX_RE = re.compile(r"^(?:python|node|py|js|go|r)[-_.]|[-_.](?:python|py|js|ts|node|rs|go|r|cli|lib|core|desktop|client|sdk)$")


def _pkg_key(name: str) -> str:
    base = str(name or "").strip().lower()
    base = base.split(":", 1)[1] if ":" in base else base
    base = re.sub(r"[/.]v\d+$", "", base.rstrip("/"))
    base = base.split("/")[-1]
    prev = ""
    while prev != base:
        prev, base = base, _PKG_AFFIX_RE.sub("", base)
    return re.sub(r"[^a-z0-9]", "", base)


def is_own_repo(package_name: str, repo_slug: str | None) -> bool:
    """True when a registry package is what its linked repository is about.

    Registries link a package to the repository it is built from. For a plugin in a monorepo
    ("@corsair-dev/geocodio" in "corsairdev/corsair") that repository's stars say nothing about the
    package, so the package must not inherit them.
    """
    if not repo_slug or "/" not in repo_slug:
        return False
    pkg, repo = _pkg_key(package_name), _pkg_key(repo_slug)
    if not pkg or not repo:
        return False
    if pkg == repo:
        return True
    short, long_ = sorted((pkg, repo), key=len)
    return len(short) >= 5 and short in long_ and len(long_) - len(short) <= 8


_DESC_TERMINAL_RE = re.compile(r"""[.!?。！？…]["'”’)\]}」』】》）]*$""")
_DESC_ASCII_SENT_RE = re.compile(r"""([.!?])(["'”’)\]}]*)(?=\s|$)""")
_DESC_CJK_SENT_RE = re.compile(r"""([。！？])([”’」』】》）"'\)]*)""")
_DESC_ABBREV_WORDS = frozenset({
    "e.g", "i.e", "vs", "etc", "dr", "mr", "mrs", "ms", "prof",
    "fig", "vol", "no", "al", "st", "cf", "approx", "ed", "eds", "pp", "p",
})
_DESC_TRAILING_URL_RE = re.compile(
    r"""(?:\s+|^)(?:https?://\S*|www\.\S*|https?:?/?/?)$""",
    re.IGNORECASE,
)
_DESC_TRAILING_PUNCT = " \t\n\r,;:-–—/\\|([{\"'‘“、，；：—（【《「『&+·•"
_DESC_TRAILING_CONNECTORS = frozenset({
    "a", "an", "and", "as", "at", "by", "for", "from", "in", "into",
    "of", "on", "or", "the", "to", "via", "with",
})


def _is_cjk_char(ch: str) -> bool:
    code = ord(ch)
    return (
        0x3000 <= code <= 0x303F
        or 0x3040 <= code <= 0x30FF
        or 0x3400 <= code <= 0x4DBF
        or 0x4E00 <= code <= 0x9FFF
        or 0xAC00 <= code <= 0xD7AF
        or 0xFF00 <= code <= 0xFFEF
    )


def _find_sentence_end(text: str, min_pos: int, max_pos: int) -> int | None:
    """Return the furthest sentence end index in [min_pos, max_pos], or None."""
    best: int | None = None
    window = text[: max_pos + 1]

    for m in _DESC_ASCII_SENT_RE.finditer(window):
        end = m.end()
        if end < min_pos or end > max_pos:
            continue
        if m.group(1) == ".":
            # Avoid splitting on abbreviations like "e.g.", "et al.", "Dr."
            before = window[: m.start()].rstrip()
            last_tok = re.split(r"[\s(\[\"'/]+", before)[-1].lower() if before else ""
            if last_tok in _DESC_ABBREV_WORDS:
                continue
        if best is None or end > best:
            best = end

    for m in _DESC_CJK_SENT_RE.finditer(window):
        end = m.end()
        if min_pos <= end <= max_pos and (best is None or end > best):
            best = end

    return best


def _strip_trailing_url_and_connectors(stem: str, min_keep: int) -> str:
    """Remove broken trailing URL fragments, dangling connectors, and trailing punctuation."""
    cur = stem.rstrip()
    # Strip broken trailing URL fragment unless it is the entire string
    cleaned_url = _DESC_TRAILING_URL_RE.sub("", cur).rstrip()
    if cleaned_url:
        cur = cleaned_url

    # Iteratively strip trailing punctuation and dangling connector words
    while cur:
        stripped = cur.rstrip(_DESC_TRAILING_PUNCT)
        if stripped != cur:
            cur = stripped
            continue
        m = re.search(r"\s+([A-Za-z]+)$", cur)
        if m and m.group(1).lower() in _DESC_TRAILING_CONNECTORS and m.start() >= min_keep:
            cur = cur[: m.start()].rstrip()
            continue
        break
    return cur


def _trim_last_word_fragment(text: str) -> str:
    """Back up to the last whitespace or CJK character boundary."""
    last_space = text.rfind(" ")
    last_cjk = -1
    for i in range(len(text) - 1, -1, -1):
        if _is_cjk_char(text[i]):
            last_cjk = i
            break
    if last_cjk > last_space:
        return text[: last_cjk + 1]
    if last_space > 0:
        return text[:last_space]
    return text


def _finalize_ellipsis(stem: str, max_len: int) -> str:
    """Append a single Unicode ellipsis unless the stem already ends cleanly."""
    if not stem:
        return ""
    if _DESC_TERMINAL_RE.search(stem):
        return stem[:max_len].rstrip()
    if stem.endswith("..."):
        stem = stem[:-3].rstrip(_DESC_TRAILING_PUNCT)
    if len(stem) >= max_len:
        stem = stem[: max_len - 1].rstrip(_DESC_TRAILING_PUNCT)
    return f"{stem}…" if stem else "…"


def truncate_description(
    text: str | None,
    max_len: int = 280,
    *,
    repair_legacy_cap: int | None = None,
) -> str:
    """Collapse whitespace and truncate a description cleanly at a sentence or word boundary.

    - Prefers a complete sentence ending (., !, ?, 。, ！, ？) within the upper 40% of ``max_len``.
    - Otherwise cuts at the last word boundary (or CJK character boundary), strips broken trailing
      URL fragments, trailing punctuation, and dangling connectors, and appends a single ``…``.
    - When ``repair_legacy_cap`` is given (e.g. 240) and the raw string's length equals that cap
      without terminal punctuation, repairs the carried-over hard cut cleanly.
    """
    if not text or max_len <= 0:
        return ""
    raw = str(text)
    is_legacy_cut = repair_legacy_cap is not None and len(raw) == repair_legacy_cap
    raw_ended_with_ws = bool(raw) and raw[-1].isspace()

    s = _WS_RE.sub(" ", raw).strip()
    if not s:
        return ""
    if max_len == 1:
        return "…" if len(s) > 1 else s

    if is_legacy_cut:
        # Already ends cleanly at a sentence terminator or ellipsis (and not a truncated URL)?
        if _DESC_TERMINAL_RE.search(s) and not _DESC_TRAILING_URL_RE.search(s):
            return s if len(s) <= max_len else truncate_description(s, max_len=max_len)

        budget = min(len(s), max_len - 1)
        sent_end = _find_sentence_end(s, int(len(s) * 0.6), min(len(s), max_len))
        if sent_end is not None:
            return s[:sent_end].rstrip()

        stem = s[:budget]
        had_url = bool(_DESC_TRAILING_URL_RE.search(stem))
        if had_url:
            cleaned = _DESC_TRAILING_URL_RE.sub("", stem).rstrip()
            if cleaned:
                stem = cleaned
        elif not raw_ended_with_ws and stem and not _is_cjk_char(stem[-1]) and stem[-1].isalnum():
            stem = _trim_last_word_fragment(stem)

        stem = _strip_trailing_url_and_connectors(stem, min_keep=max(1, int(len(s) * 0.4)))
        if not stem:
            stem = s[:budget].rstrip(_DESC_TRAILING_PUNCT)
        return _finalize_ellipsis(stem, max_len)

    if len(s) <= max_len:
        return s

    # Prefer a complete sentence ending in the upper 40% of the character budget
    sent_end = _find_sentence_end(s, int(max_len * 0.6), max_len)
    if sent_end is not None:
        return s[:sent_end].rstrip()

    budget = max_len - 1
    cut = s[:budget]
    next_ch = s[budget]

    # If we cut in the middle of a non-CJK word/URL, back up to the last word/CJK boundary
    if not next_ch.isspace() and not _is_cjk_char(next_ch) and cut and not _is_cjk_char(cut[-1]):
        cut = _trim_last_word_fragment(cut)

    stem = _strip_trailing_url_and_connectors(cut, min_keep=max(1, int(max_len * 0.4)))
    if not stem:
        stem = s[:budget].rstrip(_DESC_TRAILING_PUNCT)
    return _finalize_ellipsis(stem, max_len)

