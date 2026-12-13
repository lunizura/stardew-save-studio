// Minimal XML parser/serializer built for save-file round-trip fidelity.
//
// Fidelity strategy: every text node and attribute keeps its RAW source
// spelling alongside the decoded value. Unmodified nodes serialize back
// byte-for-byte (entities, quote style, empty-element style, CRLF, BOM).
// Only nodes the editor actually changes are re-encoded, canonically.
// Unknown/modded elements, namespaces, comments, CDATA and processing
// instructions are preserved untouched.
//
// Safety: DOCTYPE internal subsets with ENTITY declarations are rejected
// (billion-laughs class; real saves never contain them), nesting depth is
// capped, input size is capped, and serialization/cloning are iterative so
// hostile files cannot overflow the stack or exhaust memory.

export const MAX_DEPTH = 512;
// Real Stardew saves are a few MB even heavily modded; 64 MiB is generous
// headroom while still refusing accidental/hostile giant files before they
// are read into memory (app.mjs checks file.size against this first).
export const MAX_SAVE_FILE_BYTES = 64 * 1024 * 1024;
export function assertSaveFileSize(byteLength) {
  if (byteLength > MAX_SAVE_FILE_BYTES) {
    const mib = (byteLength / (1024 * 1024)).toFixed(1);
    throw new Error(`Save file is too large (${mib} MiB; limit is 64 MiB) — refusing to load. Real Stardew saves are a few MB; check you picked the right file.`);
  }
}

