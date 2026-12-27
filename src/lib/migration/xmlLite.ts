/**
 * Tiny dependency-free XML reader for migration inputs. It handles the
 * declarative subset template exporters write: elements, attributes, text,
 * CDATA, comments and the XML declaration. It is not a validating parser and
 * never resolves external entities.
 */
export interface XmlNode {
  name: string;
  attrs: Record<string, string>;
  children: XmlNode[];
  text: string;
}

const ENTITY_RE = /&(#x[0-9a-f]+|#\d+|lt|gt|quot|apos|amp);/gi;

function decodeEntities(value: string): string {
  return value.replace(ENTITY_RE, (match, entity: string) => {
    const lower = entity.toLowerCase();
    if (lower === "lt") return "<";
    if (lower === "gt") return ">";
    if (lower === "quot") return '"';
    if (lower === "apos") return "'";
    if (lower === "amp") return "&";
    try {
      if (lower.startsWith("#x")) return String.fromCodePoint(Number.parseInt(lower.slice(2), 16));
      if (lower.startsWith("#")) return String.fromCodePoint(Number.parseInt(lower.slice(1), 10));
    } catch {
      return match;
    }
    return match;
  });
}

const ATTR_RE = /\s*([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

/** Parse quoted attributes; null when the element carries malformed syntax. */
function parseAttrs(source: string): Record<string, string> | null {
  const attrs: Record<string, string> = {};
  let rest = "";
  let last = 0;
  ATTR_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = ATTR_RE.exec(source)) !== null) {
    if (match.index !== last) {
      rest += source.slice(last, match.index);
    }
    last = match.index + match[0].length;
    const name = match[1] ?? "";
    if (!name || name in attrs) return null;
    attrs[name] = decodeEntities(match[2] ?? match[3] ?? "");
  }
  rest += source.slice(last);
  if (rest.trim() !== "") return null;
  return attrs;
}

/** Parse the first element tree of an XML document; null when nothing parses. */
export function parseXmlLite(xml: string): XmlNode | null {
  const source = xml.replace(/^\uFEFF/, "");
  const stack: XmlNode[] = [];
  let root: XmlNode | null = null;
  let invalid = false;
  let i = 0;
  const appendText = (raw: string) => {
    const top = stack[stack.length - 1];
    if (top) top.text += decodeEntities(raw);
  };
  while (i < source.length) {
    const lt = source.indexOf("<", i);
    if (lt < 0) {
      appendText(source.slice(i));
      break;
    }
    if (lt > i) appendText(source.slice(i, lt));
    if (source.startsWith("<!--", lt)) {
      const end = source.indexOf("-->", lt + 4);
      if (end < 0) invalid = true;
      i = end < 0 ? source.length : end + 3;
      continue;
    }
    if (source.startsWith("<![CDATA[", lt)) {
      const end = source.indexOf("]]>", lt + 9);
      if (end < 0) invalid = true;
      const raw = end < 0 ? source.slice(lt + 9) : source.slice(lt + 9, end);
      const top = stack[stack.length - 1];
      if (top) top.text += raw;
      i = end < 0 ? source.length : end + 3;
      continue;
    }
    if (source.startsWith("<?", lt) || source.startsWith("<!", lt)) {
      const end = source.indexOf(">", lt + 2);
      i = end < 0 ? source.length : end + 1;
      continue;
    }
    // Find the closing angle bracket while skipping quoted attribute values.
    let j = lt + 1;
    let quote = "";
    while (j < source.length) {
      const ch = source.charAt(j);
      if (quote) {
        if (ch === quote) quote = "";
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === ">") {
        break;
      }
      j++;
    }
    if (j >= source.length) {
      invalid = true;
      break;
    }
    const inner = source.slice(lt + 1, j);
    i = j + 1;
    if (!inner) {
      invalid = true;
      continue;
    }
    if (inner.startsWith("/")) {
      const closeName = inner.slice(1).trim();
      const open = stack[stack.length - 1];
      if (!open || open.name.toLowerCase() !== closeName.toLowerCase()) invalid = true;
      else stack.pop();
      continue;
    }
    const selfClosing = /\/\s*$/.test(inner);
    const body = selfClosing ? inner.replace(/\/\s*$/, "") : inner;
    const nameMatch = /^([^\s/>]+)/.exec(body);
    if (!nameMatch?.[1]) {
      invalid = true;
      continue;
    }
    const attrs = parseAttrs(body.slice(nameMatch[1].length));
    if (!attrs) {
      invalid = true;
      continue;
    }
    const node: XmlNode = {
      name: nameMatch[1],
      attrs,
      children: [],
      text: "",
    };
    const parent = stack[stack.length - 1];
    if (parent) parent.children.push(node);
    else if (!root) root = node;
    else invalid = true;
    if (!selfClosing) stack.push(node);
  }
  if (invalid || !root || stack.length > 0) return null;
  return root;
}

export function xmlAttr(node: XmlNode, name: string): string | undefined {
  const lower = name.toLowerCase();
  for (const [key, value] of Object.entries(node.attrs)) {
    if (key.toLowerCase() === lower) return value;
  }
  return undefined;
}

export function xmlChild(node: XmlNode, name: string): XmlNode | undefined {
  const lower = name.toLowerCase();
  return node.children.find((child) => child.name.toLowerCase() === lower);
}

export function xmlChildren(node: XmlNode, name: string): XmlNode[] {
  const lower = name.toLowerCase();
  return node.children.filter((child) => child.name.toLowerCase() === lower);
}

export function xmlText(node: XmlNode): string {
  return node.text.trim();
}

/** Depth-first walk over a subtree (root included). */
export function walkXml(node: XmlNode, visit: (child: XmlNode, depth: number) => void, depth = 0): void {
  visit(node, depth);
  for (const child of node.children) walkXml(child, visit, depth + 1);
}