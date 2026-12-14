// Shared code of the email.css Herb rules (spec: app/views/mailers/email.css.spec.md):
// parses email.css and the mailer templates, and resolves the design tokens of the app
// (theme.css + tokens.css, the light mode) to plain values.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postcss from "postcss";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const EMAIL_CSS = "app/views/mailers/email.css";
export const MAILER_LAYOUT = "app/views/layouts/mailer.html.erb";
export const MAILER_TEMPLATES = /(^|\/)app\/views\/mailers\/.+\.html\.erb$/;
export const TOKEN_FILES = ["app/assets/stylesheets/theme.css", "app/assets/stylesheets/tokens.css"];
// The class: option of a helper in Ruby code: a literal ("a b" / 'a b' → group 1 / 2), or anything else
export const CLASS_OPTION = /\bclass:\s*(?:"([^"]*)"|'([^']*)'|(?=\S))/g;

const PX_PER_REM = 16;
const BASE_COLORS = new Set(["#000000", "#ffffff", "transparent", "inherit", "currentcolor"]);
const COLOR_VALUE = /#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/gi;

// --- Design tokens --------------------------------------------------------------------

// The custom properties of the plain `:root` rules (not the dark mode or the theme switch)
export function tokens() {
  const vars = new Map();
  for (const file of TOKEN_FILES) {
    postcss.parse(fs.readFileSync(path.join(ROOT, file), "utf8")).walkRules((rule) => {
      if (rule.selector.trim() !== ":root" || rule.parent.type === "atrule" && rule.parent.name === "media") return;
      rule.walkDecls(/^--/, (decl) => vars.set(decl.prop, decl.value));
    });
  }
  return vars;
}

