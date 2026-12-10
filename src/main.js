import "@fontsource-variable/manrope";
import "@fontsource-variable/fraunces";
import "@fontsource-variable/fraunces/wght-italic.css";
import "./style.css";
import {
  MAX_CRITERIA, MAX_RESUMES, candidateName, evaluate, generateCriteria, guessLanguage, rankingCsv,
  sampleCriteria, sampleResumes, sampleRole, validateCriteria, validateFile, weightTotal,
} from "./screening.js";
import { createFileReader } from "./files.js";
import * as db from "./storage.js";
import { contentPage, escapeHtml as h, exampleRanking, landing, reportText, samplePreview } from "./views.js";
import { candidateDetails, dashboard, messagePage, rankingTable, report, wizard } from "./workspace-view.js";

const root = document.querySelector("#app");
const example = { ...sampleRole, criteria: sampleCriteria, results: exampleRanking };
const state = { page: "", token: 0, project: null, busy: false, transitioning: false, progress: "", uploadNotice: [], preview: 0, panel: 0, query: "", order: "desc" };
let saveTimer;
let saveQueue = Promise.resolve();
let toast;

const readHash = () => location.hash.startsWith("#/") ? location.hash.slice(2).split("/").filter(Boolean) : [];
const isCurrent = (project) => state.project === project && state.page === "wizard";
const show = (markup) => { root.innerHTML = markup; };
const sortProjects = (projects) => projects.sort((a, b) => b.updatedAt - a.updatedAt);

function renderWizard() {
  show(wizard(state.project, state.busy, state.progress, state.uploadNotice));
}

function renderReport() {
  show(report(state.project, state.panel, state.query, state.order, state.page === "example"));
}

function scrollToAnchor(behavior = "auto") {
  if (!location.hash || location.hash.startsWith("#/")) return false;
  const target = document.getElementById(location.hash.slice(1));
  if (!target) return false;
  target.scrollIntoView({ behavior });
  return true;
}

function freshProject() {
  return {
    id: crypto.randomUUID(), title: "", description: "", language: "en", outputLanguage: "auto",
    criteria: [], resumes: [], step: 0, results: null, updatedAt: Date.now(),
  };
}

async function route() {
  flushAutosave();
  const [page, id, view] = readHash();
  if (!page && state.page === "home") {
    if (!scrollToAnchor("smooth")) window.scrollTo(0, 0);
    return;
  }
  const token = ++state.token;
  Object.assign(state, { project: null, busy: false, transitioning: false, progress: "", uploadNotice: [], panel: 0, query: "", order: "desc" });
  try {
    if (page === "workspace") {
      document.title = "Hiring workspace — Fieldnote";
      if (!id) {
        state.page = "dashboard";
        await saveQueue.catch(() => {});
        const projects = await db.getProjects();
        if (token !== state.token) return;
        show(dashboard(sortProjects(projects)));
      } else {
        await saveQueue.catch(() => {});
        const project = id === "new" ? freshProject() : await db.getProject(id);
        if (token !== state.token) return;
        if (!project) {
          state.page = "missing";
          show(messagePage("Process unavailable", "It may have been deleted or created in a different browser."));
        } else {
          state.project = project;
          if (project.results) {
            state.page = "report";
            if (view !== "report") history.replaceState(null, "", `#/workspace/${project.id}/report`);
            renderReport();
          } else {
            state.page = "wizard";
            if (view === "report") history.replaceState(null, "", `#/workspace/${project.id}`);
            renderWizard();
          }
        }
      }
    } else if (page === "example") {
      state.page = "example";
      state.project = example;
      document.title = "Example report — Fieldnote";
      renderReport();
    } else if (page === "privacy" || page === "guides") {
      state.page = page;
      document.title = page === "privacy" ? "Privacy — Fieldnote" : "Hiring guides — Fieldnote";
      show(contentPage(page, id));
    } else if (!page) {
      state.page = "home";
      document.title = "Fieldnote — Find the signal in every resume";
      show(landing(state.preview));
    } else {
      state.page = "missing";
      show(messagePage("Page unavailable", "Open the workspace to find your processes."));
    }
    if (!scrollToAnchor()) window.scrollTo(0, 0);
  } catch (error) {
    if (token !== state.token) return;
    console.error(error);
    state.page = "storage-error";
    show(messagePage("Could not open the workspace", "Check whether browser storage is available, then reopen the workspace."));
  }
}

function persist(project, files = [], removed = []) {
  clearTimeout(saveTimer);
  saveTimer = undefined;
  project.updatedAt = Date.now();
  const snapshot = structuredClone(project);
  saveQueue = saveQueue.catch(() => {}).then(() => db.saveProject(snapshot, files, removed));
  return saveQueue.then(() => {
    if (isCurrent(project) && location.hash === "#/workspace/new") {
      history.replaceState(null, "", `#/workspace/${project.id}`);
    }
  });
}

