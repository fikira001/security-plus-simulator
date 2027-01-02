"""
OpenSecPlus — Comprehensive Data Integrity & SY0-701 Blueprint Verifier
Validates questions_db.json, acronyms.json, domain_study_guides.json,
and study_plan_14d.json against official SY0-701 exam objectives.
"""

import json
import os
import re
import sys
from collections import Counter

LEAD_NUM_RE = re.compile(r"^\s*\d+[\.\)]\s+")
BOILERPLATE_PHRASES = (
    "represents a core security concept",
    "official objective standard",
    "blueprint",
)

SY0_701_OFFICIAL = {
    "1.1": ["technical", "managerial", "operational", "physical", "preventive", "deterrent", "detective", "corrective", "compensating", "directive"],
    "1.2": ["confidentiality", "integrity", "availability", "non-repudiation", "authentication", "authorization", "accounting", "gap analysis", "zero trust", "control plane", "data plane", "adaptive identity", "policy engine", "policy administrator", "policy enforcement point", "implicit trust", "bollard", "access control vestibule", "fencing", "video surveillance", "security guard", "badge", "lighting", "infrared", "pressure", "microwave", "ultrasonic", "honeypot", "honeynet", "honeyfile", "honeytoken"],
    "1.3": ["approval", "ownership", "stakeholder", "impact analysis", "test results", "backout plan", "maintenance window", "standard operating procedure", "allow list", "deny list", "restricted activity", "downtime", "service restart", "application restart", "legacy application", "dependency", "updating diagram", "updating policies", "version control"],
    "1.4": ["pki", "public key", "private key", "key escrow", "encryption", "full-disk", "partition", "file", "volume", "database", "record", "transport", "asymmetric", "symmetric", "key exchange", "algorithm", "key length", "tpm", "hsm", "key management system", "secure enclave", "obfuscation", "steganography", "tokenization", "data masking", "hashing", "salting", "digital signature", "key stretching", "blockchain", "open public ledger", "certificate", "certificate authority", "crl", "ocsp", "self-signed", "third-party", "root of trust", "csr", "wildcard"],
    "2.1": ["nation-state", "unskilled", "hacktivist", "insider", "organized crime", "shadow it", "internal", "external", "resources", "funding", "sophistication", "data exfiltration", "espionage", "service disruption", "blackmail", "financial gain", "philosophical", "political", "ethical", "revenge", "disruption", "war"],
    "2.2": ["message-based", "email", "sms", "instant messaging", "image-based", "file-based", "voice call", "removable device", "vulnerable software", "unsupported system", "unsecure network", "wireless", "wired", "bluetooth", "open service port", "default credential", "supply chain", "managed service provider", "vendor", "supplier", "social engineering", "phishing", "vishing", "smishing", "misinformation", "disinformation", "impersonation", "business email compromise", "pretexting", "watering hole", "brand impersonation", "typosquatting"],
    "2.3": ["memory injection", "buffer overflow", "race condition", "toctou", "malicious update", "os-based", "sql injection", "xss", "hardware", "firmware", "end-of-life", "legacy", "virtualization", "vm escape", "resource reuse", "cloud-specific", "supply chain", "cryptographic", "misconfiguration", "mobile device", "side loading", "jailbreaking", "zero-day"],
    "2.4": ["malware", "ransomware", "trojan", "worm", "spyware", "bloatware", "virus", "keylogger", "logic bomb", "rootkit", "physical", "brute force", "rfid", "cloning", "environmental", "network", "ddos", "amplified", "reflected", "dns", "wireless", "on-path", "credential replay", "malicious code", "application", "injection", "buffer overflow", "replay", "privilege escalation", "forgery", "directory traversal", "cryptographic", "downgrade", "collision", "birthday", "password", "spraying", "brute force", "indicator", "account lockout", "concurrent session", "blocked content", "impossible travel", "resource consumption", "out-of-cycle logging", "published", "missing log"],
    "2.5": ["segmentation", "access control", "acl", "permission", "application allow list", "isolation", "patching", "encryption", "monitoring", "least privilege", "configuration enforcement", "decommissioning", "hardening", "port", "protocol", "default password", "removal of unnecessary software"],
    "3.1": ["cloud", "responsibility matrix", "hybrid", "saas", "iaas", "paas", "serverless", "microservices", "network", "physical isolation", "air-gapped", "logical segmentation", "sdn", "infrastructure as code", "on-premises", "centralized", "decentralized", "containerization", "virtualization", "iot", "ics", "scada", "rtos", "embedded", "high availability", "availability", "resilience", "cost", "responsiveness", "scalability", "ease of deployment", "risk transference", "ease of recovery", "patch availability", "inability to patch", "power", "compute"],
    "3.2": ["device placement", "security zone", "attack surface", "connectivity", "failure mode", "fail-open", "fail-closed", "device attribute", "active", "passive", "inline", "tap", "monitor", "network appliance", "jump server", "proxy", "ips", "ids", "load balancer", "sensor", "port security", "802.1x", "eap", "firewall", "utm", "ngfw", "layer 4", "layer 7", "vpn", "remote access", "tunneling", "tls", "ipsec", "sd-wan", "sase", "selection of effective controls"],
    "3.3": ["regulated", "trade secret", "intellectual property", "legal", "financial", "human-readable", "non-human-readable", "data at rest", "data in transit", "data in use", "geographic", "sovereignty", "geolocation", "classification", "sensitive", "confidential", "public", "restricted", "private", "critical", "securing", "encryption", "hashing", "masking", "tokenization", "obfuscation", "segmentation", "permission"],
    "3.4": ["high availability", "load balancing", "clustering", "site", "hot", "cold", "warm", "geographic dispersion", "platform diversity", "multi-cloud", "continuity of operations", "capacity planning", "people", "technology", "infrastructure", "testing", "tabletop", "failover", "simulation", "parallel processing", "backup", "onsite", "offsite", "frequency", "encryption", "snapshot", "recovery", "replication", "journaling", "power", "generator", "ups"],
    "4.1": ["secure baseline", "hardening target", "mobile", "workstation", "switch", "router", "cloud infrastructure", "server", "ics", "scada", "embedded", "rtos", "iot", "wireless", "site survey", "heat map", "wpa3", "aaa", "radius", "cryptographic protocol", "authentication protocol", "mdm", "deployment model", "byod", "cope", "cyod", "connection method", "cellular", "wi-fi", "bluetooth", "application security", "input validation", "secure cookie", "static code", "code signing", "sandboxing", "monitoring"],
    "4.2": ["acquisition", "procurement", "assignment", "accounting", "monitoring", "asset tracking", "inventory", "enumeration", "disposal", "decommissioning", "sanitization", "destruction", "certification", "data retention"],
    "4.3": ["identification", "vulnerability scan", "application security", "static analysis", "dynamic analysis", "package monitoring", "threat feed", "osint", "information sharing", "dark web", "penetration testing", "responsible disclosure", "bug bounty", "system", "process audit", "analysis", "confirmation", "false positive", "false negative", "prioritize", "cvss", "cve", "exposure factor", "environmental", "industry", "risk tolerance", "remediation", "patching", "insurance", "segmentation", "compensating control", "exception", "exemption", "validation", "rescanning", "audit", "verification", "reporting"],
    "4.4": ["monitoring", "system", "application", "infrastructure", "aggregation", "alerting", "scanning", "reporting", "archiving", "alert response", "quarantine", "alert tuning", "scap", "benchmarks", "agent", "agentless", "siem", "antivirus", "dlp", "snmp", "netflow", "vulnerability scanner"],
    "4.5": ["firewall", "rule", "access list", "ports", "protocols", "screened subnet", "ids", "ips", "trend", "signature", "web filter", "agent-based", "centralized proxy", "url scanning", "content categorization", "block rule", "reputation", "operating system", "group policy", "selinux", "secure protocol", "protocol selection", "port selection", "transport method", "dns filtering", "email security", "dmarc", "dkim", "spf", "gateway", "fim", "dlp", "nac", "edr", "xdr", "user behavior analytics"],
    "4.6": ["provisioning", "de-provisioning", "permission assignment", "identity proofing", "federation", "sso", "ldap", "oauth", "saml", "interoperability", "attestation", "access control", "mac", "dac", "abac", "rbac", "file system", "multifactor", "biometric", "hard", "soft", "security key", "something you know", "something you have", "something you are", "somewhere you are", "password", "length", "complexity", "reuse", "expiration", "age", "password manager", "passwordless", "privileged access", "just-in-time", "password vaulting", "ephemeral", "pam"],
    "4.7": ["automation", "orchestration", "user provisioning", "resource provisioning", "guard rail", "security group", "ticket creation", "escalation", "enabling", "disabling", "access", "continuous integration", "testing", "integrations", "api", "efficiency", "time saving", "enforcing baseline", "standard infrastructure", "scaling", "employee retention", "reaction time", "workforce multiplier", "complexity", "cost", "single point of failure", "technical debt", "ongoing supportability"],
    "4.8": ["incident response", "preparation", "detection", "analysis", "containment", "eradication", "recovery", "lessons learned", "training", "testing", "tabletop", "simulation", "root cause analysis", "threat hunting", "digital forensics", "legal hold", "chain of custody", "acquisition", "reporting", "preservation", "e-discovery"],
    "4.9": ["log data", "firewall log", "application log", "endpoint log", "os-specific", "ips", "ids", "network log", "metadata", "automated report", "vulnerability scan", "dashboard", "packet capture"],
    "5.1": ["guideline", "policy", "acceptable use", "information security", "business continuity", "disaster recovery", "incident response", "sdlc", "change management", "standard", "password", "access control", "physical security", "encryption", "procedure", "change management", "onboarding", "offboarding", "playbook", "external", "regulatory", "legal", "industry", "local", "regional", "national", "global", "monitoring", "revision", "governance", "board", "committee", "government", "centralized", "decentralized", "owner", "controller", "processor", "custodian", "steward"],
    "5.2": ["risk identification", "risk assessment", "ad hoc", "recurring", "one-time", "continuous", "risk analysis", "qualitative", "quantitative", "sle", "ale", "aro", "probability", "likelihood", "exposure factor", "impact", "risk register", "key risk indicator", "risk owner", "risk threshold", "risk tolerance", "risk appetite", "expansionary", "conservative", "neutral", "risk management", "transfer", "accept", "exemption", "exception", "avoid", "mitigate", "risk reporting", "business impact analysis", "rto", "rpo", "mttr", "mtbf"],
    "5.3": ["vendor assessment", "penetration testing", "right-to-audit", "evidence of internal audit", "independent assessment", "supply chain analysis", "vendor selection", "due diligence", "conflict of interest", "agreement", "sla", "moa", "mou", "msa", "wo", "sow", "nda", "bpa", "vendor monitoring", "questionnaire", "rules of engagement"],
    "5.4": ["compliance reporting", "internal", "external", "consequences", "fines", "sanctions", "reputational", "loss of license", "contractual", "compliance monitoring", "due diligence", "attestation", "acknowledgment", "automation", "privacy", "legal", "gdpr", "data subject", "controller", "processor", "ownership", "data inventory", "retention", "right to be forgotten"],
    "5.5": ["attestation", "internal", "compliance", "audit committee", "self-assessment", "external", "regulatory", "examination", "assessment", "independent third-party", "penetration testing", "physical", "offensive", "defensive", "integrated", "known environment", "partially known", "unknown environment", "reconnaissance", "passive", "active"],
    "5.6": ["phishing", "campaign", "recognizing", "reporting", "suspicious", "anomalous behavior", "risky", "unexpected", "unintentional", "insider threat", "user guidance", "policy", "handbook", "situational awareness", "social engineering", "password", "data handling", "clean desk", "operational security", "hybrid", "remote", "removable media", "reporting", "monitoring", "initial", "recurring", "execution"],
}