// The plain value of a token for emails: "#00595a", "16px", "1.5", a font list; null when it has none
export function resolveToken(name, vars = tokens()) {
  if (!vars.has(name)) return null;
  const value = resolveValue(vars.get(name), vars);
  if (/\b(var|calc|light-dark|oklch)\(|\bfrom\b/.test(value)) return null;
  return normalizeValue(value);
}

function resolveValue(value, vars, depth = 0) {
  if (depth > 20) return value;
  let out = replaceFunction(value, "var", (args) => {
    const [name, fallback] = splitFirstComma(args);
    if (vars.has(name.trim())) return resolveValue(vars.get(name.trim()), vars, depth + 1);
    return fallback === undefined ? "" : resolveValue(fallback.trim(), vars, depth + 1);
  });
  out = replaceFunction(out, "light-dark", (args) => splitFirstComma(args)[0].trim());
  out = replaceFunction(out, "calc", (args) => evaluateCalc(args));
  out = replaceFunction(out, "oklch", (args) => oklchToHex(args) ?? `oklch(${args})`);
  return out.trim();
}

// Evaluates "a * b" and "a / b" (at most one operand with a unit)
function evaluateCalc(expression) {
  const match = /^\s*(-?[\d.]+)([a-z%]*)\s*([*/])\s*(-?[\d.]+)([a-z%]*)\s*$/i.exec(expression);
  if (!match) return `calc(${expression})`;
  const [, a, unitA, op, b, unitB] = match;
  const result = op === "*" ? parseFloat(a) * parseFloat(b) : parseFloat(a) / parseFloat(b);
  return formatNumber(result) + (unitA || unitB);
}

// "50% 0.147 20.24" → "#b03a48"; null for relative colors and colors with alpha
function oklchToHex(args) {
  const match = /^\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)\s*$/.exec(args);
  if (!match) return null;
  const L = match[2] ? parseFloat(match[1]) / 100 : parseFloat(match[1]);
  const C = parseFloat(match[3]);
  const h = (parseFloat(match[4]) * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return "#" + linear.map((c) => {
    const srgb = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.max(c, 0) ** (1 / 2.4) - 0.055;
    return Math.round(Math.min(Math.max(srgb, 0), 1) * 255).toString(16).padStart(2, "0");
  }).join("");
}

// --- email.css ----------------------------------------------------------------------

let stylesheetCache;

export function emailStylesheet() {
  const file = path.join(ROOT, EMAIL_CSS);
  const mtime = fs.statSync(file).mtimeMs;
  if (stylesheetCache?.mtime === mtime) return stylesheetCache.value;

  const root = postcss.parse(fs.readFileSync(file, "utf8"), { from: file });
  const classes = new Set();
  root.walkRules((rule) => {
    for (const match of rule.selector.matchAll(/\.((?:\\.|[\w-])+)/g)) classes.add(match[1].replace(/\\(.)/g, "$1"));
  });
  stylesheetCache = { mtime, value: { root, classes } };
  return stylesheetCache.value;
}

// The classes the mailer templates use (class attributes and literal class: options of helpers)
export function templateClasses() {
  const used = new Set();
  const add = (value) => value.split(/\s+/).filter(Boolean).forEach((name) => used.add(name));
  for (const file of mailerTemplateFiles()) {
    const source = fs.readFileSync(path.join(ROOT, file), "utf8");
    for (const match of source.matchAll(/\sclass="([^"<]*)"/g)) add(match[1]);
    for (const match of source.matchAll(CLASS_OPTION)) add(match[1] ?? match[2] ?? "");
  }
  return used;
}

// All problems of email.css, as [{ line, message }]
export function stylesheetProblems() {
  const { root } = emailStylesheet();
  const vars = tokens();
  const used = templateClasses();
  const problems = [];
  const add = (node, message) => problems.push({ line: node.source?.start?.line, message });

  root.walkAtRules((at) => add(at, `@${at.name} is not allowed: emails get only rules that Premailer can inline`));

  root.walkRules((rule) => {
    if (rule.parent.type !== "root") return;
    if (/:(hover|focus|focus-visible|focus-within|active|visited|target)\b|::/.test(rule.selector)) {
      add(rule, `"${rule.selector}": pseudo-classes and pseudo-elements are not allowed (Premailer cannot inline them)`);
    }

    for (const match of rule.selector.matchAll(/\.((?:\\.|[\w-])+)/g)) {
      if (!used.has(match[1])) add(rule, `.${match[1]} is not used by any mailer template; remove it`);
    }

    rule.each((node) => {
      if (node.type === "rule") add(node, `"${rule.selector}": nesting is not allowed`);
      if (node.type !== "decl") return;

      const where = `"${rule.selector}" ${node.prop}`;
      if (/\b(var|calc|color-mix|oklch|oklab|lab|lch|light-dark)\(/.test(node.value)) add(node, `${where}: ${node.value} is not supported by email clients; use a plain value`);
      if (/-(inline|block)(-start|-end)?$/.test(node.prop)) add(node, `${where}: logical properties are not supported by email clients; use physical ones (left/right/top/bottom)`);
      if (node.important) add(node, `${where}: !important is not allowed`);

      const comment = node.next()?.type === "comment" && node.next().source?.start?.line === node.source?.start?.line ? node.next() : null;
      const names = comment ? comment.text.split(/\s+/).filter((word) => word.startsWith("--")) : [];

      if (names.length === 0) {
        for (const color of colorsIn(node.value)) {
          if (!BASE_COLORS.has(color)) add(node, `${where}: ${color} must come from a token; name it in a comment after the value (/* --color-brand */)`);
        }
        return;
      }
      checkTokens(rule, node, names, vars, where, add);
    });
  });

  return problems;
}

// Compares the values of a declaration with the tokens of its comment, value by value
function checkTokens(rule, decl, names, vars, where, add) {
  const values = decl.prop === "font-family" ? [decl.value] : decl.value.trim().split(/\s+/);
  if (values.length !== names.length) {
    add(decl, `${where}: the comment names ${names.length} token(s) for ${values.length} value(s); name one token for each value`);
    return;
  }

  names.forEach((name, index) => {
    let expected = resolveToken(name, vars);
    if (expected === null) {
      add(decl, `${where}: ${name} is not a design token with a plain value (see ${TOKEN_FILES.join(", ")}); emails cannot use it`);
      return;
    }
    // A unitless line height (a ratio) is relative to the font size of the rule
    if (decl.prop === "line-height" && /^[\d.]+$/.test(expected)) {
      const fontSize = parseFloat(normalizeValue(rule.nodes.find((n) => n.type === "decl" && n.prop === "font-size")?.value || ""));
      if (fontSize) expected = formatNumber(parseFloat(expected) * fontSize) + "px";
    }
    const actual = normalizeValue(values[index]);
    if (!sameValue(actual, expected)) add(decl, `${where}: ${values[index]} is not the value of ${name}; use ${expected}`);
  });
}

function mailerTemplateFiles() {
  const files = [MAILER_LAYOUT];
  const dir = "app/views/mailers";
  for (const file of fs.readdirSync(path.join(ROOT, dir), { recursive: true })) {
    if (String(file).endsWith(".html.erb")) files.push(`${dir}/${file}`);
  }
  return files;
}

// --- Helpers ------------------------------------------------------------------------

function sameValue(a, b) {
  if (a === b) return true;
  const na = /^(-?[\d.]+)([a-z%]*)$/.exec(a);
  const nb = /^(-?[\d.]+)([a-z%]*)$/.exec(b);
  return Boolean(na && nb && na[2] === nb[2] && Math.abs(parseFloat(na[1]) - parseFloat(nb[1])) < 0.01);
}

function replaceFunction(value, name, fn) {
  let out = "";
  let index = 0;
  const token = `${name}(`;
  for (;;) {
    const start = value.indexOf(token, index);
    if (start === -1) return out + value.slice(index);
    if (start > 0 && /[\w-]/.test(value[start - 1])) {
      out += value.slice(index, start + token.length);
      index = start + token.length;
      continue;
    }
    let depth = 1;
    let end = start + token.length;
    while (end < value.length && depth > 0) {
      if (value[end] === "(") depth++;
      if (value[end] === ")") depth--;
      end++;
    }
    const inner = replaceFunction(value.slice(start + token.length, end - 1), name, fn);
    out += value.slice(index, start) + fn(inner);
    index = end;
  }
}

function splitFirstComma(args) {
  let depth = 0;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "(") depth++;
    if (args[i] === ")") depth--;
    if (args[i] === "," && depth === 0) return [args.slice(0, i), args.slice(i + 1)];
  }
  return [args, undefined];
}

