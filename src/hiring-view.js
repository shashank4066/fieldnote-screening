import { GOOGLE_PRODUCTS, projectPath, rolePath } from "./hiring.js";
import { avatar, escapeHtml as h, exampleRanking, icon, pill } from "./views.js";
import { screeningList, shell } from "./workspace-view.js";

const products = (project) => `<div class="product-tags">${project.products.map(product => pill(product, "product-tag")).join("")}</div>`;
const backLink = (href, name) => `<a class="breadcrumbs" href="${h(href)}">${icon("back", 17)} ${h(name)}</a>`;

function emptyProjectList(legacy) {
  return `<section class="workspace-panel empty-state empty-projects">
    <div class="empty-files" aria-hidden="true"><span class="empty-file-back"></span><span class="empty-file-front">${icon("file", 38)}</span><span class="empty-folder-tab"></span></div>
    <h2>${legacy.length ? "No projects yet" : "Your workspace is empty"}</h2>
    <p>Start with a product and a project name. Then add the roles you screen for.</p>
  </section>`;
}

function exampleCard() {
  return `<aside class="workspace-panel example-card" aria-labelledby="example-title">
    <h2 id="example-title">Example report</h2>
    <p>See the scores and evidence a reviewer gets after screening a batch.</p>
    <div class="example-preview">
      <div class="example-preview-label"><strong>Product Designer</strong><span>Score / 5</span></div>
      <ul>${exampleRanking.slice(0, 3).map((candidate, index) => `<li>${avatar(candidate.name, index)}<span>${h(candidate.name)}</span><strong>${candidate.score.toFixed(2)}</strong></li>`).join("")}</ul>
    </div>
    <a class="example-link" href="#/example">Open example report ${icon("arrow", 16)}</a>
  </aside>`;
}

export function dashboard(projects, roles, legacy) {
  const roleCounts = new Map();
  for (const role of roles) roleCounts.set(role.hiringProjectId, (roleCounts.get(role.hiringProjectId) ?? 0) + 1);
  return shell(`<div class="workspace-heading dashboard-heading"><div><h1>Hiring projects</h1><p>Manage the roles, resumes, and screening reports for each project.</p></div><a class="button btn-primary" href="#/workspace/project/new">${icon("plus", 18)} New process</a></div>
    <div class="dashboard-grid"><div class="dashboard-projects">
    ${projects.length ? `<section class="workspace-panel processes" aria-label="Hiring projects"><div class="panel-line"><h2>All projects</h2><span>${projects.length} ${projects.length === 1 ? "project" : "projects"}</span></div>
      ${projects.map(project => {
        const count = roleCounts.get(project.id) ?? 0;
        return `<a class="process-row hiring-row" href="${projectPath(project.id)}" aria-label="Open ${h(project.name)}"><span class="process-icon">${icon("folder", 18)}</span><div class="process-name"><strong>${h(project.name)}</strong>${products(project)}</div><span class="role-count">${count} ${count === 1 ? "role" : "roles"}</span>${icon("chevron", 16)}</a>`;
      }).join("")}</section>`
      : emptyProjectList(legacy)}
    ${legacy.length ? `<div class="legacy-screenings">${screeningList(legacy, "Previous screenings")}</div>` : ""}</div>
    ${exampleCard()}</div>`);
}

export function projectForm(project) {
  const selected = project?.products ?? [];
  const custom = selected.filter(product => !GOOGLE_PRODUCTS.includes(product)).join(", ");
  return shell(`${backLink(project ? projectPath(project.id) : "#/workspace", project ? project.name : "All projects")}
    <div class="workspace-heading compact"><div><h1>${project ? "Edit project" : "New process"}</h1><p>Choose the product and name your project.</p></div></div>
    <form class="workspace-panel wizard-panel setup-panel" id="project-form" novalidate>
      <fieldset class="product-fieldset"><legend>Products</legend><p>Select all that apply.</p>
        <div class="product-options">${GOOGLE_PRODUCTS.map(product => `<label class="product-option"><input type="checkbox" name="products" value="${h(product)}" ${selected.includes(product) ? "checked" : ""}><span>${product}</span></label>`).join("")}</div>
      </fieldset>
      <label class="field"><span>Other product <span class="optional-label">(optional)</span></span><input name="customProduct" value="${h(custom)}" maxlength="70" placeholder="Enter a different product"></label>
      <label class="field">Project name<input name="projectName" maxlength="100" value="${h(project?.name)}" placeholder="e.g. Gemini Search Quality" required></label>
      <p class="form-message" id="form-message" role="alert" hidden></p>
      <div class="wizard-actions"><a class="button btn-outline" href="${project ? projectPath(project.id) : "#/workspace"}">Cancel</a><button type="submit" class="button btn-primary">${project ? "Save project" : "Create project"} ${icon("arrow", 17)}</button></div>
    </form>`);
}

export function projectOverview(project, roles) {
  const path = projectPath(project.id);
  const addRole = `${path}/role/new`;
  return shell(`${backLink("#/workspace", "All projects")}
    <div class="workspace-heading compact"><div><h1>${h(project.name)}</h1>${products(project)}</div><div class="report-actions"><a class="button btn-outline" href="${path}/edit">${icon("edit", 16)} Edit project</a><a class="button btn-primary" href="${addRole}">${icon("plus", 18)} Add role</a></div></div>
    ${roles.length ? `<section aria-labelledby="project-roles-title"><div class="roles-heading"><h2 id="project-roles-title">Screening roles</h2><span>${roles.length} ${roles.length === 1 ? "role" : "roles"}</span></div>
      <div class="role-grid">${roles.map(role => {
        const roleUrl = rolePath(project.id, role.id);
        return `<article class="workspace-panel role-card"><div class="role-card-head"><span class="process-icon">${icon("users", 19)}</span><div><h3><a href="${roleUrl}">${h(role.title)}</a></h3><p>${role.criteria.length} ${role.criteria.length === 1 ? "criterion" : "criteria"} · ${role.language === "es" ? "Spanish" : "English"} report</p></div></div><div class="role-card-actions"><a class="button btn-outline" href="${roleUrl}/screen" aria-label="Screen resumes for ${h(role.title)}">Screen resumes ${icon("arrow", 16)}</a></div></article>`;
      }).join("")}</div></section>` : `<section class="workspace-panel empty-state"><span class="empty-icon">${icon("users", 27)}</span><h2>No roles yet</h2><p>Add a role such as Rater, Writer, Reviewer, or Lead. Each role gets its own job description and scorecard.</p></section>`}`);
}

export function roleOverview(project, role, screenings) {
  const path = rolePath(project.id, role.id);
  return shell(`${backLink(projectPath(project.id), project.name)}
    <div class="workspace-heading compact"><div><h1>${h(role.title)}</h1><p>${h(project.products.join(" + "))}</p></div><div class="report-actions"><a class="button btn-outline" href="${path}/edit">${icon("edit", 16)} Edit role</a><a class="button btn-primary" href="${path}/screen">${icon("plus", 18)} Screen resumes</a></div></div>
    <section class="workspace-panel role-source"><div><h2>Saved job description and scorecard</h2><p>New screening batches for this role use these criteria and weights.</p></div>
      <details><summary>View job description and criteria</summary><div class="role-source-detail"><h3>Job description</h3><p class="saved-description">${h(role.description)}</p><h3>Scorecard</h3>
        <ul>${role.criteria.map(item => `<li><div><strong>${h(item.name)}</strong><span>${h(item.weight)}%</span></div><small>${h(item.terms)}</small></li>`).join("")}</ul></div></details></section>
    ${screeningList(screenings, "Screening history", true)}`);
}
