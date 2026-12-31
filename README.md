# OpenSecPlus — SY0-701 Security+ Exam Simulation Suite

**An open-source, browser-based exam preparation platform for the CompTIA Security+ (SY0-701) certification.**

> This project is not affiliated with or endorsed by CompTIA, Inc. "CompTIA" and "Security+" are trademarks of CompTIA, Inc.

---

## Features

- **14-Day Exam-Ready Master Path** — structured daily roadmap with exam countdown, live focus stopwatch, auto-tracked progress, clickable multi-item sub-chips, 5 coverage meters, and smart next-item launchers covering every guide, quiz, PBQ, cheat sheet, exam, and acronym
- **6 Timed Practice Exams (550 MCQs)** — Pearson VUE-styled simulation with `>=12` MCQs per objective across all 28 SY0-701 objectives, 90-minute countdown, flagging, review grid, multi-select enforcement, scaled scoring (100–900), and consistent wrong-answer distractor breakdowns across the full bank
- **20 Performance-Based Question (PBQ) Simulations** — every PBQ mapped to exact SY0-701 objective codes (ACLs, incident response, PKI, vulnerability/mitigation, quantitative risk/BIA, log triage, SPF/DKIM/DMARC) with instant-check persistence, solved badges, and unused-distractor / common-trap explanations
- **Adaptive Randomized Exam Generator** — builds fresh exams weighted by official SY0-701 blueprint percentages with unseen-first anti-memorization sampling
- **28 Blueprint-Aligned Domain Study Guides (793/793 Official Terms)** — 100% aligned to official SY0-701 sub-objectives with mental models, plain-English explainers, memory hooks/mnemonics, compare-and-contrast matrices, worked exam scenarios, key acronym popovers, and resume bookmarks
- **Trackable 5-Box Leitner Spaced Repetition Hub** — dedicated `#view-srs` tracker scheduling Objectives, MCQs, and Acronyms across `1d → 3d → 7d → 14d → 30d` boxes with retention rate, daily review streak, 7-day forecast, lapse tracking, interactive box/type/status/domain filters, responsive mobile table, and inline rating controls
- **314 Official Acronym Flashcards** — full technical definitions, exam association cues, separated Learning / Mastered / Due SRS decks, 4-button SRS interval rating bar (`Again`/`Hard`/`Good`/`Easy`), 4-option recall quiz, and searchable glossary table
- **11 Quick-Reference Cheat Sheets** — enriched ports, crypto/PKI formats/roots of trust, incident response, risk formulas, security control categories + types, third-party agreements & privacy roles, and `✓` reviewed tab badges
- **Ranked Global Search** — instant cross-app search across acronyms, cheat sheets, study guides, PBQs, and MCQs with category filter chips and typo fallback
- **Missed Questions Bank & Backup/Restore** — automatic remediation tracking with full JSON progress export/import
- **Light & Dark Themes + Accessibility** — keyboard-operable accordions, visible focus indicators, dynamic page titles, and `prefers-reduced-motion` support
- **100% Offline** — zero runtime dependencies; runs from a lightweight Python HTTP server

---

## Project Structure

```
opensecplus/
├── exam_simulator/
│   ├── index.html          # Main application shell (single-page app)
│   ├── app.js              # Exam engine, 14-day path, SRS, search, and UI logic
│   ├── style.css           # Light/dark themes, dashboard layout, and accessibility styles
│   ├── server.py           # Local HTTP server for the exam_simulator directory
│   └── data/
│       ├── questions_db.json         # Question bank (550 MCQs, 20 PBQs, 314 Acronyms, 11 Cheat Sheets)
│       ├── domain_study_guides.json  # 28 enriched SY0-701 objective study guides
│       ├── study_plan_14d.json       # 14-day exam-ready daily study roadmap
│       └── acronyms.json             # Standalone acronym glossary (synced with questions_db.json)
├── scripts/
│   ├── verify_database.py            # Full integrity verifier for all data files
│   └── build_acronym_dictionary.py   # Acronym dictionary utility
├── server.py                 # Root-level launcher (serves exam_simulator/)
├── Start-Exam-Simulator.bat  # One-click Windows launcher
├── FAST_PASS_STUDY_GUIDE.md  # Condensed exam strategy and high-yield reference
└── LICENSE                   # MIT License with educational disclaimer
```

---

## Getting Started

### Prerequisites

- Python 3.8 or higher
- A modern web browser (Chrome, Edge, Firefox)

### Launch (Windows)

```
Double-click: Start-Exam-Simulator.bat
```

### Launch (Any OS)

```bash
python server.py
```

Then open `http://localhost:8000` in your browser.

### Verify Data Integrity

```bash
python scripts/verify_database.py
```

---

## Exam Blueprint Coverage

| Domain | Official Weight | Focus |
|--------|:--------------:|-------|
| 1.0 General Security Concepts | 12% | Controls, CIA/AAA, Zero Trust, change mgmt, PKI & crypto |
| 2.0 Threats, Vulnerabilities & Mitigations | 22% | Threat actors, vectors, vulnerabilities, malicious activity, mitigations |
| 3.0 Security Architecture | 18% | Cloud/IaC/ICS/IoT, enterprise infrastructure, data protection, resilience |
| 4.0 Security Operations | 28% | Hardening, asset/vuln mgmt, SIEM/EDR, IAM, automation, IR, forensics |
| 5.0 Security Program Management | 20% | Governance, risk formulas/BIA, third-party risk, compliance, audits |

---

## Legal & Disclaimer

This project is an independent community study tool. No proprietary exam questions or third-party copyrighted content are distributed here. All content is independently authored or paraphrased from publicly available certification objective outlines. See [LICENSE](./LICENSE) for full terms.

---

## Contributing

Pull requests and issue reports are welcome. Please do not submit proprietary exam content, verbatim commercial question dumps, or any third-party copyrighted materials.
