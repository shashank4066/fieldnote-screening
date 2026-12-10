import { GOOGLE_PRODUCTS, projectPath, rolePath } from "./hiring.js";
import { escapeHtml as h, icon, pill } from "./views.js";
import { screeningList, shell } from "./workspace-view.js";

const products = (project) => `<div class="product-tags">${project.products.map(product => pill(product, "pill-green")).join("")}</div>`;
const backLink = (href, name) => `<a class="breadcrumbs" href="${h(href)}">${icon("back", 17)} ${h(name)}</a>`;

export function dashboard(projects, roles, legacy) {
  const roleCounts = new Map();
  for (const role of roles) roleCounts.set(role.hiringProjectId, (roleCounts.get(role.hiringProjectId) ?? 0) + 1);
  return shell(`<div class="workspace-heading"><div><p class="eyebrow"><span class="eyebrow-dot"></span> YOUR WORKSPACE</p><h1>Hiring projects</h1><p>Organize resume screening by product, project, and role.</p></div><a class="button btn-primary" href="#/workspace/project/new">${icon("plus", 18)} New process</a></div>
    ${projects.length ? `<section class="workspace-panel processes" aria-label="Hiring projects"><div class="panel-line"><h2>All projects</h2><span>${projects.length} ${projects.length === 1 ? "project" : "projects"}</span></div>
      ${projects.map(project => {
        const count = roleCounts.get(project.id) ?? 0;
        return `<div class="process-row hiring-row"><span class="process-icon">${icon("folder")}</span><div class="process-name"><a href="${projectPath(project.id)}">${h(project.name)}</a>${products(project)}</div><span class="role-count">${count} ${count === 1 ? "role" : "roles"}</span>
        <a class="button btn-text process-open" href="${projectPath(project.id)}" aria-label="Open ${h(project.name)}">${icon("arrow", 19)}</a></div>`;
      }).join("")}</section>`
      : `<section class="workspace-panel empty-state"><span class="empty-icon">${icon("folder", 29)}</span><h2>${legacy.length ? "No projects yet" : "Your workspace is empty"}</h2><p>Create a project for Gemini, Chrome, or another product, then add the roles you screen for.</p></section>`}
    ${legacy.length ? `<div class="legacy-screenings">${screeningList(legacy, "Previous screenings")}</div>` : ""}
    <a href="#/example" class="sample-link"><span class="process-icon">${icon("chart")}</span><span><strong>Explore an example report</strong><small>See how a shortlist, scorecard, and interview guide fit together.</small></span>${icon("diagonal", 19)}</a>`);
}

export function projectForm(project) {
  const selected = project?.products ?? [];
  const custom = selected.filter(product => !GOOGLE_PRODUCTS.includes(product)).join(", ");
  return shell(`${backLink(project ? projectPath(project.id) : "#/workspace", project ? project.name : "All projects")}
    <div class="workspace-heading compact"><div><p class="eyebrow"><span class="eyebrow-dot"></span> PROJECT SETUP</p><h1>${project ? "Edit project" : "New process"}</h1><p>Choose the product and name the project. You can add screening roles next.</p></div></div>
    <form class="workspace-panel wizard-panel setup-panel" id="project-form" novalidate>
      <fieldset class="product-fieldset"><legend>Products</legend><p>Choose one or both Google products, or enter another product.</p>
        <div class="product-options">${GOOGLE_PRODUCTS.map((product, index) => `<label class="product-option"><input type="checkbox" name="products" value="${h(product)}" ${selected.includes(product) ? "checked" : ""}><span class="product-emblem product-emblem-${index}">${icon(index ? "globe" : "layers", 19)}</span><span>${product}</span></label>`).join("")}</div>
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
    <div class="workspace-heading compact"><div><p class="eyebrow"><span class="eyebrow-dot"></span> HIRING PROJECT</p><h1>${h(project.name)}</h1>${products(project)}</div><div class="report-actions"><a class="button btn-outline" href="${path}/edit">${icon("edit", 16)} Edit project</a><a class="button btn-primary" href="${addRole}">${icon("plus", 18)} Add role</a></div></div>
    ${roles.length ? `<section aria-labelledby="project-roles-title"><div class="roles-heading"><h2 id="project-roles-title">Screening roles</h2><span>${roles.length} ${roles.length === 1 ? "role" : "roles"}</span></div>
      <div class="role-grid">${roles.map(role => {
        const roleUrl = rolePath(project.id, role.id);
        return `<article class="workspace-panel role-card"><div class="role-card-head"><span class="process-icon">${icon("users", 21)}</span>${pill("Scorecard saved", "pill-green")}</div><h3><a href="${roleUrl}">${h(role.title)}</a></h3><p>${role.criteria.length} ${role.criteria.length === 1 ? "criterion" : "criteria"} · ${role.language === "es" ? "Spanish" : "English"} report</p><div class="role-card-actions"><a class="button btn-primary" href="${roleUrl}/screen" aria-label="Screen resumes for ${h(role.title)}">Screen resumes ${icon("arrow", 16)}</a><a class="button btn-text" href="${roleUrl}" aria-label="Open ${h(role.title)} role">View role ${icon("chevron", 15)}</a></div></article>`;
      }).join("")}</div></section>` : `<section class="workspace-panel empty-state"><span class="empty-icon">${icon("users", 27)}</span><h2>No roles yet</h2><p>Add a role such as Rater, Writer, Reviewer, or Lead. Each role gets its own job description and scorecard.</p></section>`}`);
}

export function roleOverview(project, role, screenings) {
  const path = rolePath(project.id, role.id);
  return shell(`${backLink(projectPath(project.id), project.name)}
    <div class="workspace-heading compact"><div><p class="eyebrow"><span class="eyebrow-dot"></span> SCREENING ROLE</p><h1>${h(role.title)}</h1><p>${h(project.name)} · ${h(project.products.join(" + "))}</p></div><div class="report-actions"><a class="button btn-outline" href="${path}/edit">${icon("edit", 16)} Edit role</a><a class="button btn-primary" href="${path}/screen">${icon("plus", 18)} Screen resumes</a></div></div>
    <section class="workspace-panel role-source"><div><h2>Saved job description and scorecard</h2><p>New screening batches for this role use these criteria and weights.</p></div>
      <details><summary>View job description and criteria</summary><div class="role-source-detail"><h3>Job description</h3><p class="saved-description">${h(role.description)}</p><h3>Scorecard</h3>
        <ul>${role.criteria.map(item => `<li><div><strong>${h(item.name)}</strong><span>${h(item.weight)}%</span></div><small>${h(item.terms)}</small></li>`).join("")}</ul></div></details></section>
    ${screeningList(screenings, "Screening history", true)}`);
}
