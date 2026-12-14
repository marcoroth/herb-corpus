import { ParserRule, getAttributeName, getAttributes } from "@herb-tools/linter"
import { isLiteralNode } from "@herb-tools/core"
import { ScopedStyleVisitor, eachDeclarationValue, valueParser } from "../lib/scoped_style.mjs"
import { tokens } from "../lib/email_css.mjs"

// Stands for an ERB tag in a `style` attribute: a token name with it is built at render time
const DYNAMIC = "__erb__"

// A custom property that a template reads must be a token (tokens.css) or set in the same template:
// in its <style scoped> block or in a `style` attribute. Catches typos and removed tokens.
class StyleNoUnknownTokensVisitor extends ScopedStyleVisitor {
  constructor(...args) {
    super(...args)
    this.defined = new Set(tokens().keys())
    this.references = []
  }

  checkStylesheet(stylesheet) {
    eachDeclarationValue(stylesheet, (declaration, value, locationAt) => {
      if (declaration.prop.startsWith("--")) this.defined.add(declaration.prop)
      this.collect(value, locationAt)
    })
  }

  visitHTMLOpenTagNode(node) {
    for (const attribute of getAttributes(node)) {
      if (getAttributeName(attribute) !== "style") continue

      const text = (attribute.value?.children || []).map((child) => (isLiteralNode(child) ? child.content : DYNAMIC)).join("")
      for (const declaration of text.split(";")) {
        const [property, ...rest] = declaration.split(":")
        if (property.trim().startsWith("--")) this.defined.add(property.trim())
        this.collect(valueParser(rest.join(":")), () => attribute.location)
      }
    }

    super.visitHTMLOpenTagNode(node)
  }

  collect(value, locationAt) {
    value.walk((node) => {
      if (node.type !== "function" || node.value.toLowerCase() !== "var") return

      const name = node.nodes.find((child) => child.type === "word")?.value || ""
      if (name.startsWith("--") && !name.includes(DYNAMIC)) this.references.push({ name, location: locationAt(node.sourceIndex) })
    })
  }

  reportUnknown() {
    const reported = new Set()
    for (const { name, location } of this.references) {
      if (this.defined.has(name) || reported.has(name)) continue

      reported.add(name)
      this.addOffense(
        `\`${name}\` is not a token of tokens.css and this template does not set it. Use a token, or set the property in this template (see STYLE.md).`,
        location
      )
    }
  }
}

export default class StyleNoUnknownTokensRule extends ParserRule {
  static ruleName = "style-no-unknown-tokens"

  check(result, context) {
    const visitor = new StyleNoUnknownTokensVisitor(this.ruleName, context)
    visitor.visit(result.value)
    visitor.reportUnknown()
    return visitor.offenses
  }
}
