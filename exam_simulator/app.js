/**
 * CompTIA Security+ (SY0-701) Master Exam Simulator & Fast-Pass Prep
 * High-performance, offline-capable testing and acceleration engine.
 */

class SecPlusSimulator {
  constructor() {
    this.db = null;
    this.studyGuides = null;
    this.currentExamId = null;
    this.currentExamTitle = "";
    this.questions = [];
    this.currentIndex = 0;
    this.userAnswers = {}; // qId -> array of letters, or object for PBQ
    this.flagged = new Set();
    this.timerSeconds = 90 * 60;
    this.timerInterval = null;
    this.isPaused = false;
    this.examMode = "vue_exam"; // 'vue_exam' or 'study_drill'

    // History and statistics
    this.stats = this.loadStats();
    this.missedQuestions = this.loadMissedQuestions();

    // Acronym state & deck separation
    this.acronyms = [];
    this.filteredAcronyms = [];
    this.currentDeckMode = localStorage.getItem("secplus_acro_deck_mode") || "learning"; // 'learning', 'mastered', 'all'
    this.currentAcronymDomainFilter = localStorage.getItem("secplus_acro_domain_filter") || "all";
    this.currentAcronymIndex = 0;
    this.acronymsMastered = new Set(JSON.parse(localStorage.getItem("secplus_acro_mastered") || "[]"));
    this.acroQuizCurrent = null;
    this.acroQuizScore = { correct: 0, total: 0 };

    // Notes & Study Track state
    this.currentDomainNote = 1;
    this.studiedObjectives = new Set(JSON.parse(localStorage.getItem("secplus_studied_objectives") || "[]"));
    this.checkedSubtopics = new Set(JSON.parse(localStorage.getItem("secplus_checked_subtopics") || "[]"));
    this.objectiveQuizzes = JSON.parse(localStorage.getItem("secplus_objective_quizzes") || "{}");
    this.studyBookmark = JSON.parse(localStorage.getItem("secplus_study_bookmark") || "null");
    this.seenMcqs = new Set(JSON.parse(localStorage.getItem("secplus_seen_mcqs") || "[]"));
    this.currentObjectiveQuizCode = null;
    this.cachedGradedResults = null;
    this.srsSchedule = this.loadSRSSchedule();
    this.srsFilterType = "all";
    this.srsFilterStatus = "all";
    this.srsFilterBox = "all";
    this.srsFilterDomain = "all";
    this.srsSearchQuery = "";
    this.recallMaskEnabled = false;

    // 14-Day Exam-Ready Master Path state
    this.studyPlanData = null;
    this.studyPlanState = this.loadStudyPlanState();
    this.dailyStudyLog = this.loadDailyStudyLog();
    this.reviewedCheatsheets = new Set(JSON.parse(localStorage.getItem("secplus_reviewed_cheatsheets") || "[]"));
    this.completedPbqs = new Set(JSON.parse(localStorage.getItem("secplus_completed_pbqs") || "[]"));
    this.studyFocusRunning = false;
    this.studyFocusInterval = null;
    this.examStartedAtMs = null;
    this.activePlanTaskContext = null;

    // Global Search state
    this.searchIndex = [];
    this.searchCategoryFilter = "all";
    this.searchRenderedItems = [];
    this.activeSearchIndex = -1;
    this.searchDebounceTimer = null;
    this.searchAnnounceTimer = null;
    this.searchCurrentMatchedMcqIds = [];
    this.recentSearches = JSON.parse(localStorage.getItem("secplus_recent_searches") || "[]");

    this.init();
  }

  async init() {
    this.setupTheme();
    this.setupNavigation();
    this.setupKeyboardShortcuts();
    await this.loadDatabase();
    await this.loadStudyGuides();
    await this.loadStudyPlan();
    this.buildSearchIndex();
    if (this.studyBookmark && this.studyBookmark.domain) {
      this.currentDomainNote = this.studyBookmark.domain;
    }
    this.renderDashboardStats();
    this.renderPBQLab();
    this.renderAcronymFlashcard();
    this.renderMissedBank();
    this.showCheatTab("ports");
    this.selectDomainNotes(this.currentDomainNote, this.studyBookmark ? this.studyBookmark.code : null);
  }

  // --- DATABASE & STUDY GUIDES LOADING ---
  async loadDatabase() {
    try {
      const res = await fetch("data/questions_db.json");
      this.db = await res.json();
      this.acronyms = this.db.acronyms || [];
      this.applySavedAcronymState();
      this.syncDynamicDatabaseCounts();
      console.log(`Database loaded: ${this.db.all_mcqs.length} MCQs, ${this.db.pbqs.length} PBQs, ${this.acronyms.length} Acronyms`);
    } catch (err) {
      console.error("Failed to load question database:", err);
      alert("Failed to load question database. Please verify data/questions_db.json.");
    }
  }

  syncDynamicDatabaseCounts() {
    if (!this.db) return;
    const totalMcqs = (this.db.all_mcqs || []).length;
    const totalPbqs = (this.db.pbqs || []).length;
    const totalAcros = (this.acronyms || []).length;
    const totalQuestions = totalMcqs + totalPbqs;

    const pbqPill = document.getElementById("sidebar-pbq-count");
    if (pbqPill) pbqPill.innerText = totalPbqs;

    const acroPill = document.getElementById("sidebar-acro-count");
    if (acroPill) acroPill.innerText = totalAcros;

    const heroQ = document.getElementById("hero-total-questions");
    if (heroQ) heroQ.innerText = `${totalQuestions} questions`;

    const heroPbq = document.getElementById("hero-total-pbqs");
    if (heroPbq) heroPbq.innerText = `${totalPbqs} interactive PBQs`;

    const heroAcro = document.getElementById("hero-total-acronyms");
    if (heroAcro) heroAcro.innerText = `${totalAcros} official acronyms`;
  }

  async loadStudyGuides() {
    try {
      const res = await fetch("data/domain_study_guides.json");
      this.studyGuides = await res.json();
      console.log("Domain study guides loaded successfully.");
    } catch (err) {
      console.warn("Domain study guides not yet available:", err);
    }
  }

  async loadStudyPlan() {
    try {
      const res = await fetch("data/study_plan_14d.json");
      this.studyPlanData = await res.json();
      console.log(`14-Day Master Path loaded (${(this.studyPlanData.days || []).length} days).`);
    } catch (err) {
      console.warn("14-Day study plan not available:", err);
    }
  }

  // --- THEME ---
  setupTheme() {
    const saved = localStorage.getItem("secplus_theme") || "light";
    const sunIcon = document.getElementById("theme-icon-sun");
    const moonIcon = document.getElementById("theme-icon-moon");

    const applyTheme = (theme) => {
      if (theme === "dark") {
        document.body.classList.remove("theme-light");
        document.body.classList.add("theme-dark");
        if (sunIcon) sunIcon.classList.remove("hidden");
        if (moonIcon) moonIcon.classList.add("hidden");
      } else {
        document.body.classList.remove("theme-dark");
        document.body.classList.add("theme-light");
        if (sunIcon) sunIcon.classList.add("hidden");
        if (moonIcon) moonIcon.classList.remove("hidden");
      }
    };

    applyTheme(saved);

    const toggleBtn = document.getElementById("theme-toggle-btn");
    if (toggleBtn) {
      toggleBtn.addEventListener("click", () => {
        const isDark = document.body.classList.contains("theme-dark");
        const next = isDark ? "light" : "dark";
        localStorage.setItem("secplus_theme", next);
        applyTheme(next);
      });
    }
  }

