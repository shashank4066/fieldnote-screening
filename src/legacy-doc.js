import CFB from "cfb";

export function parseLegacyDoc(buffer) {
  const compound = CFB.read(new Uint8Array(buffer), { type: "array" });
  const stream = (name) => {
    const content = CFB.find(compound, name)?.content;
    return content && (content instanceof Uint8Array ? content : Uint8Array.from(content));
  };
  const view = (bytes) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const word = stream("WordDocument");
  const invalid = () => new Error("Unsupported or damaged Word 97–2003 document.");

  if (!word || word.length < 154) throw invalid();
  const header = view(word);
  const flags = header.getUint16(10, true);
  if (header.getUint16(0, true) !== 0xa5ec || header.getUint16(2, true) < 0xc1 || (flags & 0x8100)) throw invalid();

  const longStart = 34 + 2 * header.getUint16(32, true) + 2;
  const longCount = header.getUint16(longStart - 2, true);
  const mainCharacters = header.getUint32(longStart + 12, true);
  const pairStart = longStart + 4 * longCount + 2;
  const clxPair = pairStart + 33 * 8;
  if (clxPair + 8 > word.length || header.getUint16(pairStart - 2, true) <= 33) throw invalid();
  const table = stream(flags & 0x0200 ? "1Table" : "0Table");
  const clxOffset = header.getUint32(clxPair, true);
  const clxSize = header.getUint32(clxPair + 4, true);
  if (!table || !clxSize || clxOffset + clxSize > table.length) throw invalid();

  const clx = table.subarray(clxOffset, clxOffset + clxSize);
  const pieces = view(clx);
  let marker = 0;
  while (clx[marker] === 1 && marker + 3 <= clx.length) {
    marker += 3 + pieces.getUint16(marker + 1, true);
  }
  if (clx[marker] !== 2 || marker + 5 > clx.length) throw invalid();
  const pieceSize = pieces.getUint32(marker + 1, true);
  const count = (pieceSize - 4) / 12;
  const cpStart = marker + 5;
  if (!Number.isInteger(count) || count < 0 || cpStart + pieceSize > clx.length) throw invalid();

  const entryStart = cpStart + 4 * (count + 1);
  const text = [];
  for (let index = 0; index < count; index++) {
    const first = pieces.getUint32(cpStart + index * 4, true);
    if (first >= mainCharacters) break;
    const last = Math.min(mainCharacters, pieces.getUint32(cpStart + (index + 1) * 4, true));
    const reference = pieces.getUint32(entryStart + index * 8 + 2, true);
    const compressed = Boolean(reference & 0x40000000);
    const width = compressed ? 1 : 2;
    const offset = (reference & 0x3fffffff) / (compressed ? 2 : 1);
    const end = offset + (last - first) * width;
    if (!Number.isInteger(offset) || last <= first || end > word.length) throw invalid();
    text.push(new TextDecoder(compressed ? "windows-1252" : "utf-16le").decode(word.subarray(offset, end)));
  }
  return text.join("").replace(/[\r\x07\x0b\x0c]/g, "\n");
}
