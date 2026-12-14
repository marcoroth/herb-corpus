// Herb rule for mailer templates (spec: app/views/mailers/email.css.spec.md): only the classes
// that email.css defines, written as literal class names; no app partials; each button in a
// centered paragraph of its own.
import { AttributeVisitorMixin, ParserRule, findAttributeByName, getStaticAttributeValue, getTagName } from "@herb-tools/linter";
import { CLASS_OPTION, EMAIL_CSS, MAILER_LAYOUT, MAILER_TEMPLATES, emailStylesheet } from "../lib/email_css.mjs";

const classList = (element) => {
  const attribute = findAttributeByName(element?.open_tag?.children || [], "class");
  return ((attribute && getStaticAttributeValue(attribute)) || "").split(/\s+/);
};

class EmailCssClassesVisitor extends AttributeVisitorMixin {
  elements = [];

  visitHTMLElementNode(node) {
    if (getTagName(node) === "a" && classList(node).includes("button")) this.checkButtonPlacement(node);

    this.elements.push(node);
    super.visitHTMLElementNode(node);
    this.elements.pop();
  }

  checkStaticAttributeStaticValue({ attributeName, attributeValue, attributeNode }) {
    if (attributeName !== "class") return;

    this.checkClassNames(attributeValue, attributeNode.location);
  }

  checkStaticAttributeDynamicValue({ attributeName, attributeNode }) {
    if (attributeName !== "class") return;

    this.addOffense("Write the class names of an email as static text: the email.css check cannot verify classes built with ERB.", attributeNode.location);
  }

  visitERBContentNode(node) {
    const code = node.content?.value || "";

    for (const option of code.matchAll(CLASS_OPTION)) {
      const literal = option[1] ?? option[2];
      if (literal === undefined || literal.includes("#{")) {
        this.addOffense('Pass the class: option as a literal string (class: "button"): the email.css check cannot verify classes built in Ruby.', node.location);
      } else {
        this.checkClassNames(literal, node.location);
        if (literal.split(/\s+/).includes("button")) this.checkButtonPlacement(node);
      }
    }

    if (/(^|[^\w.])render\b/.test(code)) {
      this.addOffense("Do not render app partials in emails: their scoped styles and tokens do not work there. Use Rails helpers and plain HTML with email.css classes.", node.location);
    }
    super.visitERBContentNode(node);
  }

  // <p class="text-center"><%= link_to t(".link"), url, class: "button" %></p>
  checkButtonPlacement(node) {
    const parent = this.elements.at(-1);
    const alone = parent?.body?.every((child) => child === node || (typeof child.content === "string" && !child.content.trim()));

    if (getTagName(parent) !== "p" || !classList(parent).includes("text-center") || !alone) {
      this.addOffense('Put a button in a centered paragraph of its own: <p class="text-center"><%= link_to t(".link"), url, class: "button" %></p>.', node.location);
    }
  }

  checkClassNames(value, location) {
    const { classes } = emailStylesheet();
    for (const name of value.split(/\s+/).filter(Boolean)) {
      if (!classes.has(name)) {
        this.addOffense(`\`.${name}\` is not defined in ${EMAIL_CSS}. Use a defined class, or add one as the spec says (email.css.spec.md).`, location);
      }
    }
  }
}

export default class EmailCssClassesRule extends ParserRule {
  static ruleName = "email-css-classes";

  get defaultConfig() {
    return { enabled: true, severity: "error" };
  }

  isEnabled(_result, context) {
    const file = context?.fileName || "";
    return file.endsWith(MAILER_LAYOUT) || MAILER_TEMPLATES.test(file);
  }

  check(result, context) {
    const visitor = new EmailCssClassesVisitor(this.ruleName, context);
    visitor.visit(result.value);
    return visitor.offenses;
  }
}
