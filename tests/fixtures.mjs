import CFB from "cfb";
import JSZip from "jszip";
import { PDFDocument, StandardFonts } from "pdf-lib";

export function legacyDoc(value, compressed = false) {
  const text = Buffer.from(value + "\r", compressed ? "latin1" : "utf16le");
  const word = Buffer.alloc(640 + text.length);
  word.writeUInt16LE(0xa5ec, 0);
  word.writeUInt16LE(0xc1, 2);
  word.writeUInt16LE(0x0200, 10);
  word.writeUInt16LE(14, 32);
  word.writeUInt16LE(22, 62);
  word.writeUInt32LE(value.length + 1, 76);
  word.writeUInt16LE(93, 152);
  word.writeUInt32LE(0, 418);
  word.writeUInt32LE(21, 422);
  text.copy(word, 640);
  const table = Buffer.alloc(21);
  table[0] = 2;
  table.writeUInt32LE(16, 1);
  table.writeUInt32LE(value.length + 1, 9);
  table.writeUInt32LE(compressed ? 0x40000000 + 1280 : 640, 15);
  const container = CFB.utils.cfb_new();
  CFB.utils.cfb_add(container, "WordDocument", word);
  CFB.utils.cfb_add(container, "1Table", table);
  return CFB.write(container, { type: "buffer" });
}

export async function docx(value) {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file("_rels/.rels", '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file("word/document.xml", `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${value}</w:t></w:r></w:p></w:body></w:document>`);
  return zip.generateAsync({ type: "nodebuffer" });
}

export async function pdf(value, image) {
  const document = await PDFDocument.create();
  const page = document.addPage([600, 360]);
  if (image) {
    const embedded = await document.embedPng(image);
    page.drawImage(embedded, { x: 20, y: 75, width: 560, height: 200 });
  } else {
    const font = await document.embedFont(StandardFonts.Helvetica);
    page.drawText(value, { x: 40, y: 280, size: 18, font });
  }
  return Buffer.from(await document.save());
}

export function file(name, content, mimeType = "text/plain") {
  return { name, mimeType, buffer: Buffer.isBuffer(content) ? content : Buffer.from(content) };
}
