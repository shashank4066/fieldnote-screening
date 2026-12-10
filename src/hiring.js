export const GOOGLE_PRODUCTS = ["Google Gemini", "Google Chrome"];
export const projectPath = (id) => `#/workspace/project/${encodeURIComponent(id)}`;
export const rolePath = (projectId, roleId) => `${projectPath(projectId)}/role/${encodeURIComponent(roleId)}`;

export function validateProject(name, products) {
  if (!name.trim() || name.length > 100) return "Enter a project name of up to 100 characters.";
  if (!products.length) return "Choose a Google product or enter another product.";
  if (products.some(product => !product.trim() || product.length > 70)) return "Use product names of up to 70 characters.";
  return "";
}
