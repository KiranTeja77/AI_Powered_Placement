"""Runs every reference solution through a real Piston against every test in the seed file.

    python tools/coding-problems/verify_piston.py http://localhost:2000

Proves three things at once: the reference solutions are correct, they fit inside the 2 second limit
with the sandbox's limits applied, and the seed file's expected outputs are what a real run prints.
"""

from __future__ import annotations

import json
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
SEED = HERE.parent.parent / "apps/api/src/main/resources/seed/coding_problems.json"


def execute(url: str, code: str, stdin: str) -> dict:
    body = json.dumps({
        "language": "python", "version": "3.12.0", "files": [{"name": "main.py", "content": code}], "stdin": stdin,
        # The reference solutions are Python, so they get Python's limit: the 2 s base limit times 1.5.
        "run_timeout": 3000, "run_cpu_time": 4000, "compile_timeout": 10000, "run_memory_limit": 268435456,
    }).encode()
    request = urllib.request.Request(f"{url}/api/v2/execute", body, {"Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)


def same(actual: str, expected: str) -> bool:
    def norm(text: str) -> str:
        lines = [line.rstrip() for line in text.replace("\r\n", "\n").split("\n")]
        while lines and not lines[-1]:
            lines.pop()
        return "\n".join(lines)

    return norm(actual) == norm(expected)


def main(url: str) -> int:
    problems = json.loads(SEED.read_text(encoding="utf-8"))["problems"]
    failures = []
    slowest = (0, "")
    jobs = []
    for problem in problems:
        code = next((HERE / "problems").glob(f"*_{problem['key'].replace('-', '_')}.py"), None)
        if code is None:
            matches = [p for p in (HERE / "problems").glob("*.py") if f'key="{problem["key"]}"' in p.read_text(encoding="utf-8")]
            code = matches[0]
        source = code.read_text(encoding="utf-8")
        for position, test in enumerate(problem["tests"], 1):
            jobs.append((problem["key"], position, source, test))

    def run(job):
        key, position, source, test = job
        result = execute(url, source, test["input"])["run"]
        ok = result["code"] == 0 and result.get("status") is None and same(result["stdout"], test["output"])
        return key, position, ok, result.get("wall_time", 0), result.get("status"), result.get("stderr", "")[:120]

    with ThreadPoolExecutor(max_workers=4) as pool:
        for key, position, ok, wall, status, err in pool.map(run, jobs):
            if wall > slowest[0]:
                slowest = (wall, f"{key} test {position}")
            if not ok:
                failures.append(f"{key} test {position}: status={status} {err}")
    print(f"{len(jobs)} runs over {len(problems)} problems; slowest {slowest[0]} ms ({slowest[1]})")
    for line in failures:
        print("FAIL", line)
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1].rstrip("/") if len(sys.argv) > 1 else "http://localhost:2000"))
