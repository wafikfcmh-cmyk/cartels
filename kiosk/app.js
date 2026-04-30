(() => {
  "use strict";

  const CFG = {
    apiUrl: "/api/content",
    fallbackUrl: "content.json",
    pollInterval: 60 * 1000,
    idleTimeout: 90 * 1000,
    storage: {
      lang: "cartel.lang",
      content: "cartel.content"
    }
  };

  const STAT_ICON_KINDS = ["anchor", "wave", "shell"];

  const STAT_SVGS = {
    anchor:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22V9"/><path d="M5 12H2a10 10 0 0 0 20 0h-3"/><circle cx="12" cy="9" r="2.5"/></svg>',
    wave:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M2 12c2.2 0 2.2-2.8 4.4-2.8S8.6 12 10.8 12s2.2-2.8 4.4-2.8 2.2 2.8 4.4 2.8 2.2-2.8 4.4-2.8"/><path d="M2 16.5c2.2 0 2.2-2.8 4.4-2.8S8.6 16.5 10.8 16.5s2.2-2.8 4.4-2.8 2.2 2.8 4.4 2.8 2.2-2.8 4.4-2.8"/></svg>',
    shell:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 19c-2-4-1-9 3-13s10-5 12-1-1 8-5 13c-2 3-6 4-10 1Z"/><path d="M9 9c2 2 5 1.5 6-0.5"/></svg>'
  };

  const FALLBACK_CONTENT = {
    version: "0.0.0",
    museum: {
      fr: "Musée de la Mer — Al Hoceima",
      ar: "متحف البحر — الحسيمة",
      en: "Sea Museum — Al Hoceima"
    },
    borneTitle: { fr: "Cartel interactif", ar: "الكشك التفاعلي", en: "Interactive kiosk" },
    intro: { fr: "", ar: "", en: "" },
    featuredNumbers: [],
    ui: {},
    species: []
  };

  const state = {
    lang: "fr",
    content: FALLBACK_CONTENT,
    currentScreen: "home",
    currentSpeciesId: null,
    quizIdx: 0,
    quizScore: 0,
    history: []
  };

  let idleTimer = null;

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const I18N_MAP = {
    "data-i18n-museum": () => localize(state.content.museum),
    "data-i18n-borne": () => localize(state.content.borneTitle),
    "data-i18n-intro": () => localize(state.content.intro),
    "data-i18n-select": () => t("selectSpecies"),
    "data-i18n-overview": () => t("overview"),
    "data-i18n-localnames": () => t("localNames"),
    "data-i18n-size": () => t("size"),
    "data-i18n-habitat": () => t("habitat"),
    "data-i18n-diet": () => t("diet"),
    "data-i18n-distribution": () => t("distribution"),
    "data-i18n-reproduction": () => t("reproduction"),
    "data-i18n-fisheries": () => t("fisheries"),
    "data-i18n-particularity": () => t("particularity"),
    "data-i18n-otherinfo": () => t("otherInfo"),
    "data-i18n-dyk": () => t("didYouKnow"),
    "data-i18n-quiz": () => t("quiz"),
    "data-i18n-back": () => t("back"),
    "data-i18n-home": () => t("home"),
    "data-i18n-factscollection": () => t("factsCollection"),
    "data-i18n-quizprompt": () => t("quizPrompt"),
    "data-i18n-score": () => t("quizScore"),
    "data-i18n-restart": () => t("restart"),
    "data-i18n-newcontent": () => t("newContent"),
    "data-i18n-tap": () => t("tapToStart")
  };

  function t(key) {
    return localize(state.content.ui?.[key]);
  }

  function localize(value) {
    if (!value) return "";
    if (typeof value === "string") return value;
    return value[state.lang] || value.fr || value.en || value.ar || "";
  }

  function applyI18n() {
    Object.entries(I18N_MAP).forEach(([attr, getter]) => {
      $$(`[${attr}]`).forEach((element) => {
        element.textContent = getter();
      });
    });

    document.documentElement.lang = state.lang;
    document.documentElement.dir = state.lang === "ar" ? "rtl" : "ltr";
    $$(".lang-btn").forEach((button) => {
      button.classList.toggle("active", button.dataset.lang === state.lang);
    });
  }

  function currentSpecies() {
    return (state.content.species || []).find((item) => item.id === state.currentSpeciesId) || null;
  }

  function quizPool() {
    const species = currentSpecies() ? [currentSpecies()] : state.content.species || [];
    return species.flatMap((item) =>
      (item.quiz || []).map((question) => ({
        ...question,
        speciesName: localize(item.name)
      }))
    );
  }

  function factsPool() {
    const species = currentSpecies() ? [currentSpecies()] : state.content.species || [];
    return species.flatMap((item) =>
      ((item.didYouKnow && (item.didYouKnow[state.lang] || item.didYouKnow.fr || item.didYouKnow.en)) || [])
        .filter(Boolean)
        .map((fact) => ({
          fact,
          speciesName: localize(item.name)
        }))
    );
  }

  async function loadContent({ remote = false } = {}) {
    if (!remote) {
      try {
        const cached = JSON.parse(localStorage.getItem(CFG.storage.content) || "null");
        if (cached && cached.species) {
          state.content = cached;
        }
      } catch (_) {}
    }

    const urls = [CFG.apiUrl, CFG.fallbackUrl];

    for (const url of urls) {
      try {
        const response = await fetch(`${url}?t=${Date.now()}`, { cache: "no-store" });
        if (!response.ok) continue;
        const payload = await response.json();
        const isNewVersion =
          !state.content?.version ||
          semverGt(payload.version, state.content.version) ||
          payload.publishedAt !== state.content.publishedAt;

        if (isNewVersion || !remote) {
          if (remote && state.content?.version && payload.version !== state.content.version) {
            showUpdateToast();
          }
          state.content = payload;
          try {
            localStorage.setItem(CFG.storage.content, JSON.stringify(payload));
          } catch (_) {}
          return;
        }
      } catch (_) {}
    }
  }

  function semverGt(nextVersion, currentVersion) {
    const nextParts = String(nextVersion || "")
      .split(".")
      .map((part) => parseInt(part, 10) || 0);
    const currentParts = String(currentVersion || "")
      .split(".")
      .map((part) => parseInt(part, 10) || 0);

    for (let index = 0; index < 3; index += 1) {
      if ((nextParts[index] || 0) > (currentParts[index] || 0)) return true;
      if ((nextParts[index] || 0) < (currentParts[index] || 0)) return false;
    }

    return false;
  }

  function showUpdateToast() {
    const banner = $("#updateToast");
    banner.classList.add("show");
    setTimeout(() => {
      banner.classList.remove("show");
      location.reload();
    }, 2600);
  }

  function go(screen, options = {}) {
    if (!options.silent) {
      state.history.push(state.currentScreen);
      if (state.history.length > 16) state.history.shift();
    }

    if (screen === "home") {
      state.currentSpeciesId = null;
      state.quizIdx = 0;
      state.quizScore = 0;
    }

    state.currentScreen = screen;
    $$(".screen").forEach((section) => {
      section.classList.toggle("active", section.dataset.screen === screen);
    });

    render();
    resetIdle();
  }

  function back() {
    const previous = state.history.pop();
    if (previous) {
      go(previous, { silent: true });
      return;
    }
    go("home", { silent: true });
  }

  function render() {
    applyI18n();
    $("#versionTag").textContent = `v${state.content.version || "0.0.0"}`;
    renderHeroStats();
    renderHome();
    renderSpecies();
    renderFacts();
    renderQuiz();
    syncDockActive();
  }

  function renderHeroStats() {
    const wrap = $("#heroStats");
    if (!wrap) return;
    wrap.innerHTML = "";
    (state.content.featuredNumbers || []).forEach((item, index) => {
      const article = document.createElement("article");
      article.className = "stat-card";
      const iconKind = STAT_ICON_KINDS[index % STAT_ICON_KINDS.length];
      article.innerHTML = `
        <span class="stat-icon stat-icon--${iconKind}" aria-hidden="true">${STAT_SVGS[iconKind]}</span>
        <div class="stat-value">${item.value || ""}</div>
        <div class="stat-label">${localize(item.label)}</div>
      `;
      wrap.appendChild(article);
    });
  }

  function renderHome() {
    const grid = $("#speciesGrid");
    grid.innerHTML = "";

    (state.content.species || []).forEach((species) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "species-card";
      button.style.setProperty("--accent-soft", `${species.color || "#6dd0e8"}33`);
      button.innerHTML = `
        <div class="species-photo">
          <img src="${species.image}" alt="${escapeHtml(localize(species.name))}" />
          <div class="species-overlay"></div>
        </div>
        <div class="species-meta">
          <div class="species-name">${escapeHtml(localize(species.name))}</div>
          <div class="species-scientific">${escapeHtml(species.scientific || "")}</div>
          <div class="species-summary">${escapeHtml(localize(species.overview || ""))}</div>
          <div class="species-footer">
            <div class="species-caption">${escapeHtml(localize(species.size || ""))}</div>
            <div class="species-link">${escapeHtml(t("explore"))}</div>
          </div>
        </div>
      `;
      button.addEventListener("click", () => {
        state.currentSpeciesId = species.id;
        state.quizIdx = 0;
        state.quizScore = 0;
        go("species");
      });
      grid.appendChild(button);
    });
  }

  function renderSpecies() {
    const species = currentSpecies();
    if (!species && state.currentScreen === "species") {
      go("home", { silent: true });
      return;
    }
    if (!species) return;

    const hero = $("#detailHero");
    hero.style.setProperty("border-color", `${species.color || "#6dd0e8"}55`);
    hero.style.setProperty("box-shadow", `0 28px 70px ${hexToRgba(species.color || "#6dd0e8", 0.2)}`);

    setImageWithFade($("#speciesHeroImg"), species.image, localize(species.name));
    $("#speciesName").textContent = localize(species.name);
    $("#speciesScientific").textContent = species.scientific || "";
    $("#speciesOverview").textContent = localize(species.overview);
    $("#speciesLocalNames").textContent = localize(species.localNames);
    $("#speciesSize").textContent = localize(species.size);
    $("#speciesParticularity").textContent = localize(species.particularity);

    const otherInfoItems =
      ((species.otherInfo && (species.otherInfo[state.lang] || species.otherInfo.fr || species.otherInfo.en)) || [])
        .filter(Boolean);
    const widget = $("#otherInfoWidget");
    const panel = $("#otherInfoPanel");
    const toggle = $("#otherInfoToggle");
    panel.innerHTML = "";

    if (otherInfoItems.length) {
      widget.hidden = false;
      widget.classList.remove("open");
      toggle.setAttribute("aria-expanded", "false");
      otherInfoItems.forEach((item, index) => {
        const bubble = document.createElement("article");
        bubble.className = "info-bubble";
        bubble.style.setProperty("--bubble-index", index);
        bubble.textContent = item;
        panel.appendChild(bubble);
      });
    } else {
      widget.hidden = true;
      widget.classList.remove("open");
      toggle.setAttribute("aria-expanded", "false");
    }

    const sections = [
      ["habitat", species.habitat],
      ["diet", species.diet],
      ["distribution", species.distribution],
      ["reproduction", species.reproduction],
      ["fisheries", species.fisheries],
      ["source", species.sourceDocument]
    ];

    const wrap = $("#detailSections");
    wrap.innerHTML = "";
    sections.forEach(([labelKey, value]) => {
      const article = document.createElement("article");
      article.className = "detail-section";
      article.dataset.section = labelKey;
      article.innerHTML = `
        <h3>${escapeHtml(t(labelKey))}</h3>
        <p>${escapeHtml(localize(value))}</p>
      `;
      wrap.appendChild(article);
    });
  }

  function renderFacts() {
    const species = currentSpecies();
    $("#factsTitle").textContent = species ? localize(species.name) : t("factsCollection");
    $("#factsSubtitle").textContent = species
      ? localize(species.particularity)
      : localize(state.content.intro);

    const list = $("#factsList");
    list.innerHTML = "";

    factsPool().forEach((item, index) => {
      const row = document.createElement("li");
      row.className = "fact-item";
      row.dataset.index = String(index + 1).padStart(2, "0");
      row.textContent = species ? item.fact : `${item.speciesName} — ${item.fact}`;
      list.appendChild(row);
    });
  }

  function renderQuiz() {
    const species = currentSpecies();
    const pool = quizPool();

    $("#quizTitle").textContent = species ? localize(species.name) : t("quiz");
    $("#scoreTotal").textContent = `/ ${pool.length}`;
    const progressFill = $("#quizProgressFill");
    if (progressFill) {
      progressFill.style.width = pool.length ? `${(Math.min(state.quizIdx, pool.length) / pool.length) * 100}%` : "0%";
    }

    if (!pool.length) {
      $("#quizQuestion").textContent = t("notAvailable");
      $("#quizOptions").innerHTML = "";
      $("#quizFeedback").textContent = "";
      $("#quizResult").hidden = true;
      $("#quizStep").textContent = "0 / 0";
      if (progressFill) progressFill.style.width = "0%";
      return;
    }

    if (state.quizIdx >= pool.length) {
      $("#quizQuestion").textContent = "";
      $("#quizOptions").innerHTML = "";
      $("#quizFeedback").classList.remove("show");
      $("#quizResult").hidden = false;
      $("#scoreNum").textContent = String(state.quizScore);
      $("#quizStep").textContent = `${pool.length} / ${pool.length}`;
      if (progressFill) progressFill.style.width = "100%";
      return;
    }

    const currentQuestion = pool[state.quizIdx];
    $("#quizResult").hidden = true;
    $("#quizStep").textContent = `${state.quizIdx + 1} / ${pool.length}`;
    $("#quizQuestion").textContent = localize(currentQuestion.question);
    if (progressFill) {
      progressFill.style.width = `${((state.quizIdx + 0.35) / pool.length) * 100}%`;
    }

    const options = $("#quizOptions");
    options.innerHTML = "";
    currentQuestion.options.forEach((option, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "quiz-option";
      const badge = String.fromCharCode(65 + (index % 26));
      button.innerHTML = `
        <span class="quiz-option-badge" aria-hidden="true">${badge}</span>
        <span class="quiz-option-text">${escapeHtml(localize(option))}</span>
      `;
      button.addEventListener("click", () => answerQuiz(index, currentQuestion.answer));
      options.appendChild(button);
    });

    $("#quizFeedback").textContent = "";
    $("#quizFeedback").classList.remove("show");
  }

  function answerQuiz(selectedIndex, correctIndex) {
    const buttons = $$(".quiz-option");
    buttons.forEach((button) => {
      button.disabled = true;
    });

    buttons[selectedIndex].classList.add(selectedIndex === correctIndex ? "correct" : "wrong");
    if (buttons[correctIndex]) {
      buttons[correctIndex].classList.add("correct");
    }

    if (selectedIndex === correctIndex) {
      state.quizScore += 1;
    }

    const feedback = $("#quizFeedback");
    feedback.textContent = selectedIndex === correctIndex ? t("correct") : t("wrong");
    feedback.classList.add("show");

    setTimeout(() => {
      state.quizIdx += 1;
      renderQuiz();
    }, 1200);
  }

  function restartQuiz() {
    state.quizIdx = 0;
    state.quizScore = 0;
    renderQuiz();
  }

  function resetIdle() {
    clearTimeout(idleTimer);
    $("#screensaver").classList.remove("active");
    idleTimer = setTimeout(triggerIdle, CFG.idleTimeout);
  }

  function triggerIdle() {
    $("#screensaver").classList.add("active");
    state.history = [];
    state.quizIdx = 0;
    state.quizScore = 0;
    go("home", { silent: true });
  }

  function bindIdleResetEvents() {
    ["pointerdown", "touchstart", "keydown", "wheel", "mousemove"].forEach((eventName) => {
      window.addEventListener(eventName, resetIdle, { passive: true });
    });
    $("#screensaver").addEventListener("click", resetIdle);
  }

  function spawnBubbles() {
    const wrap = $("#ambientBubbles");
    for (let index = 0; index < 20; index += 1) {
      const bubble = document.createElement("div");
      bubble.className = "bubble";
      bubble.style.setProperty("--bubble-left", `${Math.random() * 100}%`);
      bubble.style.setProperty("--bubble-size", `${0.45 + Math.random() * 1}rem`);
      bubble.style.setProperty("--bubble-duration", `${9 + Math.random() * 10}s`);
      bubble.style.setProperty("--bubble-delay", `${-Math.random() * 14}s`);
      wrap.appendChild(bubble);
    }
  }

  function bind() {
    $$(".lang-btn").forEach((button) => {
      button.addEventListener("click", () => {
        state.lang = button.dataset.lang;
        try {
          localStorage.setItem(CFG.storage.lang, state.lang);
        } catch (_) {}
        render();
      });
    });

    $$("[data-go]").forEach((button) => {
      button.addEventListener("click", () => {
        const destination = button.dataset.go;
        if (destination === "back") return back();
        if (destination === "quiz") {
          state.quizIdx = 0;
          state.quizScore = 0;
        }
        go(destination);
      });
    });

    $("#btnRestart").addEventListener("click", restartQuiz);

    const otherInfoToggle = $("#otherInfoToggle");
    if (otherInfoToggle) {
      otherInfoToggle.addEventListener("click", () => {
        const widget = $("#otherInfoWidget");
        const isOpen = widget.classList.toggle("open");
        otherInfoToggle.setAttribute("aria-expanded", String(isOpen));
      });
    }

    document.addEventListener("contextmenu", (event) => event.preventDefault());

    let fullscreenRequested = false;
    document.addEventListener(
      "pointerdown",
      () => {
        if (fullscreenRequested) return;
        if (document.documentElement.requestFullscreen) {
          document.documentElement.requestFullscreen().catch(() => {});
        }
        fullscreenRequested = true;
      },
      { once: true }
    );
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function hexToRgba(hex, alpha) {
    const normalized = hex.replace("#", "");
    if (normalized.length !== 6) return `rgba(109, 208, 232, ${alpha})`;
    const red = parseInt(normalized.slice(0, 2), 16);
    const green = parseInt(normalized.slice(2, 4), 16);
    const blue = parseInt(normalized.slice(4, 6), 16);
    return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
  }

  function setImageWithFade(imgEl, src, alt) {
    if (!imgEl) return;
    imgEl.classList.add("media-fade");
    imgEl.classList.remove("is-ready");

    const onReady = () => {
      imgEl.classList.add("is-ready");
    };

    imgEl.onload = onReady;
    imgEl.onerror = onReady;
    imgEl.src = src || "";
    imgEl.alt = alt || "";
    if (imgEl.complete && imgEl.naturalWidth) {
      requestAnimationFrame(onReady);
    }
  }

  function syncDockActive() {
    $$("[data-go]").forEach((button) => {
      const destination = button.dataset.go;
      const isActive = destination === state.currentScreen;
      button.classList.toggle("is-active", Boolean(isActive));
    });
  }

  async function init() {
    try {
      const savedLang = localStorage.getItem(CFG.storage.lang);
      if (savedLang) state.lang = savedLang;
    } catch (_) {}

    spawnBubbles();
    bind();
    bindIdleResetEvents();

    await loadContent();
    render();
    resetIdle();

    setInterval(() => {
      loadContent({ remote: true }).then(render).catch(() => {});
    }, CFG.pollInterval);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
