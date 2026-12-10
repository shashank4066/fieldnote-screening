import { mkdir, copyFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const assetDir = new URL("../public/ocr/", import.meta.url);
await mkdir(assetDir, { recursive: true });

for (const language of ["eng", "spa"]) {
  const languageDir = dirname(require.resolve(`@tesseract.js-data/${language}/package.json`));
  await copyFile(
    join(languageDir, "4.0.0_best_int", `${language}.traineddata.gz`),
    new URL(`${language}.traineddata.gz`, assetDir),
  );
}
