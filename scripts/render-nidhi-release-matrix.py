"""Validate the Nidhi registers and render their current completion counts."""

import argparse
import csv
from collections import Counter, defaultdict
from pathlib import Path
import re


ROOT = Path(__file__).resolve().parents[1] / "docs" / "nidhicore-complete-release"
MATRIX = ROOT / "evidence" / "REQUIREMENT_COMPLETION_MATRIX.md"
STORY_STATES = ("Implemented", "Partial", "Missing")
TEST_STATES = ("Pass", "Fail", "Partial", "Needs verification", "Not run", "Pending approval", "Pending deployment")
PACKAGE = re.compile(r"WP(?:1[4-9]|2[0-5])")
BACKLOG_COLUMNS = (
    "requirement_id user_story_id module capability priority module_file client_status "
    "implementation_status owner acceptance_summary"
)
COLUMNS = {
    "original-requirements-backlog.csv": BACKLOG_COLUMNS,
    "original-acceptance-tests.csv": "test_id user_story_id requirement_id module expected_result status evidence",
    "completion-traceability.csv": (
        BACKLOG_COLUMNS + " completion_triage remaining_action proposed_owner release_scope completion_doc "
        "verification_state gap_summary evidence_files target_wp commit_sha ca_cs_signoff"
    ),
    "acceptance-test-results.csv": (
        "test_id user_story_id module expected_result result evidence commit_sha wp ci_run_id test_case actual_result "
        "previous_result previous_evidence"
    ),
}


def rows(name):
    with (ROOT / name).open(encoding="utf-8-sig", newline="") as file:
        reader = csv.DictReader(file, strict=True)
        if reader.fieldnames != COLUMNS[name].split():
            raise ValueError(f"{name}: invalid columns")
        result = list(reader)
    for row in result:
        if None in row or any(value is None or "\ufffd" in value for value in row.values()):
            raise ValueError(f"{name}: malformed row {next(iter(row.values()))}")
    return result


def by_id(records, field, pattern, count):
    result = {}
    for row in records:
        key = row[field]
        if key in result or not re.fullmatch(pattern, key):
            raise ValueError(f"Duplicate or invalid {field}: {key}")
        result[key] = row
    if len(result) != count:
        raise ValueError(f"Expected {count} {field} values, found {len(result)}")
    return result


def render():
    story_pattern = r"US-[A-Z]+-\d{3}"
    test_pattern = r"AC-[A-Z]+-\d{3}-\d{2}"
    original_stories = by_id(rows("original-requirements-backlog.csv"), "user_story_id", story_pattern, 129)
    source_tests = by_id(rows("original-acceptance-tests.csv"), "test_id", test_pattern, 258)
    stories = by_id(rows("completion-traceability.csv"), "user_story_id", story_pattern, 129)
    tests = by_id(rows("acceptance-test-results.csv"), "test_id", test_pattern, 258)
    if stories.keys() != original_stories.keys() or tests.keys() != source_tests.keys():
        raise ValueError("Register IDs must match the original backlog and criteria.")
    requirement_ids = set()
    module_stories = defaultdict(Counter)
    module_tests = defaultdict(Counter)
    package_counts = defaultdict(Counter)
    statuses = Counter()
    for story_id, story in stories.items():
        expected = original_stories[story_id]
        package = story["target_wp"]
        status = story["implementation_status"]
        if (not PACKAGE.fullmatch(package) or status not in STORY_STATES
                or story["module"] != expected["module"] or story["requirement_id"] != expected["requirement_id"]
                or story["requirement_id"] in requirement_ids):
            raise ValueError(f"Invalid story mapping, status or work package for {story_id}")
        requirement_ids.add(story["requirement_id"])
        module_stories[story["module"]][status] += 1
        package_counts[package]["Stories"] += 1
    for test_id, test in tests.items():
        original = source_tests[test_id]
        story = stories[test["user_story_id"]]
        status = test["result"]
        if (test["user_story_id"] != original["user_story_id"] or test["module"] != story["module"]
                or test["expected_result"] != original["expected_result"] or test["wp"] != story["target_wp"]
                or status not in TEST_STATES):
            raise ValueError(f"Invalid acceptance mapping, status or work package for {test_id}")
        if status in {"Pass", "Fail"} and (not re.fullmatch(r"[a-f0-9]{40}", test["commit_sha"])
                                 or not test["test_case"] or not test["actual_result"] or not test["evidence"]):
            raise ValueError(f"Executed acceptance row is missing exact evidence for {test_id}")
        run_id = test["ci_run_id"]
        if run_id and (not run_id.isascii() or not run_id.isdigit()):
            raise ValueError(f"Invalid CI run ID for {test_id}")
        module_tests[test["module"]][status] += 1
        package_counts[test["wp"]]["Criteria"] += 1
        package_counts[test["wp"]][status] += 1
        statuses[status] += 1

    lines = [
        "# NidhiCore Finance requirement completion matrix", "",
        "Generated by `python scripts/render-nidhi-release-matrix.py`.", "",
        f"Scope covers {len(module_stories)} modules, {len(stories)} user stories and {len(tests)} acceptance criteria.",
        "Implementation status tracks source coverage. A passing acceptance criterion requires direct evidence from an identified revision.",
        "Historical register labels and descriptions remain in the acceptance CSV. CA/CS, banking, provider and owner approvals remain pending.", "",
        "- [Requirement traceability](../completion-traceability.csv)",
        "- [Acceptance test register](../acceptance-test-results.csv)",
        "- [Original requirement backlog](../original-requirements-backlog.csv)",
        "- [Original acceptance criteria](../original-acceptance-tests.csv)",
        "- [Release decision](FINAL_GO_NO_GO.md)", "",
        "## Module totals", "",
        "| Module | Stories | Implemented | Partial | Missing | Criteria passed | Criteria open |",
        "|---|---:|---:|---:|---:|---:|---:|",
    ]
    story_totals = Counter()
    for module, counts in sorted(module_stories.items()):
        story_totals.update(counts)
        lines.append(module_line(module, counts, module_tests[module]))
    lines.append(module_line("**Total**", story_totals, statuses))
    lines.extend(["", "## Work package totals", "", "| Work package | Stories | Criteria | Passed | Open |", "|---|---:|---:|---:|---:|"])
    for package, counts in sorted(package_counts.items()):
        lines.append(f"| {package} | {counts['Stories']} | {counts['Criteria']} | {counts['Pass']} | {counts['Criteria'] - counts['Pass']} |")
    lines.extend(["", "## Acceptance statuses", ""])
    lines.extend(f"- {status} · {statuses[status]}" for status in TEST_STATES)
    return "\n".join(lines) + "\n"


def module_line(module, stories, tests):
    implementations = [stories[status] for status in STORY_STATES]
    passed = tests["Pass"]
    open_criteria = sum(tests.values()) - passed
    return "| " + " | ".join(map(str, [module, sum(implementations), *implementations, passed, open_criteria])) + " |"


if __name__ == "__main__":
    arguments = argparse.ArgumentParser(description=__doc__)
    arguments.add_argument("--check", action="store_true")
    generated = render()
    if arguments.parse_args().check:
        if MATRIX.read_text(encoding="utf-8") != generated:
            raise SystemExit("Regenerate the Nidhi requirement completion matrix.")
    else:
        MATRIX.write_text(generated, encoding="utf-8")