export class XmlNode {
  constructor(tag) {
    this.tag = tag; // element name, or '#text' | '#comment' | '#cdata' | '#pi' | '#decl' | '#doctype' | '#document'
    this.attrs = []; // [{name, value, raw, quote}] raw=null when modified/new
    this.children = []; // XmlNode[]
    this.text = ""; // decoded text for #text; raw body for #comment/#cdata/#pi/#decl/#doctype
    this.raw = null; // original raw spelling for #text (null = re-encode)
    this.selfClosing = false; // original empty-element style
    this.selfCloseSpace = true; // '<x />' (.NET style) vs '<x/>'
  }
  get isElement() { return !this.tag.startsWith("#"); }
  attr(name) {
    const a = this.attrs.find((x) => x.name === name);
    return a ? a.value : null;
  }
  setAttr(name, value) {
    const a = this.attrs.find((x) => x.name === name);
    if (a) { a.value = String(value); a.raw = null; }
    else this.attrs.push({ name, value: String(value), raw: null, quote: '"' });
  }
  removeAttr(name) { this.attrs = this.attrs.filter((x) => x.name !== name); }
  child(tag) { return this.children.find((c) => c.tag === tag) || null; }
  childrenNamed(tag) { return this.children.filter((c) => c.tag === tag); }
  // Text of a leaf element (#text + #cdata children, entity-decoded).
  get textContent() {
    let out = "";
    for (const c of this.children) {
      if (c.tag === "#text" || c.tag === "#cdata") out += c.text;
    }
    return out;
  }
  setText(value) {
    const v = value === null || value === undefined ? "" : String(value);
    const idx = this.children.findIndex((c) => c.tag === "#text" || c.tag === "#cdata");
    this.children = this.children.filter((c) => c.tag !== "#text" && c.tag !== "#cdata");
    if (v !== "") {
      const t = new XmlNode("#text");
      t.text = v;
      this.children.splice(idx === -1 ? this.children.length : Math.min(idx, this.children.length), 0, t);
    }
    if (this.children.length) this.selfClosing = false;
  }
  ensurePath(tags) {
    let node = this;
    for (const tag of tags) {
      let next = node.child(tag);
      if (!next) { next = new XmlNode(tag); node.children.push(next); node.selfClosing = false; }
      node = next;
    }
    return node;
  }
  findPath(tags) {
    let node = this;
    for (const tag of tags) {
      node = node ? node.child(tag) : null;
      if (!node) return null;
    }
    return node;
  }
  clone() {
    // Iterative deep clone (hostile nesting must not overflow the stack).
    const rootCopy = shallowCopy(this);
    const stack = [[this, rootCopy]];
    while (stack.length) {
      const [src, dst] = stack.pop();
      dst.children = src.children.map(shallowCopy);
      for (let i = 0; i < src.children.length; i++) stack.push([src.children[i], dst.children[i]]);
    }
    return rootCopy;
  }
  // Iterative descendant walk (elements only if elementsOnly).
  *walk(elementsOnly = false) {
    const stack = [...this.children].reverse();
    while (stack.length) {
      const n = stack.pop();
      if (!elementsOnly || n.isElement) yield n;
      for (let i = n.children.length - 1; i >= 0; i--) stack.push(n.children[i]);
    }
  }
}
function shallowCopy(n) {
  const c = new XmlNode(n.tag);
  c.attrs = n.attrs.map((a) => ({ ...a }));
  c.text = n.text;
  c.raw = n.raw;
  c.selfClosing = n.selfClosing;
  c.selfCloseSpace = n.selfCloseSpace;
  if (n.bom !== undefined) c.bom = n.bom;
  return c;
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
export function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z][a-zA-Z0-9]*);/g, (m, body) => {
    if (body[0] === "#") {
      const cp = body[1] === "x" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      // Invalid/out-of-range/surrogate code points: keep the literal text
      // instead of throwing — a weird name must not make a save unloadable.
      if (!Number.isFinite(cp) || cp < 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return m;
      return String.fromCodePoint(cp);
    }
    return ENTITIES[body] ?? m; // unknown entity: keep literal (raw is preserved anyway)
  });
}
// Strip characters that are illegal in XML 1.0 (keeps \t \n \r).
export function sanitizeXmlText(s) {
  return String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, "");
}
export function encodeText(s) {
  return sanitizeXmlText(s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/\r/g, "&#xD;");
}
export function encodeAttr(s) {
  return encodeText(s)
    .replace(/"/g, "&quot;").replace(/\n/g, "&#xA;").replace(/\t/g, "&#x9;");
}

export function parseXml(input) {
  if (typeof input !== "string") throw new Error("parseXml expects a string");
  assertSaveFileSize(input.length); // defence in depth if a caller skipped the file.size check
  let bom = false;
  if (input.charCodeAt(0) === 0xfeff) { bom = true; input = input.slice(1); }
  const doc = new XmlNode("#document");
  doc.bom = bom;
  const stack = [doc];
  let i = 0;
  const n = input.length;
  const top = () => stack[stack.length - 1];
  const pushText = (raw) => {
    if (!raw) return;
    const t = new XmlNode("#text");
    t.raw = raw;
    t.text = raw.includes("&") ? decodeEntities(raw) : raw;
    top().children.push(t);
  };
  while (i < n) {
    const lt = input.indexOf("<", i);
    if (lt === -1) { pushText(input.slice(i)); break; }
    if (lt > i) pushText(input.slice(i, lt));
    if (input.startsWith("<!--", lt)) {
      const end = input.indexOf("-->", lt + 4);
      if (end === -1) throw new Error("Unterminated comment");
      const c = new XmlNode("#comment");
      c.text = input.slice(lt + 4, end);
      top().children.push(c);
      i = end + 3;
    } else if (input.startsWith("<![CDATA[", lt)) {
      const end = input.indexOf("]]>", lt + 9);
      if (end === -1) throw new Error("Unterminated CDATA");
      const c = new XmlNode("#cdata");
      c.text = input.slice(lt + 9, end);
      top().children.push(c);
      i = end + 3;
    } else if (input.startsWith("<?", lt)) {
      const end = input.indexOf("?>", lt + 2);
      if (end === -1) throw new Error("Unterminated processing instruction");
      const body = input.slice(lt + 2, end);
      const c = new XmlNode(body.startsWith("xml ") || body === "xml" || body.startsWith("xml\t") ? "#decl" : "#pi");
      c.text = body;
      top().children.push(c);
      i = end + 2;
    } else if (input.startsWith("<!", lt)) {
      // DOCTYPE/declaration, honouring an internal subset [...] and quotes.
      let j = lt + 2, quote = null, bracket = 0;
      while (j < n) {
        const ch = input[j];
        if (quote) { if (ch === quote) quote = null; }
        else if (ch === '"' || ch === "'") quote = ch;
        else if (ch === "[") bracket++;
        else if (ch === "]") bracket = Math.max(0, bracket - 1);
        else if (ch === ">" && bracket === 0) break;
        j++;
      }
      if (j >= n) throw new Error("Unterminated declaration");
      const body = input.slice(lt + 2, j);
      if (/<!ENTITY/i.test(body)) {
        throw new Error("DOCTYPE ENTITY declarations are not supported (real saves never contain them) — refusing to parse for safety.");
      }
      const c = new XmlNode("#doctype");
      c.text = body;
      top().children.push(c);
      i = j + 1;
    } else if (input.startsWith("</", lt)) {
      const end = input.indexOf(">", lt + 2);
      if (end === -1) throw new Error("Unterminated closing tag");
      const tag = input.slice(lt + 2, end).trim();
      if (stack.length === 1) throw new Error(`Unexpected closing tag </${tag}>`);
      const node = stack.pop();
      if (node.tag !== tag) throw new Error(`Mismatched closing tag: expected </${node.tag}>, got </${tag}>`);
      i = end + 1;
    } else {
      let j = lt + 1, quote = null;
      while (j < n) {
        const ch = input[j];
        if (quote) { if (ch === quote) quote = null; }
        else if (ch === '"' || ch === "'") quote = ch;
        else if (ch === ">") break;
        j++;
      }
      if (j >= n) throw new Error("Unterminated opening tag");
      let inner = input.slice(lt + 1, j);
      const selfClosing = /\/\s*$/.test(inner);
      const selfCloseSpace = /\s\/\s*$/.test(inner);
      if (selfClosing) inner = inner.replace(/\/\s*$/, "");
      const m = inner.match(/^([^\s/>]+)([\s\S]*)$/);
      if (!m) throw new Error(`Bad tag at offset ${lt}`);
      const node = new XmlNode(m[1]);
      node.selfClosing = selfClosing;
      node.selfCloseSpace = selfCloseSpace;
      const attrRe = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
      let am;
      while ((am = attrRe.exec(m[2])) !== null) {
        const rawVal = am[2] ?? am[3] ?? "";
        node.attrs.push({
          name: am[1],
          value: rawVal.includes("&") ? decodeEntities(rawVal) : rawVal,
          raw: rawVal,
          quote: am[2] !== undefined ? '"' : "'",
        });
      }
      // Anything left over in the tag that isn't whitespace is a malformed
      // attribute (unquoted/valueless) — error instead of silently dropping.
      const leftover = m[2].replace(/([^\s=/>]+)\s*=\s*(?:"[^"]*"|'[^']*')/g, "").trim();
      if (leftover) throw new Error(`Malformed attribute in <${m[1]}>: ${leftover.slice(0, 40)}`);
      top().children.push(node);
      if (!selfClosing) {
        if (stack.length > MAX_DEPTH) throw new Error(`XML nested deeper than ${MAX_DEPTH} levels — refusing to parse.`);
        stack.push(node);
      }
      i = j + 1;
    }
  }
  if (stack.length !== 1) throw new Error(`Unclosed element <${top().tag}>`);
  const roots = doc.children.filter((c) => c.isElement);
  if (!roots.length) throw new Error("No root element found — is this a Stardew save file?");
  if (roots.length > 1) throw new Error(`Multiple root elements (<${roots[0].tag}>, <${roots[1].tag}>) — not a valid save file.`);
  const stray = doc.children.find((c) => c.tag === "#text" && c.text.trim() !== "");
  if (stray) throw new Error("Text outside the root element — not a valid save file.");
  doc.root = roots[0];
  return doc;
}

function openTag(node) {
  let out = "<" + node.tag;
  for (const a of node.attrs) {
    out += a.raw !== null && a.raw !== undefined
      ? ` ${a.name}=${a.quote || '"'}${a.raw}${a.quote || '"'}`
      : ` ${a.name}="${encodeAttr(a.value)}"`;
  }
  return out;
}

// Iterative serializer (no recursion: hostile nesting cannot overflow).
export function serializeNode(root) {
  const parts = [];
  const stack = [{ node: root, closing: false }];
  while (stack.length) {
    const { node, closing } = stack.pop();
    if (closing) { parts.push(`</${node.tag}>`); continue; }
    switch (node.tag) {
      case "#document":
        if (node.bom) parts.push("\ufeff");
        break;
      case "#text":
        parts.push(node.raw !== null && node.raw !== undefined ? node.raw : encodeText(node.text));
        continue;
      case "#comment": parts.push(`<!--${node.text}-->`); continue;
      case "#cdata": parts.push(`<![CDATA[${node.text}]]>`); continue;
      case "#decl": case "#pi": parts.push(`<?${node.text}?>`); continue;
      case "#doctype": parts.push(`<!${node.text}>`); continue;
      default: {
        if (node.children.length === 0) {
          parts.push(node.selfClosing ? `${openTag(node)}${node.selfCloseSpace ? " " : ""}/>` : `${openTag(node)}></${node.tag}>`);
          continue;
        }
        parts.push(openTag(node) + ">");
        stack.push({ node, closing: true });
        break;
      }
    }
    for (let i = node.children.length - 1; i >= 0; i--) {
      stack.push({ node: node.children[i], closing: false });
    }
  }
  return parts.join("");
}

export function serializeXml(doc) { return serializeNode(doc); }