function formMessage(message) {
  const element = document.getElementById("form-message");
  if (element) {
    element.textContent = message;
    element.hidden = !message;
  }
}

function saveError() {
  formMessage("Changes could not be saved. Check available browser storage and try again.");
}

function flushAutosave() {
  if (saveTimer && state.project) persist(state.project).catch(saveError);
}

function scheduleSave(project) {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => persist(project).catch(saveError), 250);
}

function notice(message) {
  const area = document.getElementById("toast-area");
  if (!area) return;
  clearTimeout(toast);
  const element = document.createElement("p");
  element.textContent = message;
  area.replaceChildren(element);
  toast = setTimeout(() => element.remove(), 3500);
}

function updateProgress(message) {
  state.progress = message;
  const element = document.getElementById("progress-message");
  if (element) {
    element.textContent = message;
    element.hidden = !message;
  }
}

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function dialog(html) {
  const modal = document.getElementById("modal");
  document.getElementById("modal-content").innerHTML = html;
  modal.setAttribute("aria-labelledby", "modal-title");
  modal.querySelector("h2").id = "modal-title";
  modal.showModal();
}

function confirmDialog(title, description, action, id, label) {
  dialog(`<div class="confirmation"><h2>${h(title)}</h2><p>${h(description)}</p><div><button data-action="close-dialog" class="button btn-outline" autofocus>Cancel</button><button data-action="${action}" data-id="${h(id)}" class="button ${action === "delete" ? "btn-danger" : "btn-primary"}">${h(label)}</button></div></div>`);
}

async function navigateStep(project, step) {
  if (state.transitioning || state.busy) return;
  state.transitioning = true;
  const previous = project.step;
  project.step = step;
  try { await persist(project); }
  catch (error) { project.step = previous; throw error; }
  finally { if (isCurrent(project)) state.transitioning = false; }
  if (!isCurrent(project)) return;
  renderWizard();
  document.querySelector(".wizard-panel h2")?.scrollIntoView({ block: "nearest" });
}

async function nextStep() {
  const project = state.project;
  if (state.busy || state.transitioning || state.page !== "wizard") return;
  formMessage("");
  try {
    if (project.step === 0) {
      project.title = project.title.trim();
      project.description = project.description.trim();
      if (!project.title || project.description.length < 20) {
        formMessage("Enter a role name and a job description of at least 20 characters.");
        document.querySelector(project.title ? "[name=description]" : "[name=title]")?.focus();
        return;
      }
      const language = project.outputLanguage === "auto" ? guessLanguage(project.description) : project.outputLanguage;
      if (!project.criteria.length || project.criteriaSource !== project.description || project.language !== language) {
        project.criteria = project.description === sampleRole.description && language === "en"
          ? structuredClone(sampleCriteria) : generateCriteria(project.description, language);
        project.criteriaSource = project.description;
      }
      project.language = language;
    }
    if (project.step >= 1) {
      const errors = validateCriteria(project.criteria, "en");
      if (errors) { formMessage(errors); return; }
    }
    if (project.step >= 2) {
      if (!project.resumes.length) { formMessage("Add at least one resume before continuing."); return; }
      const unnamed = project.resumes.findIndex(item => !item.name.trim());
      if (unnamed >= 0) { formMessage("Enter a name for every candidate."); document.getElementById(`resume-${unnamed}`)?.focus(); return; }
      project.resumes.forEach(item => { item.name = item.name.trim(); });
    }
    if (project.step !== 3) {
      await navigateStep(project, project.step + 1);
      return;
    }
    state.busy = true;
    state.progress = "Evaluating resumes…";
    renderWizard();
    await saveQueue.catch(() => {});
    const files = new Map((await db.getFiles(project.id)).map(file => [file.id, file]));
    const samples = new Map(sampleResumes.map(file => [file.id, file]));
    const inputs = project.resumes.map(item => {
      const source = item.sample ? samples.get(item.id) : files.get(item.id);
      if (!source) throw new Error(`Missing original file: ${item.filename}. Reopen the resume step and upload it again.`);
      return { ...item, text: source.text };
    });
    await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 10)));
    project.results = evaluate(project, project.criteria, inputs);
    try { await persist(project); }
    catch (error) { project.results = null; throw error; }
    if (isCurrent(project)) location.hash = `#/workspace/${project.id}/report`;
  } catch (error) {
    if (!isCurrent(project)) return;
    state.busy = false;
    state.progress = "";
    renderWizard();
    formMessage(error.message || "Evaluation could not finish. Try again.");
  }
}