function normalizeValue(value) {
  return value
    .trim()
    .toLowerCase()
    .replace(/(-?[\d.]+)rem\b/g, (_, n) => formatNumber(parseFloat(n) * PX_PER_REM) + "px")
    .replace(/(^|\s)0px\b/g, "$10")
    .replace(COLOR_VALUE, (color) => normalizeColor(color))
    .replace(/\s*,\s*/g, ", ")
    .replace(/\s+/g, " ");
}

function colorsIn(value) {
  return [...value.toLowerCase().matchAll(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|\b(black|white|transparent|currentcolor|inherit)\b/g)].map((m) => normalizeColor(m[0]));
}

function normalizeColor(color) {
  let c = color.trim().toLowerCase();
  if (c === "black") return "#000000";
  if (c === "white") return "#ffffff";
  if (/^#[0-9a-f]{3}$/.test(c)) c = "#" + [...c.slice(1)].map((x) => x + x).join("");
  const rgb = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)\s*(?:[,/]\s*[\d.]+%?\s*)?\)$/.exec(c);
  if (rgb) c = "#" + rgb.slice(1, 4).map((n) => Number(n).toString(16).padStart(2, "0")).join("");
  return c;
}

function formatNumber(n) {
  return String(Math.round(n * 10000) / 10000);
}