  // --- NAVIGATION ---
  setupNavigation() {
    document.querySelectorAll(".nav-item-btn, .nav-tab-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        if (btn.dataset.tab) {
          this.switchTab(btn.dataset.tab);
        }
      });
    });

    const mobileToggle = document.getElementById("mobile-toggle-btn");
    if (mobileToggle) {
      mobileToggle.addEventListener("click", () => {
        const sidebar = document.getElementById("app-sidebar");
        if (sidebar) sidebar.classList.toggle("mobile-open");
      });
    }

    // Review grid filter buttons
    document.querySelectorAll(".review-filter-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".review-filter-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        this.renderReviewGrid(btn.dataset.filter);
      });
    });

    // Flag checkbox in header
    const flagCb = document.getElementById("vue-flag-checkbox");
    if (flagCb) {
      flagCb.addEventListener("change", () => {
        this.toggleFlag(flagCb.checked);
      });
    }

    // Prev / Next buttons
    const prevBtn = document.getElementById("exam-prev-btn");
    if (prevBtn) prevBtn.addEventListener("click", () => this.prevQuestion());

    const nextBtn = document.getElementById("exam-next-btn");
    if (nextBtn) nextBtn.addEventListener("click", () => this.nextQuestion());

    const finishBtn = document.getElementById("exam-finish-btn");
    if (finishBtn) finishBtn.addEventListener("click", () => this.openReviewScreen());

    const vueReviewBtn = document.getElementById("vue-review-screen-btn");
    if (vueReviewBtn) vueReviewBtn.addEventListener("click", () => this.openReviewScreen());

    // Timer control
    const pauseBtn = document.getElementById("exam-pause-btn");
    if (pauseBtn) pauseBtn.addEventListener("click", () => this.togglePauseTimer());

    // Instant check button (for study mode)
    const checkBtn = document.getElementById("exam-instant-check-btn");
    if (checkBtn) checkBtn.addEventListener("click", () => this.checkInstantAnswer());

    // Quick random exam button in header
    const quickMockBtn = document.getElementById("quick-random-exam-btn");
    if (quickMockBtn) quickMockBtn.addEventListener("click", () => this.startRandomExam(90));

    // Accessible Global Search (combobox, debounced input, keyboard nav, delegated clicks)
    this.setupGlobalSearch();
  }

  setupKeyboardShortcuts() {
    window.addEventListener("keydown", (e) => {
      // Ctrl+K / Cmd+K focuses global search from anywhere
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        const searchInp = document.getElementById("global-search-input");
        if (searchInp) {
          searchInp.focus();
          searchInp.select();
          if ((searchInp.value || "").trim().length >= 2) {
            this.handleGlobalSearch(searchInp.value);
          } else {
            this.renderSearchQuickAccess();
          }
        }
        return;
      }

      if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT" || e.target.tagName === "TEXTAREA") {
        return;
      }

      // Forward slash "/" focuses global search when outside inputs
      if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const searchInp = document.getElementById("global-search-input");
        if (searchInp) {
          e.preventDefault();
          searchInp.focus();
          if ((searchInp.value || "").trim().length >= 2) {
            this.handleGlobalSearch(searchInp.value);
          } else {
            this.renderSearchQuickAccess();
          }
          return;
        }
      }

      // In active exam view
      if (document.getElementById("view-exam").classList.contains("active")) {
        if (e.key === "ArrowRight") {
          this.nextQuestion();
        } else if (e.key === "ArrowLeft") {
          this.prevQuestion();
        } else if (e.key.toLowerCase() === "f") {
          const q = this.questions[this.currentIndex];
          const hasOptionF = q && !q.items && q.options && q.options.some(o => o.letter === "F");
          if (hasOptionF && !e.shiftKey) {
            this.handleOptionKey("f");
          } else if (q) {
            this.toggleFlag(!this.flagged.has(q.id));
          }
        } else if (["1", "2", "3", "4", "5", "6", "7", "a", "b", "c", "d", "e", "g"].includes(e.key.toLowerCase())) {
          this.handleOptionKey(e.key.toLowerCase());
        }
      }

      // In Acronym Flashcard view
      if (document.getElementById("view-acronyms").classList.contains("active") && !document.getElementById("acro-flashcard-view").classList.contains("hidden")) {
        if (e.code === "Space") {
          e.preventDefault();
          this.flipFlashcard();
        } else if (e.key === "ArrowRight") {
          this.nextFlashcard();
        } else if (e.key === "ArrowLeft") {
          this.prevFlashcard();
        } else if (e.key.toLowerCase() === "m") {
          this.toggleAcronymMastered();
        }
      }
    });
  }

  handleOptionKey(key) {
    const q = this.questions[this.currentIndex];
    if (!q || !q.options) return;
    const mapping = { "1": "A", "2": "B", "3": "C", "4": "D", "5": "E", "6": "F", "7": "G" };
    const letter = (mapping[key] || key).toUpperCase();
    const opt = q.options.find(o => o.letter === letter);
    if (opt) {
      this.selectOption(opt.letter);
    }
  }

  switchTab(tabId) {
    document.querySelectorAll(".nav-item-btn, .nav-tab-btn").forEach(b => {
      const isActive = b.dataset.tab === tabId;
      b.classList.toggle("active", isActive);
      if (b.classList.contains("nav-item-btn")) {
        if (isActive) b.setAttribute("aria-current", "page");
        else b.removeAttribute("aria-current");
      }
    });
    document.querySelectorAll(".view-panel").forEach(p => p.classList.remove("active"));
    const target = document.getElementById(`view-${tabId}`);
    if (target) {
      target.classList.add("active");
    }

    const viewTitles = {
      dashboard: "Dashboard",
      plan: "14-Day Exam Path",
      exam: "Active Exam",
      "review-grid": "Exam Review",
      results: "Score Report",
      drills: "Domain Drills",
      pbqs: "PBQ Lab",
      notes: "Domain Study Guides",
      acronyms: "Acronym Flashcards",
      cheatsheet: "Cheat Sheets",
      srs: "Spaced Repetition Tracker",
      missed: "Missed Questions Bank"
    };
    const pageLabel = viewTitles[tabId] || "Exam Simulator";
    document.title = `${pageLabel} | OpenSecPlus SY0-701`;

    // Close mobile sidebar if open
    const sidebar = document.getElementById("app-sidebar");
    if (sidebar) sidebar.classList.remove("mobile-open");

    // Hide Pearson VUE top bar if leaving active exam
    const vueBar = document.getElementById("vue-exam-bar");
    if (vueBar && tabId !== "exam" && tabId !== "review-grid") {
      vueBar.classList.add("hidden");
    }

    if (tabId === "dashboard") {
      this.renderDashboardStats();
    } else if (tabId === "plan") {
      this.renderStudyPlanView();
    } else if (tabId === "pbqs") {
      this.renderPBQLab();
    } else if (tabId === "cheatsheet") {
      this.showCheatTab(this.currentCheatTab || "ports");
    } else if (tabId === "srs") {
      this.renderSRSHub();
    } else if (tabId === "missed") {
      this.renderMissedBank();
    } else if (tabId === "notes") {
      const targetObj = (this.studyBookmark && this.studyBookmark.domain === this.currentDomainNote)
        ? this.studyBookmark.code
        : null;
      this.selectDomainNotes(this.currentDomainNote, targetObj);
    } else if (tabId === "acronyms") {
      this.renderAcronymFlashcard();
    }
    const reducedMotion = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
  }

  // --- GLOBAL SEARCH SYSTEM ---
  normalizeSearchText(str) {
    return String(str || "")
      .toLowerCase()
      .replace(/[\u2010-\u2015\ufffe]/g, "-")
      .replace(/\s+/g, " ")
      .trim();
  }

  tokenizeSearchQuery(str) {
    const norm = this.normalizeSearchText(str);
    if (!norm) return [];
    const tokens = norm.split(/[\s,;()]+/).filter(Boolean);
    return [...new Set(tokens)];
  }

  escapeRegExp(str) {
    return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  highlightSearchHTML(text, tokens = []) {
    const safe = this.escapeHTML(text || "");
    const cleanTokens = (tokens || [])
      .map(t => this.escapeHTML(t))
      .filter(t => t.length >= 2)
      .sort((a, b) => b.length - a.length);
    if (cleanTokens.length === 0) return safe;
    const re = new RegExp(`(${cleanTokens.map(t => this.escapeRegExp(t)).join("|")})`, "gi");
    return safe.replace(re, '<mark class="search-hl">$1</mark>');
  }

  extractContextSnippet(text, tokens = [], maxLen = 115) {
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    if (!clean) return "";
    if (clean.length <= maxLen) return clean;
    const lower = clean.toLowerCase();
    let bestIdx = -1;
    for (const tok of tokens) {
      const idx = lower.indexOf(tok.toLowerCase());
      if (idx !== -1 && (bestIdx === -1 || idx < bestIdx)) bestIdx = idx;
    }
    if (bestIdx === -1) return clean.slice(0, maxLen).trim() + "…";
    const start = Math.max(0, bestIdx - Math.floor(maxLen * 0.35));
    const end = Math.min(clean.length, start + maxLen);
    return (start > 0 ? "…" : "") + clean.slice(start, end).trim() + (end < clean.length ? "…" : "");
  }

  levenshteinDistance(a, b) {
    const m = a.length, n = b.length;
    if (Math.abs(m - n) > 2) return 3;
    const prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      let cur = [i];
      for (let j = 1; j <= n; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        cur[j] = Math.min(cur[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
      }
      for (let j = 0; j <= n; j++) prev[j] = cur[j];
    }
    return prev[n];
  }

  buildSearchIndex() {
    const records = [];
    const norm = (s) => this.normalizeSearchText(s);

    // 1. Acronyms (314)
    (this.acronyms || []).forEach((a, idx) => {
      const term = a.acronym || "";
      const exp = a.expansion || a.definition || "";
      const body = [a.explanation, a.exam_tip, a.category, a.domain ? `domain ${a.domain}` : ""].filter(Boolean).join(" ");
      records.push({
        uid: `acro_${idx}`,
        category: "acronyms",
        title: term,
        subtitle: exp,
        bodyRaw: a.explanation || a.exam_tip || "",
        badge: `D${a.domain || "All"} • Acronym`,
        domain: a.domain || 1,
        exactKeys: [norm(term), norm(exp)].filter(Boolean),
        primaryLower: norm(`${term} ${exp}`),
        secondaryLower: norm(`${a.category || ""} ${a.exam_tip || ""}`),
        bodyLower: norm(body),
        payload: { term }
      });
    });

    // 2. Cheat Sheets (all 11 reference tabs)
    const cs = (this.db && this.db.cheatsheet) || {};
    const addCheatRec = ({ tabKey, tabLabel, keyId, title, subtitle, bodyRaw, extraKeys = [] }) => {
      records.push({
        uid: `cs_${tabKey}_${keyId}`,
        category: "cheatsheets",
        title,
        subtitle,
        bodyRaw,
        badge: `${tabLabel} • Sheet`,
        domain: 0,
        exactKeys: [norm(title), ...extraKeys.map(norm)].filter(Boolean),
        primaryLower: norm(`${title} ${subtitle}`),
        secondaryLower: norm(tabLabel),
        bodyLower: norm(`${title} ${subtitle} ${bodyRaw} ${extraKeys.join(" ")}`),
        payload: { tabKey, matchKey: keyId }
      });
    };

    (cs.ports || []).forEach((p, idx) => {
      const portTokens = String(p.port || "").split(/[\/,\-\s]+/).filter(Boolean);
      const extraKeys = [...portTokens, ...portTokens.map(t => `port ${t}`), p.proto];
      addCheatRec({
        tabKey: "ports",
        tabLabel: "Ports & Protocols",
        keyId: `ports-${idx}`,
        title: `Port ${p.port} — ${p.proto}`,
        subtitle: p.desc,
        bodyRaw: `TCP UDP Port ${p.port} ${p.proto} ${p.desc}`,
        extraKeys
      });
    });

    (cs.crypto || []).forEach((c, idx) => {
      addCheatRec({
        tabKey: "crypto",
        tabLabel: "Cryptography",
        keyId: `crypto-${idx}`,
        title: c.term,
        subtitle: this.extractContextSnippet(c.details, [], 85),
        bodyRaw: c.details,
        extraKeys: [c.term]
      });
    });

    (cs.volatility || []).forEach((v, idx) => {
      addCheatRec({
        tabKey: "volatility",
        tabLabel: "Order of Volatility",
        keyId: `vol-${idx}`,
        title: `${v.target} (Volatility Rank ${v.rank})`,
        subtitle: `Lifespan: ${v.lifespan}`,
        bodyRaw: v.context,
        extraKeys: [v.target, "rfc 3227", "volatility"]
      });
    });

    (cs.forensics_principles || []).forEach((fp, idx) => {
      addCheatRec({
        tabKey: "volatility",
        tabLabel: "Forensics",
        keyId: `fp-${idx}`,
        title: fp.concept,
        subtitle: fp.rule,
        bodyRaw: fp.details,
        extraKeys: [fp.concept, fp.rule]
      });
    });

    (cs.attacks || []).forEach((att, idx) => {
      addCheatRec({
        tabKey: "attacks",
        tabLabel: "Attacks & Mitigations",
        keyId: `att-${idx}`,
        title: att.attack,
        subtitle: `${att.vector} — ${att.mitigation}`,
        bodyRaw: `${att.mechanism} Indicators: ${att.indicators} Mitigation: ${att.mitigation}`,
        extraKeys: [att.attack, att.vector]
      });
    });

    (cs.iam || []).forEach((im, idx) => {
      addCheatRec({
        tabKey: "iam",
        tabLabel: "IAM & Federation",
        keyId: `iam-${idx}`,
        title: im.protocol,
        subtitle: im.category,
        bodyRaw: im.summary,
        extraKeys: [im.protocol, im.category]
      });
    });

    (cs.cloud || []).forEach((cl, idx) => {
      addCheatRec({
        tabKey: "cloud",
        tabLabel: "Cloud & Zero Trust",
        keyId: `cloud-${idx}`,
        title: cl.pillar,
        subtitle: this.extractContextSnippet(cl.details, [], 85),
        bodyRaw: cl.details,
        extraKeys: [cl.pillar]
      });
    });

    (cs.compliance || []).forEach((cmp, idx) => {
      addCheatRec({
        tabKey: "compliance",
        tabLabel: "Compliance",
        keyId: `cmp-${idx}`,
        title: cmp.standard,
        subtitle: cmp.scope,
        bodyRaw: cmp.mandates,
        extraKeys: [cmp.standard.split("(")[0].trim(), cmp.scope]
      });
    });

    (cs.resilience || []).forEach((r, idx) => {
      addCheatRec({
        tabKey: "resilience",
        tabLabel: "RAID & Resilience",
        keyId: `raid-${idx}`,
        title: r.level,
        subtitle: `${r.min_disks} • ${r.fault_tolerance}`,
        bodyRaw: `Usable capacity: ${r.usable_capacity}. ${r.best_use}`,
        extraKeys: [r.level.split("(")[0].trim()]
      });
    });

    (cs.dr_metrics || []).forEach((d, idx) => {
      addCheatRec({
        tabKey: "resilience",
        tabLabel: "DR Metrics",
        keyId: `dr-${idx}`,
        title: d.metric,
        subtitle: this.extractContextSnippet(d.definition, [], 85),
        bodyRaw: d.definition,
        extraKeys: [d.metric.split("(")[0].trim()]
      });
    });

    (cs.incident_response || []).forEach((step, idx) => {
      addCheatRec({
        tabKey: "ir",
        tabLabel: "Incident Response (PICERL)",
        keyId: `ir-${idx}`,
        title: step.phase,
        subtitle: "PICERL Lifecycle Phase",
        bodyRaw: step.focus,
        extraKeys: [step.phase, "picerl"]
      });
    });

    (cs.risk_formulas || []).forEach((rf, idx) => {
      addCheatRec({
        tabKey: "risk",
        tabLabel: "Risk Formulas",
        keyId: `risk-${idx}`,
        title: `${rf.formula} (${rf.name})`,
        subtitle: rf.name,
        bodyRaw: rf.desc,
        extraKeys: [rf.name, rf.formula.split("=")[0].trim()]
      });
    });

    (cs.security_controls || []).forEach((sc, idx) => {
      addCheatRec({
        tabKey: "controls",
        tabLabel: "Security Controls",
        keyId: `ctrl-${idx}`,
        title: `${sc.category} Controls`,
        subtitle: "SY0-701 Control Category",
        bodyRaw: sc.desc,
        extraKeys: [sc.category, `${sc.category} controls`]
      });
    });

    // 3. Domain Study Guides (28 SY0-701 objectives)
    if (this.studyGuides) {
      for (const domKey in this.studyGuides) {
        const dom = this.studyGuides[domKey];
        (dom.objectives || []).forEach(obj => {
          const subText = (obj.subtopics || [])
            .map(s => `${s.title} ${(s.items || []).join(" ")}`)
            .join(" ");
          const mnemText = (obj.mnemonics || [])
            .map(m => `${m.acronym} ${m.stands_for} ${m.memory_hook}`)
            .join(" ");
          const tableText = obj.compare_table
            ? `${obj.compare_table.caption || ""} ${(obj.compare_table.rows || []).map(r => r.join(" ")).join(" ")}`
            : "";
          const scenText = (obj.exam_scenarios || [])
            .map(s => `${s.clue} ${s.answer} ${s.why}`)
            .join(" ");
          const recallText = (obj.quick_recall || [])
            .map(qr => `${qr.q} ${qr.a}`)
            .join(" ");
          const pillarText = (obj.mental_model_pillars || [])
            .map(p => `${p.step} ${p.meaning}`)
            .join(" ");
          const diffText = (obj.key_differences || [])
            .map(d => `${d.left} ${d.left_rule} ${d.right} ${d.right_rule}`)
            .join(" ");
          const memText = (obj.memory_sheet || [])
            .map(m => `${m.keyword} ${m.remember}`)
            .join(" ");
          const expText = (obj.concept_explainers || [])
            .map(ce => `${ce.topic} ${ce.plain_english} ${(ce.steps || []).join(" ")} ${ce.exam_rule}`)
            .join(" ");
          const bodyRaw = [obj.overview, obj.mental_model, pillarText, diffText, expText, subText, mnemText, tableText, scenText, recallText, memText, obj.exam_takeaway, (obj.key_acronyms || []).join(" ")]
            .filter(Boolean)
            .join(" ");
          records.push({
            uid: `note_${obj.code}`,
            category: "notes",
            title: `${obj.code} ${obj.title}`,
            subtitle: dom.title || `Domain ${dom.domain}.0`,
            bodyRaw,
            badge: `Domain ${dom.domain}.0 • Guide`,
            domain: dom.domain,
            exactKeys: [norm(obj.code), norm(`objective ${obj.code}`), ...(obj.key_acronyms || []).map(norm)],
            primaryLower: norm(`${obj.code} ${obj.title}`),
            secondaryLower: norm(`${obj.overview || ""} ${(obj.key_acronyms || []).join(" ")}`),
            bodyLower: norm(bodyRaw),
            payload: { domain: dom.domain, code: obj.code }
          });
        });
      }
    }

    // 4. PBQs (18)
    (this.db && this.db.pbqs || []).forEach(pbq => {
      const itemsText = (pbq.items || [])
        .map(it => `${it.prompt || it.item || ""} ${(it.options || []).join(" ")}`)
        .join(" ");
      const bodyRaw = [pbq.scenario, itemsText, pbq.explanation].filter(Boolean).join(" ");
      records.push({
        uid: `pbq_${pbq.id}`,
        category: "pbqs",
        title: pbq.title,
        subtitle: this.extractContextSnippet(pbq.scenario, [], 85),
        bodyRaw,
        badge: `D${pbq.domain || 1}.0 • PBQ`,
        domain: pbq.domain || 1,
        exactKeys: [norm(pbq.id), norm(pbq.title)],
        primaryLower: norm(pbq.title),
        secondaryLower: norm(pbq.scenario || ""),
        bodyLower: norm(bodyRaw),
        payload: { pbqId: pbq.id }
      });
    });

    // 5. Practice MCQs (529)
    (this.db && this.db.all_mcqs || []).forEach(q => {
      const firstLine = (q.stem || "").split("\n")[0];
      const optText = (q.options || []).map(o => o.text).join(" ");
      const bodyRaw = `${q.stem || ""} ${optText} ${q.explanation || ""}`;
      records.push({
        uid: `mcq_${q.id}`,
        category: "mcqs",
        title: firstLine.length > 90 ? firstLine.slice(0, 90) + "…" : firstLine,
        subtitle: q.objective || `Domain ${q.domain || 1}.0 Question`,
        bodyRaw,
        badge: `D${q.domain || 1}.0 • ${q.id}`,
        domain: q.domain || 1,
        exactKeys: [norm(q.id), norm(q.objective || "")].filter(Boolean),
        primaryLower: norm(`${q.id} ${firstLine} ${q.objective || ""}`),
        secondaryLower: norm(optText),
        bodyLower: norm(bodyRaw),
        payload: { qId: q.id }
      });
    });

    this.searchIndex = records;
  }

  scoreSearchRecord(rec, fullQuery, tokens) {
    // Every token must match at least one field (AND semantics)
    for (const tok of tokens) {
      if (
        !rec.primaryLower.includes(tok) &&
        !rec.secondaryLower.includes(tok) &&
        !rec.bodyLower.includes(tok) &&
        !rec.exactKeys.some(k => k.includes(tok))
      ) {
        return 0;
      }
    }

    let score = 0;
    if (rec.exactKeys.includes(fullQuery)) score += 140;
    if (rec.exactKeys.some(k => k.startsWith(fullQuery))) score += 90;
    if (rec.primaryLower.startsWith(fullQuery)) score += 75;

    const boundaryRe = new RegExp(`(^|[^a-z0-9])${this.escapeRegExp(fullQuery)}([^a-z0-9]|$)`);
    if (boundaryRe.test(rec.primaryLower)) score += 65;
    else if (rec.primaryLower.includes(fullQuery)) score += 45;

    if (rec.secondaryLower.includes(fullQuery)) score += 28;
    else if (rec.bodyLower.includes(fullQuery)) score += 16;

    for (const tok of tokens) {
      if (rec.exactKeys.includes(tok)) score += 40;
      else if (rec.primaryLower.includes(tok)) score += 20;
      else if (rec.secondaryLower.includes(tok)) score += 12;
      else score += 5;
    }

    const catBoost = { acronyms: 6, cheatsheets: 5, notes: 4, pbqs: 2, mcqs: 0 };
    return score + (catBoost[rec.category] || 0);
  }

  fuzzyScoreRecord(rec, token) {
    if (!token || token.length < 4 || token.length > 24) return 0;
    const words = new Set([
      ...rec.exactKeys,
      ...rec.primaryLower.split(/[^a-z0-9.+/]+/).filter(w => w.length >= 4 && w.length <= 24)
    ]);
    for (const w of words) {
      const d = this.levenshteinDistance(token, w);
      if (d === 1) return 30;
    }
    return 0;
  }

  setupGlobalSearch() {
    const input = document.getElementById("global-search-input");
    const dropdown = document.getElementById("global-search-results");
    const clearBtn = document.getElementById("global-search-clear");
    const kbdHint = document.getElementById("global-search-kbd");
    const box = document.querySelector(".topbar-search-box");
    if (!input || !dropdown) return;

    const syncButtons = () => {
      const hasVal = (input.value || "").trim().length > 0;
      if (clearBtn) clearBtn.classList.toggle("hidden", !hasVal);
      if (kbdHint) kbdHint.classList.toggle("hidden", hasVal);
    };

    input.addEventListener("input", () => {
      syncButtons();
      clearTimeout(this.searchDebounceTimer);
      this.searchDebounceTimer = setTimeout(() => {
        const val = input.value.trim();
        if (val.length === 0) {
          this.renderSearchQuickAccess();
        } else {
          this.handleGlobalSearch(val);
        }
      }, 90);
    });

    input.addEventListener("focus", () => {
      syncButtons();
      if (input.value.trim().length >= 2) {
        this.handleGlobalSearch(input.value);
      } else {
        this.renderSearchQuickAccess();
      }
    });

    // IME-safe Enter handling & Arrow navigation per web accessibility guidelines
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") {
        if (this.searchRenderedItems.length > 0) {
          e.preventDefault();
          const nextIdx = (this.activeSearchIndex + 1) % this.searchRenderedItems.length;
          this.setActiveSearchOption(nextIdx);
        }
      } else if (e.key === "ArrowUp") {
        if (this.searchRenderedItems.length > 0) {
          e.preventDefault();
          const prevIdx = this.activeSearchIndex <= 0
            ? this.searchRenderedItems.length - 1
            : this.activeSearchIndex - 1;
          this.setActiveSearchOption(prevIdx);
        }
      } else if (e.key === "Enter") {
        if (e.isComposing || e.keyCode === 229) return;
        const isOpen = !dropdown.classList.contains("hidden");
        if (isOpen && this.searchRenderedItems.length > 0) {
          e.preventDefault();
          const targetIdx = this.activeSearchIndex >= 0 ? this.activeSearchIndex : 0;
          const item = this.searchRenderedItems[targetIdx];
          if (item) this.activateSearchResult(item);
        }
      } else if (e.key === "Escape") {
        if (!dropdown.classList.contains("hidden")) {
          e.preventDefault();
          this.closeGlobalSearchDropdown();
        } else if (input.value) {
          e.preventDefault();
          input.value = "";
          syncButtons();
          this.closeGlobalSearchDropdown();
        }
      }
    });

    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        input.value = "";
        syncButtons();
        input.focus();
        this.renderSearchQuickAccess();
      });
    }

    dropdown.addEventListener("click", (e) => {
      const chip = e.target.closest("[data-search-cat]");
      if (chip) {
        e.stopPropagation();
        this.setGlobalSearchFilter(chip.dataset.searchCat);
        return;
      }

      const quickBtn = e.target.closest("[data-quick-query]");
      if (quickBtn) {
        e.stopPropagation();
        const qText = quickBtn.dataset.quickQuery || "";
        input.value = qText;
        syncButtons();
        this.handleGlobalSearch(qText);
        input.focus();
        return;
      }

      const clearRecentBtn = e.target.closest("#clear-recent-searches-btn");
      if (clearRecentBtn) {
        e.stopPropagation();
        this.clearRecentSearches();
        return;
      }

      const drillBtn = e.target.closest("#search-drill-all-mcqs-btn");
      if (drillBtn) {
        e.stopPropagation();
        this.startSearchTopicDrill(input.value.trim(), this.searchCurrentMatchedMcqIds);
        return;
      }

      const opt = e.target.closest(".search-result-item[data-search-idx]");
      if (opt) {
        const idx = parseInt(opt.dataset.searchIdx, 10);
        const rec = this.searchRenderedItems[idx];
        if (rec) this.activateSearchResult(rec);
      }
    });

    document.addEventListener("click", (e) => {
      if (box && !box.contains(e.target)) {
        this.closeGlobalSearchDropdown();
      }
    });

    syncButtons();
  }

  openGlobalSearchDropdown() {
    const dropdown = document.getElementById("global-search-results");
    const input = document.getElementById("global-search-input");
    if (dropdown) dropdown.classList.remove("hidden");
    if (input) input.setAttribute("aria-expanded", "true");
  }

  closeGlobalSearchDropdown() {
    const dropdown = document.getElementById("global-search-results");
    const input = document.getElementById("global-search-input");
    if (dropdown) dropdown.classList.add("hidden");
    if (input) {
      input.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
    }
    this.activeSearchIndex = -1;
  }

  announceSearchStatus(message) {
    clearTimeout(this.searchAnnounceTimer);
    this.searchAnnounceTimer = setTimeout(() => {
      const live = document.getElementById("search-live-status");
      if (live) live.textContent = message;
    }, 250);
  }

  saveRecentSearch(term) {
    const clean = String(term || "").trim();
    if (clean.length < 2) return;
    this.recentSearches = [clean, ...this.recentSearches.filter(r => r.toLowerCase() !== clean.toLowerCase())].slice(0, 5);
    try {
      localStorage.setItem("secplus_recent_searches", JSON.stringify(this.recentSearches));
    } catch (e) {
      // ignore storage errors
    }
  }

  clearRecentSearches() {
    this.recentSearches = [];
    try {
      localStorage.removeItem("secplus_recent_searches");
    } catch (e) {
      // ignore
    }
    this.renderSearchQuickAccess();
  }

  renderSearchQuickAccess() {
    const dropdown = document.getElementById("global-search-results");
    if (!dropdown) return;
    this.searchRenderedItems = [];
    this.activeSearchIndex = -1;

    const suggested = ["Port 443", "AES", "Zero Trust", "Kerberos", "PICERL", "1.1", "SQLi", "SAML"];
    const recents = this.recentSearches || [];

    let html = `<div class="search-quick-panel">`;
    if (recents.length > 0) {
      html += `
        <div class="search-quick-section">
          <div class="search-quick-header">
            <span>Recent Searches</span>
            <button type="button" id="clear-recent-searches-btn" class="search-link-btn">Clear</button>
          </div>
          <div class="search-quick-chips">
            ${recents.map(r => `<button type="button" class="search-quick-chip" data-quick-query="${this.escapeHTML(r)}">${this.escapeHTML(r)}</button>`).join("")}
          </div>
        </div>
      `;
    }
    html += `
      <div class="search-quick-section">
        <div class="search-quick-header"><span>High-Yield Exam Lookups</span></div>
        <div class="search-quick-chips">
          ${suggested.map(s => `<button type="button" class="search-quick-chip suggested" data-quick-query="${this.escapeHTML(s)}">${this.escapeHTML(s)}</button>`).join("")}
        </div>
      </div>
      <div class="search-footer-hints" aria-hidden="true">
        <span><kbd>↑↓</kbd> Navigate</span>
        <span><kbd>Enter</kbd> Jump to match</span>
        <span><kbd>Esc</kbd> Close</span>
        <span><kbd>Ctrl K</kbd> or <kbd>/</kbd> Focus</span>
      </div>
    </div>`;

    dropdown.innerHTML = html;
    this.openGlobalSearchDropdown();
  }

  setGlobalSearchFilter(cat) {
    this.searchCategoryFilter = cat || "all";
    const input = document.getElementById("global-search-input");
    if (input && input.value.trim().length >= 2) {
      this.handleGlobalSearch(input.value);
    }
  }

  setActiveSearchOption(newIdx) {
    const dropdown = document.getElementById("global-search-results");
    const input = document.getElementById("global-search-input");
    if (!dropdown) return;
    const opts = dropdown.querySelectorAll(".search-result-item[role='option']");
    opts.forEach((el, idx) => {
      const isAct = idx === newIdx;
      el.classList.toggle("active-option", isAct);
      el.setAttribute("aria-selected", isAct ? "true" : "false");
      if (isAct) {
        if (input) input.setAttribute("aria-activedescendant", el.id);
        el.scrollIntoView({ block: "nearest" });
      }
    });
    this.activeSearchIndex = newIdx;
  }

  handleGlobalSearch(rawQuery) {
    const resultsContainer = document.getElementById("global-search-results");
    if (!resultsContainer) return;

    if (!this.searchIndex || this.searchIndex.length === 0) {
      this.buildSearchIndex();
    }

    const fullQuery = this.normalizeSearchText(rawQuery);
    const tokens = this.tokenizeSearchQuery(rawQuery);
    if (fullQuery.length < 2 || tokens.length === 0) {
      this.searchRenderedItems = [];
      this.activeSearchIndex = -1;
      this.renderSearchQuickAccess();
      return;
    }

    let isFuzzyFallback = false;
    let scored = [];
    for (const rec of this.searchIndex) {
      const s = this.scoreSearchRecord(rec, fullQuery, tokens);
      if (s > 0) scored.push({ rec, score: s });
    }

    if (scored.length === 0 && tokens.length === 1) {
      for (const rec of this.searchIndex) {
        const fs = this.fuzzyScoreRecord(rec, tokens[0]);
        if (fs > 0) scored.push({ rec, score: fs });
      }
      if (scored.length > 0) isFuzzyFallback = true;
    }

    scored.sort((a, b) => b.score - a.score);

    const groups = {
      acronyms: [],
      cheatsheets: [],
      notes: [],
      pbqs: [],
      mcqs: []
    };
    scored.forEach(item => {
      if (groups[item.rec.category]) groups[item.rec.category].push(item.rec);
    });

    const totalAll = scored.length;
    this.searchCurrentMatchedMcqIds = groups.mcqs.map(m => m.payload.qId);

    if (totalAll === 0) {
      this.searchRenderedItems = [];
      this.activeSearchIndex = -1;
      resultsContainer.innerHTML = `
        <div class="search-empty-state">
          <div class="search-empty-title">No matches found for "${this.escapeHTML(rawQuery.trim())}"</div>
          <div class="search-empty-sub">Try a port number (443), cipher (AES), objective code (1.1), or fewer keywords.</div>
        </div>
      `;
      this.openGlobalSearchDropdown();
      this.announceSearchStatus(`No matches found for ${rawQuery.trim()}`);
      return;
    }

    // Ensure selected filter still exists; fallback to all if 0 in selected bucket
    if (this.searchCategoryFilter !== "all" && (groups[this.searchCategoryFilter] || []).length === 0) {
      this.searchCategoryFilter = "all";
    }

    const catMeta = [
      { key: "all", label: "All", count: totalAll },
      { key: "acronyms", label: "Acronyms", count: groups.acronyms.length },
      { key: "cheatsheets", label: "Cheat Sheets", count: groups.cheatsheets.length },
      { key: "notes", label: "Study Guides", count: groups.notes.length },
      { key: "pbqs", label: "PBQs", count: groups.pbqs.length },
      { key: "mcqs", label: "Questions", count: groups.mcqs.length }
    ].filter(c => c.key === "all" || c.count > 0);

    const limits = this.searchCategoryFilter === "all"
      ? { acronyms: 4, cheatsheets: 4, notes: 4, pbqs: 3, mcqs: 4 }
      : { acronyms: 12, cheatsheets: 12, notes: 12, pbqs: 12, mcqs: 12 };

    let html = `
      <div class="search-filter-bar" role="toolbar" aria-label="Filter results by category">
        ${catMeta.map(c => `
          <button type="button" class="search-filter-chip ${this.searchCategoryFilter === c.key ? 'active' : ''}" data-search-cat="${c.key}">
            ${c.label} <span class="sfc-count">${c.count}</span>
          </button>
        `).join("")}
      </div>
    `;

    if (isFuzzyFallback) {
      html += `<div class="search-fuzzy-banner">Showing closest matches for "<strong>${this.escapeHTML(rawQuery.trim())}</strong>"</div>`;
    }

    this.searchRenderedItems = [];
    this.activeSearchIndex = -1;

    const sectionOrder = [
      { key: "acronyms", title: "Acronyms" },
      { key: "cheatsheets", title: "Reference Cheat Sheets" },
      { key: "notes", title: "Domain Study Guides" },
      { key: "pbqs", title: "PBQ Lab" },
      { key: "mcqs", title: "Practice Questions" }
    ];

    sectionOrder.forEach(sec => {
      if (this.searchCategoryFilter !== "all" && this.searchCategoryFilter !== sec.key) return;
      const bucket = groups[sec.key] || [];
      if (bucket.length === 0) return;
      const shown = bucket.slice(0, limits[sec.key]);

      html += `<div class="search-result-group">`;
      html += `<div class="search-result-group-title">
        <span>${sec.title} (${bucket.length})</span>
        ${sec.key === "mcqs" && bucket.length >= 2 ? `<button type="button" id="search-drill-all-mcqs-btn" class="search-group-action-btn">Practice ${Math.min(20, bucket.length)} matching Qs ▶</button>` : ""}
      </div>`;

      shown.forEach(rec => {
        const flatIdx = this.searchRenderedItems.length;
        this.searchRenderedItems.push(rec);

        const titleHtml = this.highlightSearchHTML(rec.title, tokens);
        const subHtml = rec.subtitle ? this.highlightSearchHTML(rec.subtitle, tokens) : "";

        // Show matched context snippet when body matched rather than title
        let snippetHtml = "";
        const titleNorm = this.normalizeSearchText(`${rec.title} ${rec.subtitle}`);
        const bodyOnlyTokens = tokens.filter(t => !titleNorm.includes(t));
        if (bodyOnlyTokens.length > 0 && rec.bodyRaw) {
          const excerpt = this.extractContextSnippet(rec.bodyRaw, bodyOnlyTokens, 105);
          snippetHtml = `<div class="search-result-snippet">${this.highlightSearchHTML(excerpt, tokens)}</div>`;
        }

        html += `
          <div
            class="search-result-item"
            id="gs-opt-${flatIdx}"
            role="option"
            aria-selected="false"
            data-search-idx="${flatIdx}"
            tabindex="-1"
          >
            <div class="search-result-main">
              <div class="search-result-text"><strong>${titleHtml}</strong>${subHtml ? ` — <span class="search-result-sub">${subHtml}</span>` : ""}</div>
              ${snippetHtml}
            </div>
            <span class="search-result-badge">${this.escapeHTML(rec.badge)}</span>
          </div>
        `;
      });

      html += `</div>`;
    });

    html += `
      <div class="search-footer-hints" aria-hidden="true">
        <span><kbd>↑↓</kbd> Move</span>
        <span><kbd>Enter</kbd> Open</span>
        <span><kbd>Esc</kbd> Dismiss</span>
      </div>
    `;

    resultsContainer.innerHTML = html;
    this.openGlobalSearchDropdown();
    this.announceSearchStatus(`${totalAll} result${totalAll === 1 ? "" : "s"} found for ${rawQuery.trim()}`);
  }

  activateSearchResult(rec) {
    const input = document.getElementById("global-search-input");
    if (input && input.value.trim().length >= 2) {
      this.saveRecentSearch(input.value.trim());
    }
    this.closeGlobalSearchDropdown();

    if (rec.category === "acronyms") {
      this.jumpToAcronym(rec.payload.term);
    } else if (rec.category === "cheatsheets") {
      this.jumpToCheatSheet(rec.payload.tabKey, rec.payload.matchKey);
    } else if (rec.category === "notes") {
      this.jumpToNote(rec.payload.domain, rec.payload.code);
    } else if (rec.category === "pbqs") {
      this.jumpToPBQ(rec.payload.pbqId);
    } else if (rec.category === "mcqs") {
      this.startTargetedQuestionDrill(rec.payload.qId);
    }
  }

  applyJumpHighlight(el) {
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.remove("search-jump-highlight");
    void el.offsetWidth;
    el.classList.add("search-jump-highlight");
    setTimeout(() => el.classList.remove("search-jump-highlight"), 2200);
  }

  jumpToCheatSheet(tabKey, matchKey) {
    this.closeGlobalSearchDropdown();
    this.switchTab("cheatsheet");
    this.clearCheatSearch(false);
    this.showCheatTab(tabKey);
    requestAnimationFrame(() => {
      const target = document.querySelector(`#cheat-content-area [data-cs-key="${matchKey}"]`);
      if (target) this.applyJumpHighlight(target);
    });
  }

  jumpToAcronym(term) {
    this.closeGlobalSearchDropdown();
    this.switchTab("acronyms");
    const searchInp = document.getElementById("acronym-search-input");
    if (searchInp) searchInp.value = term;
    const clearBtn = document.getElementById("acronym-search-clear");
    if (clearBtn) clearBtn.classList.toggle("hidden", !term);
    this.setAcronymDeck("all");
    this.filterAcronymsByDomain("all");
    this.setAcronymMode("table");
  }

  jumpToNote(domainNum, objCode) {
    this.closeGlobalSearchDropdown();
    this.switchTab("notes");
    const notesInp = document.getElementById("notes-search-input");
    if (notesInp) notesInp.value = "";
    const clearBtn = document.getElementById("notes-search-clear");
    if (clearBtn) clearBtn.classList.add("hidden");
    this.selectDomainNotes(domainNum, objCode);
    this.refreshProgressDisplays();
    requestAnimationFrame(() => {
      const card = document.getElementById(`note-card-${objCode.replace(".", "-")}`);
      if (card) {
        card.classList.add("open");
        this.applyJumpHighlight(card);
      }
    });
  }

  jumpToPBQ(pbqId) {
    this.closeGlobalSearchDropdown();
    this.switchTab("pbqs");
    requestAnimationFrame(() => {
      const el = document.getElementById(`pbq-card-${pbqId}`);
      if (el) this.applyJumpHighlight(el);
    });
  }

  startTargetedQuestionDrill(qId) {
    this.closeGlobalSearchDropdown();
    const q = (this.db && this.db.all_mcqs || []).find(m => m.id === qId);
    if (!q) return;

    this.questions = [q];
    this.currentExamId = `targeted_${qId}`;
    this.currentObjectiveQuizCode = null;
    this.currentExamTitle = `Targeted Question Review (${q.id})`;
    this.currentIndex = 0;
    this.userAnswers = {};
    this.flagged.clear();
    this.timerSeconds = 120;
    this.isPaused = false;
    this.examMode = "study_drill";
    this.launchExamSession();
  }

  startSearchTopicDrill(query, mcqIds = []) {
    this.closeGlobalSearchDropdown();
    if (!this.db || !this.db.all_mcqs || !mcqIds || mcqIds.length === 0) return;
    const idSet = new Set(mcqIds);
    const pool = this.db.all_mcqs.filter(q => idSet.has(q.id));
    if (pool.length === 0) return;

    const selected = this.prioritizeUnseen(pool, true).slice(0, 20);
    this.questions = selected;
    this.currentExamId = "search_topic_drill";
    this.currentObjectiveQuizCode = null;
    this.currentExamTitle = `Search Drill: "${query}" (${selected.length} Qs)`;
    this.currentIndex = 0;
    this.userAnswers = {};
    this.flagged.clear();
    this.timerSeconds = selected.length * 90;
    this.isPaused = false;
    this.examMode = "study_drill";
    this.launchExamSession();
  }
  // --- STATS & LOCALSTORAGE ---
  loadStats() {
    const s = localStorage.getItem("secplus_stats");
    return s ? JSON.parse(s) : { attempts: [], domainPerformance: { 1: { c: 0, t: 0 }, 2: { c: 0, t: 0 }, 3: { c: 0, t: 0 }, 4: { c: 0, t: 0 }, 5: { c: 0, t: 0 } }, totalAnswered: 0 };
  }

  saveStats() {
    localStorage.setItem("secplus_stats", JSON.stringify(this.stats));
  }

  loadMissedQuestions() {
    const m = localStorage.getItem("secplus_missed");
    return m ? JSON.parse(m) : {};
  }

  saveMissedQuestions() {
    localStorage.setItem("secplus_missed", JSON.stringify(this.missedQuestions));
    const cnt = Object.keys(this.missedQuestions).length;
    const badge = document.getElementById("missed-count-badge");
    if (badge) badge.innerText = cnt;
    const totalStat = document.getElementById("total-missed-stat");
    if (totalStat) totalStat.innerText = cnt;
  }

  renderDashboardStats() {
    const totalAttempted = this.stats.totalAnswered || 0;
    document.getElementById("total-attempted-stat").innerText = totalAttempted;
    const missedCnt = Object.keys(this.missedQuestions).length;
    document.getElementById("total-missed-stat").innerText = missedCnt;
    document.getElementById("missed-count-badge").innerText = missedCnt;

    const totalPoolCount = this.db && this.db.all_mcqs ? this.db.all_mcqs.length : 535;
    const seenEl = document.getElementById("total-seen-stat");
    if (seenEl) {
      seenEl.innerText = `${this.seenMcqs.size} / ${totalPoolCount} Qs`;
    }

    let weightedSum = 0;
    let attemptedWeightSum = 0;
    let attemptedDomainsCount = 0;
    const weights = { 1: 0.12, 2: 0.22, 3: 0.18, 4: 0.28, 5: 0.20 };
    let hasData = false;

    for (let d = 1; d <= 5; d++) {
      const data = this.stats.domainPerformance[d] || { c: 0, t: 0 };
      const pct = data.t > 0 ? Math.round((data.c / data.t) * 100) : 0;
      if (data.t > 0) {
        hasData = true;
        attemptedDomainsCount++;
        weightedSum += (data.c / data.t) * weights[d];
        attemptedWeightSum += weights[d];
      }

      const pEl = document.getElementById(`d${d}-progress`);
      const txtEl = document.getElementById(`d${d}-pct`);
      if (pEl) pEl.style.width = `${pct}%`;
      if (txtEl) txtEl.innerText = `${pct}% (${data.c}/${data.t})`;
    }

    const normalizedAccuracy = attemptedWeightSum > 0 ? (weightedSum / attemptedWeightSum) : 0;
    const readinessPct = hasData ? Math.round(normalizedAccuracy * 100) : 0;
    const readinessEl = document.getElementById("readiness-pct");
    if (readinessEl) readinessEl.textContent = `${readinessPct}%`;
    const circle = document.getElementById("readiness-circle");
    if (circle) {
      circle.setAttribute("stroke-dasharray", `${readinessPct}, 100`);
    }

    const predicted = hasData ? Math.round(100 + (normalizedAccuracy * 800)) : "--";
    document.getElementById("predicted-score").innerText = `${predicted} / 900`;

    const sidebarLabel = document.getElementById("sidebar-readiness-label");
    if (sidebarLabel) {
      sidebarLabel.innerText = hasData
        ? `Readiness: ${readinessPct}% (${attemptedDomainsCount}/5 domains)`
        : `Readiness: 0%`;
    }

    const exams = ["exam_a", "exam_b", "exam_c", "exam_gibson_pre", "exam_gibson_post", "exam_polynko"];
    exams.forEach(eid => {
      const attempts = this.stats.attempts.filter(a => a.examId === eid);
      const el = document.getElementById(`${eid.replace(/_/g, '-')}-best`);
      if (el && attempts.length > 0) {
        const best = Math.max(...attempts.map(a => a.scaledScore));
        el.innerText = `Best: ${best}/900 (${best >= 750 ? 'PASS' : 'FAIL'})`;
        el.style.color = best >= 750 ? 'var(--accent-green)' : 'var(--accent-red)';
      }
    });

    this.renderTodaysMissionCard();
    this.renderDashboardResumeStrip();
    this.renderLearningSciencePanel();
    this.renderExamReadyGate();
  }

  // --- 14-DAY EXAM-READY MASTER PATH ENGINE ---
  getLocalDateISO(dateObj = new Date()) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const d = String(dateObj.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  addDaysISO(isoStr, daysOffset) {
    const parts = String(isoStr || this.getLocalDateISO()).split("-").map(Number);
    const dt = new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
    dt.setDate(dt.getDate() + daysOffset);
    return this.getLocalDateISO(dt);
  }

  formatShortDate(isoStr) {
    const parts = String(isoStr || "").split("-").map(Number);
    if (parts.length !== 3) return isoStr;
    const dt = new Date(parts[0], parts[1] - 1, parts[2]);
    return dt.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }

  loadStudyPlanState() {
    const today = this.getLocalDateISO();
    const defaultState = {
      startDate: today,
      examDate: this.addDaysISO(today, 14),
      selectedDay: 1,
      manualChecks: {},
      autoEvents: {}
    };
    try {
      const raw = localStorage.getItem("secplus_study_plan");
      if (!raw) return defaultState;
      const parsed = JSON.parse(raw);
      return {
        startDate: parsed.startDate || today,
        examDate: parsed.examDate || this.addDaysISO(parsed.startDate || today, 14),
        selectedDay: Math.min(14, Math.max(1, parseInt(parsed.selectedDay, 10) || 1)),
        manualChecks: parsed.manualChecks || {},
        autoEvents: parsed.autoEvents || {}
      };
    } catch (e) {
      return defaultState;
    }
  }

  saveStudyPlanState() {
    try {
      localStorage.setItem("secplus_study_plan", JSON.stringify(this.studyPlanState));
    } catch (e) { /* ignore quota errors */ }
  }

  loadDailyStudyLog() {
    try {
      return JSON.parse(localStorage.getItem("secplus_daily_study_log") || "{}") || {};
    } catch (e) {
      return {};
    }
  }

  saveDailyStudyLog() {
    try {
      localStorage.setItem("secplus_daily_study_log", JSON.stringify(this.dailyStudyLog));
    } catch (e) { /* ignore quota errors */ }
  }

  logStudySeconds(seconds) {
    const sec = Math.max(0, Math.round(seconds || 0));
    if (sec === 0) return;
    const today = this.getLocalDateISO();
    this.dailyStudyLog[today] = (this.dailyStudyLog[today] || 0) + sec;
    this.saveDailyStudyLog();
  }

  quickLogStudyMinutes(mins = 15) {
    this.logStudySeconds(mins * 60);
    this.renderStudyPlanView();
    this.renderTodaysMissionCard();
  }

  toggleStudyFocusTimer() {
    if (this.studyFocusRunning) {
      this.studyFocusRunning = false;
      clearInterval(this.studyFocusInterval);
      this.studyFocusInterval = null;
    } else {
      this.studyFocusRunning = true;
      clearInterval(this.studyFocusInterval);
      this.studyFocusInterval = setInterval(() => {
        if (!this.studyFocusRunning) return;
        this.logStudySeconds(1);
        this.updateFocusTimerDOM();
      }, 1000);
    }
    this.updateFocusTimerDOM();
  }

  updateFocusTimerDOM() {
    const todaySec = this.dailyStudyLog[this.getLocalDateISO()] || 0;
    const mins = Math.floor(todaySec / 60);
    const secs = todaySec % 60;
    const timeStr = `${mins}m ${String(secs).padStart(2, "0")}s`;

    const readout = document.getElementById("plan-focus-readout");
    if (readout) readout.textContent = timeStr;
    const btn = document.getElementById("plan-focus-toggle-btn");
    if (btn) {
      btn.textContent = this.studyFocusRunning ? "⏸ Pause Timer" : "▶ Start Focus Timer";
      btn.classList.toggle("running", this.studyFocusRunning);
    }

    const curDayObj = this.getPlanDayData(this.getCurrentPlanDayNumber());
    const targetMins = curDayObj ? curDayObj.targetMinutes : 165;
    const prog = document.getElementById("plan-today-time-progress");
    if (prog) {
      prog.max = targetMins;
      prog.value = Math.min(targetMins, Math.round(todaySec / 60));
    }
    const label = document.getElementById("plan-today-time-label");
    if (label) {
      label.textContent = `${mins} / ${targetMins} min logged today`;
    }
  }

  getCurrentPlanDayNumber() {
    const startParts = String(this.studyPlanState.startDate || this.getLocalDateISO()).split("-").map(Number);
    const now = new Date();
    const startDt = new Date(startParts[0], (startParts[1] || 1) - 1, startParts[2] || 1);
    const todayDt = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diffDays = Math.floor((todayDt - startDt) / 86400000);
    return Math.min(14, Math.max(1, diffDays + 1));
  }

  getDaysUntilExam() {
    const parts = String(this.studyPlanState.examDate || "").split("-").map(Number);
    if (parts.length !== 3) return 14;
    const now = new Date();
    const examDt = new Date(parts[0], parts[1] - 1, parts[2]);
    const todayDt = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.max(0, Math.ceil((examDt - todayDt) / 86400000));
  }

  getPlanDayData(dayNum) {
    if (!this.studyPlanData || !this.studyPlanData.days) return null;
    return this.studyPlanData.days.find(d => d.day === dayNum) || null;
  }

  setPlanExamDate(isoDate) {
    if (!isoDate) return;
    this.studyPlanState.examDate = isoDate;
    this.studyPlanState.startDate = this.addDaysISO(isoDate, -14);
    this.studyPlanState.selectedDay = this.getCurrentPlanDayNumber();
    this.saveStudyPlanState();
    this.renderStudyPlanView();
    this.renderTodaysMissionCard();
  }

  resetPlanToToday() {
    if (!confirm("Reset the 14-day calendar start date to today? (Your read objectives, quizzes, PBQs, acronyms, and mock scores will NOT be erased.)")) return;
    const today = this.getLocalDateISO();
    this.studyPlanState.startDate = today;
    this.studyPlanState.examDate = this.addDaysISO(today, 14);
    this.studyPlanState.selectedDay = 1;
    this.saveStudyPlanState();
    this.renderStudyPlanView();
    this.renderTodaysMissionCard();
  }

  selectPlanDay(dayNum) {
    this.studyPlanState.selectedDay = Math.min(14, Math.max(1, parseInt(dayNum, 10) || 1));
    this.saveStudyPlanState();
    this.renderStudyPlanView();
  }

  getCheatSheetLabel(tabKey) {
    const labels = {
      ports: "Core Ports",
      crypto: "Cryptography",
      volatility: "Order of Volatility",
      attacks: "Network Attacks",
      iam: "IAM & Federation",
      cloud: "Cloud & Zero Trust",
      compliance: "Compliance",
      resilience: "RAID & Resilience",
      ir: "IR Steps (PICERL)",
      risk: "Risk Formulas",
      controls: "Security Controls"
    };
    return labels[tabKey] || tabKey;
  }

  refreshProgressDisplays() {
    this.renderTodaysMissionCard();
    this.updateCheatTabBadges();
    this.updateSRSSidebarBadge();
    const planView = document.getElementById("view-plan");
    if (planView && planView.classList.contains("active")) {
      this.renderStudyPlanView();
    }
    const dashView = document.getElementById("view-dashboard");
    if (dashView && dashView.classList.contains("active")) {
      this.renderExamReadyGate();
      this.renderLearningSciencePanel();
    }
    const pbqView = document.getElementById("view-pbqs");
    if (pbqView && pbqView.classList.contains("active")) {
      this.renderPBQLab();
    }
    const srsView = document.getElementById("view-srs");
    if (srsView && srsView.classList.contains("active")) {
      this.renderSRSHub();
    }
  }

  togglePlanTask(taskId, dayNum) {
    const dayObj = this.getPlanDayData(dayNum);
    const task = dayObj ? (dayObj.tasks || []).find(t => t.id === taskId) : null;
    if (!task) return;
    if (!this.studyPlanState.manualChecks) this.studyPlanState.manualChecks = {};
    const status = this.isPlanTaskCompleted(task, dayNum);
    if (!status.done) {
      if (status.autoDone) {
        delete this.studyPlanState.manualChecks[taskId];
      } else {
        this.studyPlanState.manualChecks[taskId] = true;
      }
    } else {
      if (status.autoDone) {
        this.studyPlanState.manualChecks[taskId] = false;
      } else {
        delete this.studyPlanState.manualChecks[taskId];
      }
    }
    this.saveStudyPlanState();
    this.renderStudyPlanView();
    this.renderTodaysMissionCard();
  }

  isPlanTaskCompleted(task, dayNum) {
    const ac = task.autoCheck || {};
    let autoDone = false;
    let progressText = "";
    let subItems = [];

    if (ac.kind === "guide" && ac.objectives) {
      subItems = ac.objectives.map(c => ({
        id: c,
        label: `Obj ${c}`,
        done: this.studiedObjectives.has(c) || this.getObjectiveStatus(c) === "mastered",
        kind: "note",
        domain: parseInt(String(c).split(".")[0], 10) || 1
      }));
      const done = subItems.filter(s => s.done).length;
      autoDone = done >= subItems.length;
      progressText = `${done}/${subItems.length} read`;
    } else if (ac.kind === "quiz" && ac.objectives) {
      subItems = ac.objectives.map(c => ({
        id: c,
        label: `Quiz ${c}`,
        done: !!(this.objectiveQuizzes[c] && this.objectiveQuizzes[c].bestPct >= 80),
        kind: "obj_quiz"
      }));
      const done = subItems.filter(s => s.done).length;
      autoDone = done >= subItems.length;
      progressText = `${done}/${subItems.length} passed ≥80%`;
    } else if (ac.kind === "cheatsheet" && ac.tabs) {
      subItems = ac.tabs.map(t => ({
        id: t,
        label: this.getCheatSheetLabel(t),
        done: this.reviewedCheatsheets.has(t),
        kind: "cheatsheet"
      }));
      const done = subItems.filter(s => s.done).length;
      autoDone = done >= subItems.length;
      progressText = `${done}/${subItems.length} reviewed`;
    } else if (ac.kind === "pbq" && ac.pbqIds) {
      subItems = ac.pbqIds.map(id => ({
        id,
        label: `PBQ ${id}`,
        done: this.completedPbqs.has(id),
        kind: "pbq"
      }));
      const done = subItems.filter(s => s.done).length;
      autoDone = done >= subItems.length;
      progressText = `${done}/${subItems.length} solved`;
    } else if (ac.kind === "acronym") {
      const cnt = this.acronymsMastered ? this.acronymsMastered.size : 0;
      const goal = ac.minMastered || 30;
      autoDone = cnt >= goal;
      progressText = `${cnt}/${goal} mastered`;
    } else if (ac.kind === "exam") {
      const tries = (this.stats.attempts || []).filter(a => a.examId === ac.examId);
      autoDone = tries.length > 0;
      if (autoDone) {
        const best = Math.max(...tries.map(a => a.scaledScore || 0));
        progressText = `Best: ${best}/900`;
      } else {
        progressText = "Not attempted";
      }
    } else if (ac.kind === "srs" || ac.kind === "interleaved" || ac.kind === "missed") {
      const key = `d${dayNum}_${ac.kind}`;
      const eventDone = !!(this.studyPlanState.autoEvents && this.studyPlanState.autoEvents[key]);
      if (ac.kind === "missed") {
        const missedCnt = Object.keys(this.missedQuestions || {}).length;
        const hasAttempted = (this.stats.attempts || []).length > 0;
        autoDone = eventDone || (missedCnt === 0 && hasAttempted);
        progressText = eventDone
          ? "Completed today"
          : (missedCnt === 0 && hasAttempted ? "Bank clear ✓" : `${missedCnt} in bank`);
      } else {
        autoDone = eventDone;
        progressText = autoDone ? "Completed today" : "Ready to run";
      }
    } else if (ac.kind === "gate") {
      const gate = this.getExamReadyGateStatus();
      autoDone = gate.ready;
      progressText = gate.ready
        ? `${gate.totalCount}/${gate.totalCount} criteria passed ✓`
        : `${gate.passedCount}/${gate.totalCount} criteria`;
    }

    const nextRemaining = subItems.find(s => !s.done) || null;
    const manual = this.studyPlanState.manualChecks ? this.studyPlanState.manualChecks[task.id] : undefined;
    if (manual === true) return { done: true, auto: false, autoDone, progressText, subItems, nextRemaining };
    if (manual === false) return { done: false, auto: false, autoDone, progressText, subItems, nextRemaining };
    return { done: autoDone, auto: autoDone, autoDone, progressText, subItems, nextRemaining };
  }

  recordPlanAutoEvent(kind) {
    if (!this.studyPlanState.autoEvents) this.studyPlanState.autoEvents = {};
    const candidates = [
      this.activePlanTaskContext && this.activePlanTaskContext.dayNum,
      this.studyPlanState.selectedDay,
      this.getCurrentPlanDayNumber()
    ].filter(d => Number.isInteger(d) && d >= 1 && d <= 14);
    const uniqueDays = [...new Set(candidates)];
    const nowISO = new Date().toISOString();
    let stamped = false;

    uniqueDays.forEach(d => {
      const dayObj = this.getPlanDayData(d);
      const hasKind = dayObj && (dayObj.tasks || []).some(t => t.autoCheck && t.autoCheck.kind === kind);
      if (hasKind) {
        this.studyPlanState.autoEvents[`d${d}_${kind}`] = nowISO;
        stamped = true;
      }
    });

    if (!stamped) {
      const fallbackDay = this.getCurrentPlanDayNumber();
      this.studyPlanState.autoEvents[`d${fallbackDay}_${kind}`] = nowISO;
    }
    this.saveStudyPlanState();
  }

  getNextUnreviewedPlanSheet(currentTabKey) {
    const checkTabs = (tabs, dayNum) => {
      if (!Array.isArray(tabs) || !tabs.includes(currentTabKey)) return null;
      const remaining = tabs.filter(t => t !== currentTabKey && !this.reviewedCheatsheets.has(t));
      if (remaining.length === 0) return null;
      return { tab: remaining[0], label: this.getCheatSheetLabel(remaining[0]), remainingCount: remaining.length, dayNum };
    };

    if (this.activePlanTaskContext && this.activePlanTaskContext.autoCheck && this.activePlanTaskContext.autoCheck.kind === "cheatsheet") {
      const hit = checkTabs(this.activePlanTaskContext.autoCheck.tabs, this.activePlanTaskContext.dayNum);
      if (hit) return hit;
    }

    const selDay = this.getPlanDayData(this.studyPlanState.selectedDay || this.getCurrentPlanDayNumber());
    if (selDay && selDay.tasks) {
      for (const t of selDay.tasks) {
        if (t.autoCheck && t.autoCheck.kind === "cheatsheet") {
          const hit = checkTabs(t.autoCheck.tabs, selDay.day);
          if (hit) return hit;
        }
      }
    }
    return null;
  }

  toggleCheatSheetReviewed(tabKey) {
    if (this.reviewedCheatsheets.has(tabKey)) {
      this.reviewedCheatsheets.delete(tabKey);
    } else {
      this.reviewedCheatsheets.add(tabKey);
    }
    try {
      localStorage.setItem("secplus_reviewed_cheatsheets", JSON.stringify([...this.reviewedCheatsheets]));
    } catch (e) { /* ignore */ }
    this.showCheatTab(tabKey);
    this.refreshProgressDisplays();
  }

  launchPBQById(pbqId) {
    if (!this.db || !this.db.pbqs) return;
    const pbq = this.db.pbqs.find(p => p.id === pbqId);
    if (!pbq) {
      this.switchTab("pbqs");
      return;
    }
    this.questions = [pbq];
    this.currentExamId = `pbq_${pbq.id}`;
    this.currentObjectiveQuizCode = null;
    this.currentExamTitle = pbq.title;
    this.currentIndex = 0;
    this.userAnswers = {};
    this.flagged.clear();
    this.timerSeconds = 15 * 60;
    this.isPaused = false;
    this.examMode = "study_drill";
    this.launchExamSession();
  }

  executePlanTaskAction(taskId, dayNum, specificSubItemId = null) {
    const dayObj = this.getPlanDayData(dayNum);
    const task = dayObj ? (dayObj.tasks || []).find(t => t.id === taskId) : null;
    if (!task || !task.action) return;
    const act = task.action;
    const st = this.isPlanTaskCompleted(task, dayNum);

    this.activePlanTaskContext = {
      taskId,
      dayNum,
      kind: act.kind,
      title: task.title,
      autoCheck: task.autoCheck || {}
    };

    if (act.kind === "note") {
      const code = specificSubItemId || (st.nextRemaining ? st.nextRemaining.id : act.code);
      const domNum = parseInt(String(code).split(".")[0], 10) || act.domain;
      this.jumpToNote(domNum, code);
    } else if (act.kind === "obj_quiz") {
      const code = specificSubItemId || (st.nextRemaining ? st.nextRemaining.id : act.code);
      this.startObjectiveQuiz(code);
    } else if (act.kind === "cheatsheet") {
      const targetTab = specificSubItemId || (st.nextRemaining ? st.nextRemaining.id : act.tab);
      this.switchTab("cheatsheet");
      this.clearCheatSearch(false);
      this.showCheatTab(targetTab);
    } else if (act.kind === "pbq") {
      const targetPbq = specificSubItemId || (st.nextRemaining ? st.nextRemaining.id : act.id);
      this.launchPBQById(targetPbq);
    } else if (act.kind === "acronyms") {
      this.switchTab("acronyms");
      this.setAcronymDeck(act.mode === "quiz" ? "all" : "learning");
      this.filterAcronymsByDomain(act.domain === "all" ? "all" : act.domain);
      this.setAcronymMode(act.mode || "flashcard");
    } else if (act.kind === "srs") {
      this.startDueSRSReview();
    } else if (act.kind === "interleaved") {
      this.startInterleavedSession(act.size || 15);
    } else if (act.kind === "missed") {
      const cnt = Object.keys(this.missedQuestions || {}).length;
      if (cnt > 0) {
        this.drillMissedQuestions();
      } else {
        this.recordPlanAutoEvent("missed");
        this.refreshProgressDisplays();
        this.switchTab("missed");
      }
    } else if (act.kind === "exam") {
      this.startExam(act.examId);
    } else if (act.kind === "random_exam") {
      this.startRandomExam(act.size || 90);
    } else if (act.kind === "gate") {
      this.switchTab("dashboard");
      const gate = document.getElementById("exam-ready-gate-card");
      if (gate) gate.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  getPlanCoverageStats() {
    const allObjs = this.getAllObjectiveCodes();
    const totalObjs = allObjs.length || 28;
    const readObjs = allObjs.filter(o => this.studiedObjectives.has(o.code) || this.getObjectiveStatus(o.code) === "mastered").length;
    const quizObjs = allObjs.filter(o => this.getObjectiveStatus(o.code) === "mastered").length;
    const totalAcros = (this.acronyms || []).length || 314;
    const masteredAcros = this.acronymsMastered ? this.acronymsMastered.size : 0;
    const totalPbqs = (this.db && this.db.pbqs ? this.db.pbqs.length : 18);
    const solvedPbqs = this.completedPbqs ? this.completedPbqs.size : 0;
    const totalSheets = 11;
    const revSheets = this.reviewedCheatsheets ? this.reviewedCheatsheets.size : 0;
    return { readObjs, totalObjs, quizObjs, masteredAcros, totalAcros, solvedPbqs, totalPbqs, revSheets, totalSheets };
  }

  renderTodaysMissionCard() {
    const badge = document.getElementById("sidebar-plan-badge");
    const curDayNum = this.getCurrentPlanDayNumber();
    if (badge) badge.textContent = `Day ${curDayNum}/14`;

    const el = document.getElementById("dashboard-todays-mission");
    if (!el) return;
    if (!this.studyPlanData || !this.studyPlanData.days) {
      el.innerHTML = "";
      return;
    }

    const dayObj = this.getPlanDayData(curDayNum);
    if (!dayObj) return;
    const daysLeft = this.getDaysUntilExam();
    const todayMins = Math.round((this.dailyStudyLog[this.getLocalDateISO()] || 0) / 60);

    const taskStates = (dayObj.tasks || []).map(t => ({ task: t, st: this.isPlanTaskCompleted(t, curDayNum) }));
    const doneCnt = taskStates.filter(x => x.st.done).length;
    const totalCnt = taskStates.length;
    const nextItem = taskStates.find(x => !x.st.done) || null;

    el.innerHTML = `
      <div class="dtm-card">
        <div class="dtm-left">
          <div class="dtm-badges">
            <span class="dtm-day-pill">DAY ${curDayNum} OF 14</span>
            <span class="dtm-countdown-pill">${daysLeft === 0 ? "EXAM DAY!" : `${daysLeft} Day${daysLeft === 1 ? "" : "s"} Left`}</span>
            <span class="dtm-time-pill">⏱ ${todayMins} / ${dayObj.targetMinutes} min today</span>
          </div>
          <h3 class="dtm-title">${this.escapeHTML(dayObj.title)}</h3>
          <p class="dtm-sub">
            ${nextItem
              ? `Next Step: <strong>${this.escapeHTML(nextItem.task.title)}</strong> (${nextItem.task.minutes} min)`
              : `🎉 All ${totalCnt} tasks completed for Day ${curDayNum}! Feel free to explore or start Day ${Math.min(14, curDayNum + 1)}.`}
          </p>
          <div class="dtm-progress-row">
            <progress class="plan-progress-bar" aria-label="Today's study path progress" max="${totalCnt}" value="${doneCnt}"></progress>
            <span class="dtm-progress-label">${doneCnt} / ${totalCnt} tasks done</span>
          </div>
        </div>
        <div class="dtm-actions">
          ${nextItem
            ? `<button type="button" class="btn-primary-action" onclick="app.executePlanTaskAction('${nextItem.task.id}', ${curDayNum})">▶ Do Next Step</button>`
            : `<button type="button" class="btn-primary-action" onclick="app.selectPlanDay(${Math.min(14, curDayNum + 1)}); app.switchTab('plan')">Preview Day ${Math.min(14, curDayNum + 1)} →</button>`}
          <button type="button" class="btn-outline-sm" onclick="app.switchTab('plan')">Open 14-Day Path →</button>
        </div>
      </div>
    `;
  }

  renderStudyPlanView() {
    const root = document.getElementById("study-plan-root");
    if (!root) return;
    if (!this.studyPlanData || !this.studyPlanData.days) {
      root.innerHTML = `<div style="padding:36px; text-align:center; color:var(--text-muted)">Loading 14-Day Master Path...</div>`;
      return;
    }

    const curDayNum = this.getCurrentPlanDayNumber();
    const selDayNum = Math.min(14, Math.max(1, this.studyPlanState.selectedDay || curDayNum));
    const selDay = this.getPlanDayData(selDayNum) || this.studyPlanData.days[0];
    const daysLeft = this.getDaysUntilExam();
    const cov = this.getPlanCoverageStats();

    const todaySec = this.dailyStudyLog[this.getLocalDateISO()] || 0;
    const todayMins = Math.floor(todaySec / 60);
    const todaySecs = todaySec % 60;
    const curDayObj = this.getPlanDayData(curDayNum);
    const todayTarget = curDayObj ? curDayObj.targetMinutes : 165;

    const totalTasksAll = this.studyPlanData.days.reduce((sum, d) => sum + d.tasks.length, 0);
    const doneTasksAll = this.studyPlanData.days.reduce((sum, d) => sum + d.tasks.filter(t => this.isPlanTaskCompleted(t, d.day).done).length, 0);

    const typeLabels = {
      exam: "Timed Exam",
      guide: "Domain Guide",
      quiz: "Objective Check",
      cheatsheet: "Cheat Sheet",
      pbq: "PBQ Lab",
      acronym: "Acronyms",
      srs: "Spaced Rep",
      interleaved: "Interleaved",
      missed: "Missed Bank",
      recall: "Readiness Gate"
    };

    const stepperHTML = this.studyPlanData.days.map(d => {
      const doneCnt = d.tasks.filter(t => this.isPlanTaskCompleted(t, d.day).done).length;
      const totCnt = d.tasks.length;
      const allDone = doneCnt === totCnt;
      const isCur = d.day === curDayNum;
      const isSel = d.day === selDayNum;
      const dateStr = this.formatShortDate(this.addDaysISO(this.studyPlanState.startDate, d.day - 1));
      return `
        <button
          type="button"
          class="plan-day-pill ${isSel ? 'selected' : ''} ${isCur ? 'is-today' : ''} ${allDone ? 'is-complete' : ''}"
          ${isCur ? 'aria-current="step"' : ''}
          onclick="app.selectPlanDay(${d.day})"
        >
          <div class="pdp-top">
            <span class="pdp-num">Day ${d.day}</span>
            <span class="pdp-date">${allDone ? '✓' : dateStr}</span>
          </div>
          <div class="pdp-mini-title">${this.escapeHTML(d.title.split(':')[0].split('(')[0].trim())}</div>
          <div class="pdp-meta">${doneCnt}/${totCnt} • ${d.targetMinutes}m</div>
          <progress class="plan-progress-bar mini" aria-label="Day ${d.day} completion" max="${totCnt}" value="${doneCnt}"></progress>
        </button>
      `;
    }).join("");

    const tasksHTML = selDay.tasks.map((t, idx) => {
      const st = this.isPlanTaskCompleted(t, selDay.day);
      const subItemsHTML = st.subItems && st.subItems.length > 1
        ? `<div class="plan-subitems-row">${st.subItems.map(si => `
            <button type="button" class="plan-sub-chip ${si.done ? 'done' : ''}" onclick="app.executePlanTaskAction('${t.id}', ${selDay.day}, '${si.id}')">
              <span aria-hidden="true">${si.done ? '✓' : '○'}</span> ${this.escapeHTML(si.label)}
            </button>
          `).join('')}</div>`
        : "";
      const btnLabel = st.done
        ? "Review"
        : (st.subItems && st.subItems.length > 1 && st.nextRemaining
          ? `▶ Next: ${this.escapeHTML(st.nextRemaining.label)}`
          : "▶ Launch");
      return `
        <div class="plan-task-row ${st.done ? 'done' : ''}">
          <label class="plan-task-check-wrap">
            <input type="checkbox" ${st.done ? 'checked' : ''} onchange="app.togglePlanTask('${t.id}', ${selDay.day})" aria-label="Mark task ${this.escapeHTML(t.title)} complete">
            <span class="plan-step-num">${idx + 1}</span>
          </label>
          <div class="plan-task-body">
            <div class="plan-task-top-line">
              <span class="plan-task-type-pill type-${t.type}">${typeLabels[t.type] || t.type}</span>
              <span class="plan-task-min">⏱ ${t.minutes} min</span>
              <span class="plan-task-status ${st.done ? 'is-done' : ''}">${st.done && st.auto ? 'Auto-tracked ✓' : this.escapeHTML(st.progressText)}</span>
            </div>
            <div class="plan-task-title">${this.escapeHTML(t.title)}</div>
            <p class="plan-task-detail">${this.escapeHTML(t.detail)}</p>
            ${subItemsHTML}
          </div>
          <div class="plan-task-action">
            <button type="button" class="${st.done ? 'btn-outline-sm' : 'btn-primary-action'}" onclick="app.executePlanTaskAction('${t.id}', ${selDay.day})">
              ${btnLabel}
            </button>
          </div>
        </div>
      `;
    }).join("");

    const hrsStr = `${Math.floor(selDay.targetMinutes / 60)}h ${selDay.targetMinutes % 60}m`;

    root.innerHTML = `
      <div class="section-header">
        <div>
          <h2 class="section-title">14-Day SY0-701 Exam-Ready Master Path</h2>
          <span class="section-sub">Follow strictly Day 1 → Day 14 to cover 100% of OpenSecPlus — you can still explore any tab freely and progress syncs automatically.</span>
        </div>
      </div>

      <div class="plan-hero-card">
        <div class="plan-countdown-col">
          <div class="plan-countdown-val">${daysLeft} <span>Day${daysLeft === 1 ? '' : 's'} Left</span></div>
          <div class="plan-date-controls">
            <label for="plan-exam-date" class="plan-date-label">Target Exam Date</label>
            <input type="date" id="plan-exam-date" class="plan-date-input" value="${this.escapeHTML(this.studyPlanState.examDate)}" onchange="app.setPlanExamDate(this.value)">
            <button type="button" class="btn-outline-sm" onclick="app.resetPlanToToday()">Start Today</button>
          </div>
          <div class="plan-overall-row">
            <progress class="plan-progress-bar" aria-label="Overall 14-day path progress" max="${totalTasksAll}" value="${doneTasksAll}"></progress>
            <span><strong>${doneTasksAll}/${totalTasksAll}</strong> total steps completed</span>
          </div>
        </div>

        <div class="plan-timer-box">
          <div class="ptb-top">
            <span class="ptb-tag">DAILY FOCUS TIMER</span>
            <span id="plan-focus-readout" class="ptb-readout">${todayMins}m ${String(todaySecs).padStart(2, '0')}s</span>
          </div>
          <progress id="plan-today-time-progress" class="plan-progress-bar" aria-label="Today's study minutes logged" max="${todayTarget}" value="${Math.min(todayTarget, todayMins)}"></progress>
          <div id="plan-today-time-label" class="ptb-sub">${todayMins} / ${todayTarget} min logged today (auto-logs completed quizzes/exams too)</div>
          <div class="ptb-actions">
            <button type="button" id="plan-focus-toggle-btn" class="btn-primary-action ${this.studyFocusRunning ? 'running' : ''}" onclick="app.toggleStudyFocusTimer()">
              ${this.studyFocusRunning ? '⏸ Pause Timer' : '▶ Start Focus Timer'}
            </button>
            <button type="button" class="btn-outline-sm" onclick="app.quickLogStudyMinutes(15)">+15 min</button>
          </div>
        </div>
      </div>

      <div class="plan-coverage-strip">
        <div class="cov-card">
          <div class="cov-val">${cov.readObjs} / ${cov.totalObjs}</div>
          <div class="cov-lbl">Guides Read</div>
          <progress class="plan-progress-bar mini" aria-label="Domain guides read" max="${cov.totalObjs}" value="${cov.readObjs}"></progress>
        </div>
        <div class="cov-card">
          <div class="cov-val">${cov.quizObjs} / ${cov.totalObjs}</div>
          <div class="cov-lbl">Quizzes ≥80%</div>
          <progress class="plan-progress-bar mini" aria-label="Objective quizzes mastered" max="${cov.totalObjs}" value="${cov.quizObjs}"></progress>
        </div>
        <div class="cov-card">
          <div class="cov-val">${cov.revSheets} / ${cov.totalSheets}</div>
          <div class="cov-lbl">Cheat Sheets</div>
          <progress class="plan-progress-bar mini" aria-label="Cheat sheets reviewed" max="${cov.totalSheets}" value="${cov.revSheets}"></progress>
        </div>
        <div class="cov-card">
          <div class="cov-val">${cov.masteredAcros} / ${cov.totalAcros}</div>
          <div class="cov-lbl">Acronyms</div>
          <progress class="plan-progress-bar mini" aria-label="Acronyms mastered" max="${cov.totalAcros}" value="${cov.masteredAcros}"></progress>
        </div>
        <div class="cov-card">
          <div class="cov-val">${cov.solvedPbqs} / ${cov.totalPbqs}</div>
          <div class="cov-lbl">PBQs Solved</div>
          <progress class="plan-progress-bar mini" aria-label="PBQs solved" max="${cov.totalPbqs}" value="${cov.solvedPbqs}"></progress>
        </div>
      </div>

      <div class="plan-stepper-grid" role="navigation" aria-label="14-day study schedule">
        ${stepperHTML}
      </div>

      <div class="plan-day-detail-card">
        <div class="pdd-header">
          <div>
            <div class="pdd-phase">${this.escapeHTML(selDay.phase)}</div>
            <h3 class="pdd-title">Day ${selDay.day}: ${this.escapeHTML(selDay.title)}</h3>
            <p class="pdd-sub">${this.escapeHTML(selDay.subtitle)}</p>
          </div>
          <div class="pdd-targets">
            <span class="pdd-chip">⏱ Target: <strong>${hrsStr}</strong> (${selDay.targetMinutes}m)</span>
            <span class="pdd-chip">🗂 Acronym Goal: <strong>${selDay.acronymTarget}/314</strong></span>
          </div>
        </div>
        <div class="plan-tasks-list">
          ${tasksHTML}
        </div>
        <div class="pdd-footer-nav">
          <button type="button" class="btn-outline-sm" ${selDay.day <= 1 ? 'disabled' : ''} onclick="app.selectPlanDay(${Math.max(1, selDay.day - 1)})">← Previous Day</button>
          <span class="pdd-free-note">💡 Exploring freely outside the path? Every read, quiz, PBQ, acronym &amp; cheat sheet still checks off here automatically!</span>
          <button type="button" class="btn-primary-action" ${selDay.day >= 14 ? 'disabled' : ''} onclick="app.selectPlanDay(${Math.min(14, selDay.day + 1)})">Next Day →</button>
        </div>
      </div>
    `;
  }

  // --- EVIDENCE-BASED LEARNING SCIENCE ENGINE (TRACKABLE 5-BOX LEITNER SRS, INTERLEAVING, RECALL MASK) ---
  loadSRSSchedule() {
    try {
      const raw = localStorage.getItem("secplus_srs_schedule");
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && typeof parsed === "object") {
        return {
          objectives: parsed.objectives || {},
          mcqs: parsed.mcqs || {},
          acronyms: parsed.acronyms || {},
          history: parsed.history || {}
        };
      }
    } catch (e) { /* ignore malformed SRS */ }
    return { objectives: {}, mcqs: {}, acronyms: {}, history: {} };
  }

  saveSRSSchedule() {
    try {
      localStorage.setItem("secplus_srs_schedule", JSON.stringify(this.srsSchedule));
    } catch (e) { /* ignore quota errors */ }
  }

  getSRSBox(intervalDays) {
    const iv = Number(intervalDays) || 0;
    if (iv <= 1) return 1;
    if (iv <= 3) return 2;
    if (iv <= 7) return 3;
    if (iv <= 14) return 4;
    return 5;
  }

  getSRSBoxLabel(box) {
    const map = { 1: "Box 1 (1d)", 2: "Box 2 (3d)", 3: "Box 3 (7d)", 4: "Box 4 (14d)", 5: "Box 5 (30d)" };
    return map[box] || "Box 1 (1d)";
  }

  recordSRSReview(kind, id, quality = "good") {
    if (!this.srsSchedule) this.srsSchedule = { objectives: {}, mcqs: {}, acronyms: {}, history: {} };
    if (!this.srsSchedule[kind]) this.srsSchedule[kind] = {};
    if (!this.srsSchedule.history) this.srsSchedule.history = {};
    if (!id) return;

    const steps = [1, 3, 7, 14, 30];
    const cur = this.srsSchedule[kind][id] || { intervalDays: 0, reps: 0, lapses: 0, dueAt: 0 };
    let nextInterval = 1;
    let nextReps = cur.reps || 0;
    let nextLapses = cur.lapses || 0;

    if (quality === "again") {
      nextInterval = 1;
      nextReps = 0;
      nextLapses += 1;
    } else if (quality === "hard") {
      nextInterval = (cur.intervalDays || 0) <= 1 ? 2 : Math.max(2, Math.round(cur.intervalDays * 0.75));
      nextReps += 1;
    } else if (quality === "easy") {
      const idx = steps.findIndex(d => d > (cur.intervalDays || 1));
      const jumpIdx = idx === -1 ? steps.length - 1 : Math.min(steps.length - 1, idx + 1);
      nextInterval = Math.max(3, steps[jumpIdx]);
      nextReps += 2;
    } else {
      const idx = steps.findIndex(d => d > (cur.intervalDays || 0));
      nextInterval = idx === -1 ? 30 : steps[idx];
      nextReps += 1;
    }

    this.srsSchedule[kind][id] = {
      intervalDays: nextInterval,
      reps: nextReps,
      lapses: nextLapses,
      dueAt: Date.now() + nextInterval * 86400000,
      lastQuality: quality,
      updatedAt: new Date().toISOString()
    };

    const todayKey = this.getLocalDateISO();
    const dayHist = this.srsSchedule.history[todayKey] || { reviews: 0, good: 0, again: 0 };
    dayHist.reviews += 1;
    if (quality === "again") dayHist.again += 1;
    else dayHist.good += 1;
    this.srsSchedule.history[todayKey] = dayHist;

    this.saveSRSSchedule();
  }

  getDueSRSItems() {
    const now = Date.now();
    const srs = this.srsSchedule || { objectives: {}, mcqs: {}, acronyms: {} };
    const dueObjectives = Object.entries(srs.objectives || {})
      .filter(([, meta]) => meta && meta.dueAt <= now)
      .map(([code]) => code);
    const missedIds = Object.keys(this.missedQuestions || {});
    const dueSrsMcqs = Object.entries(srs.mcqs || {})
      .filter(([, meta]) => meta && meta.dueAt <= now)
      .map(([id]) => id);
    const dueAcronyms = Object.entries(srs.acronyms || {})
      .filter(([, meta]) => meta && meta.dueAt <= now)
      .map(([term]) => term);
    const dueMcqIds = [...new Set([...missedIds, ...dueSrsMcqs])];
    return { dueObjectives, dueMcqIds, dueAcronyms, totalDue: dueObjectives.length + dueMcqIds.length + dueAcronyms.length };
  }

  updateSRSSidebarBadge() {
    const badge = document.getElementById("sidebar-srs-due-badge");
    const acroSrsCount = document.getElementById("srs-deck-count");
    const { dueAcronyms, totalDue } = this.getDueSRSItems();
    if (badge) {
      badge.textContent = String(totalDue);
      badge.classList.toggle("warning", totalDue > 0);
    }
    if (acroSrsCount) {
      acroSrsCount.textContent = String(dueAcronyms.length);
    }
  }

  getAllSRSRecords() {
    const now = Date.now();
    const srs = this.srsSchedule || { objectives: {}, mcqs: {}, acronyms: {} };
    const records = [];

    // Objectives
    Object.entries(srs.objectives || {}).forEach(([code, meta]) => {
      if (!meta) return;
      const dom = parseInt(String(code).split(".")[0], 10) || 1;
      const dObj = this.studyGuides && this.studyGuides[String(dom)];
      const found = dObj && dObj.objectives ? dObj.objectives.find(o => o.code === code) : null;
      records.push({
        kind: "objectives",
        typeLabel: "Objective",
        id: code,
        title: `Objective ${code}${found ? `: ${found.title}` : ""}`,
        domain: dom,
        box: this.getSRSBox(meta.intervalDays),
        intervalDays: meta.intervalDays || 1,
        reps: meta.reps || 0,
        lapses: meta.lapses || 0,
        dueAt: meta.dueAt || now,
        isDue: (meta.dueAt || 0) <= now,
        lastQuality: meta.lastQuality || "good",
        updatedAt: meta.updatedAt || ""
      });
    });

    // MCQs
    const mcqMap = new Map(((this.db && this.db.all_mcqs) || []).map(q => [q.id, q]));
    Object.entries(srs.mcqs || {}).forEach(([qid, meta]) => {
      if (!meta) return;
      const q = mcqMap.get(qid);
      const rawStem = q ? (q.stem || q.title || qid) : qid;
      const snippet = rawStem.length > 92 ? `${rawStem.slice(0, 90)}…` : rawStem;
      records.push({
        kind: "mcqs",
        typeLabel: "MCQ",
        id: qid,
        title: `${qid}: ${snippet}`,
        domain: (q && q.domain) || 1,
        box: this.getSRSBox(meta.intervalDays),
        intervalDays: meta.intervalDays || 1,
        reps: meta.reps || 0,
        lapses: meta.lapses || 0,
        dueAt: meta.dueAt || now,
        isDue: (meta.dueAt || 0) <= now,
        lastQuality: meta.lastQuality || "good",
        updatedAt: meta.updatedAt || ""
      });
    });

    // Acronyms
    const acroMap = new Map((this.acronyms || []).map(a => [a.acronym, a]));
    Object.entries(srs.acronyms || {}).forEach(([term, meta]) => {
      if (!meta) return;
      const a = acroMap.get(term);
      records.push({
        kind: "acronyms",
        typeLabel: "Acronym",
        id: term,
        title: `${term}${a ? ` — ${a.expansion || a.definition}` : ""}`,
        domain: (a && a.domain) || 1,
        box: this.getSRSBox(meta.intervalDays),
        intervalDays: meta.intervalDays || 1,
        reps: meta.reps || 0,
        lapses: meta.lapses || 0,
        dueAt: meta.dueAt || now,
        isDue: (meta.dueAt || 0) <= now,
        lastQuality: meta.lastQuality || "good",
        updatedAt: meta.updatedAt || ""
      });
    });

    records.sort((a, b) => a.dueAt - b.dueAt);
    return records;
  }

  getSRSAnalytics() {
    const records = this.getAllSRSRecords();
    const now = Date.now();
    const dayMs = 86400000;
    const boxCounts = [0, 0, 0, 0, 0];
    let dueCount = 0;
    let due48hCount = 0;
    let masteredCount = 0;
    let lapsedCount = 0;

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayMs = todayStart.getTime();

    const forecast7d = Array.from({ length: 7 }, (_, i) => {
      const iso = this.addDaysISO(this.getLocalDateISO(), i);
      return {
        offset: i,
        label: i === 0 ? "Due Today" : `+${i}d`,
        dateLabel: this.formatShortDate(iso),
        count: 0
      };
    });

    records.forEach(r => {
      boxCounts[Math.max(0, Math.min(4, r.box - 1))]++;
      if (r.dueAt <= now) {
        dueCount++;
        forecast7d[0].count++;
      } else {
        if (r.dueAt <= now + 2 * dayMs) due48hCount++;
        const diffDays = Math.floor((r.dueAt - todayMs) / dayMs);
        if (diffDays <= 0) forecast7d[0].count++;
        else if (diffDays < 7) forecast7d[diffDays].count++;
      }
      if (r.box >= 4) masteredCount++;
      if (r.lapses > 0) lapsedCount++;
    });

    const hist = (this.srsSchedule && this.srsSchedule.history) || {};
    let totalReviews = 0;
    let totalGood = 0;
    Object.values(hist).forEach(d => {
      if (!d) return;
      totalReviews += d.reviews || 0;
      totalGood += d.good || 0;
    });
    const todayISO = this.getLocalDateISO();
    const todayReviews = (hist[todayISO] && hist[todayISO].reviews) || 0;
    const retentionPct = totalReviews > 0 ? Math.round((totalGood / totalReviews) * 100) : 0;

    let streakDays = 0;
    let offset = (hist[todayISO] && hist[todayISO].reviews > 0) ? 0 : -1;
    while (streakDays < 365) {
      const key = this.addDaysISO(todayISO, offset);
      if (hist[key] && hist[key].reviews > 0) {
        streakDays++;
        offset--;
      } else {
        break;
      }
    }

    return {
      records,
      totalTracked: records.length,
      dueCount,
      due48hCount,
      masteredCount,
      lapsedCount,
      boxCounts,
      forecast7d,
      totalReviews,
      todayReviews,
      retentionPct,
      streakDays
    };
  }

  formatSRSDueRelative(dueAt) {
    const diffMs = (dueAt || 0) - Date.now();
    const dStr = new Date(dueAt || Date.now()).toLocaleDateString(undefined, { month: "short", day: "numeric" });
    if (diffMs <= 0) {
      const overdueDays = Math.floor(Math.abs(diffMs) / 86400000);
      return overdueDays >= 1 ? { label: `Overdue ${overdueDays}d (${dStr})`, cls: "overdue" } : { label: `Due Now (${dStr})`, cls: "overdue" };
    }
    const hrs = Math.ceil(diffMs / 3600000);
    if (hrs <= 48) return { label: `In ${hrs}h (${dStr})`, cls: "soon" };
    const days = Math.ceil(diffMs / 86400000);
    return { label: `In ${days}d (${dStr})`, cls: "scheduled" };
  }

  setSRSFilter(field, value) {
    if (field === "type") this.srsFilterType = value;
    else if (field === "status") this.srsFilterStatus = value;
    else if (field === "box") this.srsFilterBox = String(this.srsFilterBox) === String(value) ? "all" : String(value);
    else if (field === "domain") this.srsFilterDomain = String(value);
    else if (field === "search") this.srsSearchQuery = String(value || "");
    this.renderSRSHub();
  }

  seedSRSFromProgress() {
    if (!this.srsSchedule) this.srsSchedule = { objectives: {}, mcqs: {}, acronyms: {}, history: {} };
    const now = Date.now();
    let added = 0;

    this.studiedObjectives.forEach(code => {
      if (!this.srsSchedule.objectives[code]) {
        this.srsSchedule.objectives[code] = { intervalDays: 1, reps: 1, lapses: 0, dueAt: now, lastQuality: "good", updatedAt: new Date().toISOString() };
        added++;
      }
    });

    Object.keys(this.missedQuestions || {}).forEach(qid => {
      if (!this.srsSchedule.mcqs[qid]) {
        this.srsSchedule.mcqs[qid] = { intervalDays: 1, reps: 0, lapses: 1, dueAt: now, lastQuality: "again", updatedAt: new Date().toISOString() };
        added++;
      }
    });

    const weakDom = this.getWeakestDomains(1)[0] || 4;
    const unmastered = (this.acronyms || []).filter(a => !this.acronymsMastered.has(a.acronym) && !this.srsSchedule.acronyms[a.acronym]);
    const preferred = unmastered.filter(a => a.domain === weakDom).concat(unmastered.filter(a => a.domain !== weakDom)).slice(0, 15);
    preferred.forEach(a => {
      this.srsSchedule.acronyms[a.acronym] = { intervalDays: 1, reps: 0, lapses: 0, dueAt: now, lastQuality: "again", updatedAt: new Date().toISOString() };
      added++;
    });

    this.saveSRSSchedule();
    this.refreshProgressDisplays();
    const msgEl = document.getElementById("srs-seed-feedback");
    if (msgEl) {
      msgEl.textContent = added > 0 ? `✓ Enrolled ${added} study items into your Box 1 SRS queue.` : "All eligible read guides, missed questions & starter acronyms are already tracked.";
      msgEl.classList.remove("hidden");
    }
  }

  quickRateSRSItem(kind, id, quality) {
    this.recordSRSReview(kind, id, quality);
    this.recordPlanAutoEvent("srs");
    if (kind === "acronyms") {
      if (quality === "easy") this.acronymsMastered.add(id);
      else if (quality === "again") this.acronymsMastered.delete(id);
      try { localStorage.setItem("secplus_acro_mastered", JSON.stringify([...this.acronymsMastered])); } catch (e) { /* ignore */ }
      this.updateAcronymDeckList();
    }
    this.refreshProgressDisplays();
  }

  openSRSItem(kind, id) {
    if (kind === "objectives") {
      this.jumpToNote(parseInt(String(id).split(".")[0], 10) || 1, id);
    } else if (kind === "acronyms") {
      this.switchTab("acronyms");
      this.setAcronymDeck("all");
      this.filterAcronymsByDomain("all");
      this.setAcronymMode("flashcard");
      const idx = this.filteredAcronyms.findIndex(a => a.acronym === id);
      if (idx !== -1) {
        this.currentAcronymIndex = idx;
        this.renderAcronymFlashcard();
      }
    } else if (kind === "mcqs" && this.db && this.db.all_mcqs) {
      const target = this.db.all_mcqs.find(q => q.id === id);
      if (!target) return;
      this.questions = [target];
      this.currentExamId = "srs_due_review";
      this.currentObjectiveQuizCode = null;
      this.currentExamTitle = `SRS Single-Question Check (${id})`;
      this.currentIndex = 0;
      this.userAnswers = {};
      this.flagged.clear();
      this.timerSeconds = 180;
      this.isPaused = false;
      this.examMode = "study_drill";
      this.launchExamSession();
    }
  }

  startDueAcronymSRSReview() {
    this.switchTab("acronyms");
    this.setAcronymDeck("srs");
    this.filterAcronymsByDomain("all");
    this.setAcronymMode("flashcard");
  }

  renderSRSHub() {
    const root = document.getElementById("srs-hub-root");
    if (!root) return;

    const stats = this.getSRSAnalytics();
    const { dueObjectives, dueMcqIds, dueAcronyms } = this.getDueSRSItems();
    const maxForecast = Math.max(1, ...stats.forecast7d.map(f => f.count));

    const q = this.normalizeSearchText(this.srsSearchQuery || "");
    const filtered = stats.records.filter(r => {
      if (this.srsFilterType !== "all" && r.kind !== this.srsFilterType) return false;
      if (this.srsFilterStatus === "due" && !r.isDue) return false;
      if (this.srsFilterStatus === "lapsed" && r.lapses <= 0) return false;
      if (this.srsFilterStatus === "mastered" && r.box < 4) return false;
      if (this.srsFilterBox !== "all" && String(r.box) !== String(this.srsFilterBox)) return false;
      if (this.srsFilterDomain !== "all" && String(r.domain) !== String(this.srsFilterDomain)) return false;
      if (q && !this.normalizeSearchText(`${r.id} ${r.title} ${r.typeLabel}`).includes(q)) return false;
      return true;
    });

    const rowsHTML = filtered.length > 0
      ? filtered.slice(0, 150).map(r => {
          const dueMeta = this.formatSRSDueRelative(r.dueAt);
          const safeId = String(r.id).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
          return `
            <tr>
              <th scope="row">${this.escapeHTML(r.title)}</th>
              <td data-label="Type"><span class="srs-type-pill type-${r.kind}">${r.typeLabel}</span></td>
              <td data-label="Domain"><span class="domain-badge d${r.domain}">D${r.domain}.0</span></td>
              <td data-label="Box"><span class="srs-box-pill box-${r.box}">${this.getSRSBoxLabel(r.box)}</span></td>
              <td data-label="Due"><span class="srs-due-tag ${dueMeta.cls}">${this.escapeHTML(dueMeta.label)}</span></td>
              <td data-label="Stats">${r.reps} reps${r.lapses > 0 ? ` • <span class="srs-lapse-txt">${r.lapses} lapse${r.lapses === 1 ? "" : "s"}</span>` : ""}</td>
              <td data-label="Actions">
                <div class="srs-row-actions">
                  <button type="button" class="btn-outline-sm" onclick="app.openSRSItem('${r.kind}', '${safeId}')">Open</button>
                  <button type="button" class="srs-mini-btn good" onclick="app.quickRateSRSItem('${r.kind}', '${safeId}', 'good')" title="Mark remembered & promote interval">✓ Good</button>
                  <button type="button" class="srs-mini-btn again" onclick="app.quickRateSRSItem('${r.kind}', '${safeId}', 'again')" title="Reset to Box 1 (1 day)">↻ 1d</button>
                </div>
              </td>
            </tr>
          `;
        }).join("")
      : `<tr><td colspan="7" class="srs-empty-cell">${stats.totalTracked === 0 ? "No items enrolled in Spaced Repetition yet. Click <strong>Seed Study Items into SRS</strong> above, complete a quiz, or rate an acronym flashcard." : "No SRS items match the active filters."}</td></tr>`;

    root.innerHTML = `
      <div class="section-header">
        <div>
          <h2 class="section-title">Spaced Repetition Tracker (5-Box Leitner SRS)</h2>
          <span class="section-sub">Track every objective guide, MCQ, and acronym across 1d → 3d → 7d → 14d → 30d memory intervals</span>
        </div>
        <div class="srs-launchpad-bar">
          <button type="button" class="btn-primary-action" onclick="app.startDueSRSReview()">▶ Review Due MCQs (${dueMcqIds.length})</button>
          <button type="button" class="btn-secondary-action" onclick="app.startDueAcronymSRSReview()">⏱ Due Acronyms (${dueAcronyms.length})</button>
          <button type="button" class="btn-outline-sm" onclick="app.seedSRSFromProgress()">+ Seed Study Items</button>
        </div>
      </div>

      <div id="srs-seed-feedback" class="srs-seed-feedback hidden" aria-live="polite"></div>

      <div class="srs-kpi-grid">
        <div class="srs-kpi-card ${stats.dueCount > 0 ? 'urgent' : ''}">
          <span class="srs-kpi-label">DUE RIGHT NOW</span>
          <span class="srs-kpi-val">${stats.dueCount}</span>
          <span class="srs-kpi-sub">${stats.due48hCount} more due within 48h</span>
        </div>
        <div class="srs-kpi-card">
          <span class="srs-kpi-label">TRACKED / MASTERED (BOX 4–5)</span>
          <span class="srs-kpi-val">${stats.totalTracked} <small>/ ${stats.masteredCount}</small></span>
          <span class="srs-kpi-sub">${stats.lapsedCount} item${stats.lapsedCount === 1 ? "" : "s"} with lapses</span>
        </div>
        <div class="srs-kpi-card">
          <span class="srs-kpi-label">RETENTION RATE</span>
          <span class="srs-kpi-val">${stats.totalReviews > 0 ? `${stats.retentionPct}%` : "--"}</span>
          <span class="srs-kpi-sub">${stats.todayReviews} reviewed today • ${stats.totalReviews} total</span>
        </div>
        <div class="srs-kpi-card">
          <span class="srs-kpi-label">SRS REVIEW STREAK</span>
          <span class="srs-kpi-val">${stats.streakDays} <small>day${stats.streakDays === 1 ? "" : "s"}</small></span>
          <span class="srs-kpi-sub">${dueObjectives.length} objective${dueObjectives.length === 1 ? "" : "s"} due now</span>
        </div>
      </div>

      <div class="srs-boxes-grid" role="group" aria-label="Filter by Leitner mastery box">
        ${[1, 2, 3, 4, 5].map(b => {
          const cnt = stats.boxCounts[b - 1];
          const pct = stats.totalTracked > 0 ? Math.round((cnt / stats.totalTracked) * 100) : 0;
          const active = String(this.srsFilterBox) === String(b);
          return `
            <button type="button" class="srs-box-card box-${b} ${active ? 'active' : ''}" onclick="app.setSRSFilter('box', '${b}')">
              <div class="sbc-top">
                <span class="sbc-name">Box ${b}</span>
                <span class="sbc-iv">${[1,3,7,14,30][b-1]}d</span>
              </div>
              <div class="sbc-count">${cnt}</div>
              <progress class="plan-progress-bar mini" aria-label="Box ${b} share" max="100" value="${pct}"></progress>
            </button>
          `;
        }).join("")}
      </div>

      <div class="srs-forecast-card">
        <div class="sfc-header">
          <h3 class="sfc-title">7-Day Upcoming Review Forecast</h3>
          <span class="sfc-sub">Click any box above to filter the queue table below</span>
        </div>
        <div class="srs-forecast-bars">
          ${stats.forecast7d.map(day => {
            const h = Math.max(day.count > 0 ? 12 : 4, Math.round((day.count / maxForecast) * 100));
            return `
              <div class="srs-forecast-col ${day.offset === 0 && day.count > 0 ? 'is-today' : ''}">
                <span class="sfb-count">${day.count}</span>
                <div class="sfb-track"><div class="sfb-fill" style="height:${h}%"></div></div>
                <span class="sfb-day">${day.label}</span>
                <span class="sfb-date">${day.dateLabel}</span>
              </div>
            `;
          }).join("")}
        </div>
      </div>

      <div class="srs-filters-bar">
        <div class="srs-pill-group">
          ${[["all","All Types"],["objectives","Objectives"],["mcqs","MCQs"],["acronyms","Acronyms"]].map(([k, lbl]) => `
            <button type="button" class="srs-filter-pill ${this.srsFilterType === k ? 'active' : ''}" onclick="app.setSRSFilter('type', '${k}')">${lbl}</button>
          `).join("")}
        </div>
        <div class="srs-pill-group">
          ${[["all","All Status"],["due","Due Now"],["lapsed","Lapsed"],["mastered","Box 4–5"]].map(([k, lbl]) => `
            <button type="button" class="srs-filter-pill ${this.srsFilterStatus === k ? 'active' : ''}" onclick="app.setSRSFilter('status', '${k}')">${lbl}</button>
          `).join("")}
        </div>
        <select class="custom-select-sm" aria-label="Filter SRS items by domain" onchange="app.setSRSFilter('domain', this.value)">
          <option value="all" ${this.srsFilterDomain === 'all' ? 'selected' : ''}>All Domains</option>
          ${[1,2,3,4,5].map(d => `<option value="${d}" ${String(this.srsFilterDomain) === String(d) ? 'selected' : ''}>Domain ${d}.0</option>`).join("")}
        </select>
        <input type="search" class="srs-search-input" placeholder="Search tracked item..." value="${this.escapeHTML(this.srsSearchQuery || "")}" oninput="app.setSRSFilter('search', this.value)" aria-label="Search tracked SRS items">
      </div>

      <div tabindex="0" role="region" aria-labelledby="srs-table-caption" class="srs-table-wrapper">
        <table class="srs-table">
          <caption id="srs-table-caption" class="visually-hidden">Tracked spaced repetition review items across objectives, MCQs, and acronyms</caption>
          <thead>
            <tr>
              <th scope="col">Item</th>
              <th scope="col">Type</th>
              <th scope="col">Domain</th>
              <th scope="col">Leitner Box</th>
              <th scope="col">Next Review</th>
              <th scope="col">History</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHTML}
          </tbody>
        </table>
      </div>
    `;
  }

  renderLearningSciencePanel() {
    const panel = document.getElementById("learning-science-panel");
    if (!panel) return;

    const { dueObjectives, dueMcqIds, dueAcronyms, totalDue } = this.getDueSRSItems();
    const srsStats = this.getSRSAnalytics();
    const weakest = this.getWeakestDomains(2);
    const weakText = weakest.map(d => `D${d}.0`).join(" & ");

    panel.innerHTML = `
      <div class="ls-header">
        <div>
          <h3 class="section-title" style="margin:0">Science-Backed Fast-Pass Accelerator</h3>
          <span class="section-sub">Built on Dunlosky high-utility principles: Active Recall, Spaced Repetition, Interleaving & Dual Coding</span>
        </div>
        <div class="ls-methods-strip">
          <span class="ls-method-pill" title="Blur definitions & self-test before reading answers">👁️ Blurting Mask</span>
          <span class="ls-method-pill" title="Review due cards just before forgetting">⏱️ 5-Box Leitner (1→3→7→14→30d)</span>
          <span class="ls-method-pill" title="Compare & contrast tables paired with text">📊 Side-by-Side Tables</span>
          <span class="ls-method-pill" title="Mix topics across domains during drills">🔀 Mixed Interleaving</span>
        </div>
      </div>

      <div class="ls-grid">
        <div class="ls-card">
          <div class="ls-card-top">
            <span class="ls-card-tag srs">SPACED REPETITION QUEUE</span>
            <span class="ls-due-badge ${totalDue > 0 ? 'has-due' : ''}">
              ${totalDue} Due Today
            </span>
          </div>
          <h4 class="ls-card-title">Daily Memory Reset${srsStats.totalReviews > 0 ? ` • ${srsStats.retentionPct}% Retention` : ""}</h4>
          <p class="ls-card-desc">
            <strong>${dueMcqIds.length}</strong> Q${dueMcqIds.length === 1 ? "" : "s"} &bull;
            <strong>${dueAcronyms.length}</strong> acronym${dueAcronyms.length === 1 ? "" : "s"} &bull;
            <strong>${dueObjectives.length}</strong> objective${dueObjectives.length === 1 ? "" : "s"} ready &bull;
            <strong>${srsStats.streakDays}d</strong> streak.
          </p>
          <div class="ls-card-actions">
            <button type="button" class="btn-primary-action" onclick="app.startDueSRSReview()">
              ${dueMcqIds.length > 0 ? `Review ${Math.min(15, dueMcqIds.length)} Due Qs ▶` : (dueAcronyms.length > 0 ? `Review ${dueAcronyms.length} Due Acronyms ▶` : (dueObjectives.length > 0 ? `Review Objective ${dueObjectives[0]} ▶` : 'Start Proactive Recall (15 Qs) ▶'))}
            </button>
            <button type="button" class="btn-outline-sm" onclick="app.switchTab('srs')">Open SRS Tracker →</button>
          </div>
        </div>

        <div class="ls-card">
          <div class="ls-card-top">
            <span class="ls-card-tag interleave">INTERLEAVED PRACTICE</span>
            <span class="ls-due-badge">Focus: ${weakText}</span>
          </div>
          <h4 class="ls-card-title">Smart Interleaved 15-Q Session</h4>
          <p class="ls-card-desc">
            Blends <strong>40% Due/Missed</strong> + <strong>40% Weakest Domains (${weakText})</strong> + <strong>20% Retention</strong> with shuffled domains to train real-exam topic switching.
          </p>
          <div class="ls-card-actions">
            <button type="button" class="btn-primary-action" onclick="app.startInterleavedSession(15)">
              🧠 Launch Interleaved 15-Q →
            </button>
          </div>
        </div>
      </div>
    `;
  }

  getWeakestDomains(count = 2) {
    const scored = [];
    for (let d = 1; d <= 5; d++) {
      const perf = (this.stats && this.stats.domainPerformance && this.stats.domainPerformance[d]) || { c: 0, t: 0 };
      const acc = perf.t > 0 ? perf.c / perf.t : -1;
      scored.push({ d, t: perf.t, acc });
    }
    const attempted = scored.filter(s => s.t > 0);
    if (attempted.length === 0) return [4, 2].slice(0, count);
    scored.sort((a, b) => {
      if (a.t === 0 && b.t === 0) return a.d - b.d;
      if (a.t === 0) return -1;
      if (b.t === 0) return 1;
      return a.acc - b.acc;
    });
    return scored.slice(0, count).map(s => s.d);
  }

  startDueSRSReview() {
    if (!this.db || !this.db.all_mcqs) return;
    const { dueObjectives, dueMcqIds } = this.getDueSRSItems();
    if (dueMcqIds.length > 0) {
      const idSet = new Set(dueMcqIds);
      const pool = this.db.all_mcqs.filter(q => idSet.has(q.id));
      if (pool.length > 0) {
        const picked = pool.sort(() => 0.5 - Math.random()).slice(0, 15);
        this.questions = picked;
        this.currentExamId = "srs_due_review";
        this.currentObjectiveQuizCode = null;
        this.currentExamTitle = `Spaced Repetition Due Review (${picked.length} Qs)`;
        this.currentIndex = 0;
        this.userAnswers = {};
        this.flagged.clear();
        this.timerSeconds = picked.length * 90;
        this.isPaused = false;
        this.examMode = "study_drill";
        this.launchExamSession();
        return;
      }
    }
    if (dueObjectives.length > 0) {
      const code = dueObjectives[0];
      this.jumpToNote(parseInt(code.split(".")[0], 10) || 1, code);
      return;
    }
    this.startInterleavedSession(15, {
      examId: "srs_due_review",
      title: "Spaced Repetition Catch-Up Review (15 Qs)"
    });
  }

  startInterleavedSession(size = 15, opts = {}) {
    if (!this.db || !this.db.all_mcqs) return;
    const allMcqs = this.db.all_mcqs;
    const { dueMcqIds } = this.getDueSRSItems();
    const dueSet = new Set(dueMcqIds);
    const chosenIds = new Set();
    const selected = [];

    const addFrom = (pool, limit) => {
      const candidates = pool.filter(q => !chosenIds.has(q.id));
      for (const q of candidates.slice(0, limit)) {
        chosenIds.add(q.id);
        selected.push(q);
      }
    };

    const dueTarget = Math.round(size * 0.4);
    const weakTarget = Math.round(size * 0.4);

    // 1. Due SRS & Missed Bank questions (40%)
    const duePool = allMcqs.filter(q => dueSet.has(q.id)).sort(() => 0.5 - Math.random());
    addFrom(duePool, dueTarget);

    // 2. Weakest 2 Domains unseen-first (40%)
    const weakDoms = new Set(this.getWeakestDomains(2));
    const weakPool = this.prioritizeUnseen(allMcqs.filter(q => weakDoms.has(q.domain || 1)), true);
    addFrom(weakPool, size - selected.length >= weakTarget ? weakTarget : size - selected.length);

    // 3. Cross-domain retention fill (remaining to reach target size)
    const otherPool = this.prioritizeUnseen(allMcqs.filter(q => !chosenIds.has(q.id)), true);
    addFrom(otherPool, size - selected.length);

    if (selected.length === 0) return;

    // Shuffle so topics are genuinely interleaved rather than domain-blocked
    this.questions = selected.sort(() => 0.5 - Math.random());
    this.currentExamId = opts.examId || "smart_interleaved";
    this.currentObjectiveQuizCode = null;
    this.currentExamTitle = opts.title || `Smart Interleaved Session (${this.questions.length} Mixed Qs)`;
    this.currentIndex = 0;
    this.userAnswers = {};
    this.flagged.clear();
    this.timerSeconds = this.questions.length * 90;
    this.isPaused = false;
    this.examMode = "study_drill";
    this.launchExamSession();
  }

  toggleRecallMask() {
    this.recallMaskEnabled = !this.recallMaskEnabled;
    const viewer = document.getElementById("notes-viewer-area");
    if (viewer) {
      viewer.classList.toggle("recall-mask-active", this.recallMaskEnabled);
      viewer.querySelectorAll(".recall-blur-target.revealed").forEach(el => el.classList.remove("revealed"));
    }
    const btn = document.getElementById("recall-mask-toggle-btn");
    if (btn) {
      btn.classList.toggle("active", this.recallMaskEnabled);
      btn.innerText = this.recallMaskEnabled ? "👁️ Active Recall Mask: ON (Click items to peek)" : "👁️ Active Recall Mask: OFF";
    }
  }

  updateQuickRecallCounter(sectionEl) {
    if (!sectionEl) return;
    const cards = Array.from(sectionEl.querySelectorAll(".recall-card"));
    const revealed = cards.filter(c => {
      const wrap = c.querySelector(".recall-answer-wrap");
      return wrap && !wrap.classList.contains("hidden");
    }).length;
    const counter = sectionEl.querySelector(".recall-progress-pill");
    if (counter) counter.textContent = `${revealed}/${cards.length} revealed`;
    const toggleAllBtn = sectionEl.querySelector(".recall-toggle-all-btn");
    if (toggleAllBtn) {
      toggleAllBtn.textContent = cards.length > 0 && revealed === cards.length ? "Hide All" : "Reveal All";
    }
  }

  toggleAllQuickRecall(cardId, toggleBtn) {
    const section = toggleBtn ? toggleBtn.closest(".note-recall-section") : document.querySelector(`.note-recall-section[data-card-id="${cardId}"]`);
    if (!section) return;
    const cards = Array.from(section.querySelectorAll(".recall-card"));
    if (cards.length === 0) return;
    const anyHidden = cards.some(c => {
      const wrap = c.querySelector(".recall-answer-wrap");
      return wrap && wrap.classList.contains("hidden");
    });
    cards.forEach(c => {
      const wrap = c.querySelector(".recall-answer-wrap");
      const btn = c.querySelector(".recall-reveal-btn");
      if (!wrap || !btn) return;
      wrap.classList.toggle("hidden", !anyHidden);
      btn.setAttribute("aria-expanded", anyHidden ? "true" : "false");
      btn.innerText = anyHidden ? "Hide Answer" : "Test Yourself → Reveal Answer";
    });
    this.updateQuickRecallCounter(section);
  }

  toggleQuickRecall(btn) {
    if (!btn) return;
    const card = btn.closest(".recall-card");
    if (!card) return;
    const ans = card.querySelector(".recall-answer-wrap");
    if (!ans) return;
    const isNowShown = ans.classList.toggle("hidden") === false;
    btn.setAttribute("aria-expanded", isNowShown ? "true" : "false");
    btn.innerText = isNowShown ? "Hide Answer" : "Test Yourself → Reveal Answer";
    this.updateQuickRecallCounter(btn.closest(".note-recall-section"));
  }

  rateObjectiveRecall(objCode, quality, btnEl) {
    this.recordSRSReview("objectives", objCode, quality);
    this.recordPlanAutoEvent("srs");
    if (btnEl) {
      const row = btnEl.closest(".recall-rating-row");
      if (row) {
        row.querySelectorAll(".recall-rate-btn").forEach(b => b.classList.remove("selected"));
      }
      btnEl.classList.add("selected");
      const meta = this.srsSchedule.objectives[objCode];
      const note = row ? row.querySelector(".recall-next-msg") : null;
      if (note && meta) {
        note.textContent = `Scheduled next check in ${meta.intervalDays} day${meta.intervalDays === 1 ? "" : "s"}`;
      }
    }
    this.renderDashboardStats();
    this.refreshProgressDisplays();
  }

  getAllObjectiveCodes() {
    if (!this.studyGuides) return [];
    const list = [];
    for (let d = 1; d <= 5; d++) {
      const dom = this.studyGuides[d.toString()];
      if (dom && dom.objectives) {
        dom.objectives.forEach(o => list.push({ domain: d, code: o.code, title: o.title }));
      }
    }
    return list;
  }

  getObjectiveStatus(code) {
    const quizInfo = this.objectiveQuizzes[code];
    if (quizInfo && quizInfo.bestPct >= 80) return "mastered";
    if (this.studiedObjectives.has(code)) return "read";
    return "not_started";
  }

  setStudyBookmark(domainNum, objCode, objTitle) {
    this.studyBookmark = {
      domain: domainNum,
      code: objCode,
      title: objTitle,
      updatedAt: new Date().toISOString()
    };
    localStorage.setItem("secplus_study_bookmark", JSON.stringify(this.studyBookmark));
  }

  resumeReadingBookmark() {
    const targetDomain = this.studyBookmark ? this.studyBookmark.domain : 1;
    const targetCode = this.studyBookmark ? this.studyBookmark.code : "1.1";
    this.switchTab("notes");
    this.selectDomainNotes(targetDomain, targetCode);
    setTimeout(() => {
      const card = document.getElementById(`note-card-${targetCode.replace('.', '-')}`);
      if (card) {
        card.classList.add("open");
        card.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 100);
  }

  renderDashboardResumeStrip() {
    const strip = document.getElementById("dashboard-resume-strip");
    if (!strip) return;

    let cardsHTML = "";

    // 1. Saved Active Exam Card
    const savedRaw = localStorage.getItem("secplus_active_session");
    if (savedRaw) {
      try {
        const sess = JSON.parse(savedRaw);
        if (sess && sess.questionIds && sess.questionIds.length > 0) {
          const mins = Math.floor((sess.timerSeconds || 0) / 60);
          const secs = (sess.timerSeconds || 0) % 60;
          const timeStr = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
          const answered = Object.keys(sess.userAnswers || {}).length;
          cardsHTML += `
            <div class="resume-card exam-resume">
              <div class="resume-card-badge">IN-PROGRESS SESSION SAVED</div>
              <h3 class="resume-card-title">${sess.currentExamTitle || 'Active Exam'}</h3>
              <p class="resume-card-meta">Question ${(sess.currentIndex || 0) + 1} of ${sess.questionIds.length} &bull; ${answered} answered &bull; ${timeStr} remaining</p>
              <div class="resume-card-actions">
                <button class="btn-primary-action" onclick="app.resumeSavedExamSession()">▶ Resume Exam</button>
                <button class="btn-secondary-action" onclick="app.discardSavedExamSession()">Discard</button>
              </div>
            </div>
          `;
        }
      } catch (e) { /* ignore malformed */ }
    }

    // 2. Domain Study Guide Resume Card
    const allObjs = this.getAllObjectiveCodes();
    const totalObjs = allObjs.length || 28;
    const readCnt = allObjs.filter(o => this.studiedObjectives.has(o.code) || this.getObjectiveStatus(o.code) === "mastered").length;
    const masteredCnt = allObjs.filter(o => this.getObjectiveStatus(o.code) === "mastered").length;
    const bm = this.studyBookmark;

    cardsHTML += `
      <div class="resume-card guide-resume">
        <div class="resume-card-badge">${bm ? 'PICK UP WHERE YOU LEFT OFF' : 'GUIDED STUDY-TO-EXAM TRACK'}</div>
        <h3 class="resume-card-title">${bm ? `Objective ${bm.code}: ${bm.title}` : 'Start at Objective 1.1: Security Controls'}</h3>
        <p class="resume-card-meta">
          ${bm ? `Domain ${bm.domain}.0 Study Guide` : 'Recommended starting point'} &bull;
          <strong>${readCnt}/${totalObjs}</strong> Objectives Read &bull;
          <strong>${masteredCnt}/${totalObjs}</strong> Quiz-Mastered (&ge;80%)
        </p>
        <div class="resume-card-actions">
          <button class="btn-primary-action" onclick="app.resumeReadingBookmark()">
            ${bm ? `Continue Objective ${bm.code} →` : 'Start Domain 1.1 →'}
          </button>
          ${bm ? `<button class="btn-outline-sm" onclick="app.startObjectiveQuiz('${bm.code}')">⚡ Quiz ${bm.code}</button>` : ''}
        </div>
      </div>
    `;

    strip.innerHTML = cardsHTML;
  }

  getExamReadyGateStatus() {
    const allObjs = this.getAllObjectiveCodes();
    const totalObjs = allObjs.length || 28;
    const readCnt = allObjs.filter(o => this.studiedObjectives.has(o.code) || this.getObjectiveStatus(o.code) === "mastered").length;
    const masteredCnt = allObjs.filter(o => this.getObjectiveStatus(o.code) === "mastered").length;

    const totalAcros = (this.acronyms || []).length || 314;
    const acroMastered = this.acronymsMastered ? this.acronymsMastered.size : 0;
    const acroPct = Math.round((acroMastered / totalAcros) * 100);

    const passedFullMocks = (this.stats.attempts || []).filter(a => {
      const isMock = a.totalCount ? a.totalCount >= 60 : ['exam_a', 'exam_b', 'exam_c', 'exam_gibson_post', 'exam_polynko', 'random_exam'].includes(a.examId);
      return a.passed && isMock;
    }).length;

    const missedCnt = Object.keys(this.missedQuestions || {}).length;

    const checks = [
      {
        label: "Study Guide Reading Complete",
        detail: `${readCnt} / ${totalObjs} SY0-701 objectives read`,
        passed: readCnt >= totalObjs,
        btnText: "Open Guides",
        action: "app.resumeReadingBookmark()"
      },
      {
        label: "Objective Mini-Quizzes Passed (≥80%)",
        detail: `${masteredCnt} / ${totalObjs} objectives quiz-verified`,
        passed: masteredCnt >= totalObjs,
        btnText: "View Map",
        action: "app.switchTab('notes')"
      },
      {
        label: "Official Security+ Acronyms Mastered (≥80%)",
        detail: `${acroMastered} / ${totalAcros} acronyms (${acroPct}%)`,
        passed: acroPct >= 80,
        btnText: "Acronyms",
        action: "app.switchTab('acronyms')"
      },
      {
        label: "Full Timed Mocks Passed (≥60Q & ≥750/900)",
        detail: `${passedFullMocks} / 2 full simulations passed`,
        passed: passedFullMocks >= 2,
        btnText: "Launch 90Q",
        action: "app.startRandomExam(90)"
      },
      {
        label: "Missed Questions Bank Cleared (≤5 remaining)",
        detail: `${missedCnt} unrecovered missed questions`,
        passed: missedCnt <= 5,
        btnText: "Drill Missed",
        action: "app.drillMissedQuestions()"
      }
    ];

    const passedCount = checks.filter(c => c.passed).length;
    const blockers = checks.length - passedCount;
    return { checks, passedCount, totalCount: checks.length, blockers, ready: blockers === 0 };
  }

  renderExamReadyGate() {
    const gate = document.getElementById("exam-ready-gate-card");
    if (!gate) return;

    const { checks, blockers } = this.getExamReadyGateStatus();

    gate.innerHTML = `
      <div class="gate-header">
        <div>
          <h3 class="section-title" style="margin:0">Honest Exam-Ready Gate</h3>
          <span class="section-sub">All 5 readiness criteria must pass before booking your real Pearson VUE exam</span>
        </div>
        <span class="gate-status-pill ${blockers === 0 ? 'ready' : 'not-ready'}">
          ${blockers === 0 ? '✓ EXAM READY — BOOK WITH CONFIDENCE' : `⚠ NOT READY YET — ${blockers} Blocker${blockers > 1 ? 's' : ''} Remaining`}
        </span>
      </div>
      <div class="gate-checklist">
        ${checks.map(c => `
          <div class="gate-row ${c.passed ? 'passed' : ''}">
            <div class="gate-row-left">
              <span class="gate-check-icon">${c.passed ? '✓' : '○'}</span>
              <div>
                <div class="gate-row-title">${c.label}</div>
                <div class="gate-row-detail">${c.detail}</div>
              </div>
            </div>
            <button class="btn-outline-sm" onclick="${c.action}">${c.btnText} →</button>
          </div>
        `).join('')}
      </div>
    `;
  }

  // --- ANTI-MEMORIZATION & BACKUP HELPERS ---
  prioritizeUnseen(pool, unseenFirst = true) {
    if (!unseenFirst) {
      return [...pool].sort(() => 0.5 - Math.random());
    }
    const unseen = pool.filter(q => !this.seenMcqs.has(q.id)).sort(() => 0.5 - Math.random());
    const seen = pool.filter(q => this.seenMcqs.has(q.id)).sort(() => 0.5 - Math.random());
    return [...unseen, ...seen];
  }

  markQuestionSeen(qId) {
    if (!qId) return;
    this.seenMcqs.add(qId);
  }

  saveSeenMcqs() {
    localStorage.setItem("secplus_seen_mcqs", JSON.stringify([...this.seenMcqs]));
  }

  saveActiveExamSession() {
    if (!this.questions || this.questions.length === 0 || !this.currentExamId) return;
    const payload = {
      currentExamId: this.currentExamId,
      currentExamTitle: this.currentExamTitle,
      currentObjectiveQuizCode: this.currentObjectiveQuizCode,
      examMode: this.examMode,
      currentIndex: this.currentIndex,
      timerSeconds: this.timerSeconds,
      userAnswers: this.userAnswers,
      flagged: [...this.flagged],
      questionIds: this.questions.map(q => q.id),
      savedAt: new Date().toISOString()
    };
    try {
      localStorage.setItem("secplus_active_session", JSON.stringify(payload));
    } catch (err) {
      console.warn("Could not persist active session:", err);
    }
  }

  resumeSavedExamSession() {
    const raw = localStorage.getItem("secplus_active_session");
    if (!raw || !this.db) return;
    try {
      const sess = JSON.parse(raw);
      const qMap = new Map();
      (this.db.all_mcqs || []).forEach(q => qMap.set(q.id, q));
      (this.db.pbqs || []).forEach(p => qMap.set(p.id, p));

      const rebuilt = (sess.questionIds || []).map(id => qMap.get(id)).filter(Boolean);
      if (rebuilt.length === 0) {
        alert("Saved exam questions could not be matched in database.");
        this.discardSavedExamSession();
        return;
      }

      this.currentExamId = sess.currentExamId;
      this.currentExamTitle = sess.currentExamTitle || "Resumed Session";
      this.currentObjectiveQuizCode = sess.currentObjectiveQuizCode || null;
      this.examMode = sess.examMode || "vue_exam";
      this.questions = rebuilt;
      this.currentIndex = Math.min(sess.currentIndex || 0, rebuilt.length - 1);
      this.timerSeconds = Math.max(30, sess.timerSeconds || 600);
      this.userAnswers = sess.userAnswers || {};
      this.flagged = new Set(sess.flagged || []);
      this.isPaused = false;

      this.launchExamSession();
    } catch (err) {
      console.error("Failed to resume session:", err);
      this.discardSavedExamSession();
    }
  }

  discardSavedExamSession() {
    localStorage.removeItem("secplus_active_session");
    this.renderDashboardStats();
  }

  exportProgressBackup() {
    const backup = {
      app: "OpenSecPlus",
      version: "2.0",
      exportedAt: new Date().toISOString(),
      data: {}
    };
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith("secplus_")) {
        backup.data[key] = localStorage.getItem(key);
      }
    }
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const dateStr = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `opensecplus-backup-${dateStr}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  importProgressBackup(inputEl) {
    const file = inputEl && inputEl.files ? inputEl.files[0] : null;
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const parsed = JSON.parse(e.target.result);
        if (!parsed || parsed.app !== "OpenSecPlus" || typeof parsed.data !== "object") {
          alert("Invalid backup file. Please select an OpenSecPlus .json backup.");
          return;
        }
        Object.entries(parsed.data).forEach(([k, v]) => {
          if (k.startsWith("secplus_") && typeof v === "string") {
            localStorage.setItem(k, v);
          }
        });
        // Reload in-memory state cleanly
        this.stats = this.loadStats();
        this.missedQuestions = this.loadMissedQuestions();
        this.acronymsMastered = new Set(JSON.parse(localStorage.getItem("secplus_acro_mastered") || "[]"));
        this.studiedObjectives = new Set(JSON.parse(localStorage.getItem("secplus_studied_objectives") || "[]"));
        this.checkedSubtopics = new Set(JSON.parse(localStorage.getItem("secplus_checked_subtopics") || "[]"));
        this.objectiveQuizzes = JSON.parse(localStorage.getItem("secplus_objective_quizzes") || "{}");
        this.studyBookmark = JSON.parse(localStorage.getItem("secplus_study_bookmark") || "null");
        this.seenMcqs = new Set(JSON.parse(localStorage.getItem("secplus_seen_mcqs") || "[]"));
        this.srsSchedule = this.loadSRSSchedule();
        this.studyPlanState = this.loadStudyPlanState();
        this.dailyStudyLog = this.loadDailyStudyLog();
        this.reviewedCheatsheets = new Set(JSON.parse(localStorage.getItem("secplus_reviewed_cheatsheets") || "[]"));
        this.completedPbqs = new Set(JSON.parse(localStorage.getItem("secplus_completed_pbqs") || "[]"));

        this.applySavedAcronymState();
        this.renderDashboardStats();
        this.renderStudyPlanView();
        this.renderSRSHub();
        this.renderAcronymFlashcard();
        this.renderMissedBank();
        this.selectDomainNotes(this.studyBookmark ? this.studyBookmark.domain : this.currentDomainNote);
        this.refreshProgressDisplays();
        alert("Progress backup restored successfully!");
      } catch (err) {
        console.error("Import error:", err);
        alert("Could not parse the selected backup file.");
      } finally {
        inputEl.value = "";
      }
    };
    reader.readAsText(file);
  }

  // --- EXAM LAUNCHERS ---
  startExam(examKey) {
    if (!this.db || !this.db.exams[examKey]) {
      alert("Exam not found in database.");
      return;
    }

    const examData = this.db.exams[examKey];
    this.currentExamId = examKey;
    this.currentObjectiveQuizCode = null;
    this.currentExamTitle = examData.title;
    this.questions = JSON.parse(JSON.stringify(examData.questions));
    this.currentIndex = 0;
    this.userAnswers = {};
    this.flagged.clear();
    this.timerSeconds = (examData.duration_minutes || 90) * 60;
    this.isPaused = false;
    this.examMode = "vue_exam";

    this.launchExamSession();
  }

  startRandomExam(size = 90) {
    if (!this.db || !this.db.all_mcqs) return;
    this.currentExamId = "random_exam";
    this.currentObjectiveQuizCode = null;
    this.currentExamTitle = `CompTIA Security+ Dynamic Exam (${size} Questions)`;
    this.examMode = "vue_exam";

    const unseenEl = document.getElementById("random-unseen-only");
    const unseenFirst = unseenEl ? unseenEl.checked : true;

    const dWeights = { 1: 0.12, 2: 0.22, 3: 0.18, 4: 0.28, 5: 0.20 };
    const domainBuckets = { 1: [], 2: [], 3: [], 4: [], 5: [] };

    this.db.all_mcqs.forEach(q => {
      const d = q.domain || 1;
      if (domainBuckets[d]) domainBuckets[d].push(q);
    });

    let selected = [];

    // Include 2-3 PBQs if full mock
    if (size >= 60 && this.db.pbqs && this.db.pbqs.length > 0) {
      const orderedPbqs = this.prioritizeUnseen(this.db.pbqs, unseenFirst);
      selected.push(...orderedPbqs.slice(0, 3));
    }

    const remainingCount = size - selected.length;
    for (let d = 1; d <= 5; d++) {
      const quota = Math.round(remainingCount * dWeights[d]);
      const pool = this.prioritizeUnseen(domainBuckets[d], unseenFirst);
      selected.push(...pool.slice(0, quota));
    }

    if (selected.length < size) {
      const remainingPool = this.db.all_mcqs.filter(q => !selected.some(s => s.id === q.id));
      const extra = this.prioritizeUnseen(remainingPool, unseenFirst);
      selected.push(...extra.slice(0, size - selected.length));
    } else if (selected.length > size) {
      selected = selected.slice(0, size);
    }

    const pbqs = selected.filter(q => q.items);
    const mcqs = selected.filter(q => !q.items).sort(() => 0.5 - Math.random());
    this.questions = [...pbqs, ...mcqs];

    this.currentIndex = 0;
    this.userAnswers = {};
    this.flagged.clear();
    this.timerSeconds = size * 60;
    this.isPaused = false;

    this.launchExamSession();
  }

  startObjectiveQuiz(objCode) {
    if (!this.db || !this.db.all_mcqs) return;
    const objRe = new RegExp(`\\b${objCode.replace('.', '\\.')}\\b`);
    let pool = this.db.all_mcqs.filter(q => objRe.test(String(q.objective || "")));

    if (pool.length === 0) {
      const d = parseInt(objCode.split('.')[0]) || 1;
      pool = this.db.all_mcqs.filter(q => q.domain === d);
    }

    const ordered = this.prioritizeUnseen(pool, true);
    const quizSize = Math.min(10, ordered.length);

    this.questions = ordered.slice(0, quizSize);
    this.currentExamId = `obj_${objCode}`;
    this.currentObjectiveQuizCode = objCode;
    this.currentExamTitle = `Objective ${objCode} Mastery Check (${quizSize} Qs • Pass ≥80%)`;
    this.currentIndex = 0;
    this.userAnswers = {};
    this.flagged.clear();
    this.timerSeconds = quizSize * 90;
    this.isPaused = false;
    this.examMode = "study_drill";

    this.launchExamSession();
  }

  startDomainDrill(domainNum) {
    document.getElementById("drill-domain-select").value = domainNum.toString();
    this.switchTab("drills");
  }

  launchCustomDrill() {
    const domainVal = document.getElementById("drill-domain-select").value;
    const size = parseInt(document.getElementById("drill-size-select").value);
    const mode = document.getElementById("drill-mode-select").value;
    const unseenEl = document.getElementById("drill-unseen-only");
    const unseenFirst = unseenEl ? unseenEl.checked : true;

    let pool = [];
    if (domainVal === "all") {
      pool = [...this.db.all_mcqs];
    } else {
      const d = parseInt(domainVal);
      pool = this.db.all_mcqs.filter(q => q.domain === d);
    }

    if (pool.length === 0) {
      alert("No questions found for the selected domain.");
      return;
    }

    const ordered = this.prioritizeUnseen(pool, unseenFirst);
    this.questions = ordered.slice(0, size);
    this.currentExamId = `drill_d${domainVal}`;
    this.currentObjectiveQuizCode = null;
    this.currentExamTitle = domainVal === "all" ? `Mixed Domain Drill (${this.questions.length} Qs)` : `Domain ${domainVal} Targeted Drill (${this.questions.length} Qs)`;
    this.currentIndex = 0;
    this.userAnswers = {};
    this.flagged.clear();
    this.timerSeconds = this.questions.length * 90;
    this.isPaused = false;
    this.examMode = mode === "study" ? "study_drill" : "vue_exam";

    this.launchExamSession();
  }

  drillMissedQuestions() {
    const missedIds = Object.keys(this.missedQuestions);
    if (missedIds.length === 0) {
      alert("No missed questions in your bank! Outstanding!");
      return;
    }

    const pool = [];
    missedIds.forEach(id => {
      const q = this.db.all_mcqs.find(m => m.id === id) || (this.db.pbqs || []).find(p => p.id === id);
      if (q) pool.push(q);
    });

    if (pool.length === 0) {
      alert("Missed questions could not be found in active database.");
      return;
    }

    pool.sort(() => 0.5 - Math.random());
    this.questions = pool;
    this.currentExamId = "missed_drill";
    this.currentObjectiveQuizCode = null;
    this.currentExamTitle = `Missed Questions Recovery Drill (${pool.length} Qs)`;
    this.currentIndex = 0;
    this.userAnswers = {};
    this.flagged.clear();
    this.timerSeconds = pool.length * 90;
    this.isPaused = false;
    this.examMode = "study_drill";

    this.launchExamSession();
  }

  launchExamSession() {
    const vueBar = document.getElementById("vue-exam-bar");
    vueBar.classList.remove("hidden");
    document.querySelector(".vue-exam-title").innerText = this.currentExamTitle;

    const checkBtn = document.getElementById("exam-instant-check-btn");
    if (this.examMode === "study_drill") {
      checkBtn.classList.remove("hidden");
    } else {
      checkBtn.classList.add("hidden");
    }

    this.switchTab("exam");
    this.examStartedAtMs = Date.now();
    this.startTimer();
    this.saveActiveExamSession();
    this.renderCurrentQuestion();
  }

  // --- TIMER ---
  startTimer() {
    clearInterval(this.timerInterval);
    this.updateTimerDisplay();

    this.timerInterval = setInterval(() => {
      if (!this.isPaused) {
        this.timerSeconds--;
        this.updateTimerDisplay();
        if (this.timerSeconds > 0 && this.timerSeconds % 5 === 0) {
          this.saveActiveExamSession();
        }

        if (this.timerSeconds <= 0) {
          clearInterval(this.timerInterval);
          alert("Time has expired! Submitting your exam for grading now.");
          this.submitExamForGrading();
        }
      }
    }, 1000);
  }

  updateTimerDisplay() {
    const mins = Math.floor(this.timerSeconds / 60);
    const secs = this.timerSeconds % 60;
    const str = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    const el = document.getElementById("vue-timer");
    if (el) {
      el.innerText = str;
      if (this.timerSeconds <= 300) {
        el.style.color = "var(--accent-red)";
      } else {
        el.style.color = "#38bdf8";
      }
    }
  }

  togglePauseTimer() {
    this.isPaused = !this.isPaused;
    const btn = document.getElementById("exam-pause-btn");
    btn.innerText = this.isPaused ? "▶" : "⏸";
    btn.title = this.isPaused ? "Resume Timer" : "Pause Timer";
  }

  // --- FORMAT QUESTION STEM WITH TERMINAL LOGS & BULLETS ---
  escapeHTML(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  formatExplanationHTML(explanation) {
    const raw = String(explanation || "").replace(/\r\n/g, "\n").trim();
    if (!raw) return "";

    const joinSoftLines = (block) => {
      return block
        .split(/\n{2,}/)
        .map(p => p.split("\n").map(l => l.trim()).filter(Boolean).join(" "))
        .filter(Boolean);
    };

    const splitRe = /\n\s*(The incorrect answers:|Why the wrong choices & common traps fail:)\s*\n/i;
    const match = raw.match(splitRe);

    if (!match) {
      const paras = joinSoftLines(raw);
      return `<div class="exp-correct-block">${paras.map(p => `<p class="exp-correct-para">${this.escapeHTML(p)}</p>`).join("")}</div>`;
    }

    const correctRaw = raw.slice(0, match.index).trim();
    const headingRaw = match[1].trim();
    const distRaw = raw.slice(match.index + match[0].length).trim();
    const isPbqTraps = /^why the wrong choices/i.test(headingRaw);

    // Format correct answer section (bold leading "A. Label" line if present in A/B/C banks)
    const cLines = correctRaw.split("\n").map(l => l.trim()).filter(Boolean);
    let correctHTML = "";
    if (cLines.length > 1 && /^[A-F](?:\s+and\s+[A-F])?\.\s+/.test(cLines[0])) {
      correctHTML = `<div class="exp-correct-lead">${this.escapeHTML(cLines[0])}</div><p class="exp-correct-para">${this.escapeHTML(cLines.slice(1).join(" "))}</p>`;
    } else {
      const paras = joinSoftLines(correctRaw);
      correctHTML = paras.map(p => `<p class="exp-correct-para">${this.escapeHTML(p)}</p>`).join("");
    }

    // Parse distractor / trap items
    const items = [];
    if (isPbqTraps) {
      const lines = distRaw.split("\n").map(l => l.trim()).filter(Boolean);
      let current = "";
      for (const line of lines) {
        if (/^[•\-]\s+/.test(line)) {
          if (current) items.push({ type: "trap", text: current });
          current = line.replace(/^[•\-]\s+/, "").trim();
        } else {
          current = current ? `${current} ${line}` : line;
        }
      }
      if (current) items.push({ type: "trap", text: current });
    } else {
      const lines = distRaw.split("\n").map(l => l.trim()).filter(Boolean);
      let current = null;
      for (const line of lines) {
        const optMatch = line.match(/^([A-F])\.\s+(.+)$/);
        if (optMatch) {
          if (current) items.push(current);
          current = { type: "opt", letter: optMatch[1], title: optMatch[2].trim(), bodyLines: [] };
        } else if (current) {
          current.bodyLines.push(line);
        } else {
          items.push({ type: "trap", text: line });
        }
      }
      if (current) items.push(current);
    }

    let listHTML = "";
    if (items.length === 0) {
      listHTML = `<p class="exp-correct-para">${this.escapeHTML(distRaw)}</p>`;
    } else {
      const liParts = items.map(it => {
        if (it.type === "opt") {
          const desc = it.bodyLines.join(" ").trim();
          return `<li class="exp-distractor-item">
            <span class="exp-distractor-head"><span class="exp-opt-badge">${this.escapeHTML(it.letter)}</span><span class="exp-distractor-label">${this.escapeHTML(it.title)}</span></span>
            ${desc ? `<span class="exp-distractor-text">${this.escapeHTML(desc)}</span>` : ""}
          </li>`;
        }
        const colonIdx = it.text.indexOf(": ");
        if (colonIdx > 0 && colonIdx < 95) {
          const lbl = it.text.slice(0, colonIdx);
          const rest = it.text.slice(colonIdx + 2);
          return `<li class="exp-distractor-item exp-trap-item"><span class="exp-distractor-label">${this.escapeHTML(lbl)}:</span> <span class="exp-distractor-text">${this.escapeHTML(rest)}</span></li>`;
        }
        return `<li class="exp-distractor-item exp-trap-item"><span class="exp-distractor-text">${this.escapeHTML(it.text)}</span></li>`;
      });
      listHTML = `<ul class="exp-distractor-list">${liParts.join("")}</ul>`;
    }

    const sectionTitle = isPbqTraps
      ? "Why the wrong choices & common traps fail"
      : "Why the wrong answers fail";

    return `<div class="exp-correct-block">${correctHTML}</div>
      <div class="exp-distractors-box${isPbqTraps ? " is-pbq-traps" : ""}">
        <div class="exp-distractors-title">${this.escapeHTML(sectionTitle)}</div>
        ${listHTML}
      </div>`;
  }

  formatStemHTML(stem) {
    if (!stem) return "";

    const lines = stem.split('\n');
    let html = "";
    let inLogBlock = false;
    let logBuffer = [];
    let bulletBuffer = [];

    const flushLog = () => {
      if (logBuffer.length > 0) {
        const safeCode = logBuffer.map(l => this.escapeHTML(l)).join('\n');
        html += `
          <div class="terminal-card">
            <div class="terminal-header">
              <div class="terminal-dots">
                <span class="red"></span>
                <span class="yellow"></span>
                <span class="green"></span>
              </div>
              <span class="terminal-title">SECURITY EVENT LOG / CONFIG EXHIBIT</span>
              <span class="terminal-badge">SYS/NET</span>
            </div>
            <pre class="terminal-body"><code>${safeCode}</code></pre>
          </div>
        `;
        logBuffer = [];
      }
      inLogBlock = false;
    };

    const flushBullets = () => {
      if (bulletBuffer.length > 0) {
        html += `
          <ul class="q-stem-bullet-list">
            ${bulletBuffer.map(b => `
              <li class="q-stem-bullet-item">
                <span class="bullet-dot">▪</span>
                <span>${b}</span>
              </li>
            `).join('')}
          </ul>
        `;
        bulletBuffer = [];
      }
    };

    const logStartRegex = /^(ALERT\b|UTC\s+\d+|20\d{2}-\d{2}-\d{2}\b|FIM-ALERT\b|IPS-ACTION\b|Filesystem\b|\/dev\/|Frame\s+\d+|Ethernet\s+II\b|Internet\s+Protocol\b|Transmission\s+Control\b|Application\s+Data\b|Rule\s+#|URL\/|User\s+Agent:|Detail:|Gateway\s+Anti-Virus\b|Method\s+(GET|POST|PUT|DELETE)|SELECT\s+\*\s+FROM\b|USER\d+['"]|Wireless\s+Mode:|IP\s+Address|Firmware\s+Version:|Encryption\s+Security:|File:|Hash:|Status\s+Update\b|Pushed\b|NET::|Your\s+connection\s+is\s+not\s+private|https?:\/\/|GET\s+|POST\s+|PUT\s+|DELETE\s+|--\s+--\s+--|Radius\s+Server:|Root\s+CA:|Proto:|Alert:|-+\s*Host\s+IP\b)/i;
    const proseBoundaryRegex = /^(Which|What|How|Why|Based on|Select|Choose|\(Select|\(Choose|After submitting|Checking the logs|However,|The access point|Your organization|During|If |When )/i;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) {
        flushLog();
        flushBullets();
        continue;
      }

      const isExplicitLogStart = logStartRegex.test(line) ||
        (/^\d+\.\d+\.\d+\.\d+\b/.test(line) && !line.endsWith("?")) ||
        (/\d+\.\d+\.\d+\.\d+.*?(->|:\d+)/.test(line) && !line.includes("?"));

      const isBulletLine = /^([•–\*]|\d+\.)\s+/.test(line) || (/^-\s+/.test(line) && !line.startsWith("- Host IP"));

      if (isExplicitLogStart) {
        flushBullets();
        inLogBlock = true;
        logBuffer.push(line);
      } else if (inLogBlock) {
        // Stay inside the log/exhibit block until a prose question/sentence boundary or bullet appears
        if (proseBoundaryRegex.test(line) || (isBulletLine && bulletBuffer.length > 0)) {
          flushLog();
          if (isBulletLine) {
            bulletBuffer.push(line.replace(/^[•–\-\*]\s+|\d+\.\s+/, ''));
          } else {
            html += `<p class="q-stem-paragraph">${this.escapeHTML(line)}</p>`;
          }
        } else {
          logBuffer.push(line);
        }
      } else if (isBulletLine) {
        flushLog();
        bulletBuffer.push(line.replace(/^[•–\-\*]\s+|\d+\.\s+/, ''));
      } else {
        flushLog();
        flushBullets();
        html += `<p class="q-stem-paragraph">${this.escapeHTML(line)}</p>`;
      }
    }

    flushLog();
    flushBullets();

    return html;
  }

  // --- CURRENT QUESTION RENDERING ---
  renderCurrentQuestion() {
    const q = this.questions[this.currentIndex];
    if (!q) return;

    // Counter & Badges
    document.getElementById("vue-q-current").innerText = this.currentIndex + 1;
    document.getElementById("vue-q-total").innerText = this.questions.length;
    document.getElementById("exam-q-badge").innerText = `Question ${this.currentIndex + 1} of ${this.questions.length}`;

    const dTag = document.getElementById("exam-q-domain");
    dTag.innerText = `Domain ${q.domain || 1}.0`;

    // Flag checkbox sync
    const isFlagged = this.flagged.has(q.id);
    const cb = document.getElementById("vue-flag-checkbox");
    if (cb) cb.checked = isFlagged;

    // Hide instant feedback initially
    const feedbackBox = document.getElementById("instant-feedback-card");
    feedbackBox.classList.add("hidden");

    // Render formatted stem with terminal logs
    const stemBox = document.getElementById("exam-q-stem-box");
    stemBox.innerHTML = this.formatStemHTML(q.stem || q.title);

    const isPBQ = !!q.items;
    const qTypeBadge = document.getElementById("exam-q-type");
    const multiHint = document.getElementById("exam-multi-select-hint");
    const optionsContainer = document.getElementById("exam-options-container");
    const pbqContainer = document.getElementById("exam-pbq-container");

    if (isPBQ) {
      qTypeBadge.innerText = "Performance-Based Question (PBQ)";
      qTypeBadge.style.background = "rgba(139, 92, 246, 0.2)";
      qTypeBadge.style.color = "#c4b5fd";
      multiHint.classList.add("hidden");
      optionsContainer.classList.add("hidden");
      pbqContainer.classList.remove("hidden");
      this.renderPBQQuestion(q);
    } else {
      // Reliable multi-select detection
      const requiredCount = q.requiredCount || (q.correct && q.correct.length > 1 ? q.correct.length : 1);
      const isMulti = q.isMulti || requiredCount > 1;

      if (isMulti) {
        qTypeBadge.innerText = `Multi-Select (${requiredCount} Answers)`;
        qTypeBadge.style.background = "rgba(245, 158, 11, 0.2)";
        qTypeBadge.style.color = "#fbbf24";

        const currentAns = this.userAnswers[q.id] || [];
        multiHint.innerHTML = `
          <span>⚠️ <strong>Multi-Select Question:</strong> Please select <strong>${requiredCount} options</strong>.</span>
          <span class="multi-select-counter">${currentAns.length} of ${requiredCount} selected</span>
        `;
        multiHint.classList.remove("hidden");
      } else {
        qTypeBadge.innerText = "Single Choice";
        qTypeBadge.style.background = "rgba(59, 130, 246, 0.15)";
        qTypeBadge.style.color = "var(--accent-blue)";
        multiHint.classList.add("hidden");
      }

      optionsContainer.classList.remove("hidden");
      pbqContainer.classList.add("hidden");
      this.renderMCQQuestion(q, isMulti, requiredCount);
    }

    // Live progress
    const answeredCount = Object.keys(this.userAnswers).length;
    const progressPct = Math.round((answeredCount / this.questions.length) * 100);
    document.getElementById("exam-live-progress").style.width = `${progressPct}%`;
    document.getElementById("exam-progress-text").innerText = `${answeredCount} / ${this.questions.length} Answered`;

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  renderMCQQuestion(q, isMulti, requiredCount) {
    const container = document.getElementById("exam-options-container");
    container.innerHTML = "";

    const currentAnswer = this.userAnswers[q.id] || [];

    q.options.forEach(opt => {
      const item = document.createElement("div");
      item.className = `option-item ${isMulti ? 'multi-choice' : 'single-choice'}`;
      item.dataset.letter = opt.letter;
      const isSelected = currentAnswer.includes(opt.letter);
      if (isSelected) item.classList.add("selected");

      const badgeContent = isMulti ? (isSelected ? "✓" : opt.letter) : opt.letter;

      item.innerHTML = `
        <div class="option-letter-badge">${badgeContent}</div>
        <div class="option-text">${opt.text}</div>
      `;

      item.addEventListener("click", () => {
        this.selectOption(opt.letter);
      });

      container.appendChild(item);
    });
  }

  selectOption(letter) {
    const q = this.questions[this.currentIndex];
    const requiredCount = q.requiredCount || (q.correct && q.correct.length > 1 ? q.correct.length : 1);
    const isMulti = q.isMulti || requiredCount > 1;

    if (isMulti) {
      let cur = this.userAnswers[q.id] ? [...this.userAnswers[q.id]] : [];

      if (cur.includes(letter)) {
        // Toggle off
        cur = cur.filter(l => l !== letter);
      } else {
        // Add option
        if (cur.length < requiredCount) {
          cur.push(letter);
        } else {
          // If already at required count, replace the first selected option
          cur.shift();
          cur.push(letter);
        }
      }

      if (cur.length > 0) {
        this.userAnswers[q.id] = cur;
      } else {
        delete this.userAnswers[q.id];
      }
    } else {
      // Single choice
      this.userAnswers[q.id] = [letter];
    }

    this.saveActiveExamSession();

    // Update option selection UI, multi-select counter, and progress bar in-place (no scroll jump!)
    const currentAnswer = this.userAnswers[q.id] || [];
    document.querySelectorAll("#exam-options-container .option-item").forEach(itemEl => {
      const optLetter = itemEl.dataset.letter;
      const isSel = currentAnswer.includes(optLetter);
      itemEl.classList.toggle("selected", isSel);
      const badge = itemEl.querySelector(".option-letter-badge");
      if (badge) {
        badge.innerText = isMulti ? (isSel ? "✓" : optLetter) : optLetter;
      }
    });

    if (isMulti) {
      const counter = document.querySelector("#exam-multi-select-hint .multi-select-counter");
      if (counter) {
        counter.innerText = `${currentAnswer.length} of ${requiredCount} selected`;
      }
    }

    const answeredCount = Object.keys(this.userAnswers).length;
    const progressPct = Math.round((answeredCount / this.questions.length) * 100);
    const bar = document.getElementById("exam-live-progress");
    if (bar) bar.style.width = `${progressPct}%`;
    const progTxt = document.getElementById("exam-progress-text");
    if (progTxt) progTxt.innerText = `${answeredCount} / ${this.questions.length} Answered`;
  }

  renderPBQQuestion(q) {
    const container = document.getElementById("exam-pbq-container");
    container.innerHTML = "";

    const currentAnswerMap = this.userAnswers[q.id] || {};

    const scenarioBox = document.createElement("div");
    scenarioBox.className = "pbq-scenario-box";
    scenarioBox.innerText = q.scenario;
    container.appendChild(scenarioBox);

    const table = document.createElement("table");
    table.className = "pbq-items-table";
    table.innerHTML = `
      <thead>
        <tr>
          <th style="width: 55%">Prompt / Configuration Item</th>
          <th style="width: 45%">Select Security Configuration</th>
        </tr>
      </thead>
      <tbody>
        ${q.items.map((item, idx) => `
          <tr>
            <td><strong>Item ${idx + 1}:</strong> ${item.prompt}</td>
            <td>
              <select class="pbq-select" data-idx="${idx}">
                <option value="">-- Choose Option --</option>
                ${q.options.map(opt => `
                  <option value="${opt}" ${currentAnswerMap[idx] === opt ? 'selected' : ''}>${opt}</option>
                `).join('')}
              </select>
            </td>
          </tr>
        `).join('')}
      </tbody>
    `;

    container.appendChild(table);

    table.querySelectorAll(".pbq-select").forEach(sel => {
      sel.addEventListener("change", (e) => {
        const idx = e.target.dataset.idx;
        const val = e.target.value;
        if (!this.userAnswers[q.id]) this.userAnswers[q.id] = {};
        if (val) {
          this.userAnswers[q.id][idx] = val;
        } else {
          delete this.userAnswers[q.id][idx];
        }

        const answeredCount = Object.keys(this.userAnswers).length;
        const progressPct = Math.round((answeredCount / this.questions.length) * 100);
        document.getElementById("exam-live-progress").style.width = `${progressPct}%`;
        document.getElementById("exam-progress-text").innerText = `${answeredCount} / ${this.questions.length} Answered`;
        this.saveActiveExamSession();
      });
    });
  }

  toggleFlag(isFlagged) {
    const q = this.questions[this.currentIndex];
    if (isFlagged) {
      this.flagged.add(q.id);
    } else {
      this.flagged.delete(q.id);
    }
    const cb = document.getElementById("vue-flag-checkbox");
    if (cb) cb.checked = isFlagged;
    this.saveActiveExamSession();
  }

  prevQuestion() {
    if (this.currentIndex > 0) {
      this.currentIndex--;
      this.saveActiveExamSession();
      this.renderCurrentQuestion();
    }
  }

  nextQuestion() {
    if (this.currentIndex < this.questions.length - 1) {
      this.currentIndex++;
      this.saveActiveExamSession();
      this.renderCurrentQuestion();
    } else {
      this.saveActiveExamSession();
      this.openReviewScreen();
    }
  }

  // Study mode instant check
  checkInstantAnswer() {
    const q = this.questions[this.currentIndex];
    const isPBQ = !!q.items;
    const feedbackBox = document.getElementById("instant-feedback-card");
    const verdictBadge = document.getElementById("feedback-verdict-badge");
    const objTag = document.getElementById("feedback-obj-tag");
    const expText = document.getElementById("feedback-explanation-text");

    let isCorrect = false;

    if (isPBQ) {
      const userMap = this.userAnswers[q.id] || {};
      let allMatch = true;
      const selects = document.querySelectorAll("#exam-pbq-container .pbq-select");
      q.items.forEach((it, idx) => {
        const isRowMatch = userMap[idx] === it.answer;
        if (!isRowMatch) allMatch = false;
        const sel = selects[idx];
        if (sel) {
          sel.style.borderColor = isRowMatch ? "var(--accent-green)" : "var(--accent-red)";
          sel.style.backgroundColor = isRowMatch ? "rgba(16, 185, 129, 0.12)" : "rgba(239, 68, 68, 0.12)";
          let hint = sel.parentElement.querySelector(".pbq-inline-hint");
          if (hint) hint.remove();
          if (!isRowMatch) {
            hint = document.createElement("div");
            hint.className = "pbq-inline-hint";
            hint.style.cssText = "font-size:0.78rem; color:var(--accent-green); margin-top:4px; font-weight:600;";
            hint.innerText = `Correct: ${it.answer}`;
            sel.parentElement.appendChild(hint);
          }
        }
      });
      isCorrect = allMatch && Object.keys(userMap).length === q.items.length;
    } else {
      const userList = this.userAnswers[q.id] || [];
      const userAns = [...userList].sort().join(',');
      const correctAns = (q.correct || []).slice().sort().join(',');
      isCorrect = userAns === correctAns && userAns.length > 0;

      const items = document.querySelectorAll("#exam-options-container .option-item");
      items.forEach(it => {
        const letter = it.dataset.letter || it.querySelector(".option-letter-badge").innerText.trim();
        if (q.correct.includes(letter)) {
          it.style.borderColor = "var(--accent-green)";
          it.style.background = "rgba(16, 185, 129, 0.2)";
        } else if (userList.includes(letter)) {
          it.style.borderColor = "var(--accent-red)";
          it.style.background = "rgba(239, 68, 68, 0.2)";
        }
      });
    }

    verdictBadge.innerText = isCorrect ? (isPBQ ? "✓ Correct — PBQ Recorded!" : "✓ Correct") : "✗ Incorrect";
    verdictBadge.className = `verdict-badge ${isCorrect ? 'correct' : 'incorrect'}`;
    objTag.innerText = q.objective || "CompTIA SY0-701";
    expText.innerHTML = this.formatExplanationHTML(q.explanation);
    feedbackBox.classList.remove("hidden");

    this.markQuestionSeen(q.id);
    this.saveSeenMcqs();

    if (isCorrect) {
      let stateChanged = false;
      if (this.missedQuestions[q.id]) {
        delete this.missedQuestions[q.id];
        this.saveMissedQuestions();
        stateChanged = true;
      }
      if (isPBQ) {
        this.completedPbqs.add(q.id);
        try {
          localStorage.setItem("secplus_completed_pbqs", JSON.stringify([...this.completedPbqs]));
        } catch (e) { /* ignore */ }
        stateChanged = true;
      } else {
        this.recordSRSReview("mcqs", q.id, "good");
      }
      if (stateChanged) this.refreshProgressDisplays();
    } else {
      this.missedQuestions[q.id] = {
        stem: q.stem || q.title,
        domain: q.domain || 1,
        source: q.source || "Drill",
        explanation: q.explanation
      };
      this.saveMissedQuestions();
      if (!isPBQ) this.recordSRSReview("mcqs", q.id, "again");
      this.refreshProgressDisplays();
    }
  }

  // --- REVIEW GRID SCREEN ---
  openReviewScreen() {
    this.switchTab("review-grid");
    this.renderReviewGrid("all");
  }

  renderReviewGrid(filter = "all") {
    const grid = document.getElementById("review-grid-items");
    grid.innerHTML = "";

    let answeredCnt = 0;
    let unansweredCnt = 0;
    let flaggedCnt = this.flagged.size;

    this.questions.forEach((q, idx) => {
      const hasAnswer = this.userAnswers[q.id] !== undefined && Object.keys(this.userAnswers[q.id]).length > 0;
      const isFlagged = this.flagged.has(q.id);

      if (hasAnswer) answeredCnt++;
      else unansweredCnt++;

      if (filter === "unanswered" && hasAnswer) return;
      if (filter === "flagged" && !isFlagged) return;

      const btn = document.createElement("button");
      btn.className = "grid-q-btn";
      if (hasAnswer) btn.classList.add("answered");
      if (isFlagged) btn.classList.add("flagged");

      btn.innerHTML = `<span>Q${idx + 1}</span>`;
      btn.addEventListener("click", () => {
        this.currentIndex = idx;
        this.switchTab("exam");
        this.renderCurrentQuestion();
      });

      grid.appendChild(btn);
    });

    document.getElementById("count-answered").innerText = answeredCnt;
    document.getElementById("count-unanswered").innerText = unansweredCnt;
    document.getElementById("count-flagged").innerText = flaggedCnt;
  }

  returnToActiveExam() {
    this.switchTab("exam");
    this.renderCurrentQuestion();
  }

  // --- SUBMIT & SCORING ---
  submitExamForGrading() {
    clearInterval(this.timerInterval);
    localStorage.removeItem("secplus_active_session");

    let correctCount = 0;
    const totalCount = this.questions.length;
    const domainScores = { 1: { c: 0, t: 0 }, 2: { c: 0, t: 0 }, 3: { c: 0, t: 0 }, 4: { c: 0, t: 0 }, 5: { c: 0, t: 0 } };

    const gradedResults = [];

    this.questions.forEach((q, idx) => {
      this.markQuestionSeen(q.id);
      const d = q.domain || 1;
      if (!domainScores[d]) domainScores[d] = { c: 0, t: 0 };
      domainScores[d].t++;

      let isCorrect = false;
      const isPBQ = !!q.items;

      if (isPBQ) {
        const userMap = this.userAnswers[q.id] || {};
        let matches = 0;
        q.items.forEach((it, i) => {
          if (userMap[i] === it.answer) matches++;
        });
        isCorrect = matches === q.items.length;
        if (isCorrect) correctCount++;
      } else {
        const userAns = (this.userAnswers[q.id] || []).sort().join(',');
        const correctAns = (q.correct || []).sort().join(',');
        isCorrect = userAns === correctAns && userAns.length > 0;
        if (isCorrect) correctCount++;
      }

      if (isCorrect) {
        domainScores[d].c++;
        delete this.missedQuestions[q.id];
        if (isPBQ) {
          this.completedPbqs.add(q.id);
        }
      } else {
        this.missedQuestions[q.id] = {
          stem: q.stem || q.title,
          domain: d,
          source: q.source || this.currentExamTitle,
          explanation: q.explanation
        };
      }

      if (!isPBQ) {
        this.recordSRSReview("mcqs", q.id, isCorrect ? "good" : "again");
      }

      gradedResults.push({
        qIndex: idx + 1,
        question: q,
        userAnswer: this.userAnswers[q.id] || [],
        isCorrect: isCorrect,
        isFlagged: this.flagged.has(q.id)
      });
    });

    this.saveMissedQuestions();
    this.saveSeenMcqs();
    try {
      localStorage.setItem("secplus_completed_pbqs", JSON.stringify([...this.completedPbqs]));
    } catch (e) { /* ignore */ }
    if (this.examStartedAtMs) {
      const elapsedSec = Math.min(7200, Math.max(15, Math.round((Date.now() - this.examStartedAtMs) / 1000)));
      this.logStudySeconds(elapsedSec);
      this.examStartedAtMs = null;
    }
    if (this.currentExamId === "srs_due_review") this.recordPlanAutoEvent("srs");
    else if (this.currentExamId === "smart_interleaved") this.recordPlanAutoEvent("interleaved");
    else if (this.currentExamId === "missed_drill") this.recordPlanAutoEvent("missed");

    const rawPct = Math.round((correctCount / totalCount) * 100);
    const scaledScore = Math.round(100 + ((correctCount / totalCount) * 800));
    const passed = scaledScore >= 750;

    // Record exact-objective mini-quiz mastery if applicable
    if (this.currentExamId && this.currentExamId.startsWith("obj_")) {
      const code = this.currentExamId.replace("obj_", "");
      const prev = this.objectiveQuizzes[code] || { bestPct: 0, attempts: 0 };
      this.objectiveQuizzes[code] = {
        bestPct: Math.max(prev.bestPct || 0, rawPct),
        attempts: (prev.attempts || 0) + 1,
        lastDate: new Date().toISOString()
      };
      localStorage.setItem("secplus_objective_quizzes", JSON.stringify(this.objectiveQuizzes));
      if (rawPct >= 80) {
        this.studiedObjectives.add(code);
        localStorage.setItem("secplus_studied_objectives", JSON.stringify([...this.studiedObjectives]));
      }
      this.recordSRSReview("objectives", code, rawPct >= 80 ? "good" : "again");
    }

    // Update stats
    this.stats.totalAnswered += totalCount;
    for (let d = 1; d <= 5; d++) {
      this.stats.domainPerformance[d].c += domainScores[d].c;
      this.stats.domainPerformance[d].t += domainScores[d].t;
    }
    this.stats.attempts.push({
      date: new Date().toISOString(),
      examId: this.currentExamId,
      examTitle: this.currentExamTitle,
      totalCount: totalCount,
      scaledScore: scaledScore,
      passed: passed,
      rawPct: rawPct
    });
    this.saveStats();
    this.refreshProgressDisplays();

    this.renderResultsView(scaledScore, passed, rawPct, correctCount, totalCount, domainScores, gradedResults);
  }

  // --- POST-EXAM DETAILED RESULTS & REVIEW ---
  renderResultsView(scaledScore, passed, rawPct, correctCount, totalCount, domainScores, gradedResults) {
    this.switchTab("results");
    document.getElementById("vue-exam-bar").classList.add("hidden");

    // Banner
    const banner = document.getElementById("results-banner");
    banner.className = `results-header-banner ${passed ? 'pass' : 'fail'}`;

    const badge = document.getElementById("results-status-badge");
    badge.innerText = passed ? "CONGRATULATIONS: PASS" : "DID NOT PASS";
    badge.className = `pass-fail-badge ${passed ? 'pass' : 'fail'}`;

    document.getElementById("results-status-text").innerText = passed ? "Exam Passed (Above 750)" : "Passing Score is 750/900";
    document.getElementById("results-status-text").style.color = passed ? "var(--accent-green)" : "var(--accent-red)";

    document.getElementById("results-exam-title").innerText = this.currentExamTitle;
    document.getElementById("results-score-num").innerText = scaledScore;
    document.getElementById("results-raw-pct").innerText = `${rawPct}%`;
    document.getElementById("results-correct-count").innerText = correctCount;
    document.getElementById("results-total-count").innerText = totalCount;

    // Domain breakdown
    const barsContainer = document.getElementById("results-domain-bars");
    barsContainer.innerHTML = "";
    const domainNames = {
      1: "Domain 1.0: General Security Concepts (12%)",
      2: "Domain 2.0: Threats, Vulnerabilities, & Mitigations (22%)",
      3: "Domain 3.0: Security Architecture (18%)",
      4: "Domain 4.0: Security Operations (28%)",
      5: "Domain 5.0: Program Management & Oversight (20%)"
    };

    for (let d = 1; d <= 5; d++) {
      const data = domainScores[d];
      const dpct = data.t > 0 ? Math.round((data.c / data.t) * 100) : 0;

      const row = document.createElement("div");
      row.className = "domain-result-row";
      row.innerHTML = `
        <div class="dr-top">
          <span>${domainNames[d]}</span>
          <span style="color: ${dpct >= 83 ? 'var(--accent-green)' : 'var(--accent-red)'}">${dpct}% (${data.c}/${data.t})</span>
        </div>
        <div class="dr-bar">
          <div class="dr-fill" style="width: ${dpct}%; background: ${dpct >= 83 ? 'var(--accent-green)' : 'var(--accent-red)'}"></div>
        </div>
      `;
      barsContainer.appendChild(row);
    }

    // Render Question Navigator Jump Grid
    const jumpGrid = document.getElementById("results-jump-grid");
    jumpGrid.innerHTML = "";
    gradedResults.forEach(item => {
      const btn = document.createElement("button");
      btn.className = `jump-btn ${item.isCorrect ? 'correct' : 'incorrect'}`;
      btn.innerHTML = `<span>Q${item.qIndex}</span>`;
      btn.title = `Question ${item.qIndex}: ${item.isCorrect ? 'Correct' : 'Incorrect'}`;
      btn.addEventListener("click", () => {
        const target = document.getElementById(`review-card-${item.qIndex}`);
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
          target.style.boxShadow = "0 0 0 3px var(--accent-blue)";
          setTimeout(() => target.style.boxShadow = "", 1500);
        }
      });
      jumpGrid.appendChild(btn);
    });

    this.cachedGradedResults = gradedResults;
    this.filterResultsReview("all");
  }

  filterResultsReview(filter = "all") {
    if (!this.cachedGradedResults) return;

    document.querySelectorAll(".filter-pills .pill-btn").forEach(b => {
      b.classList.toggle("active", b.dataset.resfilter === filter);
    });

    const feed = document.getElementById("results-questions-feed");
    feed.innerHTML = "";

    let filtered = this.cachedGradedResults;
    if (filter === "incorrect") {
      filtered = this.cachedGradedResults.filter(i => !i.isCorrect);
    } else if (filter === "flagged") {
      filtered = this.cachedGradedResults.filter(i => i.isFlagged);
    } else if (filter.startsWith("d")) {
      const dNum = parseInt(filter.substring(1));
      filtered = this.cachedGradedResults.filter(i => i.question.domain === dNum);
    }

    document.getElementById("res-all-cnt").innerText = this.cachedGradedResults.length;
    document.getElementById("res-incorrect-cnt").innerText = this.cachedGradedResults.filter(i => !i.isCorrect).length;
    document.getElementById("res-flagged-cnt").innerText = this.cachedGradedResults.filter(i => i.isFlagged).length;

    filtered.forEach(item => {
      const q = item.question;
      const isPBQ = !!q.items;

      const card = document.createElement("div");
      card.id = `review-card-${item.qIndex}`;
      card.className = `result-card ${item.isCorrect ? 'correct' : 'incorrect'}`;

      let optionsHTML = "";

      if (isPBQ) {
        optionsHTML = `
          <div style="background: var(--bg-card); padding: 14px; border-radius: var(--radius-sm); margin: 12px 0;">
            <h5 style="margin-bottom: 8px; color: var(--accent-purple)">Performance-Based Question Results:</h5>
            ${q.items.map((it, idx) => {
              const uVal = item.userAnswer[idx] || "None selected";
              const isMatch = uVal === it.answer;
              return `
                <div style="margin-bottom: 8px; padding-bottom: 6px; border-bottom: 1px solid var(--border-subtle); font-size: 0.9rem">
                  <div><strong>Item ${idx + 1}:</strong> ${it.prompt}</div>
                  <div>Your Selection: <strong style="color: ${isMatch ? 'var(--accent-green)' : 'var(--accent-red)'}">${uVal}</strong></div>
                  <div>Correct Configuration: <strong style="color: var(--accent-green)">${it.answer}</strong></div>
                </div>
              `;
            }).join('')}
          </div>
        `;
      } else {
        // Full options display with user's selection and correct answer clearly highlighted
        const userSelectedLetters = Array.isArray(item.userAnswer) ? item.userAnswer : [item.userAnswer];
        const correctLetters = Array.isArray(q.correct) ? q.correct : [q.correct];

        optionsHTML = `
          <div class="rc-options-review-list">
            ${q.options.map(opt => {
              const isUserChoice = userSelectedLetters.includes(opt.letter);
              const isCorrectKey = correctLetters.includes(opt.letter);

              let itemClass = "rc-option-item";
              let badgeHTML = "";

              if (isUserChoice && isCorrectKey) {
                itemClass += " user-correct";
                badgeHTML = `<span class="rc-user-tag correct">✓ Your Choice (Correct)</span>`;
              } else if (isUserChoice && !isCorrectKey) {
                itemClass += " user-incorrect";
                badgeHTML = `<span class="rc-user-tag incorrect">✗ Your Choice (Incorrect)</span>`;
              } else if (isCorrectKey) {
                itemClass += " answer-key";
                badgeHTML = `<span class="rc-user-tag key">★ Correct Answer</span>`;
              }

              return `
                <div class="${itemClass}">
                  <div class="rc-option-badge-wrap">
                    <span class="rc-opt-letter">${opt.letter}</span>
                    ${badgeHTML}
                  </div>
                  <div class="rc-opt-text" style="font-size: 1rem; line-height: 1.5">${opt.text}</div>
                </div>
              `;
            }).join('')}
          </div>
        `;
      }

      card.innerHTML = `
        <div class="rc-header">
          <div class="rc-meta">
            <span class="rc-qnum">Question ${item.qIndex}</span>
            <span class="domain-badge d${q.domain || 1}">Domain ${q.domain || 1}.0</span>
            <span style="font-size: 0.8rem; color: var(--text-muted)">${q.source || ''}</span>
          </div>
          <span class="rc-status ${item.isCorrect ? 'correct' : 'incorrect'}">
            ${item.isCorrect ? '✓ Correct' : '✗ Incorrect'}
          </span>
        </div>

        <div class="rc-stem">
          ${this.formatStemHTML(q.stem || q.title)}
        </div>

        ${optionsHTML}

        <div class="rc-exp-container">
          <div class="rc-exp-title">Official In-Depth Explanation & Rationale:</div>
          <div class="rc-exp-body">${this.formatExplanationHTML(q.explanation)}</div>
          <div class="rc-obj-link">Exam Blueprint Reference: <strong>${q.objective || `Domain ${q.domain}.0`}</strong></div>
        </div>
      `;

      feed.appendChild(card);
    });
  }

  retakeMissedFromResults() {
    this.drillMissedQuestions();
  }

  // --- DOMAIN STUDY GUIDES VIEWER ---
  renderSyllabusTracker() {
    const container = document.getElementById("notes-syllabus-tracker");
    if (!container || !this.studyGuides) return;

    const allObjs = this.getAllObjectiveCodes();
    const totalObjs = allObjs.length || 28;
    const readCount = allObjs.filter(o => this.studiedObjectives.has(o.code) || this.getObjectiveStatus(o.code) === "mastered").length;
    const masteredCount = allObjs.filter(o => this.getObjectiveStatus(o.code) === "mastered").length;
    const bm = this.studyBookmark;

    const domRows = [];
    for (let d = 1; d <= 5; d++) {
      const dom = this.studyGuides[d.toString()];
      if (!dom || !dom.objectives) continue;
      domRows.push(`
        <div class="syllabus-domain-row">
          <span class="syllabus-dom-label d${d}">D${d} (${dom.weight})</span>
          <div class="syllabus-pills-wrap">
            ${dom.objectives.map(o => {
              const st = this.getObjectiveStatus(o.code);
              const qInfo = this.objectiveQuizzes[o.code];
              const tip = st === "mastered"
                ? `Objective ${o.code}: ${o.title} — Mastered (${qInfo.bestPct}%)`
                : (st === "read" ? `Objective ${o.code}: ${o.title} — Read (Take check to master)` : `Objective ${o.code}: ${o.title} — Not Started`);
              const isCurrent = bm && bm.code === o.code;
              return `
                <button class="syllabus-pill ${st} ${isCurrent ? 'is-bookmark' : ''}" title="${tip.replace(/"/g, '&quot;')}" onclick="app.jumpToObjective(${d}, '${o.code}')">
                  ${o.code}${st === 'mastered' ? ' ✓' : ''}
                </button>
              `;
            }).join('')}
          </div>
        </div>
      `);
    }

    container.innerHTML = `
      <div class="syllabus-tracker-card">
        <div class="syllabus-header">
          <div>
            <h3 class="syllabus-title">SY0-701 Blueprint Syllabus Tracker (28 Objectives)</h3>
            <span class="syllabus-stats">
              <strong>${readCount}/${totalObjs}</strong> Read &bull;
              <strong style="color:var(--accent-green)">${masteredCount}/${totalObjs}</strong> Quiz-Mastered (&ge;80%)
            </span>
          </div>
          <div class="syllabus-actions">
            <span class="syllabus-legend">
              <span class="leg-dot not_started"></span>Not Started
              <span class="leg-dot read"></span>Read
              <span class="leg-dot mastered"></span>Mastered (&ge;80%)
            </span>
            <button class="btn-primary-action" onclick="app.resumeReadingBookmark()">
              ${bm ? `▶ Continue at ${bm.code}` : '▶ Start at 1.1'}
            </button>
          </div>
        </div>
        <div class="syllabus-domains-grid">
          ${domRows.join('')}
        </div>
      </div>
    `;
  }

  jumpToObjective(domainNum, objCode) {
    const dom = this.studyGuides ? this.studyGuides[domainNum.toString()] : null;
    const obj = dom && dom.objectives ? dom.objectives.find(o => o.code === objCode) : null;
    if (obj) {
      this.setStudyBookmark(domainNum, obj.code, obj.title);
    }
    this.selectDomainNotes(domainNum, objCode);
    this.refreshProgressDisplays();
    setTimeout(() => {
      const card = document.getElementById(`note-card-${objCode.replace('.', '-')}`);
      if (card) {
        card.classList.add("open");
        card.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 80);
  }

  stripLeadingListNumber(str) {
    return String(str || "").replace(/^\s*\d+[\.\)]\s+/, "");
  }

  formatExplainerStepHTML(step, hl) {
    const clean = this.stripLeadingListNumber(step);
    const colonIdx = clean.indexOf(":");
    if (colonIdx > 0 && colonIdx <= 32) {
      const prefix = clean.substring(0, colonIdx);
      if (!prefix.includes("?") && !prefix.includes("→")) {
        const rest = clean.substring(colonIdx + 1).trimStart();
        return `<strong>${hl(prefix)}:</strong> ${hl(rest)}`;
      }
    }
    return hl(clean);
  }

  toggleObjectiveCard(cardEl, domainNum, objCode) {
    const isNowOpen = cardEl.classList.toggle("open");
    const header = cardEl.querySelector(".note-obj-header");
    if (header) header.setAttribute("aria-expanded", isNowOpen ? "true" : "false");
    if (isNowOpen && this.studyGuides) {
      const dom = this.studyGuides[domainNum.toString()];
      const obj = dom && dom.objectives ? dom.objectives.find(o => o.code === objCode) : null;
      if (obj) {
        this.setStudyBookmark(domainNum, obj.code, obj.title);
        this.renderSyllabusTracker();
      }
    }
  }

  handleAccordionHeaderKeydown(e, headerEl, domainNum, objCode) {
    if (e.target !== headerEl && e.target.closest("button, a, input")) return;
    if (e.key === "Enter") {
      e.preventDefault();
      this.toggleObjectiveCard(headerEl.parentElement, domainNum, objCode);
    } else if (e.key === " ") {
      e.preventDefault();
    }
  }

  handleAccordionHeaderKeyup(e, headerEl, domainNum, objCode) {
    if (e.target !== headerEl && e.target.closest("button, a, input")) return;
    if (e.key === " ") {
      e.preventDefault();
      this.toggleObjectiveCard(headerEl.parentElement, domainNum, objCode);
    }
  }

  toggleSubtopicChecked(domainNum, objCode, subIdx, totalSubs) {
    const key = `${objCode}::${subIdx}`;
    if (this.checkedSubtopics.has(key)) {
      this.checkedSubtopics.delete(key);
    } else {
      this.checkedSubtopics.add(key);
    }
    localStorage.setItem("secplus_checked_subtopics", JSON.stringify([...this.checkedSubtopics]));

    // Bookmark reading position
    const dom = this.studyGuides ? this.studyGuides[domainNum.toString()] : null;
    const obj = dom && dom.objectives ? dom.objectives.find(o => o.code === objCode) : null;
    if (obj) {
      this.setStudyBookmark(domainNum, obj.code, obj.title);
    }

    // Auto-mark objective as Read when all subtopics are checked
    let checkedCount = 0;
    for (let i = 0; i < totalSubs; i++) {
      if (this.checkedSubtopics.has(`${objCode}::${i}`)) checkedCount++;
    }
    if (totalSubs > 0 && checkedCount === totalSubs && !this.studiedObjectives.has(objCode)) {
      this.studiedObjectives.add(objCode);
      localStorage.setItem("secplus_studied_objectives", JSON.stringify([...this.studiedObjectives]));
    }

    this.selectDomainNotes(domainNum, objCode);
    this.refreshProgressDisplays();
  }

  selectDomainNotes(domainNum, expandCode = null) {
    this.currentDomainNote = domainNum;
    document.querySelectorAll(".notes-domain-btn").forEach(b => {
      b.classList.toggle("active", parseInt(b.dataset.d) === domainNum);
    });

    this.renderSyllabusTracker();

    const viewer = document.getElementById("notes-viewer-area");
    if (!viewer || !this.studyGuides) return;

    const data = this.studyGuides[domainNum.toString()];
    if (!data) {
      viewer.innerHTML = `<div style="text-align: center; padding: 40px;">Study guide loading...</div>`;
      return;
    }

    const totalObjs = (data.objectives || []).length;
    const readCount = (data.objectives || []).filter(o => this.studiedObjectives.has(o.code) || this.getObjectiveStatus(o.code) === "mastered").length;
    const masteredCount = (data.objectives || []).filter(o => this.getObjectiveStatus(o.code) === "mastered").length;
    const readPct = totalObjs > 0 ? Math.round((readCount / totalObjs) * 100) : 0;

    // Collect official domain acronyms for bottom reference drawer
    const domainAcronyms = (this.acronyms || []).filter(a => a.domain === data.domain);
    const acroMap = new Map((this.acronyms || []).map(a => [a.acronym.toUpperCase(), a]));

    viewer.classList.toggle("recall-mask-active", !!this.recallMaskEnabled);
    viewer.innerHTML = `
      <div class="notes-domain-banner">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; flex-wrap: wrap; gap: 10px">
          <span class="domain-badge d${data.domain}">${data.weight} Weight on Exam</span>
          <div style="display: flex; gap: 8px; flex-wrap: wrap">
            <button type="button" id="recall-mask-toggle-btn" class="btn-outline-sm recall-mask-btn ${this.recallMaskEnabled ? 'active' : ''}" onclick="app.toggleRecallMask()">
              ${this.recallMaskEnabled ? '👁️ Active Recall Mask: ON (Click items to peek)' : '👁️ Active Recall Mask: OFF'}
            </button>
            <button class="btn-outline-sm" onclick="app.toggleAllNoteObjectives()">Expand / Collapse All</button>
            <button class="btn-outline-sm" onclick="app.practiceDomainAcronyms(${data.domain})">🗂️ Flashcards: D${data.domain} Acronyms (${domainAcronyms.length})</button>
            <button class="primary-pill-btn" onclick="app.startDomainDrill(${data.domain})">⚡ Drill Domain ${data.domain} Questions</button>
          </div>
        </div>
        <h2 class="ndb-title">${data.title}</h2>
        <p class="ndb-summary">${data.summary}</p>

        <div class="note-study-progress-wrap">
          <div class="note-study-progress-top">
            <span id="note-domain-progress-label">
              Domain ${data.domain} Progress: <strong>${readCount}/${totalObjs} Read</strong> (${readPct}%) &bull;
              <strong style="color:var(--accent-green)">${masteredCount}/${totalObjs} Quiz-Mastered</strong>
            </span>
          </div>
          <div class="note-study-progress-bar">
            <div class="note-study-progress-fill" id="note-domain-progress-fill" style="width: ${readPct}%"></div>
          </div>
        </div>
      </div>

      <div class="notes-objective-accordion">
        ${data.objectives.map((obj, idx) => this.buildObjectiveCardHTML(obj, data.domain, {
          shouldOpen: expandCode ? obj.code === expandCode : idx === 0,
          showDomainBadge: false,
          tokens: [],
          acroMap
        })).join('')}
      </div>

      ${domainAcronyms.length > 0 ? `
        <div class="note-domain-acronyms-drawer" id="note-domain-acronyms-drawer">
          <div class="note-drawer-header" onclick="this.parentElement.classList.toggle('open')">
            <div class="noh-left">
              <span class="noh-code">D${data.domain}.0 GLOSSARY</span>
              <span class="noh-title">All Domain ${data.domain} Official Exam Acronyms (${domainAcronyms.length} Terms • <span id="note-drawer-mastered-count">${domainAcronyms.filter(a => this.acronymsMastered.has(a.acronym)).length}/${domainAcronyms.length} Mastered</span>)</span>
            </div>
            <span class="noh-toggle">▼</span>
          </div>
          <div class="note-drawer-content">
            <div class="note-drawer-toolbar">
              <input type="text" class="notes-search-input" placeholder="Filter Domain ${data.domain} acronyms..." oninput="app.filterDrawerAcronyms(this.value)">
              <button class="primary-pill-btn" onclick="app.practiceDomainAcronyms(${data.domain})">Launch Domain ${data.domain} Flashcard Deck →</button>
            </div>
            <div class="note-drawer-table-wrap">
              <table class="styled-table">
                <thead>
                  <tr><th style="width:14%">Acronym</th><th style="width:24%">Full Term</th><th>Technical Definition &amp; Exam Tip</th><th style="width:16%">Mastery</th></tr>
                </thead>
                <tbody id="note-drawer-acro-tbody">
                  ${domainAcronyms.map(a => {
                    const isM = this.acronymsMastered.has(a.acronym);
                    const escTerm = this.escapeHTML(a.acronym || "");
                    const escJsTerm = String(a.acronym || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
                    const escExp = this.escapeHTML(a.expansion || a.definition || "");
                    const escDesc = this.escapeHTML(a.explanation || "");
                    const escTip = a.exam_tip ? this.escapeHTML(a.exam_tip) : "";
                    return `
                    <tr class="note-drawer-acro-row ${isM ? 'is-mastered-row' : ''}" data-acro="${escTerm}">
                      <td class="acro-col-term">${escTerm}</td>
                      <td class="acro-col-name">${escExp}</td>
                      <td style="font-size:0.86rem; line-height:1.5; color:var(--text-secondary)">
                        <div>${escDesc}</div>
                        ${escTip ? `<div style="margin-top:4px; color:var(--accent-amber); font-weight:600">💡 ${escTip}</div>` : ''}
                      </td>
                      <td>
                        <button type="button" class="note-acro-master-btn ${isM ? 'is-mastered' : ''}" aria-pressed="${isM ? 'true' : 'false'}" onclick="app.toggleAcronymMasteredByTerm('${escJsTerm}')">
                          ${isM ? '✓ Mastered' : 'Mark Mastered'}
                        </button>
                      </td>
                    </tr>`;
                  }).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ` : ''}
    `;
  }

  buildObjectiveCardHTML(obj, domainNum, { shouldOpen = false, showDomainBadge = false, tokens = [], acroMap = null } = {}) {
    const map = acroMap || new Map((this.acronyms || []).map(a => [a.acronym.toUpperCase(), a]));
    const cardId = obj.code.replace('.', '-');
    const status = this.getObjectiveStatus(obj.code);
    const isRead = this.studiedObjectives.has(obj.code) || status === "mastered";
    const qInfo = this.objectiveQuizzes[obj.code];
    const mnemonics = obj.mnemonics || [];
    const keyAcronyms = (obj.key_acronyms || []).map(k => map.get(k.toUpperCase())).filter(Boolean);
    const subtopics = obj.subtopics || [];
    const scenarios = obj.exam_scenarios || [];
    const explainers = obj.concept_explainers || [];
    const pillars = obj.mental_model_pillars || [];
    const keyDiffs = obj.key_differences || [];
    const memorySheet = obj.memory_sheet || [];
    const quickRecall = obj.quick_recall || [];
    const cmp = obj.compare_table;
    const srsObj = this.srsSchedule && this.srsSchedule.objectives ? this.srsSchedule.objectives[obj.code] : null;
    const isDue = !!(srsObj && srsObj.dueAt <= Date.now());
    const hl = (txt) => tokens.length > 0 ? this.highlightSearchHTML(txt, tokens) : this.escapeHTML(txt);

    let statusLabel = "Not Started";
    if (status === "mastered") statusLabel = `Mastered (${qInfo.bestPct}%) ✓`;
    else if (status === "read") statusLabel = "Read (Quiz Pending)";

    let compareHTML = "";
    if (cmp && cmp.headers && cmp.rows && cmp.rows.length > 0) {
      compareHTML = `
        <div class="note-compare-section">
          <div class="note-compare-heading">📊 COMPARE &amp; CONTRAST MATRIX</div>
          <div tabindex="0" role="region" aria-labelledby="cmp-cap-${cardId}" class="note-table-wrapper">
            <table class="note-compare-table">
              <caption id="cmp-cap-${cardId}" class="visually-hidden">${this.escapeHTML(cmp.caption || `${obj.code} comparison table`)}</caption>
              <thead>
                <tr>
                  ${cmp.headers.map(h => `<th scope="col">${this.escapeHTML(h)}</th>`).join('')}
                </tr>
              </thead>
              <tbody>
                ${cmp.rows.map(row => `
                  <tr>
                    ${row.map((cell, ci) => ci === 0
                      ? `<th scope="row">${hl(cell)}</th>`
                      : `<td data-label="${this.escapeHTML(cmp.headers[ci] || '')}"><span class="recall-blur-target" onclick="event.stopPropagation(); this.classList.toggle('revealed')">${hl(cell)}</span></td>`
                    ).join('')}
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    }

    return `
      <div class="note-obj-card ${shouldOpen ? 'open' : ''} ${isRead ? 'is-studied' : ''} ${status === 'mastered' ? 'is-mastered' : ''}" id="note-card-${cardId}">
        <div class="note-obj-header" role="button" tabindex="0" aria-expanded="${shouldOpen ? 'true' : 'false'}" onclick="app.toggleObjectiveCard(this.parentElement, ${domainNum}, '${obj.code}')" onkeydown="app.handleAccordionHeaderKeydown(event, this, ${domainNum}, '${obj.code}')" onkeyup="app.handleAccordionHeaderKeyup(event, this, ${domainNum}, '${obj.code}')">
          <div class="noh-left">
            ${showDomainBadge ? `<span class="domain-badge d${domainNum}">D${domainNum}.0</span>` : ''}
            <span class="noh-code">${hl(obj.code)}</span>
            <span class="noh-title">${hl(obj.title)}</span>
          </div>
          <div class="noh-right">
            ${isDue ? `<span class="note-due-pill">⏰ Due Review</span>` : ''}
            <span class="note-status-pill ${status}">${statusLabel}</span>
            <button class="note-studied-btn ${isRead ? 'studied' : ''}" onclick="event.stopPropagation(); app.toggleObjectiveStudied('${obj.code}')">
              ${isRead ? '✓ Read' : 'Mark Read'}
            </button>
            <span class="noh-toggle">▼</span>
          </div>
        </div>
        <div class="note-obj-content">
          ${obj.overview ? `<p class="note-overview">${hl(obj.overview)}</p>` : ''}

          ${obj.mental_model ? `
            <div class="note-mental-model">
              <div class="nmm-label">💡 CORE MENTAL MODEL</div>
              <p class="nmm-text">${hl(obj.mental_model)}</p>
              ${pillars.length > 0 ? `
                <div class="nmm-pillars-grid">
                  ${pillars.map(p => `
                    <div class="nmm-pillar">
                      <div class="nmm-pillar-step">${hl(p.step)}</div>
                      <div class="nmm-pillar-meaning">${hl(p.meaning)}</div>
                    </div>
                  `).join('')}
                </div>
              ` : ''}
            </div>
          ` : ''}

          ${explainers.length > 0 ? `
            <div class="note-explainers-section">
              <div class="note-explainers-header">🧭 PLAIN-ENGLISH EXPLAINERS (NO-JARGON EXAM CLARITY)</div>
              <div class="note-explainers-grid">
                ${explainers.map(ce => `
                  <div class="ce-card">
                    <h4 class="ce-topic">${hl(ce.topic)}</h4>
                    <p class="ce-plain">${hl(ce.plain_english)}</p>
                    <ol class="ce-steps">
                      ${(ce.steps || []).map(st => `<li>${this.formatExplainerStepHTML(st, hl)}</li>`).join('')}
                    </ol>
                    <div class="ce-exam-rule">
                      <span class="recall-blur-target" onclick="event.stopPropagation(); this.classList.toggle('revealed')">${hl(ce.exam_rule)}</span>
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}

          ${keyDiffs.length > 0 ? `
            <div class="note-diffs-section">
              <div class="note-diffs-header">⚖️ UNDERSTAND THE DIFFERENCE (MINIMAL-PAIR CONTRASTS)</div>
              <div class="note-diffs-grid">
                ${keyDiffs.map(kd => `
                  <div class="note-diff-card">
                    <div class="ndc-side">
                      <div class="ndc-term">${hl(kd.left)}</div>
                      <div class="ndc-rule"><span class="recall-blur-target" onclick="event.stopPropagation(); this.classList.toggle('revealed')">${hl(kd.left_rule)}</span></div>
                    </div>
                    <div class="ndc-vs" aria-hidden="true">VS</div>
                    <div class="ndc-side">
                      <div class="ndc-term">${hl(kd.right)}</div>
                      <div class="ndc-rule"><span class="recall-blur-target" onclick="event.stopPropagation(); this.classList.toggle('revealed')">${hl(kd.right_rule)}</span></div>
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}

          ${mnemonics.length > 0 ? `
            <div class="note-mnemonic-section">
              <div class="note-mnemonic-header">
                <span>🧠 MEMORY HOOKS &amp; RELATED-CONCEPT ACRONYMS</span>
              </div>
              <div class="note-mnemonic-grid">
                ${mnemonics.map(m => `
                  <div class="note-mnemonic-card">
                    <div class="mnemonic-badge">${hl(m.acronym)}</div>
                    <div class="mnemonic-stands"><span class="recall-blur-target" onclick="event.stopPropagation(); this.classList.toggle('revealed')">${hl(m.stands_for)}</span></div>
                    <p class="mnemonic-hook">${hl(m.memory_hook)}</p>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}

          ${keyAcronyms.length > 0 ? (() => {
            const masteredObjAcros = keyAcronyms.filter(ac => this.acronymsMastered.has(ac.acronym)).length;
            return `
            <div class="note-key-acronyms" id="note-acros-${cardId}">
              <div class="note-key-acronyms-header-row">
                <div class="note-key-acronyms-label">KEY EXAM ACRONYMS IN ${obj.code} (Click to inspect &amp; mark mastered):</div>
                <span class="note-acro-mastered-count" data-acro-counter="${cardId}">${masteredObjAcros}/${keyAcronyms.length} Mastered</span>
              </div>
              <div class="note-acro-chips-row">
                ${keyAcronyms.map(ac => {
                  const isM = this.acronymsMastered.has(ac.acronym);
                  const escJsTerm = String(ac.acronym || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
                  return `
                  <button type="button" class="note-acro-chip ${isM ? 'is-mastered' : ''}" data-acro="${this.escapeHTML(ac.acronym)}" aria-pressed="${isM ? 'true' : 'false'}" title="${isM ? 'Mastered — click to view or unmaster' : 'Click to inspect & mark mastered'}" onclick="app.toggleNoteAcronymDetail('${cardId}', '${escJsTerm}', this, ${domainNum}, '${obj.code}')">
                    ${isM ? '<span class="chip-check" aria-hidden="true">✓</span> ' : ''}${hl(ac.acronym)}
                  </button>`;
                }).join('')}
              </div>
              <div class="note-acro-popover hidden" id="note-acro-popover-${cardId}"></div>
            </div>`;
          })() : ''}

          ${subtopics.map((sub, subIdx) => {
            const isSubChecked = this.checkedSubtopics.has(`${obj.code}::${subIdx}`);
            return `
              <div class="note-subtopic-block ${isSubChecked ? 'subtopic-done' : ''}">
                <div class="subtopic-header-row">
                  <h4 class="note-subheading">${hl(sub.title)}</h4>
                  <label class="subtopic-check-label">
                    <input type="checkbox" ${isSubChecked ? 'checked' : ''} onchange="app.toggleSubtopicChecked(${domainNum}, '${obj.code}', ${subIdx}, ${subtopics.length})">
                    <span>${isSubChecked ? 'Understood ✓' : 'Mark understood'}</span>
                  </label>
                </div>
                <ol class="note-ordered-list">
                  ${(sub.items || []).map(it => {
                    const cleanItem = this.stripLeadingListNumber(it);
                    const colonIdx = cleanItem.indexOf(':');
                    if (colonIdx !== -1) {
                      const term = cleanItem.substring(0, colonIdx);
                      const desc = cleanItem.substring(colonIdx + 1);
                      return `<li class="note-ordered-li"><strong>${hl(term)}:</strong> <span class="recall-blur-target" onclick="event.stopPropagation(); this.classList.toggle('revealed')">${hl(desc.trimStart())}</span></li>`;
                    }
                    return `<li class="note-ordered-li"><span class="recall-blur-target" onclick="event.stopPropagation(); this.classList.toggle('revealed')">${hl(cleanItem)}</span></li>`;
                  }).join('')}
                </ol>
              </div>
            `;
          }).join('')}

          ${compareHTML}

          ${scenarios.length > 0 ? `
            <div class="note-scenarios-section">
              <div class="note-scenarios-header">🎯 HOW COMPTIA TESTS THIS (WORKED EXAM SCENARIOS)</div>
              <div class="note-scenarios-grid">
                ${scenarios.map((sc, sIdx) => `
                  <div class="note-scenario-card">
                    <div class="ns-clue"><span class="ns-tag">Scenario ${sIdx + 1} Clue</span> ${hl(sc.clue)}</div>
                    <div class="ns-answer"><span class="recall-blur-target" onclick="event.stopPropagation(); this.classList.toggle('revealed')"><strong>Answer:</strong> ${hl(sc.answer)}</span></div>
                    <div class="ns-why">${hl(sc.why)}</div>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}

          ${quickRecall.length > 0 ? `
            <div class="note-recall-section" data-card-id="${cardId}">
              <div class="note-recall-header">
                <span>⚡ ACTIVE RECALL SELF-CHECK (Test Before Peeking)</span>
                <div class="recall-header-controls">
                  <span class="recall-progress-pill" id="recall-counter-${cardId}">0/${quickRecall.length} revealed</span>
                  <button type="button" class="btn-outline-sm recall-toggle-all-btn" onclick="app.toggleAllQuickRecall('${cardId}', this)">Reveal All</button>
                </div>
              </div>
              <div class="note-recall-grid">
                ${quickRecall.map((qr, qIdx) => `
                  <div class="recall-card">
                    <div class="recall-q"><strong>Q${qIdx + 1}:</strong> ${hl(qr.q)}</div>
                    <button type="button" class="recall-reveal-btn" aria-expanded="false" onclick="app.toggleQuickRecall(this)">Test Yourself → Reveal Answer</button>
                    <div class="recall-answer-wrap hidden">
                      <div class="recall-a">${hl(qr.a)}</div>
                      <div class="recall-rating-row">
                        <button type="button" class="recall-rate-btn again" onclick="app.rateObjectiveRecall('${obj.code}', 'again', this)">↻ Still Fuzzy (1d)</button>
                        <button type="button" class="recall-rate-btn good" onclick="app.rateObjectiveRecall('${obj.code}', 'good', this)">✓ Got It (Space Out)</button>
                        <span class="recall-next-msg"></span>
                      </div>
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}

          ${memorySheet.length > 0 ? `
            <div class="note-memory-section">
              <div class="note-memory-header">⚡ FINAL EXAM MEMORY SHEET (KEYWORD → REMEMBER)</div>
              <div class="note-memory-grid">
                ${memorySheet.map(ms => `
                  <div class="note-memory-row">
                    <span class="nm-key">${hl(ms.keyword)}</span>
                    <span class="nm-arrow" aria-hidden="true">→</span>
                    <span class="nm-val"><span class="recall-blur-target" onclick="event.stopPropagation(); this.classList.toggle('revealed')">${hl(ms.remember)}</span></span>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}

          ${obj.exam_takeaway ? `
            <div class="note-exam-cue">
              <div class="note-cue-header">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a7 7 0 0 0-7 7c0 2.38 1.19 4.47 3 5.74V17a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-2.26c1.81-1.27 3-3.36 3-5.74a7 7 0 0 0-7-7zM9 21a1 1 0 0 0 1 1h4a1 1 0 0 0 1-1v-1H9v1z"/></svg>
                <span>SECURITY+ EXAM WATCH &amp; HIGH-YIELD TRAP</span>
              </div>
              <p class="note-cue-body">${hl(obj.exam_takeaway)}</p>
            </div>
          ` : ''}

          <div class="note-drill-action">
            <button class="primary-pill-btn" onclick="app.startObjectiveQuiz('${obj.code}')">
              ${qInfo ? `Retake Objective ${obj.code} Check (Best: ${qInfo.bestPct}%) →` : `Take Objective ${obj.code} Check (≤10 Qs) →`}
            </button>
          </div>
        </div>
      </div>
    `;
  }

  toggleObjectiveStudied(code) {
    if (this.studiedObjectives.has(code)) {
      this.studiedObjectives.delete(code);
    } else {
      this.studiedObjectives.add(code);
      const dom = this.studyGuides ? this.studyGuides[this.currentDomainNote.toString()] : null;
      const obj = dom && dom.objectives ? dom.objectives.find(o => o.code === code) : null;
      if (obj) this.setStudyBookmark(this.currentDomainNote, obj.code, obj.title);
      if (!this.srsSchedule.objectives || !this.srsSchedule.objectives[code]) {
        this.recordSRSReview("objectives", code, "good");
      }
    }
    localStorage.setItem("secplus_studied_objectives", JSON.stringify([...this.studiedObjectives]));
    const card = document.getElementById(`note-card-${code.replace('.', '-')}`);
    const wasOpen = card ? card.classList.contains("open") : true;
    this.selectDomainNotes(this.currentDomainNote, wasOpen ? code : null);
    this.refreshProgressDisplays();
  }

  toggleAllNoteObjectives() {
    const cards = Array.from(document.querySelectorAll("#notes-viewer-area .note-obj-card"));
    if (cards.length === 0) return;
    const anyClosed = cards.some(c => !c.classList.contains("open"));
    cards.forEach(c => {
      c.classList.toggle("open", anyClosed);
      const header = c.querySelector(".note-obj-header");
      if (header) header.setAttribute("aria-expanded", anyClosed ? "true" : "false");
    });
  }

  toggleNoteAcronymDetail(cardId, term, chipEl, domainNum = null, objCode = null) {
    const popover = document.getElementById(`note-acro-popover-${cardId}`);
    const container = document.getElementById(`note-acros-${cardId}`);
    if (!popover || !container) return;

    if (domainNum && objCode && this.studyGuides) {
      const dom = this.studyGuides[domainNum.toString()];
      const obj = dom && dom.objectives ? dom.objectives.find(o => o.code === objCode) : null;
      if (obj) this.setStudyBookmark(domainNum, obj.code, obj.title);
    }

    const alreadyActive = chipEl.classList.contains("active");
    container.querySelectorAll(".note-acro-chip").forEach(c => c.classList.remove("active"));

    if (alreadyActive) {
      popover.classList.add("hidden");
      popover.innerHTML = "";
      delete popover.dataset.term;
      return;
    }

    const item = (this.acronyms || []).find(a => a.acronym.toUpperCase() === term.toUpperCase());
    if (!item) return;

    chipEl.classList.add("active");
    popover.dataset.term = item.acronym;
    const isMastered = this.acronymsMastered.has(item.acronym);
    const escTerm = this.escapeHTML(item.acronym || "");
    const escJsTerm = String(item.acronym || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    const escExp = this.escapeHTML(item.expansion || item.definition || "");
    const escDesc = this.escapeHTML(item.explanation || "");
    const escTip = item.exam_tip ? this.escapeHTML(item.exam_tip) : "";
    const srsMeta = this.srsSchedule && this.srsSchedule.acronyms ? this.srsSchedule.acronyms[item.acronym] : null;
    const srsText = srsMeta
      ? `SRS: ${this.getSRSBoxLabel(this.getSRSBox(srsMeta.intervalDays))} • ${this.formatSRSDueRelative(srsMeta.dueAt).label}`
      : "SRS: Not scheduled yet — marking mastered enrolls it automatically";

    popover.innerHTML = `
      <div class="popover-top">
        <div>
          <strong class="popover-term">${escTerm}</strong>
          <span class="popover-expansion">— ${escExp}</span>
        </div>
        <div class="popover-actions">
          <button type="button" class="note-acro-master-btn ${isMastered ? 'is-mastered' : ''}" aria-pressed="${isMastered ? 'true' : 'false'}" onclick="app.toggleAcronymMasteredByTerm('${escJsTerm}', { cardId: '${cardId}' })">
            ${isMastered ? '✓ Mastered' : 'Mark Mastered'}
          </button>
          <button type="button" class="btn-outline-sm" onclick="app.jumpToAcronym('${escJsTerm}')">Flashcards →</button>
        </div>
      </div>
      <div class="popover-srs-line">${this.escapeHTML(srsText)}</div>
      <p class="popover-desc">${escDesc}</p>
      ${escTip ? `<div class="popover-tip">💡 <strong>Exam Tip:</strong> ${escTip}</div>` : ''}
    `;
    popover.classList.remove("hidden");
  }

  toggleAcronymMasteredByTerm(term, opts = {}) {
    if (!term || !this.acronyms) return false;
    const item = this.acronyms.find(a => a.acronym.toUpperCase() === String(term).toUpperCase());
    if (!item) return false;

    const canonical = item.acronym;
    const wasMastered = this.acronymsMastered.has(canonical);
    const isNowMastered = !wasMastered;

    if (isNowMastered) {
      this.acronymsMastered.add(canonical);
      this.recordSRSReview("acronyms", canonical, "easy");
    } else {
      this.acronymsMastered.delete(canonical);
      this.recordSRSReview("acronyms", canonical, "again");
    }

    try {
      localStorage.setItem("secplus_acro_mastered", JSON.stringify([...this.acronymsMastered]));
    } catch (e) { /* ignore */ }

    this.updateAcronymDeckList();
    this.syncStudyGuideAcronymUI(canonical, opts.cardId || null);

    const acroTableView = document.getElementById("acro-table-view");
    if (acroTableView && !acroTableView.classList.contains("hidden")) {
      const q = (document.getElementById("acronym-search-input")?.value || "").trim();
      this.renderAcronymTable(q);
    }

    this.refreshProgressDisplays();
    return isNowMastered;
  }

  syncStudyGuideAcronymUI(term, activeCardId = null) {
    const isMastered = this.acronymsMastered.has(term);
    const termUpper = String(term).toUpperCase();

    // 1. Update every chip across rendered objective cards
    document.querySelectorAll(".note-acro-chip").forEach(chip => {
      if ((chip.dataset.acro || "").toUpperCase() !== termUpper) return;
      chip.classList.toggle("is-mastered", isMastered);
      chip.setAttribute("aria-pressed", isMastered ? "true" : "false");
      chip.title = isMastered ? "Mastered — click to view or unmaster" : "Click to inspect & mark mastered";
      const existingCheck = chip.querySelector(".chip-check");
      if (isMastered && !existingCheck) {
        const span = document.createElement("span");
        span.className = "chip-check";
        span.setAttribute("aria-hidden", "true");
        span.textContent = "✓";
        chip.prepend(span);
        if (chip.childNodes && chip.childNodes[1] && chip.childNodes[1].nodeType === 3) {
          chip.childNodes[1].textContent = ` ${chip.childNodes[1].textContent.trimStart()}`;
        }
      } else if (!isMastered && existingCheck) {
        existingCheck.remove();
      }
    });

    // 2. Recompute X/Y Mastered counter on every objective card's key-acronyms block
    document.querySelectorAll(".note-key-acronyms").forEach(block => {
      const chips = Array.from(block.querySelectorAll(".note-acro-chip"));
      const done = chips.filter(c => c.classList.contains("is-mastered")).length;
      const counter = block.querySelector("[data-acro-counter]");
      if (counter) counter.textContent = `${done}/${chips.length} Mastered`;
    });

    // 3. Refresh any open popover showing this acronym
    const srsMeta = this.srsSchedule && this.srsSchedule.acronyms ? this.srsSchedule.acronyms[term] : null;
    const srsText = srsMeta
      ? `SRS: ${this.getSRSBoxLabel(this.getSRSBox(srsMeta.intervalDays))} • ${this.formatSRSDueRelative(srsMeta.dueAt).label}`
      : "SRS: Not scheduled yet — marking mastered enrolls it automatically";
    document.querySelectorAll(".note-acro-popover").forEach(pop => {
      if (pop.classList.contains("hidden")) return;
      if (activeCardId && pop.id !== `note-acro-popover-${activeCardId}` && (pop.dataset.term || "").toUpperCase() !== termUpper) return;
      if ((pop.dataset.term || "").toUpperCase() !== termUpper) return;
      const btn = pop.querySelector(".note-acro-master-btn");
      if (btn) {
        btn.classList.toggle("is-mastered", isMastered);
        btn.setAttribute("aria-pressed", isMastered ? "true" : "false");
        btn.textContent = isMastered ? "✓ Mastered" : "Mark Mastered";
      }
      const srsLine = pop.querySelector(".popover-srs-line");
      if (srsLine) srsLine.textContent = srsText;
    });

    // 4. Update matching rows inside Domain Official Acronyms Drawer
    const drawerRows = Array.from(document.querySelectorAll("#note-drawer-acro-tbody .note-drawer-acro-row"));
    if (drawerRows.length > 0) {
      let drawerDone = 0;
      drawerRows.forEach(row => {
        const rowTerm = row.dataset.acro || "";
        if (rowTerm.toUpperCase() === termUpper) {
          row.classList.toggle("is-mastered-row", isMastered);
          const btn = row.querySelector(".note-acro-master-btn");
          if (btn) {
            btn.classList.toggle("is-mastered", isMastered);
            btn.setAttribute("aria-pressed", isMastered ? "true" : "false");
            btn.textContent = isMastered ? "✓ Mastered" : "Mark Mastered";
          }
        }
        if (row.classList.contains("is-mastered-row")) drawerDone++;
      });
      const drawerCounter = document.getElementById("note-drawer-mastered-count");
      if (drawerCounter) drawerCounter.textContent = `${drawerDone}/${drawerRows.length} Mastered`;
    }
  }

  filterDrawerAcronyms(query) {
    const tokens = this.tokenizeSearchQuery(query);
    document.querySelectorAll("#note-drawer-acro-tbody .note-drawer-acro-row").forEach(row => {
      const norm = this.normalizeSearchText(row.innerText);
      const match = tokens.length === 0 || tokens.every(t => norm.includes(t));
      row.style.display = match ? "" : "none";
    });
  }

  practiceDomainAcronyms(domainNum) {
    this.switchTab("acronyms");
    this.setAcronymDeck("learning");
    this.filterAcronymsByDomain(domainNum);
    this.setAcronymMode("flashcard");
  }

  clearNotesSearch() {
    const inp = document.getElementById("notes-search-input");
    const clr = document.getElementById("notes-search-clear");
    if (inp) inp.value = "";
    if (clr) clr.classList.add("hidden");
    this.selectDomainNotes(this.currentDomainNote);
    if (inp) inp.focus();
  }

  searchNotes(keyword) {
    const raw = (keyword || "").trim();
    const clr = document.getElementById("notes-search-clear");
    if (clr) clr.classList.toggle("hidden", raw.length === 0);

    if (!raw) {
      this.selectDomainNotes(this.currentDomainNote);
      return;
    }

    const viewer = document.getElementById("notes-viewer-area");
    if (!viewer || !this.studyGuides) return;

    const fullQuery = this.normalizeSearchText(raw);
    const tokens = this.tokenizeSearchQuery(raw);
    if (tokens.length === 0) {
      this.selectDomainNotes(this.currentDomainNote);
      return;
    }

    const acroMap = new Map((this.acronyms || []).map(a => [a.acronym.toUpperCase(), a]));
    const hits = [];

    for (const domKey in this.studyGuides) {
      const dom = this.studyGuides[domKey];
      (dom.objectives || []).forEach(obj => {
        const subText = (obj.subtopics || []).map(s => `${s.title} ${(s.items || []).join(" ")}`).join(" ");
        const mnemText = (obj.mnemonics || []).map(m => `${m.acronym} ${m.stands_for} ${m.memory_hook}`).join(" ");
        const tblText = obj.compare_table ? `${obj.compare_table.caption || ""} ${(obj.compare_table.rows || []).map(r => r.join(" ")).join(" ")}` : "";
        const scenText = (obj.exam_scenarios || []).map(s => `${s.clue} ${s.answer} ${s.why}`).join(" ");
        const recallText = (obj.quick_recall || []).map(qr => `${qr.q} ${qr.a}`).join(" ");
        const pillarText = (obj.mental_model_pillars || []).map(p => `${p.step} ${p.meaning}`).join(" ");
        const diffText = (obj.key_differences || []).map(d => `${d.left} ${d.left_rule} ${d.right} ${d.right_rule}`).join(" ");
        const memText = (obj.memory_sheet || []).map(m => `${m.keyword} ${m.remember}`).join(" ");
        const expText = (obj.concept_explainers || []).map(ce => `${ce.topic} ${ce.plain_english} ${(ce.steps || []).join(" ")} ${ce.exam_rule}`).join(" ");
        const titleLower = this.normalizeSearchText(`${obj.code} ${obj.title}`);
        const hayLower = this.normalizeSearchText(
          `${obj.code} ${obj.title} ${obj.overview || ""} ${obj.mental_model || ""} ${pillarText} ${diffText} ${expText} ${subText} ${mnemText} ${tblText} ${scenText} ${recallText} ${memText} ${obj.exam_takeaway || ""} ${(obj.key_acronyms || []).join(" ")}`
        );

        if (tokens.every(t => hayLower.includes(t))) {
          let score = 0;
          if (obj.code.toLowerCase() === fullQuery) score += 200;
          if (titleLower.includes(fullQuery)) score += 90;
          tokens.forEach(t => {
            if (titleLower.includes(t)) score += 30;
            else score += 8;
          });
          hits.push({ domNum: dom.domain, obj, score });
        }
      });
    }

    hits.sort((a, b) => b.score - a.score);

    const banner = `
      <div class="notes-search-banner">
        <div>
          <strong>Cross-Domain Search:</strong> Found <strong>${hits.length}</strong> objective${hits.length === 1 ? "" : "s"} across all 5 domains matching "<strong>${this.escapeHTML(raw)}</strong>"
        </div>
        <button type="button" class="btn-outline-sm" onclick="app.clearNotesSearch()">✕ Clear Search</button>
      </div>
    `;

    if (hits.length === 0) {
      viewer.innerHTML = `
        ${banner}
        <div class="search-empty-panel">
          <div class="search-empty-title">No study guide objectives match "${this.escapeHTML(raw)}"</div>
          <div class="search-empty-sub">Try searching a protocol (RADIUS, Kerberos), attack (SQLi, CSRF), or objective code (1.1 – 5.6).</div>
        </div>
      `;
      return;
    }

    viewer.classList.toggle("recall-mask-active", !!this.recallMaskEnabled);
    viewer.innerHTML = `
      ${banner}
      <div class="notes-objective-accordion">
        ${hits.map(h => this.buildObjectiveCardHTML(h.obj, h.domNum, {
          shouldOpen: true,
          showDomainBadge: true,
          tokens,
          acroMap
        })).join('')}
      </div>
    `;
  }

  // --- PBQ LABORATORY ---
  renderPBQLab() {
    const grid = document.getElementById("pbq-catalog-grid");
    if (!grid || !this.db || !this.db.pbqs) return;
    grid.innerHTML = "";

    this.db.pbqs.forEach(pbq => {
      const isSolved = this.completedPbqs && this.completedPbqs.has(pbq.id);
      const card = document.createElement("div");
      card.className = `pbq-lab-card ${isSolved ? "is-solved" : ""}`;
      card.id = `pbq-card-${pbq.id}`;
      card.innerHTML = `
        <div class="pbq-lab-top">
          <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap">
            <span class="pbq-tag">PBQ #${pbq.id}</span>
            ${pbq.objective ? `<span class="pbq-obj-pill">${this.escapeHTML(pbq.objective)}</span>` : ''}
          </div>
          <div style="display:flex; align-items:center; gap:8px">
            ${isSolved ? '<span class="pbq-solved-pill">✓ Solved</span>' : ''}
            <span style="font-size: 0.8rem; color: var(--text-muted)">Domain ${pbq.domain}.0</span>
          </div>
        </div>
        <h4 class="pbq-lab-title">${pbq.title}</h4>
        <p class="pbq-lab-desc">${pbq.scenario.substring(0, 120)}...</p>
        <button class="pbq-launch-btn">${isSolved ? "Practice Again ▶" : "Practice This PBQ ▶"}</button>
      `;

      card.querySelector(".pbq-launch-btn").addEventListener("click", () => {
        this.questions = [pbq];
        this.currentExamId = `pbq_${pbq.id}`;
        this.currentExamTitle = pbq.title;
        this.currentIndex = 0;
        this.userAnswers = {};
        this.flagged.clear();
        this.timerSeconds = 15 * 60;
        this.isPaused = false;
        this.examMode = "study_drill";
        this.launchExamSession();
      });

      grid.appendChild(card);
    });
  }

  // --- ACRONYM BLITZ & TERM EXPLAINER SUITE ---
  applySavedAcronymState() {
    this.currentDeckMode = localStorage.getItem("secplus_acro_deck_mode") || "learning";
    this.currentAcronymDomainFilter = localStorage.getItem("secplus_acro_domain_filter") || "all";

    // Set active deck button
    document.querySelectorAll(".deck-tab-btn").forEach(b => {
      b.classList.toggle("active", b.id === `deck-tab-${this.currentDeckMode}`);
    });

    // Set active domain filter pill
    document.querySelectorAll(".acro-filter-pill").forEach(p => {
      p.classList.toggle("active", p.dataset.acroDom === this.currentAcronymDomainFilter.toString());
    });

    // Idempotent migration for renamed split acronyms (PCI -> PCI-DSS, SE -> SELinux)
    const legacyAcroMap = { PCI: "PCI-DSS", SE: "SELinux" };
    let migratedMastered = false;
    Object.entries(legacyAcroMap).forEach(([oldKey, newKey]) => {
      if (this.acronymsMastered.has(oldKey)) {
        this.acronymsMastered.delete(oldKey);
        this.acronymsMastered.add(newKey);
        migratedMastered = true;
      }
    });
    if (migratedMastered) {
      localStorage.setItem("secplus_acro_mastered", JSON.stringify([...this.acronymsMastered]));
    }

    this.updateAcronymDeckList();

    // Restore saved card term if available
    let savedTerm = localStorage.getItem("secplus_acro_resume_term");
    if (savedTerm && legacyAcroMap[savedTerm]) {
      savedTerm = legacyAcroMap[savedTerm];
      localStorage.setItem("secplus_acro_resume_term", savedTerm);
    }
    if (savedTerm && this.filteredAcronyms.length > 0) {
      const foundIdx = this.filteredAcronyms.findIndex(a => a.acronym === savedTerm);
      this.currentAcronymIndex = foundIdx !== -1 ? foundIdx : 0;
    } else {
      this.currentAcronymIndex = 0;
    }
  }

  setAcronymDeck(mode) {
    this.currentDeckMode = mode;
    localStorage.setItem("secplus_acro_deck_mode", mode);

    document.querySelectorAll(".deck-tab-btn").forEach(b => {
      b.classList.toggle("active", b.id === `deck-tab-${mode}`);
    });

    this.updateAcronymDeckList();
    this.currentAcronymIndex = 0;
    const activeQ = (document.getElementById("acronym-search-input")?.value || "").trim();
    if (activeQ) {
      this.searchAcronyms(activeQ);
    } else {
      this.renderAcronymFlashcard();
      if (!document.getElementById("acro-table-view").classList.contains("hidden")) {
        this.renderAcronymTable("");
      }
    }
  }

  updateAcronymDeckList() {
    if (!this.acronyms || this.acronyms.length === 0) return;

    // Base deck filter
    const now = Date.now();
    const srsAcros = (this.srsSchedule && this.srsSchedule.acronyms) || {};
    let baseList = [];
    if (this.currentDeckMode === "learning") {
      baseList = this.acronyms.filter(a => !this.acronymsMastered.has(a.acronym));
    } else if (this.currentDeckMode === "mastered") {
      baseList = this.acronyms.filter(a => this.acronymsMastered.has(a.acronym));
    } else if (this.currentDeckMode === "srs") {
      baseList = this.acronyms.filter(a => srsAcros[a.acronym] && srsAcros[a.acronym].dueAt <= now);
    } else {
      baseList = [...this.acronyms];
    }

    // Domain filter
    if (this.currentAcronymDomainFilter === "all") {
      this.filteredAcronyms = baseList;
    } else {
      const dNum = parseInt(this.currentAcronymDomainFilter);
      this.filteredAcronyms = baseList.filter(a => a.domain === dNum);
    }

    // Update Deck Pill Counts
    const unmasteredTotal = this.acronyms.filter(a => !this.acronymsMastered.has(a.acronym)).length;
    const masteredTotal = this.acronymsMastered.size;
    const allTotal = this.acronyms.length;

    const learnCountEl = document.getElementById("learning-deck-count");
    if (learnCountEl) learnCountEl.innerText = unmasteredTotal;

    const masterCountEl = document.getElementById("mastered-deck-count");
    if (masterCountEl) masterCountEl.innerText = masteredTotal;

    const allCountEl = document.getElementById("all-deck-count");
    if (allCountEl) allCountEl.innerText = allTotal;

    const srsDeckCountEl = document.getElementById("srs-deck-count");
    if (srsDeckCountEl) {
      srsDeckCountEl.innerText = this.acronyms.filter(a => srsAcros[a.acronym] && srsAcros[a.acronym].dueAt <= now).length;
    }
  }

  setAcronymMode(mode) {
    document.querySelectorAll(".mode-toggle-group .pill-btn").forEach(b => b.classList.remove("active"));
    const activeBtn = document.getElementById(`acro-${mode}-mode-btn`);
    if (activeBtn) activeBtn.classList.add("active");

    document.getElementById("acro-flashcard-view").classList.toggle("hidden", mode !== "flashcard");
    document.getElementById("acro-quiz-view").classList.toggle("hidden", mode !== "quiz");
    document.getElementById("acro-table-view").classList.toggle("hidden", mode !== "table");

    const activeQ = (document.getElementById("acronym-search-input")?.value || "").trim();
    if (mode === "flashcard") {
      if (activeQ) this.searchAcronyms(activeQ);
      else this.renderAcronymFlashcard();
    } else if (mode === "quiz") {
      this.startAcronymQuiz();
    } else if (mode === "table") {
      this.renderAcronymTable(activeQ);
    }
  }

  filterAcronymsByDomain(domain) {
    this.currentAcronymDomainFilter = domain;
    localStorage.setItem("secplus_acro_domain_filter", domain);

    document.querySelectorAll(".acro-filter-pill").forEach(p => {
      p.classList.toggle("active", p.dataset.acroDom === domain.toString());
    });

    this.updateAcronymDeckList();
    this.currentAcronymIndex = 0;
    const activeQ = (document.getElementById("acronym-search-input")?.value || "").trim();
    if (activeQ) {
      this.searchAcronyms(activeQ);
    } else {
      this.renderAcronymFlashcard();
      if (!document.getElementById("acro-table-view").classList.contains("hidden")) {
        this.renderAcronymTable("");
      }
    }
  }

  renderAcronymFlashcard() {
    const list = this.filteredAcronyms;
    const mainCard = document.getElementById("main-flashcard");
    const controls = document.querySelector(".flashcard-controls");
    const emptyState = document.getElementById("fc-empty-state");
    const counterText = document.getElementById("fc-counter-text");
    const progressFill = document.getElementById("fc-progress-fill");
    const statusBadge = document.getElementById("fc-deck-status");
    const resumeText = document.getElementById("acro-resume-text");

    if (statusBadge) {
      statusBadge.innerText = `${this.acronymsMastered.size} Mastered`;
    }

    // Handle Empty Decks (e.g. all mastered, or 0 mastered cards)
    if (!list || list.length === 0) {
      if (mainCard) mainCard.classList.add("hidden");
      if (controls) controls.classList.add("hidden");
      if (emptyState) {
        emptyState.classList.remove("hidden");
        const titleEl = document.getElementById("fc-empty-title");
        const descEl = document.getElementById("fc-empty-desc");
        const iconEl = document.getElementById("fc-empty-icon");
        const actionsEl = document.getElementById("fc-empty-actions");

        if (this.currentDeckMode === "learning") {
          if (iconEl) iconEl.innerText = "🏆";
          if (titleEl) titleEl.innerText = "All Active Cards Mastered!";
          if (descEl) descEl.innerText = "Incredible work! You have marked all acronyms in this selection as mastered. Review them in the Mastered Deck or reset to practice again.";
          if (actionsEl) {
            actionsEl.innerHTML = `
              <button class="btn-primary-action" onclick="app.setAcronymDeck('mastered')">Review Mastered Deck</button>
              <button class="btn-secondary-action" onclick="app.resetCurrentDeckMastery()">Reset Mastery for this Deck</button>
            `;
          }
        } else if (this.currentDeckMode === "srs") {
          if (iconEl) iconEl.innerText = "✨";
          if (titleEl) titleEl.innerText = "Zero Due SRS Acronyms!";
          if (descEl) descEl.innerText = "You are completely caught up on scheduled acronym reviews. Practice new cards or inspect your 5-Box SRS Tracker.";
          if (actionsEl) {
            actionsEl.innerHTML = `
              <button class="btn-primary-action" onclick="app.switchTab('srs')">Open SRS Tracker</button>
              <button class="btn-secondary-action" onclick="app.setAcronymDeck('learning')">Go to Learning Deck</button>
            `;
          }
        } else if (this.currentDeckMode === "mastered") {
          if (iconEl) iconEl.innerText = "🎯";
          if (titleEl) titleEl.innerText = "No Mastered Cards Yet";
          if (descEl) descEl.innerText = "Cards you mark as mastered in the Learning Deck will be placed here for later revision.";
          if (actionsEl) {
            actionsEl.innerHTML = `
              <button class="btn-primary-action" onclick="app.setAcronymDeck('learning')">Go to Learning Deck</button>
            `;
          }
        } else {
          if (iconEl) iconEl.innerText = "🔍";
          if (titleEl) titleEl.innerText = "No Acronyms Found";
          if (descEl) descEl.innerText = "No acronyms match the active domain filter.";
          if (actionsEl) {
            actionsEl.innerHTML = `
              <button class="btn-primary-action" onclick="app.filterAcronymsByDomain('all')">Show All Domains</button>
            `;
          }
        }
      }

      if (counterText) counterText.innerText = `0 Cards`;
      if (progressFill) progressFill.style.width = this.currentDeckMode === 'learning' ? '100%' : '0%';
      if (resumeText) resumeText.innerText = "Deck Complete";
      return;
    }

    // Active cards available
    if (mainCard) mainCard.classList.remove("hidden");
    if (controls) controls.classList.remove("hidden");
    if (emptyState) emptyState.classList.add("hidden");

    if (this.currentAcronymIndex >= list.length) {
      this.currentAcronymIndex = 0;
    }

    const item = list[this.currentAcronymIndex];
    if (!item) return;

    // FRONT OF CARD
    const frontTerm = document.getElementById("card-acro-term");
    if (frontTerm) frontTerm.innerText = item.acronym;

    const frontDomain = document.getElementById("card-acro-domain");
    if (frontDomain) frontDomain.innerText = `Domain ${item.domain || 1}.0`;

    const frontCat = document.getElementById("card-acro-category");
    if (frontCat) frontCat.innerText = item.category || "General Security";

    // BACK OF CARD
    const backTerm = document.getElementById("card-acro-back-term");
    if (backTerm) backTerm.innerText = item.acronym;

    const backDomain = document.getElementById("card-acro-back-domain");
    if (backDomain) backDomain.innerText = `Domain ${item.domain || 1}.0`;

    const backCat = document.getElementById("card-acro-back-category");
    if (backCat) backCat.innerText = item.category || "General Security";

    const backDef = document.getElementById("card-acro-def");
    if (backDef) backDef.innerText = item.expansion || item.definition;

    const backExp = document.getElementById("card-acro-explanation");
    if (backExp) {
      backExp.innerText = item.explanation || `The standard abbreviation for ${item.expansion || item.definition} in the CompTIA Security+ blueprint.`;
    }

    const backCue = document.getElementById("card-acro-exam-tip");
    if (backCue) {
      backCue.innerText = item.exam_tip || `Recognize ${item.acronym} under Domain ${item.domain || 1}.0 objectives.`;
    }

    // COUNTER & PROGRESS
    if (counterText) {
      counterText.innerText = `Card ${this.currentAcronymIndex + 1} of ${list.length}`;
    }

    const pct = Math.round(((this.currentAcronymIndex + 1) / list.length) * 100);
    if (progressFill) progressFill.style.width = `${pct}%`;

    // RESUME NOTIFICATION / TRACKING
    localStorage.setItem("secplus_acro_resume_term", item.acronym);
    if (resumeText) {
      const modeLabel = this.currentDeckMode === 'learning' ? 'Learning' : (this.currentDeckMode === 'mastered' ? 'Mastered' : 'All');
      resumeText.innerText = `Resumed at Card ${this.currentAcronymIndex + 1}: ${item.acronym} (${modeLabel})`;
    }

    // MASTERED / UNMASTER BUTTON STATE
    const isMastered = this.acronymsMastered.has(item.acronym);
    const masterBtn = document.getElementById("fc-master-btn");
    const masterText = document.getElementById("fc-master-btn-text");

    if (masterBtn && masterText) {
      masterBtn.classList.remove("is-mastered", "unmaster");
      if (this.currentDeckMode === "mastered") {
        masterBtn.classList.add("unmaster");
        masterText.innerText = "Unmaster (Move to Learning)";
      } else if (this.currentDeckMode === "learning") {
        masterText.innerText = "Mark Mastered";
      } else {
        masterBtn.classList.toggle("is-mastered", isMastered);
        masterText.innerText = isMastered ? "Mastered ✓ (Click to Unmaster)" : "Mark Mastered";
      }
    }

    // Unflip card
    if (mainCard) mainCard.classList.remove("flipped");

    // Update flashcard SRS metadata bar
    const srsMetaEl = document.getElementById("fc-srs-meta");
    if (srsMetaEl) {
      const meta = this.srsSchedule && this.srsSchedule.acronyms ? this.srsSchedule.acronyms[item.acronym] : null;
      if (!meta) {
        srsMetaEl.textContent = "SRS: Not scheduled yet — rate below to start spaced intervals";
      } else {
        const box = this.getSRSBox(meta.intervalDays);
        const due = this.formatSRSDueRelative(meta.dueAt);
        srsMetaEl.textContent = `SRS: ${this.getSRSBoxLabel(box)} • ${due.label} • ${meta.reps || 0} reps`;
      }
    }
  }

  rateCurrentAcronymSRS(quality) {
    const list = this.filteredAcronyms;
    if (!list || list.length === 0) return;
    const item = list[this.currentAcronymIndex];
    if (!item) return;

    this.recordSRSReview("acronyms", item.acronym, quality);
    this.recordPlanAutoEvent("srs");

    if (quality === "easy") {
      this.acronymsMastered.add(item.acronym);
    } else if (quality === "again") {
      this.acronymsMastered.delete(item.acronym);
    }
    try {
      localStorage.setItem("secplus_acro_mastered", JSON.stringify([...this.acronymsMastered]));
    } catch (e) { /* ignore */ }

    this.updateAcronymDeckList();
    if (this.currentDeckMode === "srs" || this.currentDeckMode === "learning" || this.currentDeckMode === "mastered") {
      if (this.currentAcronymIndex >= this.filteredAcronyms.length) {
        this.currentAcronymIndex = Math.max(0, this.filteredAcronyms.length - 1);
      }
      this.renderAcronymFlashcard();
    } else {
      this.nextFlashcard();
    }
    this.refreshProgressDisplays();
  }

  flipFlashcard() {
    const cardEl = document.getElementById("main-flashcard");
    if (cardEl) cardEl.classList.toggle("flipped");
  }

  nextFlashcard() {
    const list = this.filteredAcronyms;
    if (!list || list.length === 0) return;
    if (this.currentAcronymIndex < list.length - 1) {
      this.currentAcronymIndex++;
    } else {
      this.currentAcronymIndex = 0; // Loop back
    }
    this.renderAcronymFlashcard();
  }

  prevFlashcard() {
    const list = this.filteredAcronyms;
    if (!list || list.length === 0) return;
    if (this.currentAcronymIndex > 0) {
      this.currentAcronymIndex--;
    } else {
      this.currentAcronymIndex = list.length - 1; // Loop back
    }
    this.renderAcronymFlashcard();
  }

  toggleAcronymMastered() {
    const list = this.filteredAcronyms;
    if (!list || list.length === 0) return;

    const item = list[this.currentAcronymIndex];
    if (!item) return;

    const wasMastered = this.acronymsMastered.has(item.acronym);
    if (wasMastered) {
      this.acronymsMastered.delete(item.acronym);
      this.recordSRSReview("acronyms", item.acronym, "again");
    } else {
      this.acronymsMastered.add(item.acronym);
      this.recordSRSReview("acronyms", item.acronym, "easy");
    }

    localStorage.setItem("secplus_acro_mastered", JSON.stringify([...this.acronymsMastered]));

    // Update deck list because membership changed
    this.updateAcronymDeckList();

    if (this.currentDeckMode === "learning" || this.currentDeckMode === "mastered") {
      // The card has been moved out of this active deck!
      if (this.currentAcronymIndex >= this.filteredAcronyms.length) {
        this.currentAcronymIndex = Math.max(0, this.filteredAcronyms.length - 1);
      }
      this.renderAcronymFlashcard();
    } else {
      // All cards deck: stay or advance
      this.nextFlashcard();
    }
    this.refreshProgressDisplays();
  }

  resetCurrentDeckMastery() {
    if (!confirm("Are you sure you want to reset mastery for these acronyms? They will all return to your Learning Deck.")) return;

    if (this.currentAcronymDomainFilter === "all") {
      this.acronymsMastered.clear();
    } else {
      const dNum = parseInt(this.currentAcronymDomainFilter);
      this.acronyms.filter(a => a.domain === dNum).forEach(a => {
        this.acronymsMastered.delete(a.acronym);
      });
    }

    localStorage.setItem("secplus_acro_mastered", JSON.stringify([...this.acronymsMastered]));
    this.updateAcronymDeckList();
    this.currentAcronymIndex = 0;
    this.renderAcronymFlashcard();
    this.refreshProgressDisplays();
  }

  startAcronymQuiz() {
    this.acroQuizScore = { correct: 0, total: 0 };
    this.nextAcronymQuizQuestion();
  }

  nextAcronymQuizQuestion() {
    const pool = this.filteredAcronyms.length >= 4 ? this.filteredAcronyms : this.acronyms;
    if (!pool || pool.length === 0) return;

    const target = pool[Math.floor(Math.random() * pool.length)];
    const targetDef = target.expansion || target.definition;

    const distractors = this.acronyms
      .filter(a => a.acronym !== target.acronym)
      .sort(() => 0.5 - Math.random())
      .slice(0, 3)
      .map(a => a.expansion || a.definition);

    const choices = [targetDef, ...distractors].sort(() => 0.5 - Math.random());
    this.acroQuizCurrent = { target, choices, correct: targetDef };

    document.getElementById("acro-quiz-score").innerText = `Score: ${this.acroQuizScore.correct} / ${this.acroQuizScore.total}`;
    document.getElementById("acro-quiz-term").innerHTML = `What is the official term for <strong style="color:var(--accent-blue)">${target.acronym}</strong>?`;

    const container = document.getElementById("acro-quiz-options-container");
    container.innerHTML = "";
    document.getElementById("acro-quiz-feedback").classList.add("hidden");
    document.getElementById("acro-quiz-next-btn").classList.add("hidden");

    choices.forEach(c => {
      const btn = document.createElement("button");
      btn.className = "option-item";
      btn.style.width = "100%";
      btn.style.cursor = "pointer";
      btn.innerHTML = `<span style="font-weight: 600">${c}</span>`;
      btn.addEventListener("click", () => {
        this.checkAcronymQuizChoice(c, targetDef, btn, target);
      });
      container.appendChild(btn);
    });
  }

  checkAcronymQuizChoice(selected, correct, clickedBtn, target) {
    const isCorrect = selected === correct;
    this.acroQuizScore.total++;
    if (isCorrect) this.acroQuizScore.correct++;
    this.recordSRSReview("acronyms", target.acronym, isCorrect ? "good" : "again");
    this.refreshProgressDisplays();

    document.getElementById("acro-quiz-score").innerText = `Score: ${this.acroQuizScore.correct} / ${this.acroQuizScore.total}`;

    document.querySelectorAll("#acro-quiz-options-container .option-item").forEach(b => {
      b.disabled = true;
      if (b.innerText.trim() === correct) {
        b.style.borderColor = "var(--accent-green)";
        b.style.backgroundColor = "rgba(16, 185, 129, 0.15)";
      } else if (b === clickedBtn && !isCorrect) {
        b.style.borderColor = "var(--accent-red)";
        b.style.backgroundColor = "rgba(239, 68, 68, 0.15)";
      }
    });

    const fb = document.getElementById("acro-quiz-feedback");
    fb.className = `quiz-feedback-box ${isCorrect ? 'correct' : 'incorrect'}`;
    const expText = target.explanation ? `<br><small style="margin-top:6px; display:block; font-weight:normal; color:var(--text-secondary)">💡 ${target.explanation}</small>` : '';
    fb.innerHTML = isCorrect
      ? `<strong>✓ Correct!</strong> ${target.acronym} = ${correct}${expText}`
      : `<strong>✗ Incorrect!</strong> ${target.acronym} = <strong>${correct}</strong>${expText}`;
    fb.classList.remove("hidden");

    document.getElementById("acro-quiz-next-btn").classList.remove("hidden");
  }

  renderAcronymTable(query = "") {
    const tbody = document.getElementById("acronym-table-body");
    if (!tbody || !this.acronyms) return;
    tbody.innerHTML = "";

    const raw = (query || "").trim();
    const fullQ = this.normalizeSearchText(raw);
    const tokens = this.tokenizeSearchQuery(raw);
    const pool = this.filteredAcronyms || [];

    let filtered = pool;
    if (tokens.length > 0) {
      const scored = [];
      pool.forEach(a => {
        const termL = this.normalizeSearchText(a.acronym);
        const expL = this.normalizeSearchText(a.expansion || a.definition);
        const bodyL = this.normalizeSearchText(`${a.explanation || ""} ${a.exam_tip || ""} ${a.category || ""}`);
        const combined = `${termL} ${expL} ${bodyL}`;
        if (!tokens.every(t => combined.includes(t))) return;

        let score = 0;
        if (termL === fullQ) score += 150;
        else if (termL.startsWith(fullQ)) score += 90;
        else if (expL.includes(fullQ)) score += 45;
        tokens.forEach(t => {
          if (termL.includes(t)) score += 25;
          else if (expL.includes(t)) score += 12;
          else score += 4;
        });
        scored.push({ a, score });
      });
      scored.sort((a, b) => b.score - a.score);
      filtered = scored.map(s => s.a);
    }

    if (filtered.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="5" style="text-align:center; padding: 32px; color: var(--text-muted)">
            No acronyms match the active deck filter${raw ? ` and search "${this.escapeHTML(raw)}"` : ''}.
          </td>
        </tr>
      `;
      return;
    }

    const hl = (txt) => tokens.length > 0 ? this.highlightSearchHTML(txt, tokens) : this.escapeHTML(txt);
    filtered.forEach(a => {
      const tr = document.createElement("tr");
      const isMastered = this.acronymsMastered.has(a.acronym);
      const escJsTerm = String(a.acronym || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
      tr.innerHTML = `
        <td class="acro-col-term">
          <div>${hl(a.acronym)}</div>
          <button type="button" class="acro-table-master-btn ${isMastered ? 'is-mastered' : ''}" aria-pressed="${isMastered ? 'true' : 'false'}" onclick="app.toggleAcronymMasteredByTerm('${escJsTerm}')">
            ${isMastered ? '✓ Mastered' : '+ Master'}
          </button>
        </td>
        <td class="acro-col-name">${hl(a.expansion || a.definition)}</td>
        <td>
          <span class="domain-badge d${a.domain || 1}">D${a.domain || 1}.0</span>
          <div style="font-size:0.7rem; color:var(--text-muted); margin-top:4px">${hl(a.category || 'General')}</div>
        </td>
        <td class="acro-col-desc">${hl(a.explanation || '')}</td>
        <td><div class="acro-col-cue">${hl(a.exam_tip || '')}</div></td>
      `;
      tbody.appendChild(tr);
    });
  }

  clearAcronymSearch() {
    const inp = document.getElementById("acronym-search-input");
    const clr = document.getElementById("acronym-search-clear");
    const fb = document.getElementById("acro-search-feedback");
    if (inp) inp.value = "";
    if (clr) clr.classList.add("hidden");
    if (fb) {
      fb.classList.add("hidden");
      fb.textContent = "";
    }
    if (!document.getElementById("acro-table-view").classList.contains("hidden")) {
      this.renderAcronymTable("");
    }
    if (inp) inp.focus();
  }

  searchAcronyms(query) {
    const raw = (query || "").trim();
    const clr = document.getElementById("acronym-search-clear");
    const fb = document.getElementById("acro-search-feedback");
    if (clr) clr.classList.toggle("hidden", raw.length === 0);

    if (!document.getElementById("acro-table-view").classList.contains("hidden")) {
      this.renderAcronymTable(raw);
      if (fb) fb.classList.add("hidden");
      return;
    }

    if (!raw) {
      if (fb) {
        fb.classList.add("hidden");
        fb.textContent = "";
      }
      return;
    }

    const fullQ = this.normalizeSearchText(raw);
    const tokens = this.tokenizeSearchQuery(raw);
    const pool = this.filteredAcronyms.length > 0 ? this.filteredAcronyms : this.acronyms;

    let bestIdx = -1;
    let bestScore = -1;
    let matchCount = 0;

    pool.forEach((a, i) => {
      const termL = this.normalizeSearchText(a.acronym);
      const expL = this.normalizeSearchText(a.expansion || a.definition);
      const bodyL = this.normalizeSearchText(`${a.explanation || ""} ${a.exam_tip || ""}`);
      const combined = `${termL} ${expL} ${bodyL}`;
      if (!tokens.every(t => combined.includes(t))) return;
      matchCount++;

      let score = 0;
      if (termL === fullQ) score += 150;
      else if (termL.startsWith(fullQ)) score += 90;
      else if (expL.includes(fullQ)) score += 45;
      tokens.forEach(t => {
        if (termL.includes(t)) score += 25;
        else if (expL.includes(t)) score += 12;
        else score += 4;
      });
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    });

    if (bestIdx !== -1) {
      this.currentAcronymIndex = bestIdx;
      this.renderAcronymFlashcard();
      if (fb) {
        const matched = pool[bestIdx];
        fb.textContent = `Showing best match "${matched.acronym}" (${matchCount} matching card${matchCount === 1 ? "" : "s"} in active deck)`;
        fb.classList.remove("hidden", "no-match");
      }
    } else if (fb) {
      fb.textContent = `No cards in this deck match "${raw}" — try switching to "All Cards" or "Searchable Knowledge Table".`;
      fb.classList.remove("hidden");
      fb.classList.add("no-match");
    }
  }

  // --- CHEAT SHEETS ---
  updateCheatTabBadges() {
    document.querySelectorAll(".cs-tab-btn").forEach(btn => {
      const oc = btn.getAttribute("onclick") || "";
      const m = oc.match(/showCheatTab\(['"]([^'"]+)['"]\)/);
      if (!m) return;
      const key = m[1];
      const isRev = this.reviewedCheatsheets && this.reviewedCheatsheets.has(key);
      btn.classList.toggle("is-reviewed", !!isRev);
      const existingCheck = btn.querySelector(".cs-tab-check");
      if (isRev && !existingCheck) {
        const span = document.createElement("span");
        span.className = "cs-tab-check";
        span.setAttribute("aria-hidden", "true");
        span.textContent = "✓";
        btn.appendChild(span);
      } else if (!isRev && existingCheck) {
        existingCheck.remove();
      }
    });
  }

  showCheatTab(tabKey) {
    this.currentCheatTab = tabKey;
    document.querySelectorAll(".cs-tab-btn").forEach(b => b.classList.remove("active"));
    const activeBtn = Array.from(document.querySelectorAll(".cs-tab-btn")).find(b => b.getAttribute("onclick")?.includes(`'${tabKey}'`));
    if (activeBtn) activeBtn.classList.add("active");

    const area = document.getElementById("cheat-content-area");
    if (!this.db || !this.db.cheatsheet) return;

    if (tabKey === "ports") {
      const ports = this.db.cheatsheet.ports || [];
      area.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; flex-wrap:wrap; gap:8px">
          <h3 style="margin:0">Core Security+ Ports & Protocols (TCP/UDP)</h3>
          <span style="font-size:0.8rem; color:var(--text-muted)">Essential for network firewall rules, PBQs, and traffic triage</span>
        </div>
        <table class="styled-table">
          <thead>
            <tr><th style="width:14%">Port</th><th style="width:20%">Protocol</th><th>Description & Security Context</th></tr>
          </thead>
          <tbody>
            ${ports.map((p, idx) => `
              <tr class="cs-searchable-item" data-cs-key="ports-${idx}">
                <td style="font-family: var(--font-mono); font-weight: 700; color: var(--accent-cyan)">${p.port}</td>
                <td><strong>${p.proto}</strong></td>
                <td>${p.desc}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
    } else if (tabKey === "crypto") {
      const crypto = this.db.cheatsheet.crypto || [];
      area.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; flex-wrap:wrap; gap:8px">
          <h3 style="margin:0">High-Yield Cryptography & Ciphers</h3>
          <span style="font-size:0.8rem; color:var(--text-muted)">Symmetric vs Asymmetric, Hashing, Key Stretching & Quantum-Resistant</span>
        </div>
        <div style="display: flex; flex-direction: column; gap: 14px">
          ${crypto.map((c, idx) => `
            <div class="cs-searchable-item" data-cs-key="crypto-${idx}" style="background: var(--bg-card); padding: 16px; border-radius: var(--radius-sm); border: 1px solid var(--border-color)">
              <h4 style="color: var(--accent-blue); margin-bottom: 6px">${c.term}</h4>
              <p style="font-size: 0.95rem; color: var(--text-secondary); line-height: 1.6">${c.details}</p>
            </div>
          `).join('')}
        </div>
      `;
    } else if (tabKey === "volatility") {
      const vol = this.db.cheatsheet.volatility || [];
      const principles = this.db.cheatsheet.forensics_principles || [];
      area.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; flex-wrap:wrap; gap:8px">
          <h3 style="margin:0">RFC 3227 Order of Volatility & Digital Forensics</h3>
          <span style="font-size:0.8rem; color:var(--text-muted)">Must be collected in order from most volatile to least volatile</span>
        </div>

        <table class="styled-table" style="margin-bottom: 24px">
          <thead>
            <tr>
              <th style="width: 14%">Volatility Rank</th>
              <th style="width: 32%">Evidence Target</th>
              <th style="width: 18%">Typical Lifespan</th>
              <th>Forensic Acquisition Context</th>
            </tr>
          </thead>
          <tbody>
            ${vol.map((v, i) => `
              <tr class="cs-searchable-item" data-cs-key="vol-${i}">
                <td>
                  <span class="cs-rank-pill ${i === 0 ? 'high' : (i <= 2 ? 'med' : 'low')}">${v.rank}</span>
                </td>
                <td style="font-weight: 700; color: var(--text-primary)">${v.target}</td>
                <td style="font-family: var(--font-mono); font-size: 0.82rem; color: var(--text-secondary)">${v.lifespan}</td>
                <td style="font-size: 0.88rem; color: var(--text-secondary)">${v.context}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <h4 style="margin: 20px 0 12px; color: var(--text-primary)">Core Digital Forensics Principles & Standards</h4>
        <div class="cs-card-grid">
          ${principles.map((p, idx) => `
            <div class="cs-feature-card cs-searchable-item" data-cs-key="fp-${idx}">
              <div class="cs-card-header">
                <h5 class="cs-card-title">${p.concept}</h5>
                <span class="cs-tag">${p.rule}</span>
              </div>
              <p style="font-size: 0.88rem; color: var(--text-secondary); line-height: 1.55; margin: 0">${p.details}</p>
            </div>
          `).join('')}
        </div>
      `;
    } else if (tabKey === "attacks") {
      const attacks = this.db.cheatsheet.attacks || [];
      area.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; flex-wrap:wrap; gap:8px">
          <h3 style="margin:0">Network & Application Attacks, Indicators & Mitigations</h3>
          <span style="font-size:0.8rem; color:var(--text-muted)">Common attack vectors, diagnostic signs, and primary defensive controls</span>
        </div>

        <div class="cs-card-grid">
          ${attacks.map((a, idx) => `
            <div class="cs-feature-card cs-searchable-item" data-cs-key="att-${idx}">
              <div class="cs-card-header">
                <h5 class="cs-card-title">${a.attack}</h5>
                <span class="cs-tag">${a.vector}</span>
              </div>
              <p style="font-size: 0.88rem; color: var(--text-secondary); line-height: 1.5; margin: 0">${a.mechanism}</p>
              
              <div class="cs-row-label">Key Indicators / Log Evidence:</div>
              <div class="cs-indicator-box">${a.indicators}</div>

              <div class="cs-row-label">Primary Exam Mitigation:</div>
              <div class="cs-mitigation-box">${a.mitigation}</div>
            </div>
          `).join('')}
        </div>
      `;
    } else if (tabKey === "iam") {
      const iam = this.db.cheatsheet.iam || [];
      area.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; flex-wrap:wrap; gap:8px">
          <h3 style="margin:0">Authentication, IAM & Federation Standards</h3>
          <span style="font-size:0.8rem; color:var(--text-muted)">RADIUS vs TACACS+, Kerberos, SAML, OAuth 2.0, OIDC, SCIM, and Access Control Models</span>
        </div>

        <div style="display: flex; flex-direction: column; gap: 14px">
          ${iam.map((item, idx) => `
            <div class="cs-searchable-item" data-cs-key="iam-${idx}" style="background: var(--bg-card); padding: 18px; border-radius: var(--radius-sm); border: 1px solid var(--border-color)">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px">
                <h4 style="color: var(--accent-blue); margin: 0">${item.protocol}</h4>
                <span class="cs-tag">${item.category}</span>
              </div>
              <p style="font-size: 0.92rem; color: var(--text-secondary); line-height: 1.6; margin: 0">${item.summary}</p>
            </div>
          `).join('')}
        </div>
      `;
    } else if (tabKey === "cloud") {
      const cloud = this.db.cheatsheet.cloud || [];
      area.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; flex-wrap:wrap; gap:8px">
          <h3 style="margin:0">Cloud Architecture, SASE & Zero Trust Principles</h3>
          <span style="font-size:0.8rem; color:var(--text-muted)">Shared Responsibility, CASB, SASE, NIST SP 800-207 Zero Trust, and Cloud Storage</span>
        </div>

        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 16px">
          ${cloud.map((c, idx) => `
            <div class="cs-searchable-item" data-cs-key="cloud-${idx}" style="background: var(--bg-card); padding: 18px; border-radius: var(--radius-sm); border: 1px solid var(--border-color); display: flex; flex-direction: column; gap: 8px">
              <h4 style="color: var(--accent-cyan); margin: 0">${c.pillar}</h4>
              <p style="font-size: 0.9rem; color: var(--text-secondary); line-height: 1.6; margin: 0">${c.details}</p>
            </div>
          `).join('')}
        </div>
      `;
    } else if (tabKey === "compliance") {
      const compliance = this.db.cheatsheet.compliance || [];
      area.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; flex-wrap:wrap; gap:8px">
          <h3 style="margin:0">Governance, Regulatory Compliance & Security Frameworks</h3>
          <span style="font-size:0.8rem; color:var(--text-muted)">GDPR, HIPAA, PCI-DSS, SOX, NIST CSF 2.0, NIST SP 800-53, ISO 27001/2, SOC 2, and CIS Controls</span>
        </div>

        <table class="styled-table">
          <thead>
            <tr>
              <th style="width: 24%">Standard / Regulation</th>
              <th style="width: 22%">Applicability & Scope</th>
              <th>Core Mandates & Security Requirements</th>
            </tr>
          </thead>
          <tbody>
            ${compliance.map((c, idx) => `
              <tr class="cs-searchable-item" data-cs-key="cmp-${idx}">
                <td style="font-weight: 700; color: var(--accent-purple)">${c.standard}</td>
                <td><span class="cs-tag" style="background:rgba(168, 85, 247, 0.1); color:var(--accent-purple); border-color:rgba(168,85,247,0.3)">${c.scope}</span></td>
                <td style="font-size: 0.88rem; color: var(--text-secondary); line-height: 1.55">${c.mandates}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
    } else if (tabKey === "resilience") {
      const raid = this.db.cheatsheet.resilience || [];
      const dr = this.db.cheatsheet.dr_metrics || [];
      area.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; flex-wrap:wrap; gap:8px">
          <h3 style="margin:0">RAID Configurations, High Availability & Disaster Recovery Metrics</h3>
          <span style="font-size:0.8rem; color:var(--text-muted)">Fault tolerance levels, RTO, RPO, MTBF, MTTR, and recovery site tiers</span>
        </div>

        <table class="styled-table" style="margin-bottom: 24px">
          <thead>
            <tr>
              <th style="width: 16%">RAID Level</th>
              <th style="width: 12%">Min Disks</th>
              <th style="width: 18%">Fault Tolerance</th>
              <th style="width: 14%">Usable Cap.</th>
              <th>Optimal Exam Use Case</th>
            </tr>
          </thead>
          <tbody>
            ${raid.map((r, idx) => `
              <tr class="cs-searchable-item" data-cs-key="raid-${idx}">
                <td style="font-weight: 700; font-family: var(--font-mono); color: var(--accent-green)">${r.level}</td>
                <td>${r.min_disks}</td>
                <td><span class="cs-tag" style="background:rgba(16, 185, 129, 0.1); color:#059669; border-color:rgba(16,185,129,0.3)">${r.fault_tolerance}</span></td>
                <td style="font-family: var(--font-mono); font-weight: 600">${r.usable_capacity}</td>
                <td style="font-size: 0.88rem; color: var(--text-secondary)">${r.best_use}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <h4 style="margin: 20px 0 12px; color: var(--text-primary)">Disaster Recovery & Continuity Metrics</h4>
        <div class="cs-card-grid">
          ${dr.map((d, idx) => `
            <div class="cs-feature-card cs-searchable-item" data-cs-key="dr-${idx}">
              <h5 class="cs-card-title" style="color: var(--accent-blue)">${d.metric}</h5>
              <p style="font-size: 0.88rem; color: var(--text-secondary); line-height: 1.55; margin: 0">${d.definition}</p>
            </div>
          `).join('')}
        </div>
      `;
    } else if (tabKey === "ir") {
      const ir = this.db.cheatsheet.incident_response || [];
      area.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; flex-wrap:wrap; gap:8px">
          <h3 style="margin:0">NIST / CompTIA Incident Response Lifecycle (PICERL)</h3>
          <span style="font-size:0.8rem; color:var(--text-muted)">Preparation, Identification, Containment, Eradication, Recovery, Lessons Learned</span>
        </div>
        <div style="display: flex; flex-direction: column; gap: 12px">
          ${ir.map((step, idx) => `
            <div class="cs-searchable-item" data-cs-key="ir-${idx}" style="background: var(--bg-card); padding: 16px; border-radius: var(--radius-sm); border-left: 4px solid var(--accent-purple)">
              <h4 style="margin-bottom: 4px">${step.phase}</h4>
              <p style="color: var(--text-secondary); font-size: 0.9rem">${step.focus}</p>
            </div>
          `).join('')}
        </div>
      `;
    } else if (tabKey === "risk") {
      const formulas = this.db.cheatsheet.risk_formulas || [];
      area.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; flex-wrap:wrap; gap:8px">
          <h3 style="margin:0">Quantitative Risk Management Formulas</h3>
          <span style="font-size:0.8rem; color:var(--text-muted)">ALE, SLE, ARO, MTBF, MTTR calculations</span>
        </div>
        <table class="styled-table">
          <thead>
            <tr><th>Formula / Acronym</th><th>Concept</th><th>Definition</th></tr>
          </thead>
          <tbody>
            ${formulas.map((f, idx) => `
              <tr class="cs-searchable-item" data-cs-key="risk-${idx}">
                <td style="font-family: var(--font-mono); font-weight: 700; color: var(--accent-green)">${f.formula}</td>
                <td><strong>${f.name}</strong></td>
                <td>${f.desc}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
    } else if (tabKey === "controls") {
      const controls = this.db.cheatsheet.security_controls || [];
      area.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; flex-wrap:wrap; gap:8px">
          <h3 style="margin:0">CompTIA Security Control Categories & Types</h3>
          <span style="font-size:0.8rem; color:var(--text-muted)">Technical, Managerial, Operational, Physical & Functional Controls</span>
        </div>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px">
          ${controls.map((c, idx) => `
            <div class="cs-searchable-item" data-cs-key="ctrl-${idx}" style="background: var(--bg-card); padding: 18px; border-radius: var(--radius-sm); border: 1px solid var(--border-color)">
              <h4 style="color: var(--accent-amber); margin-bottom: 8px">${c.category} Controls</h4>
              <p style="font-size: 0.9rem; color: var(--text-secondary)">${c.desc}</p>
            </div>
          `).join('')}
        </div>
      `;
    }

    // Prepend shared Cheat Sheet Reviewed toggle for 14-Day Path tracking
    this.updateCheatTabBadges();
    const isRev = this.reviewedCheatsheets && this.reviewedCheatsheets.has(tabKey);
    const revCount = this.reviewedCheatsheets ? this.reviewedCheatsheets.size : 0;
    const nextPlanSheet = this.getNextUnreviewedPlanSheet(tabKey);
    const statusMsg = isRev
      ? (nextPlanSheet
        ? `✓ ${this.getCheatSheetLabel(tabKey)} saved (${revCount}/11) — next in Day ${nextPlanSheet.dayNum}: ${nextPlanSheet.label}`
        : `✓ ${this.getCheatSheetLabel(tabKey)} saved in your 14-Day Path (${revCount}/11 reviewed)`)
      : `Review this sheet, then mark it complete for your 14-Day Path (${revCount}/11 reviewed).`;
    const barEl = document.createElement("div");
    barEl.className = "cs-review-toolbar";
    barEl.innerHTML = `
      <span class="cs-review-status">${this.escapeHTML(statusMsg)}</span>
      <div class="cs-review-actions">
        ${nextPlanSheet ? `<button type="button" class="btn-primary-action cs-next-sheet-btn" onclick="app.showCheatTab('${nextPlanSheet.tab}')">Next: ${this.escapeHTML(nextPlanSheet.label)} →</button>` : ''}
        ${(isRev || this.activePlanTaskContext) ? `<button type="button" class="btn-outline-sm" onclick="app.switchTab('plan')">← 14-Day Path</button>` : ''}
        <button type="button" class="cs-review-toggle-btn ${isRev ? 'reviewed' : ''}" onclick="app.toggleCheatSheetReviewed('${tabKey}')">
          ${isRev ? "✓ Sheet Reviewed" : "Mark Sheet Reviewed"}
        </button>
      </div>
    `;
    area.prepend(barEl);

    const filterVal = (document.getElementById("cheat-search-input")?.value || "").trim();
    if (filterVal) {
      this.filterCheatSheet(filterVal);
    }
  }

  clearCheatSearch(refocus = true) {
    const inp = document.getElementById("cheat-search-input");
    const clr = document.getElementById("cheat-search-clear");
    if (inp) inp.value = "";
    if (clr) clr.classList.add("hidden");
    this.filterCheatSheet("");
    if (refocus && inp) inp.focus();
  }

  filterCheatSheet(query) {
    const raw = (query || "").trim();
    const clr = document.getElementById("cheat-search-clear");
    if (clr) clr.classList.toggle("hidden", raw.length === 0);

    const area = document.getElementById("cheat-content-area");
    if (!area) return;

    const existingEmpty = area.querySelector(".cs-filter-empty");
    if (existingEmpty) existingEmpty.remove();

    const items = area.querySelectorAll(".cs-searchable-item");
    if (items.length === 0) return;

    const tokens = this.tokenizeSearchQuery(raw);
    let visibleCount = 0;

    items.forEach(el => {
      if (tokens.length === 0) {
        el.style.display = "";
        visibleCount++;
      } else {
        const norm = this.normalizeSearchText(el.innerText);
        const isMatch = tokens.every(t => norm.includes(t));
        el.style.display = isMatch ? "" : "none";
        if (isMatch) visibleCount++;
      }
    });

    if (tokens.length > 0 && visibleCount === 0) {
      const emptyEl = document.createElement("div");
      emptyEl.className = "cs-filter-empty search-empty-panel";
      emptyEl.innerHTML = `
        <div class="search-empty-title">No items in this sheet match "${this.escapeHTML(raw)}"</div>
        <div class="search-empty-sub">Switch cheat sheet tabs above or press <strong>Ctrl+K</strong> to search across all 11 sheets at once.</div>
      `;
      area.appendChild(emptyEl);
    }
  }

  // --- MISSED QUESTIONS REPOSITORY ---
  renderMissedBank() {
    const list = document.getElementById("missed-questions-list");
    if (!list) return;
    list.innerHTML = "";

    const missedIds = Object.keys(this.missedQuestions);
    document.getElementById("missed-total-count").innerText = missedIds.length;
    document.getElementById("missed-count-badge").innerText = missedIds.length;

    if (missedIds.length === 0) {
      list.innerHTML = `
        <div style="text-align: center; padding: 48px; color: var(--text-muted); background: var(--bg-secondary); border-radius: var(--radius-md)">
          🎉 <strong>Missed Bank is completely clear!</strong><br>
          Any questions you answer incorrectly during mock exams or drills appear here for targeted practice.
        </div>
      `;
      return;
    }

    missedIds.forEach((id, idx) => {
      const item = this.missedQuestions[id];
      const card = document.createElement("div");
      card.className = "result-card incorrect";
      card.innerHTML = `
        <div class="rc-header">
          <span class="rc-qnum">Missed Item #${idx + 1} (${item.source || 'Drill'})</span>
          <span class="domain-badge d${item.domain || 1}">Domain ${item.domain || 1}.0</span>
        </div>
        <div class="rc-stem">${this.formatStemHTML(item.stem)}</div>
        <div class="rc-exp-container">
          <div class="rc-exp-title">Key Explanation:</div>
          <div class="rc-exp-body">${this.formatExplanationHTML(item.explanation)}</div>
        </div>
      `;
      list.appendChild(card);
    });
  }

  clearMissedQuestions() {
    if (confirm("Are you sure you want to clear your missed questions repository?")) {
      this.missedQuestions = {};
      this.saveMissedQuestions();
      this.renderMissedBank();
    }
  }
}

// Global instance
let app;
window.addEventListener("DOMContentLoaded", () => {
  app = new SecPlusSimulator();
});
