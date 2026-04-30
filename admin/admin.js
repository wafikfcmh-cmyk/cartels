(() => {
  "use strict";

  const ADMIN_PASSWORD = "cartel-admin";
  const API_URL = "/api/content";
  const DRAFT_KEY = "cartel.admin.draft.v2";
  const SESSION_KEY = "cartel.admin.session";
  const LANGS = ["fr", "ar", "en"];
  const LANG_LABELS = { fr: "Français", ar: "العربية", en: "English" };

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  let content = null;
  let currentEdit = { type: "meta", id: null };
  let globalActionsBound = false;

  function blankContent() {
    return {
      version: "2.0.0",
      publishedAt: new Date().toISOString(),
      museum: {
        fr: "Musée de la Mer — Al Hoceima",
        ar: "متحف البحر — الحسيمة",
        en: "Sea Museum — Al Hoceima"
      },
      borneTitle: {
        fr: "Borne d'accueil — Espèces de la Méditerranée et de l'Atlantique",
        ar: "لوحة ترحيبية — أنواع المتوسط والأطلس",
        en: "Welcome kiosk — Mediterranean and Atlantic species"
      },
      intro: { fr: "", ar: "", en: "" },
      featuredNumbers: Array.from({ length: 3 }, () => ({
        value: "",
        label: { fr: "", ar: "", en: "" }
      })),
      ui: defaultUi(),
      species: []
    };
  }

  function defaultUi() {
    return {
      selectSpecies: { fr: "Choisir une espèce", ar: "اختر نوعاً", en: "Choose a species" },
      overview: { fr: "Vue d'ensemble", ar: "نظرة عامة", en: "Overview" },
      localNames: { fr: "Noms locaux", ar: "الأسماء المحلية", en: "Local names" },
      size: { fr: "Taille", ar: "الحجم", en: "Size" },
      habitat: { fr: "Habitat", ar: "الموطن", en: "Habitat" },
      diet: { fr: "Alimentation", ar: "التغذية", en: "Diet" },
      distribution: { fr: "Répartition", ar: "التوزيع", en: "Distribution" },
      reproduction: { fr: "Reproduction", ar: "التكاثر", en: "Reproduction" },
      fisheries: { fr: "Capture et pêche", ar: "الصيد والاستغلال", en: "Capture and fisheries" },
      particularity: { fr: "Particularité", ar: "خاصية مميزة", en: "Particularity" },
      otherInfo: { fr: "Autres informations", ar: "معلومات إضافية", en: "Other information" },
      didYouKnow: { fr: "Le saviez-vous ?", ar: "هل تعلم؟", en: "Did you know?" },
      quiz: { fr: "Quiz", ar: "اختبار", en: "Quiz" },
      back: { fr: "Retour", ar: "رجوع", en: "Back" },
      home: { fr: "Accueil", ar: "الرئيسية", en: "Home" },
      explore: { fr: "Explorer la fiche", ar: "استكشاف البطاقة", en: "Explore the record" },
      factsCollection: { fr: "Repères documentaires", ar: "معطيات أساسية", en: "Documented highlights" },
      quizPrompt: { fr: "Testez vos connaissances sur cette sélection.", ar: "اختبر معلوماتك حول هذه المجموعة.", en: "Test your knowledge about this selection." },
      correct: { fr: "Bonne réponse", ar: "إجابة صحيحة", en: "Correct" },
      wrong: { fr: "Réponse incorrecte", ar: "إجابة غير صحيحة", en: "Incorrect answer" },
      quizScore: { fr: "Score obtenu", ar: "النتيجة", en: "Score" },
      restart: { fr: "Rejouer", ar: "إعادة الاختبار", en: "Play again" },
      production: { fr: "Production 2023", ar: "إنتاج 2023", en: "2023 production" },
      tons: { fr: "tonnes", ar: "طن", en: "tons" },
      notAvailable: { fr: "donnée non renseignée", ar: "المعطى غير متوفر", en: "data unavailable" },
      source: { fr: "Source documentaire", ar: "المصدر الوثائقي", en: "Document source" },
      tapToStart: { fr: "Touchez l'écran pour commencer", ar: "المس الشاشة للبدء", en: "Touch the screen to begin" },
      newContent: { fr: "Nouveau contenu publié", ar: "تم نشر محتوى جديد", en: "New content published" },
      version: { fr: "Version", ar: "الإصدار", en: "Version" }
    };
  }

  function toast(message, type = "ok") {
    const el = $("#admToast");
    el.textContent = message;
    el.className = `toast show ${type}`;
    setTimeout(() => {
      el.className = "toast";
    }, 2200);
  }

  function login(password) {
    if (password !== ADMIN_PASSWORD) return false;
    sessionStorage.setItem(SESSION_KEY, "ok");
    return true;
  }

  function hasSession() {
    return sessionStorage.getItem(SESSION_KEY) === "ok";
  }

  function logout() {
    sessionStorage.removeItem(SESSION_KEY);
    content = null;
    globalActionsBound = false;
    $("#adminApp").hidden = true;
    $("#loginGate").style.display = "grid";
    const pwd = $("#loginPwd");
    if (pwd) pwd.value = "";
    const err = $("#loginError");
    if (err) err.textContent = "";
  }

  async function loadFromServer() {
    const response = await fetch(`${API_URL}?t=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) throw new Error("Impossible de charger le contenu serveur.");
    return response.json();
  }

  function loadDraft() {
    try {
      const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
      return draft && draft.species ? draft : null;
    } catch (_) {
      return null;
    }
  }

  function saveDraft() {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(content));
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function localize(value) {
    if (!value) return "";
    if (typeof value === "string") return value;
    return value.fr || value.en || value.ar || "";
  }

  function resolveAssetPath(path) {
    if (!path) return "";
    if (/^(data:|https?:)/.test(path)) return path;
    return `../${String(path).replace(/^\/+/, "")}`;
  }

  function slugify(value) {
    return String(value || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 36) || `species-${Date.now()}`;
  }

  function getDeep(path) {
    const tokens = path.match(/[^.[\]]+/g) || [];
    let cursor = content;
    for (const token of tokens) {
      if (cursor == null) return undefined;
      cursor = cursor[Number.isNaN(Number(token)) ? token : Number(token)];
    }
    return cursor;
  }

  function setDeep(path, value) {
    const tokens = path.match(/[^.[\]]+/g) || [];
    if (!tokens.length) return;
    let cursor = content;
    for (let index = 0; index < tokens.length - 1; index += 1) {
      const token = tokens[index];
      const key = Number.isNaN(Number(token)) ? token : Number(token);
      if (cursor[key] == null) {
        const nextToken = tokens[index + 1];
        cursor[key] = Number.isNaN(Number(nextToken)) ? {} : [];
      }
      cursor = cursor[key];
    }
    const last = tokens[tokens.length - 1];
    cursor[Number.isNaN(Number(last)) ? last : Number(last)] = value;
  }

  function trilingualTextarea(label, path, hint = "") {
    return `
      <div class="field">
        <label class="field-label">${label}<span class="field-hint">${hint}</span></label>
        ${tabsMarkup(path)}
        ${LANGS.map((lang, idx) => `
          <div class="lang-pane${idx === 0 ? " active" : ""}" data-paneset="${path}" data-lang="${lang}">
            <textarea data-bind="${path}.${lang}" ${lang === "ar" ? 'dir="rtl"' : ""}>${escapeHtml(getDeep(path)?.[lang] || "")}</textarea>
          </div>
        `).join("")}
      </div>
    `;
  }

  function trilingualInput(label, path, hint = "") {
    return `
      <div class="field">
        <label class="field-label">${label}<span class="field-hint">${hint}</span></label>
        ${tabsMarkup(path)}
        ${LANGS.map((lang, idx) => `
          <div class="lang-pane${idx === 0 ? " active" : ""}" data-paneset="${path}" data-lang="${lang}">
            <input type="text" data-bind="${path}.${lang}" value="${escapeHtml(getDeep(path)?.[lang] || "")}" ${lang === "ar" ? 'dir="rtl"' : ""} />
          </div>
        `).join("")}
      </div>
    `;
  }

  function tabsMarkup(path) {
    return `
      <div class="tabs">
        ${LANGS.map((lang, idx) => `
          <button class="tab-btn${idx === 0 ? " active" : ""}" type="button" data-tabset="${path}" data-lang="${lang}">${LANG_LABELS[lang]}</button>
        `).join("")}
      </div>
    `;
  }

  function renderSidebar() {
    $$(".nav-link").forEach((button) => {
      button.classList.toggle("active", button.dataset.edit === currentEdit.type);
    });

    const list = $("#speciesList");
    list.innerHTML = "";

    (content.species || []).forEach((species) => {
      const li = document.createElement("li");
      li.className = `species-item${currentEdit.type === "species" && currentEdit.id === species.id ? " active" : ""}`;
      li.innerHTML = `
        <img src="${escapeHtml(resolveAssetPath(species.image))}" alt="" />
        <div>
          <div class="species-item-name">${escapeHtml(localize(species.name) || species.id)}</div>
          <div class="species-item-sci">${escapeHtml(species.scientific || "")}</div>
        </div>
        <button class="delete-btn" type="button" data-delete="${species.id}" aria-label="Supprimer">×</button>
      `;
      li.addEventListener("click", (event) => {
        if (event.target.closest("[data-delete]")) return;
        currentEdit = { type: "species", id: species.id };
        renderAll();
      });
      list.appendChild(li);
    });

    $$("[data-delete]").forEach((button) => {
      button.addEventListener("click", () => {
        const { delete: speciesId } = button.dataset;
        if (!window.confirm("Supprimer cette espèce ?")) return;
        content.species = content.species.filter((species) => species.id !== speciesId);
        if (currentEdit.id === speciesId) currentEdit = { type: "meta", id: null };
        saveDraft();
        renderAll();
      });
    });
  }

  function renderMetaEditor() {
    return `
      <section class="editor-surface">
        <p class="field-kicker">Contenu général</p>
        <h2 class="section-title">Musée, introduction et chiffres-clés</h2>
        <p class="section-copy">Cette section pilote l’entrée de l’expérience kiosque, le texte d’introduction et les trois cartes de repères affichées à l’accueil.</p>

        ${trilingualInput("Nom du musée", "museum")}
        ${trilingualInput("Titre de la borne", "borneTitle")}
        ${trilingualTextarea("Introduction", "intro")}

        <div class="field">
          <label class="field-label">Cartes de repères<span class="field-hint">3 chiffres d’accroche</span></label>
          <div class="hero-stats-editor">
            ${(content.featuredNumbers || []).map((item, index) => `
              <div class="repeat-card">
                <div class="repeat-head">
                  <div class="repeat-title">Carte ${index + 1}</div>
                </div>
                <input type="text" data-bind="featuredNumbers[${index}].value" value="${escapeHtml(item.value || "")}" placeholder="Valeur" />
                ${trilingualInput("Libellé", `featuredNumbers[${index}].label`)}
              </div>
            `).join("")}
          </div>
        </div>
      </section>
    `;
  }

  function dykRowMarkup(speciesIndex, factIndex, didYouKnow) {
    return `
      <div class="repeat-card">
        <div class="repeat-head">
          <div class="repeat-title">Fait ${factIndex + 1}</div>
          <button class="mini-btn" type="button" data-delete-dyk="${factIndex}">Supprimer</button>
        </div>
        ${LANGS.map((lang) => `
          <input
            type="text"
            data-bind="species[${speciesIndex}].didYouKnow.${lang}[${factIndex}]"
            value="${escapeHtml(didYouKnow?.[lang]?.[factIndex] || "")}"
            placeholder="${LANG_LABELS[lang]}"
            ${lang === "ar" ? 'dir="rtl"' : ""}
            style="margin-top:0.55rem"
          />
        `).join("")}
      </div>
    `;
  }

  function otherInfoRowMarkup(speciesIndex, infoIndex, otherInfo) {
    return `
      <div class="repeat-card">
        <div class="repeat-head">
          <div class="repeat-title">Info-bulle ${infoIndex + 1}</div>
          <button class="mini-btn" type="button" data-delete-otherinfo="${infoIndex}">Supprimer</button>
        </div>
        ${LANGS.map((lang) => `
          <input
            type="text"
            data-bind="species[${speciesIndex}].otherInfo.${lang}[${infoIndex}]"
            value="${escapeHtml(otherInfo?.[lang]?.[infoIndex] || "")}"
            placeholder="${LANG_LABELS[lang]}"
            ${lang === "ar" ? 'dir="rtl"' : ""}
            style="margin-top:0.55rem"
          />
        `).join("")}
      </div>
    `;
  }

  function quizRowMarkup(speciesIndex, quizIndex, question) {
    return `
      <div class="repeat-card">
        <div class="repeat-head">
          <div class="repeat-title">Question ${quizIndex + 1}</div>
          <button class="mini-btn" type="button" data-delete-quiz="${quizIndex}">Supprimer</button>
        </div>
        ${LANGS.map((lang) => `
          <input
            type="text"
            data-bind="species[${speciesIndex}].quiz[${quizIndex}].question.${lang}"
            value="${escapeHtml(question?.question?.[lang] || "")}"
            placeholder="Question — ${LANG_LABELS[lang]}"
            ${lang === "ar" ? 'dir="rtl"' : ""}
            style="margin-top:0.55rem"
          />
        `).join("")}
        <div class="form-grid">
          <div class="field">
            <label class="field-label">Option A</label>
            ${LANGS.map((lang) => `
              <input
                type="text"
                data-bind="species[${speciesIndex}].quiz[${quizIndex}].options[0].${lang}"
                value="${escapeHtml(question?.options?.[0]?.[lang] || "")}"
                placeholder="${LANG_LABELS[lang]}"
                ${lang === "ar" ? 'dir="rtl"' : ""}
                style="margin-top:0.55rem"
              />
            `).join("")}
          </div>
          <div class="field">
            <label class="field-label">Option B</label>
            ${LANGS.map((lang) => `
              <input
                type="text"
                data-bind="species[${speciesIndex}].quiz[${quizIndex}].options[1].${lang}"
                value="${escapeHtml(question?.options?.[1]?.[lang] || "")}"
                placeholder="${LANG_LABELS[lang]}"
                ${lang === "ar" ? 'dir="rtl"' : ""}
                style="margin-top:0.55rem"
              />
            `).join("")}
          </div>
        </div>
        <div class="field">
          <label class="field-label">Bonne réponse</label>
          <select data-bind="species[${speciesIndex}].quiz[${quizIndex}].answer">
            <option value="0" ${question?.answer === 0 ? "selected" : ""}>Option A</option>
            <option value="1" ${question?.answer === 1 ? "selected" : ""}>Option B</option>
          </select>
        </div>
      </div>
    `;
  }

  function renderSpeciesEditor(species) {
    const index = content.species.findIndex((item) => item.id === species.id);
    return `
      <section class="editor-surface">
        <p class="field-kicker">Fiche espèce</p>
        <h2 class="species-editor-title section-title">${escapeHtml(localize(species.name) || species.id)}</h2>
        <p class="section-copy">Tous les champs sont éditables. Le kiosque affichera la version française lorsque l’anglais ou l’arabe ne sont pas renseignés.</p>

        <div class="thumb-panel">
          <img id="speciesThumb" src="${escapeHtml(resolveAssetPath(species.image))}" alt="" />
          <div>
            <div class="field">
              <label class="field-label">Image principale<span class="field-hint">chemin local ou image encodée</span></label>
              <input type="text" data-bind="species[${index}].image" value="${escapeHtml(species.image || "")}" />
            </div>
            <div class="form-grid">
              <button class="secondary-btn" type="button" id="btnPickImg">Importer une image</button>
              <input type="text" data-bind="species[${index}].color" value="${escapeHtml(species.color || "#6dd0e8")}" placeholder="#6dd0e8" />
            </div>
          </div>
        </div>

        <div class="form-grid">
          <div class="field">
            <label class="field-label">Identifiant</label>
            <input type="text" data-bind-id value="${escapeHtml(species.id)}" />
          </div>
          <div class="field">
            <label class="field-label">Nom scientifique</label>
            <input type="text" data-bind="species[${index}].scientific" value="${escapeHtml(species.scientific || "")}" />
          </div>
          <div class="field">
            <label class="field-label">Production 2023<span class="field-hint">laisser vide si inconnue</span></label>
            <input type="number" data-bind-number="species[${index}].production2023" value="${species.production2023 ?? ""}" />
          </div>
          <div class="field">
            <label class="field-label">Document source</label>
            <input type="text" data-bind="species[${index}].sourceDocument" value="${escapeHtml(species.sourceDocument || "")}" />
          </div>
        </div>

        ${trilingualInput("Nom commun", `species[${index}].name`)}
        ${trilingualInput("Noms locaux", `species[${index}].localNames`)}
        ${trilingualTextarea("Vue d'ensemble", `species[${index}].overview`)}
        ${trilingualTextarea("Taille", `species[${index}].size`)}
        ${trilingualTextarea("Habitat", `species[${index}].habitat`)}
        ${trilingualTextarea("Alimentation", `species[${index}].diet`)}
        ${trilingualTextarea("Répartition", `species[${index}].distribution`)}
        ${trilingualTextarea("Reproduction", `species[${index}].reproduction`)}
        ${trilingualTextarea("Capture et pêche", `species[${index}].fisheries`)}
        ${trilingualTextarea("Particularité", `species[${index}].particularity`)}

        <div class="field">
          <label class="field-label">Autres informations<span class="field-hint">widget infobulles dans la fiche</span></label>
          <div class="facts-editor" id="otherInfoEditor">
            ${(species.otherInfo?.fr || []).map((_, infoIndex) => otherInfoRowMarkup(index, infoIndex, species.otherInfo)).join("")}
          </div>
          <button class="pill-btn" type="button" id="btnAddOtherInfo" style="margin-top:0.8rem">+ Ajouter une info-bulle</button>
        </div>

        <div class="field">
          <label class="field-label">Le saviez-vous ?</label>
          <div class="facts-editor" id="dykEditor">
            ${(species.didYouKnow?.fr || []).map((_, factIndex) => dykRowMarkup(index, factIndex, species.didYouKnow)).join("")}
          </div>
          <button class="pill-btn" type="button" id="btnAddDyk" style="margin-top:0.8rem">+ Ajouter un fait</button>
        </div>

        <div class="field">
          <label class="field-label">Quiz</label>
          <div class="quiz-editor" id="quizEditor">
            ${(species.quiz || []).map((question, quizIndex) => quizRowMarkup(index, quizIndex, question)).join("")}
          </div>
          <button class="pill-btn" type="button" id="btnAddQuiz" style="margin-top:0.8rem">+ Ajouter une question</button>
        </div>
      </section>
    `;
  }

  function renderPreviewEditor() {
    return `
      <section class="editor-surface">
        <p class="field-kicker">Aperçu</p>
        <h2 class="section-title">Prévisualisation du kiosque</h2>
        <p class="section-copy">Le rendu ci-dessous charge le kiosque tel qu’il est servi localement. Après publication, l’aperçu reflète immédiatement les données actives.</p>

        <div class="preview-card">
          <iframe src="/" title="Aperçu du kiosque"></iframe>
        </div>
      </section>
    `;
  }

  function renderMain() {
    const main = $("#adminMain");
    if (currentEdit.type === "preview") {
      main.innerHTML = renderPreviewEditor();
      return;
    }

    if (currentEdit.type === "species") {
      const species = content.species.find((item) => item.id === currentEdit.id);
      if (!species) {
        currentEdit = { type: "meta", id: null };
        main.innerHTML = renderMetaEditor();
      } else {
        main.innerHTML = renderSpeciesEditor(species);
      }
    } else {
      main.innerHTML = renderMetaEditor();
    }

    bindLangTabs();
    bindFieldBindings();
    bindEditorButtons();
  }

  function bindLangTabs() {
    $$(".tab-btn").forEach((button) => {
      button.addEventListener("click", () => {
        const set = button.dataset.tabset;
        $$(`.tab-btn[data-tabset="${set}"]`).forEach((item) => item.classList.remove("active"));
        button.classList.add("active");
        $$(`.lang-pane[data-paneset="${set}"]`).forEach((pane) => {
          pane.classList.toggle("active", pane.dataset.lang === button.dataset.lang);
        });
      });
    });
  }

  function bindFieldBindings() {
    $$("[data-bind]").forEach((element) => {
      element.addEventListener("input", () => {
        setDeep(element.dataset.bind, element.value);
        saveDraft();
        if (element.id === "speciesThumb") renderSidebar();
      });
    });

    $$("[data-bind-number]").forEach((element) => {
      element.addEventListener("input", () => {
        const value = element.value === "" ? null : Number.parseInt(element.value, 10) || null;
        setDeep(element.dataset.bindNumber, value);
        saveDraft();
      });
    });

    const idInput = $("[data-bind-id]");
    if (idInput) {
      idInput.addEventListener("input", () => {
        const species = content.species.find((item) => item.id === currentEdit.id);
        if (!species) return;
        species.id = slugify(idInput.value);
        currentEdit.id = species.id;
        saveDraft();
        renderSidebar();
      });
    }
  }

  function bindEditorButtons() {
    const species = content.species.find((item) => item.id === currentEdit.id);

    const addDyk = $("#btnAddDyk");
    if (addDyk && species) {
      addDyk.addEventListener("click", () => {
        species.didYouKnow = species.didYouKnow || { fr: [], ar: [], en: [] };
        LANGS.forEach((lang) => {
          species.didYouKnow[lang] = species.didYouKnow[lang] || [];
          species.didYouKnow[lang].push("");
        });
        saveDraft();
        renderMain();
      });
    }

    $$("[data-delete-dyk]").forEach((button) => {
      button.addEventListener("click", () => {
        if (!species) return;
        const index = Number.parseInt(button.dataset.deleteDyk, 10);
        LANGS.forEach((lang) => species.didYouKnow?.[lang]?.splice(index, 1));
        saveDraft();
        renderMain();
      });
    });

    const addOtherInfo = $("#btnAddOtherInfo");
    if (addOtherInfo && species) {
      addOtherInfo.addEventListener("click", () => {
        species.otherInfo = species.otherInfo || { fr: [], ar: [], en: [] };
        LANGS.forEach((lang) => {
          species.otherInfo[lang] = species.otherInfo[lang] || [];
          species.otherInfo[lang].push("");
        });
        saveDraft();
        renderMain();
      });
    }

    $$("[data-delete-otherinfo]").forEach((button) => {
      button.addEventListener("click", () => {
        if (!species) return;
        const index = Number.parseInt(button.dataset.deleteOtherinfo, 10);
        LANGS.forEach((lang) => species.otherInfo?.[lang]?.splice(index, 1));
        saveDraft();
        renderMain();
      });
    });

    const addQuiz = $("#btnAddQuiz");
    if (addQuiz && species) {
      addQuiz.addEventListener("click", () => {
        species.quiz = species.quiz || [];
        species.quiz.push({
          question: { fr: "", ar: "", en: "" },
          options: [
            { fr: "", ar: "", en: "" },
            { fr: "", ar: "", en: "" }
          ],
          answer: 0
        });
        saveDraft();
        renderMain();
      });
    }

    $$("[data-delete-quiz]").forEach((button) => {
      button.addEventListener("click", () => {
        if (!species) return;
        species.quiz.splice(Number.parseInt(button.dataset.deleteQuiz, 10), 1);
        saveDraft();
        renderMain();
      });
    });

    const pickImage = $("#btnPickImg");
    if (pickImage && species) {
      pickImage.addEventListener("click", () => $("#imgInput").click());
      $("#imgInput").onchange = (event) => {
        const file = event.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = ({ target }) => {
          species.image = target.result;
          saveDraft();
          renderAll();
          toast("Image importée dans le brouillon.");
        };
        reader.readAsDataURL(file);
        event.target.value = "";
      };
    }
  }

  function renderVersion() {
    $("#versionValue").textContent = content.version || "0.0.0";
  }

  function renderAll() {
    renderVersion();
    renderSidebar();
    renderMain();
  }

  function bindGlobalActions() {
    if (globalActionsBound) return;
    globalActionsBound = true;

    $$(".nav-link").forEach((button) => {
      button.addEventListener("click", () => {
        currentEdit = { type: button.dataset.edit, id: null };
        renderAll();
      });
    });

    $("#btnAddSpecies").addEventListener("click", () => {
      const id = `species-${Date.now()}`;
      content.species.push({
        id,
        image: "",
        color: "#6dd0e8",
        name: { fr: "Nouvelle espèce", ar: "", en: "New species" },
        scientific: "",
        localNames: { fr: "", ar: "", en: "" },
        overview: { fr: "", ar: "", en: "" },
        size: { fr: "", ar: "", en: "" },
        habitat: { fr: "", ar: "", en: "" },
        diet: { fr: "", ar: "", en: "" },
        distribution: { fr: "", ar: "", en: "" },
        reproduction: { fr: "", ar: "", en: "" },
        fisheries: { fr: "", ar: "", en: "" },
        particularity: { fr: "", ar: "", en: "" },
        otherInfo: { fr: [""], ar: [""], en: [""] },
        production2023: null,
        sourceDocument: "",
        didYouKnow: { fr: [""], ar: [""], en: [""] },
        quiz: []
      });
      currentEdit = { type: "species", id };
      saveDraft();
      renderAll();
    });

    $("#btnImport").addEventListener("click", () => $("#fileInput").click());
    $("#fileInput").addEventListener("change", (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = ({ target }) => {
        try {
          const imported = JSON.parse(target.result);
          if (!imported.species) throw new Error("Format invalide");
          content = imported;
          currentEdit = { type: "meta", id: null };
          saveDraft();
          renderAll();
          toast("Contenu importé dans le brouillon.");
        } catch (error) {
          toast(error.message, "err");
        }
      };
      reader.readAsText(file);
      event.target.value = "";
    });

    $("#btnExport").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(content, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `content-v${content.version || "draft"}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
    });

    $("#btnSaveDraft").addEventListener("click", () => {
      saveDraft();
      toast("Brouillon enregistré.");
    });

    $("#btnPublish").addEventListener("click", async () => {
      try {
        const payload = JSON.parse(JSON.stringify(content));
        bumpPatch(payload);
        payload.publishedAt = new Date().toISOString();
        const response = await fetch(API_URL, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        if (!response.ok) throw new Error("Publication impossible.");
        content = payload;
        saveDraft();
        renderAll();
        toast("Contenu publié sur le kiosque.");
      } catch (error) {
        toast(error.message, "err");
      }
    });
  }

  function bumpPatch(target) {
    const parts = String(target.version || "0.0.0")
      .split(".")
      .map((part) => Number.parseInt(part, 10) || 0);
    parts[2] += 1;
    target.version = `${parts[0]}.${parts[1]}.${parts[2]}`;
  }

  function bindLogin() {
    const attempt = () => {
      if (!login($("#loginPwd").value)) {
        $("#loginError").textContent = "Mot de passe incorrect.";
        return;
      }
      $("#loginGate").style.display = "none";
      $("#adminApp").hidden = false;
      boot();
    };

    $("#loginBtn").addEventListener("click", attempt);
    $("#loginPwd").addEventListener("keydown", (event) => {
      if (event.key === "Enter") attempt();
    });
  }

  async function boot() {
    try {
      content = await loadFromServer();
      const draft = loadDraft();
      if (draft) {
        content = draft;
        toast("Brouillon local chargé.");
      }
    } catch (_) {
      content = loadDraft() || blankContent();
      toast("Chargement en mode local.", "err");
    }

    bindGlobalActions();
    renderAll();
  }

  document.addEventListener("DOMContentLoaded", () => {
    bindLogin();

    $("#btnLogout").addEventListener("click", () => {
      if (!window.confirm("Se déconnecter du back-office ?")) return;
      logout();
    });

    if (hasSession()) {
      $("#loginGate").style.display = "none";
      $("#adminApp").hidden = false;
      boot();
    }
  });
})();