async function acceptFiles(fileList, kind) {
  const project = state.project;
  if (state.page !== "wizard" || state.busy || state.transitioning || !fileList.length) return;
  if ((kind === "job-file" && project.step !== 0) || (kind === "resume-files" && project.step !== 2)) return;
  const files = [...fileList];
  const reader = createFileReader();
  state.busy = true;
  state.progress = kind === "job-file" ? "Reading job posting…" : "Preparing resumes…";
  state.uploadNotice = [];
  renderWizard();
  const original = project.resumes;
  let jobError = "";
  try {
    if (kind === "job-file") {
      const text = await reader.read(files[0], project.outputLanguage === "en" ? "en" : "es");
      if (text.length > 30000) throw new Error("Use a job posting with up to 30,000 characters.");
      project.description = text;
      if (!project.title.trim()) project.title = candidateName(files[0].name).slice(0, 100);
      await persist(project);
    } else {
      const saved = [];
      const accepted = [];
      const rejected = [];
      const digests = new Set(project.resumes.map(item => item.digest));
      for (const [index, file] of files.entries()) {
        if (!isCurrent(project)) break;
        if (original.length + accepted.length >= MAX_RESUMES) {
          const skipped = files.length - index;
          rejected.push(`Reached the ${MAX_RESUMES}-resume limit. ${skipped} remaining ${skipped === 1 ? "file was" : "files were"} skipped.`);
          break;
        }
        updateProgress(`Reading ${index + 1} of ${files.length} · ${file.name}`);
        try {
          const issue = validateFile(file);
          if (issue) throw new Error(issue);
          const body = await file.arrayBuffer();
          const digest = [...new Uint8Array(await crypto.subtle.digest("SHA-256", body))]
            .map(byte => byte.toString(16).padStart(2, "0")).join("");
          if (digests.has(digest)) throw new Error("Duplicate resume.");
          const text = await reader.read(file, project.language);
          if (text.length > 200000) throw new Error("Use a resume with up to 200,000 characters.");
          const item = { id: crypto.randomUUID(), name: candidateName(file.name).slice(0, 100), filename: file.name, digest };
          accepted.push(item);
          saved.push({ id: item.id, blob: file, text });
          digests.add(digest);
        } catch (error) {
          rejected.push(`${file.name} — ${error.message}`);
        }
      }
      project.resumes = [...original, ...accepted];
      if (saved.length) await persist(project, saved);
      if (isCurrent(project)) state.uploadNotice = rejected;
    }
  } catch (error) {
    project.resumes = original;
    jobError = error.message || "The files could not be saved.";
  } finally {
    await reader.close();
    if (isCurrent(project)) {
      state.busy = false;
      state.progress = "";
      renderWizard();
      if (jobError) formMessage(jobError);
    }
  }
}

root.addEventListener("input", (event) => {
  const input = event.target;
  if (input.id === "candidate-search") {
    state.query = input.value;
    updateRanking();
  }
  if (state.page !== "wizard" || state.busy || !input.closest("#wizard-form")) return;
  const project = state.project;
  const index = Number(input.dataset.index);
  switch (input.name) {
    case "title": case "description": case "outputLanguage":
      project[input.name] = input.value;
      break;
    case "criterionName":
      project.criteria[index].name = input.value;
      break;
    case "weight": {
      project.criteria[index].weight = input.value;
      const total = weightTotal(project.criteria);
      const badge = document.getElementById("weight-total");
      badge.textContent = `Total ${total}%`;
      badge.classList.toggle("weight-valid", total === 100);
      break;
    }
    case "terms":
      project.criteria[index].terms = input.value;
      break;
    case "resumeName":
      project.resumes[index].name = input.value;
      break;
    default: return;
  }
  formMessage("");
  scheduleSave(project);
});

function updateRanking() {
  document.getElementById("ranking-results").innerHTML = rankingTable(state.project, state.query, state.order, reportText(state.project.language));
}

root.addEventListener("change", event => {
  const input = event.target;
  if (input.type === "file") acceptFiles(input.files, input.id);
  if (input.id === "candidate-order") { state.order = input.value; updateRanking(); }
});
root.addEventListener("submit", event => {
  if (event.target.id === "wizard-form") {
    event.preventDefault();
    nextStep();
  }
});
root.addEventListener("dragover", event => {
  const target = event.target.closest("[data-drop]");
  if (!target) return;
  event.preventDefault();
  if (!state.busy) target.classList.add("dragging");
});
root.addEventListener("dragleave", event => {
  const target = event.target.closest("[data-drop]");
  if (target && !target.contains(event.relatedTarget)) target.classList.remove("dragging");
});
root.addEventListener("drop", event => {
  const target = event.target.closest("[data-drop]");
  if (!target) return;
  event.preventDefault();
  target.classList.remove("dragging");
  acceptFiles(event.dataTransfer.files, target.dataset.drop);
});

