"""
OpenSecPlus — Comprehensive Data Integrity Verification Utility
Validates questions_db.json, acronyms.json, domain_study_guides.json,
and study_plan_14d.json against SY0-701 blueprint and UI rendering rules.
"""

import json
import os
import re
import sys

LEAD_NUM_RE = re.compile(r"^\s*\d+[\.\)]\s+")
BOILERPLATE_PHRASES = (
    "represents a core security concept",
    "official objective standard",
    "blueprint",
)


def verify():
    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    data_dir = os.path.join(base_dir, "exam_simulator", "data")
    errors = []

    print("=" * 64)
    print("OpenSecPlus — Comprehensive Data Integrity Verification")
    print("=" * 64)

    def load_json(name):
        path = os.path.join(data_dir, name)
        if not os.path.exists(path):
            errors.append(f"Missing required file: {name}")
            return None
        try:
            with open(path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as exc:
            errors.append(f"Failed to parse {name}: {exc}")
            return None

    db = load_json("questions_db.json")
    acros_standalone = load_json("acronyms.json")
    guides = load_json("domain_study_guides.json")
    plan = load_json("study_plan_14d.json")

    if db is not None:
        for req_key in ("exams", "all_mcqs", "pbqs", "acronyms", "cheatsheet"):
            if req_key not in db:
                errors.append(f"questions_db.json missing key: {req_key}")

        mcqs = db.get("all_mcqs", [])
        pbqs = db.get("pbqs", [])
        acros = db.get("acronyms", [])

        # MCQ checks
        mcq_errs = 0
        seen_qids = set()
        for q in mcqs:
            qid = q.get("id", "<missing>")
            if qid in seen_qids:
                errors.append(f"Duplicate MCQ id: {qid}")
                mcq_errs += 1
            seen_qids.add(qid)
            stem = q.get("stem", "")
            opts = q.get("options", [])
            corr = q.get("correct", [])
            opt_letters = [o.get("letter") for o in opts if isinstance(o, dict)]
            if "\ufffe" in stem or "\ufffe" in q.get("explanation", ""):
                errors.append(f"MCQ {qid} contains U+FFFE glyph")
                mcq_errs += 1
            if not corr or any(c not in opt_letters for c in corr):
                errors.append(f"MCQ {qid} invalid correct answers {corr} vs {opt_letters}")
                mcq_errs += 1
            if bool(q.get("isMulti", False)) != (len(corr) > 1):
                errors.append(f"MCQ {qid} isMulti mismatch with correct count")
                mcq_errs += 1
            if q.get("requiredCount", 1) != len(corr):
                errors.append(f"MCQ {qid} requiredCount mismatch with correct count")
                mcq_errs += 1
            if q.get("domain") not in (1, 2, 3, 4, 5):
                errors.append(f"MCQ {qid} invalid domain: {q.get('domain')}")
                mcq_errs += 1
            if len(q.get("explanation", "").strip()) < 20:
                errors.append(f"MCQ {qid} explanation too short")
                mcq_errs += 1
        print(f"[{'OK' if mcq_errs == 0 else 'FAIL'}] questions_db.json MCQs: {len(mcqs)} checked, {mcq_errs} errors")

        # PBQ checks
        pbq_errs = 0
        pbq_ids = set()
        for p in pbqs:
            pid = p.get("id", "<missing>")
            pbq_ids.add(pid)
            if not p.get("title") or not p.get("scenario"):
                errors.append(f"PBQ {pid} missing title or scenario")
                pbq_errs += 1
            if "\ufffe" in json.dumps(p, ensure_ascii=False):
                errors.append(f"PBQ {pid} contains U+FFFE glyph")
                pbq_errs += 1
        print(f"[{'OK' if pbq_errs == 0 else 'FAIL'}] questions_db.json PBQs: {len(pbqs)} checked, {pbq_errs} errors")

        # Acronym checks
        acro_errs = 0
        acro_map = {}
        for a in acros:
            name = a.get("acronym", "")
            key = name.upper()
            if key in acro_map:
                errors.append(f"Duplicate acronym: {name}")
                acro_errs += 1
            acro_map[key] = name
            exp = a.get("explanation", "")
            tip = a.get("exam_tip", "")
            if any(b in exp.lower() or b in tip.lower() for b in BOILERPLATE_PHRASES):
                errors.append(f"Acronym {name} still contains boilerplate wording")
                acro_errs += 1
            if a.get("category") == "General Security Concept":
                errors.append(f"Acronym {name} still uses generic category")
                acro_errs += 1
            if len(exp) < 85:
                errors.append(f"Acronym {name} explanation too short ({len(exp)} chars)")
                acro_errs += 1
            if len(tip) < 40:
                errors.append(f"Acronym {name} exam_tip too short ({len(tip)} chars)")
                acro_errs += 1
            if a.get("domain") not in (1, 2, 3, 4, 5):
                errors.append(f"Acronym {name} invalid domain: {a.get('domain')}")
                acro_errs += 1
            if a.get("expansion") != a.get("definition"):
                errors.append(f"Acronym {name} expansion != definition")
                acro_errs += 1
        print(f"[{'OK' if acro_errs == 0 else 'FAIL'}] questions_db.json Acronyms: {len(acros)} checked, {acro_errs} errors")

        # acronyms.json parity check
        if acros_standalone is not None:
            sync_ok = acros_standalone == acros
            if not sync_ok:
                errors.append("acronyms.json is out of sync with questions_db.json['acronyms']")
            print(f"[{'OK' if sync_ok else 'FAIL'}] acronyms.json parity: {len(acros_standalone)} items (in sync={sync_ok})")

        # domain_study_guides.json checks
        if guides is not None:
            guide_errs = 0
            obj_codes = set()
            for dk, dv in guides.items():
                for obj in dv.get("objectives", []):
                    code = obj.get("code", "<missing>")
                    obj_codes.add(code)
                    for ce in obj.get("concept_explainers", []):
                        for s in ce.get("steps", []):
                            if LEAD_NUM_RE.match(s):
                                errors.append(f"Guide {code} concept_explainers step has double number: {s[:50]!r}")
                                guide_errs += 1
                    for st in obj.get("subtopics", []):
                        for it in st.get("items", []):
                            if LEAD_NUM_RE.match(it):
                                errors.append(f"Guide {code} subtopic item has double number: {it[:50]!r}")
                                guide_errs += 1
                    for ka in obj.get("key_acronyms", []):
                        k = ka["acronym"] if isinstance(ka, dict) else ka
                        if k.upper() not in acro_map:
                            errors.append(f"Guide {code} key_acronym missing in DB: {k}")
                            guide_errs += 1
            raw_guides = json.dumps(guides, ensure_ascii=False)
            ascii_arrows = raw_guides.count(" -> ")
            if ascii_arrows:
                errors.append(f"domain_study_guides.json contains {ascii_arrows} ASCII ' -> ' arrows")
                guide_errs += 1
            print(f"[{'OK' if guide_errs == 0 else 'FAIL'}] domain_study_guides.json: {len(obj_codes)} objectives checked, {guide_errs} errors")

        # study_plan_14d.json checks
        if plan is not None and guides is not None:
            plan_errs = 0
            days = plan.get("days", [])
            if len(days) != 14:
                errors.append(f"study_plan_14d.json expected 14 days, got {len(days)}")
                plan_errs += 1
            seen_notes, seen_quizzes, seen_sheets, seen_pbqs, seen_exams = set(), set(), set(), set(), set()
            max_acro_target = 0
            for d in days:
                max_acro_target = max(max_acro_target, d.get("acronymTarget", 0))
                for t in d.get("tasks", []):
                    ac = t.get("autoCheck", {})
                    kind = ac.get("kind")
                    if kind == "guide":
                        seen_notes.update(ac.get("objectives", []))
                    elif kind == "quiz":
                        seen_quizzes.update(ac.get("objectives", []))
                    elif kind == "cheatsheet":
                        seen_sheets.update(ac.get("tabs", []))
                    elif kind == "pbq":
                        seen_pbqs.update(ac.get("pbqIds", []))
                    elif kind == "exam":
                        if ac.get("examId"):
                            seen_exams.add(ac["examId"])
                    elif kind == "acronym":
                        max_acro_target = max(max_acro_target, ac.get("minMastered", 0))
            expected_objs = {o["code"] for dv in guides.values() for o in dv.get("objectives", [])}
            expected_exams = set(db.get("exams", {}).keys())
            if max_acro_target > len(acros):
                errors.append(f"14-day plan acronymTarget {max_acro_target} > {len(acros)}")
                plan_errs += 1
            if seen_notes != expected_objs:
                errors.append(f"14-day plan missing notes: {sorted(expected_objs - seen_notes)}")
                plan_errs += 1
            if seen_quizzes != expected_objs:
                errors.append(f"14-day plan missing quizzes: {sorted(expected_objs - seen_quizzes)}")
                plan_errs += 1
            if seen_pbqs != pbq_ids:
                errors.append(f"14-day plan missing PBQs: {sorted(pbq_ids - seen_pbqs)}")
                plan_errs += 1
            if seen_exams != expected_exams:
                errors.append(f"14-day plan missing exams: {sorted(expected_exams - seen_exams)}")
                plan_errs += 1
            if len(seen_sheets) < 11:
                errors.append(f"14-day plan covers only {len(seen_sheets)} cheat sheets (expected 11)")
                plan_errs += 1
            print(
                f"[{'OK' if plan_errs == 0 else 'FAIL'}] study_plan_14d.json: {len(days)} days, "
                f"{len(seen_notes)}/{len(expected_objs)} notes, {len(seen_quizzes)}/{len(expected_objs)} quizzes, "
                f"{len(seen_sheets)} sheets, {len(seen_pbqs)}/{len(pbq_ids)} PBQs, "
                f"{len(seen_exams)}/{len(expected_exams)} exams, maxAcro={max_acro_target}"
            )

    print("=" * 64)
    if not errors:
        print("All data files and integrity checks passed with 0 errors!")
        return 0
    print(f"Verification FAILED with {len(errors)} error(s):")
    for e in errors[:50]:
        print("  -", e)
    if len(errors) > 50:
        print(f"  ... and {len(errors) - 50} more")
    return 1


if __name__ == "__main__":
    sys.exit(verify())
