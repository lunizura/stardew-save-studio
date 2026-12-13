// Minimal XML parser/serializer built for save-file round-trip fidelity.
// Preserves: element order, attributes (order + values), text content,
// comments, CDATA, processing instructions, and unknown elements.
// Stardew saves are machine-generated XML with no mixed content of note,
// so a simple tree model round-trips them faithfully.

export class XmlNode {
  constructor(tag) {
    this.tag = tag; // element name, or '#text' | '#comment' | '#cdata' | '#pi' | '#decl'
    this.attrs = []; // [{name, value}]
    this.children = []; // XmlNode[]
    this.text = ""; // for #text/#comment/#cdata/#pi/#decl
  }
  get isElement() { return !this.tag.startsWith("#"); }
  attr(name) {
    const a = this.attrs.find((x) => x.name === name);
    return a ? a.value : null;
  }
  setAttr(name, value) {
    const a = this.attrs.find((x) => x.name === name);
    if (a) a.value = String(value);
    else this.attrs.push({ name, value: String(value) });
  }
  child(tag) { return this.children.find((c) => c.tag === tag) || null; }
  childrenNamed(tag) { return this.children.filter((c) => c.tag === tag); }
  // Text of a leaf element (concatenated #text children, entity-decoded).
  get textContent() {
    return this.children.filter((c) => c.tag === "#text").map((c) => c.text).join("");
  }
  setText(value) {
    this.children = this.children.filter((c) => c.tag !== "#text");
    if (value !== "" && value !== null && value !== undefined) {
      const t = new XmlNode("#text");
      t.text = String(value);
      this.children.push(t);
    }
  }
  // Navigate/create path of child elements, e.g. ensurePath(['player','money'])
  ensurePath(tags) {
    let node = this;
    for (const tag of tags) {
      let next = node.child(tag);
      if (!next) { next = new XmlNode(tag); node.children.push(next); }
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
    const n = new XmlNode(this.tag);
    n.attrs = this.attrs.map((a) => ({ ...a }));
    n.text = this.text;
    n.children = this.children.map((c) => c.clone());
    return n;
  }
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
export function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (m, body) => {
    if (body.startsWith("#x")) return String.fromCodePoint(parseInt(body.slice(2), 16));
    if (body.startsWith("#")) return String.fromCodePoint(parseInt(body.slice(1), 10));
    return ENTITIES[body] ?? m;
  });
}
export function encodeText(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
export function encodeAttr(s) {
  return encodeText(s).replace(/"/g, "&quot;");
}

export function parseXml(input) {
  if (typeof input !== "string") throw new Error("parseXml expects a string");
  // Strip BOM; remember it so serialize can restore.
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
    t.text = decodeEntities(raw);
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
      const c = new XmlNode(body.startsWith("xml ") || body === "xml" ? "#decl" : "#pi");
      c.text = body;
      top().children.push(c);
      i = end + 2;
    } else if (input.startsWith("<!", lt)) {
      // DOCTYPE or other declaration: capture to matching '>' (no internal subset support needed for saves)
      const end = input.indexOf(">", lt + 2);
      if (end === -1) throw new Error("Unterminated declaration");
      const c = new XmlNode("#doctype");
      c.text = input.slice(lt + 2, end);
      top().children.push(c);
      i = end + 1;
    } else if (input.startsWith("</", lt)) {
      const end = input.indexOf(">", lt + 2);
      if (end === -1) throw new Error("Unterminated closing tag");
      const tag = input.slice(lt + 2, end).trim();
      if (stack.length === 1) throw new Error(`Unexpected closing tag </${tag}>`);
      const node = stack.pop();
      if (node.tag !== tag) throw new Error(`Mismatched closing tag: expected </${node.tag}>, got </${tag}>`);
      i = end + 1;
    } else {
      // Opening tag: find '>' respecting quoted attribute values.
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
      if (selfClosing) inner = inner.replace(/\/\s*$/, "");
      const m = inner.match(/^([^\s/>]+)([\s\S]*)$/);
      if (!m) throw new Error(`Bad tag at offset ${lt}`);
      const node = new XmlNode(m[1]);
      const attrRe = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
      let am;
      while ((am = attrRe.exec(m[2])) !== null) {
        node.attrs.push({ name: am[1], value: decodeEntities(am[2] ?? am[3] ?? "") });
      }
      top().children.push(node);
      if (!selfClosing) stack.push(node);
      i = j + 1;
    }
  }
  if (stack.length !== 1) throw new Error(`Unclosed element <${top().tag}>`);
  doc.root = doc.children.find((c) => c.isElement) || null;
  if (!doc.root) throw new Error("No root element found — is this a Stardew save file?");
  return doc;
}

export function serializeNode(node) {
  switch (node.tag) {
    case "#document": return (node.bom ? "\ufeff" : "") + node.children.map(serializeNode).join("");
    case "#text": return encodeText(node.text);
    case "#comment": return `<!--${node.text}-->`;
    case "#cdata": return `<![CDATA[${node.text}]]>`;
    case "#decl": case "#pi": return `<?${node.text}?>`;
    case "#doctype": return `<!${node.text}>`;
    default: {
      const attrs = node.attrs.map((a) => ` ${a.name}="${encodeAttr(a.value)}"`).join("");
      if (node.children.length === 0) return `<${node.tag}${attrs} />`;
      return `<${node.tag}${attrs}>${node.children.map(serializeNode).join("")}</${node.tag}>`;
    }
  }
}

export function serializeXml(doc) { return serializeNode(doc); }