root.addEventListener("click", async event => {
  const skip = event.target.closest(".skip-link");
  if (skip) {
    event.preventDefault();
    const main = document.querySelector(skip.getAttribute("href"));
    main.setAttribute("tabindex", "-1");
    main.focus();
    return;
  }
  const button = event.target.closest("[data-action]");
  if (!button || button.disabled) return;
  const { action, id, mode, index, step } = button.dataset;
  const project = state.project;
  try {
    switch (action) {
      case "menu": {
        const expanded = button.getAttribute("aria-expanded") === "true";
        button.setAttribute("aria-expanded", String(!expanded));
        document.getElementById("site-navigation").classList.toggle("open", !expanded);
        break;
      }
      case "sample-tab":
        state.preview = Number(mode);
        document.getElementById("hero-preview").innerHTML = samplePreview(state.preview);
        document.querySelector(`[data-mode="${mode}"]`)?.focus({ preventScroll: true });
        break;
      case "step-to":
        await navigateStep(project, Number(step));
        break;
      case "sample-posting":
        Object.assign(project, { title: sampleRole.title, description: sampleRole.description });
        await persist(project);
        if (isCurrent(project)) renderWizard();
        break;
      case "add-criterion":
      case "remove-criterion":
        if (action === "add-criterion" && project.criteria.length < MAX_CRITERIA) {
          project.criteria.push({ name: "", terms: "", weight: 1 });
        } else if (action === "remove-criterion") {
          project.criteria.splice(Number(index), 1);
        }
        await persist(project);
        if (isCurrent(project)) {
          renderWizard();
          if (action === "add-criterion") document.querySelector(".criterion:last-child [name=criterionName]")?.focus();
        }
        break;
      case "sample-resumes": {
        const available = MAX_RESUMES - project.resumes.length;
        if (available < 1) { formMessage("This process already has 400 resumes."); break; }
        const existing = new Set(project.resumes.map(item => item.id));
        const samples = sampleResumes.filter(sample => !existing.has(sample.id)).slice(0, available)
          .map(({ text, ...item }) => item);
        project.resumes.push(...samples);
        await persist(project);
        if (isCurrent(project)) renderWizard();
        break;
      }
      case "remove-resume": {
        const previous = project.resumes;
        project.resumes = previous.filter(item => item.id !== id);
        try { await persist(project, [], previous.some(item => item.id === id && !item.sample) ? [id] : []); }
        catch (error) { project.resumes = previous; throw error; }
        if (isCurrent(project)) renderWizard();
        break;
      }
      case "report-tab":
        state.panel = Number(index);
        renderReport();
        document.querySelector(`.report-tabs [data-index="${index}"]`)?.focus({ preventScroll: true });
        break;
      case "candidate": {
        const candidate = project.results.find(item => item.id === id);
        if (candidate) dialog(candidateDetails(project, candidate));
        break;
      }
      case "download-csv":
        download(new Blob([rankingCsv(project.criteria, project.results, project.language)], { type: "text/csv;charset=utf-8" }), `${project.title.replace(/[<>:"/\\|?*]/g, "-")}-ranking.csv`);
        break;
      case "download-resume": {
        const candidate = project.results.find(item => item.id === id);
        const sample = candidate.sample && sampleResumes.find(item => item.id === id);
        const blob = sample ? new Blob([sample.text], { type: "text/plain;charset=utf-8" }) : (await db.getFile(id))?.blob;
        if (blob) download(blob, candidate.filename);
        else notice("The original file is no longer available.");
        break;
      }
      case "confirm-delete":
        confirmDialog("Delete this process?", "Its scorecard, uploaded originals, and ranking will be removed from this browser.", "delete", id, "Delete process");
        break;
      case "delete":
        button.disabled = true;
        await saveQueue.catch(() => {});
        await db.deleteProject(id);
        await route();
        notice("Process deleted.");
        break;
      case "confirm-revise":
        confirmDialog("Revise this process?", "This clears the current report and reopens the saved job posting, scorecard, and resumes.", "revise", project.id, "Revise process");
        break;
      case "revise": {
        button.disabled = true;
        const results = project.results;
        project.results = null;
        project.step = 0;
        try { await persist(project); }
        catch (error) { project.results = results; throw error; }
        location.hash = `#/workspace/${project.id}`;
        break;
      }
      case "close-dialog":
        document.getElementById("modal").close();
        break;
    }
  } catch (error) {
    console.error(error);
    button.disabled = false;
    if (state.page === "wizard") saveError();
    else notice("The operation could not finish. Try again.");
  }
});

window.addEventListener("hashchange", route);
window.addEventListener("pagehide", flushAutosave);
route();