def verify():
    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    data_dir = os.path.join(base_dir, "exam_simulator", "data")
    errors = []

    print("=" * 68)
    print("OpenSecPlus — Data Integrity & 100% SY0-701 Blueprint Verification")
    print("=" * 68)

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

        # MCQ integrity + >=12 per objective coverage
        mcq_errs = 0
        seen_qids = set()
        obj_counts = Counter()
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
            if len(q.get("explanation", "").strip()) < 120:
                errors.append(f"MCQ {qid} explanation too short ({len(q.get('explanation', '').strip())} chars; minimum 120 required)")
                mcq_errs += 1
            m = re.search(r"\b([1-5]\.[1-9])\b", str(q.get("objective", "")))
            if m:
                obj_counts[m.group(1)] += 1
            else:
                errors.append(f"MCQ {qid} missing valid X.Y objective code")
                mcq_errs += 1

        # Distractor-coverage integrity across all 550 MCQs
        structured_gib = {
            "GIB_PRE_5", "GIB_PRE_34",
            "GIB_POST_31", "GIB_POST_66", "GIB_POST_73", "GIB_POST_80", "GIB_POST_87",
        }
        dist_errs = 0
        for q in mcqs:
            qid = q.get("id", "")
            exp = q.get("explanation", "")
            corr = set(q.get("correct", []))
            opts = q.get("options", [])
            wrong_opts = [o for o in opts if o.get("letter") not in corr]
            needs_structured = (
                qid.startswith(("A", "B", "C", "OSP_", "POLY_"))
                or qid in structured_gib
            )
            if needs_structured:
                if not re.search(r"the incorrect answers?:", exp, re.I):
                    errors.append(f"MCQ {qid} missing 'The incorrect answers:' breakdown")
                    dist_errs += 1
                else:
                    tail = re.split(r"the incorrect answers?:", exp, flags=re.I)[-1]
                    for wo in wrong_opts:
                        ltr = wo.get("letter", "")
                        if not re.search(rf"(?:^|\n)\s*{re.escape(ltr)}\.\s+", tail):
                            errors.append(f"MCQ {qid} missing distractor entry for option {ltr}")
                            dist_errs += 1
            else:
                low = exp.lower()
                for wo in wrong_opts:
                    words = [
                        w for w in re.findall(r"[a-z0-9]{3,}", wo.get("text", "").lower())
                        if w not in ("the", "and", "for", "with", "from", "that", "this", "into", "only", "all", "are", "not", "use", "using", "system", "security", "network", "data", "server", "user", "users", "access")
                    ]
                    if words and not any(w in low for w in words[:5]):
                        errors.append(f"GIB MCQ {qid} may be missing prose coverage for option {wo.get('letter')}: {wo.get('text')[:40]!r}")
                        dist_errs += 1

        # Verify exams[*].questions explanation parity with all_mcqs and pbqs
        mcq_exp_map = {q["id"]: q.get("explanation", "") for q in mcqs}
        pbq_exp_map = {p["id"]: p.get("explanation", "") for p in pbqs}
        sync_errs = 0
        for ek, ev in db.get("exams", {}).items():
            for q in ev.get("questions", []):
                qid = q.get("id")
                if "items" in q:
                    if qid in pbq_exp_map and q.get("explanation", "") != pbq_exp_map[qid]:
                        errors.append(f"Exam {ek} PBQ {qid} explanation out of sync with db['pbqs']")
                        sync_errs += 1
                else:
                    if qid in mcq_exp_map and q.get("explanation", "") != mcq_exp_map[qid]:
                        errors.append(f"Exam {ek} MCQ {qid} explanation out of sync with db['all_mcqs']")
                        sync_errs += 1
        print(f"[{'OK' if dist_errs == 0 and sync_errs == 0 else 'FAIL'}] Distractor & exam-sync checks: {len(mcqs)} MCQs, dist_errors={dist_errs}, sync_errors={sync_errs}")

        for code in sorted(SY0_701_OFFICIAL.keys()):
            if obj_counts[code] < 12:
                errors.append(f"Objective {code} has only {obj_counts[code]} MCQs (minimum 12 required)")
                mcq_errs += 1
        min_obj_mcqs = min(obj_counts[c] for c in SY0_701_OFFICIAL.keys())
        print(f"[{'OK' if mcq_errs == 0 else 'FAIL'}] questions_db.json MCQs: {len(mcqs)} checked (min/obj={min_obj_mcqs}), {mcq_errs} errors")

        # PBQ checks (including objective tag verification & trap/distractor notes)
        pbq_errs = 0
        pbq_ids = set()
        for p in pbqs:
            pid = p.get("id", "<missing>")
            pbq_ids.add(pid)
            if not p.get("title") or not p.get("scenario"):
                errors.append(f"PBQ {pid} missing title or scenario")
                pbq_errs += 1
            if not re.search(r"\b[1-5]\.[1-9]\b", str(p.get("objective", ""))):
                errors.append(f"PBQ {pid} missing valid SY0-701 objective code")
                pbq_errs += 1
            if "\ufffe" in json.dumps(p, ensure_ascii=False):
                errors.append(f"PBQ {pid} contains U+FFFE glyph")
                pbq_errs += 1
            p_exp = p.get("explanation", "")
            if not re.search(r"why the wrong choices & common traps fail:", p_exp, re.I):
                errors.append(f"PBQ {pid} missing 'Why the wrong choices & common traps fail:' section")
                pbq_errs += 1
            else:
                low_traps = re.split(r"why the wrong choices & common traps fail:", p_exp, flags=re.I)[-1].lower()
                used = set()
                for it in p.get("items", []):
                    a = it.get("answer")
                    if isinstance(a, list):
                        used.update(a)
                    elif a is not None:
                        used.add(a)
                for o in p.get("options", []):
                    if o not in used:
                        if o == "TCP 3389 - Block" and "tcp 3389 - allow / block" in low_traps:
                            continue
                        if o.lower() not in low_traps:
                            errors.append(f"PBQ {pid} unused distractor not explained: {o!r}")
                            pbq_errs += 1
        print(f"[{'OK' if pbq_errs == 0 else 'FAIL'}] questions_db.json PBQs: {len(pbqs)} checked (all objective-tagged + traps), {pbq_errs} errors")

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

        # domain_study_guides.json + 793 official SY0-701 terms check
        if guides is not None:
            guide_errs = 0
            obj_codes = set()
            total_terms = 0
            covered_terms = 0
            for dk, dv in guides.items():
                for obj in dv.get("objectives", []):
                    code = obj.get("code", "<missing>")
                    obj_codes.add(code)
                    for ce in obj.get("concept_explainers", []):
                        for s in ce.get("steps", []):
                            if LEAD_NUM_RE.match(s):
                                errors.append(f"Guide {code} concept_explainers step has double number: {s[:50]!r}")
                                guide_errs += 1
                    for idx, st in enumerate(obj.get("subtopics", []), 1):
                        m = re.match(r"^(\d+)\.\s+", st.get("title", ""))
                        if not m or int(m.group(1)) != idx:
                            errors.append(f"Guide {code} subtopic title numbering mismatch: {st.get('title')!r}")
                            guide_errs += 1
                        for it in st.get("items", []):
                            if LEAD_NUM_RE.match(it):
                                errors.append(f"Guide {code} subtopic item has double number: {it[:50]!r}")
                                guide_errs += 1
                    for ka in obj.get("key_acronyms", []):
                        k = ka["acronym"] if isinstance(ka, dict) else ka
                        if k.upper() not in acro_map:
                            errors.append(f"Guide {code} key_acronym missing in DB: {k}")
                            guide_errs += 1
                    if len(obj.get("mental_model_pillars", [])) < 3:
                        errors.append(f"Guide {code} mental_model_pillars < 3")
                        guide_errs += 1
                    if len(obj.get("key_differences", [])) < 4:
                        errors.append(f"Guide {code} key_differences < 4")
                        guide_errs += 1
                    if len(obj.get("exam_scenarios", [])) < 6:
                        errors.append(f"Guide {code} exam_scenarios < 6")
                        guide_errs += 1
                    if len(obj.get("quick_recall", [])) < 6:
                        errors.append(f"Guide {code} quick_recall < 6")
                        guide_errs += 1
                    if len(obj.get("memory_sheet", [])) < 10:
                        errors.append(f"Guide {code} memory_sheet < 10")
                        guide_errs += 1
                    blob = json.dumps(obj, ensure_ascii=False).lower()
                    for term in SY0_701_OFFICIAL.get(code, []):
                        total_terms += 1
                        if term.lower() in blob:
                            covered_terms += 1
                        else:
                            errors.append(f"Guide {code} missing official SY0-701 term: {term!r}")
                            guide_errs += 1
            raw_guides = json.dumps(guides, ensure_ascii=False)
            ascii_arrows = raw_guides.count(" -> ")
            if ascii_arrows:
                errors.append(f"domain_study_guides.json contains {ascii_arrows} ASCII ' -> ' arrows")
                guide_errs += 1
            print(f"[{'OK' if guide_errs == 0 else 'FAIL'}] domain_study_guides.json: {len(obj_codes)} objectives, {covered_terms}/{total_terms} official SY0-701 terms, {guide_errs} errors")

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

    print("=" * 68)
    if not errors:
        print("All data files and 100% SY0-701 blueprint checks passed with 0 errors!")
        return 0
    print(f"Verification FAILED with {len(errors)} error(s):")
    for e in errors[:50]:
        print("  -", e)
    if len(errors) > 50:
        print(f"  ... and {len(errors) - 50} more")
    return 1


if __name__ == "__main__":
    sys.exit(verify())
