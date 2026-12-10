import { validateFile, localText } from "./screening.js";

async function recognize(image, language, workers) {
  const key = language === "es" ? "spa+eng" : "eng";
  if (!workers.has(key)) {
    const pending = Promise.all([
      import("tesseract.js"), import("tesseract.js/dist/worker.min.js?url"),
      import("tesseract.js-core/tesseract-core-lstm.wasm.js?url"),
    ]).then(([{ createWorker }, { default: workerPath }, { default: corePath }]) => createWorker(key, 1, {
      workerPath, corePath, langPath: new URL(`${import.meta.env.BASE_URL}ocr`, location.href).href, workerBlobURL: false,
    }));
    workers.set(key, pending);
  }
  const worker = await workers.get(key);
  return (await worker.recognize(image)).data.text;
}

async function readPdf(data, language, workers) {
  const [{ getDocument, GlobalWorkerOptions }, { default: worker }] = await Promise.all([
    import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  GlobalWorkerOptions.workerSrc = worker;
  const loader = getDocument({ data, isEvalSupported: false, useSystemFonts: true });
  try {
    const pdf = await loader.promise;
    const text = [];
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const { items } = await page.getTextContent();
      const extracted = items.map(item => (item.str ?? "") + (item.hasEOL ? "\n" : " ")).join("").trim();
      if (extracted.length >= 12) text.push(extracted);
      else {
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: Math.min(2, 2200 / Math.max(base.width, base.height)) });
        const canvas = document.createElement("canvas");
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await page.render({ canvas, viewport }).promise;
        try { text.push(await recognize(canvas, language, workers)); }
        finally { canvas.width = canvas.height = 0; }
      }
      page.cleanup();
    }
    return text.join("\n");
  } finally {
    await loader.destroy();
  }
}

export function createFileReader() {
  const workers = new Map();
  return {
    async read(file, language = "en") {
      const validation = validateFile(file, language);
      if (validation) throw new Error(validation);
      const extension = file.name.split(".").pop().toLowerCase();
      let text;
      try {
        switch (extension) {
          case "txt": {
            const bytes = new Uint8Array(await file.arrayBuffer());
            const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le"
              : bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be" : "utf-8";
            text = new TextDecoder(encoding).decode(bytes);
            if (encoding === "utf-8" && text.includes("\uFFFD")) text = new TextDecoder("windows-1252").decode(bytes);
            break;
          }
          case "pdf":
            text = await readPdf(await file.arrayBuffer(), language, workers);
            break;
          case "docx": {
            const { default: mammoth } = await import("mammoth/mammoth.browser.js");
            text = (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
            break;
          }
          case "doc": {
            const { parseLegacyDoc } = await import("./legacy-doc.js");
            text = parseLegacyDoc(await file.arrayBuffer());
            break;
          }
          default:
            text = await recognize(file, language, workers);
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (/password/i.test(message)) throw new Error(localText(language, "Unlock this document before uploading it.", "Desbloquea el documento antes de subirlo."));
        throw new Error(localText(language, "This file could not be read. Check it or try a text copy.", "No se pudo leer el archivo. Revísalo o prueba con una copia de texto."), { cause: error });
      }
      const cleaned = text.replace(/[\x00-\x08\x0e-\x1f]/g, "").replace(/\r\n?/g, "\n").trim();
      if (!/[\p{L}\p{N}]{2}/u.test(cleaned)) throw new Error(localText(language, "No readable text was found.", "No se encontró texto legible."));
      return cleaned;
    },
    async close() {
      await Promise.allSettled([...workers.values()].map(async task => (await task).terminate()));
    },
  };
}
