import { ParserRule, getAttributeName, getAttributes } from "@herb-tools/linter"
import { isLiteralNode } from "@herb-tools/core"
import { ScopedStyleVisitor, eachDeclarationValue } from "../lib/scoped_style.mjs"

const PRIMITIVE = /^--(space(-\d+(-5)?)?|text-[a-z0-9-]+)$/
const MESSAGE = (name) =>
  `Use a role token instead of the primitive \`${name}\`: \`--space-*\` and \`--text-*\` are for tokens.css only (see STYLE.md, Spacing roles and Typography).`

class StyleNoPrimitiveTokensVisitor extends ScopedStyleVisitor {
  checkStylesheet(stylesheet) {
    eachDeclarationValue(stylesheet, (_declaration, value, locationAt) => {
      value.walk((node) => {
        if (node.type !== "function" || node.value.toLowerCase() !== "var") return

        const name = node.nodes.find((child) => child.type === "word")?.value || ""
        if (PRIMITIVE.test(name)) this.addOffense(MESSAGE(name), locationAt(node.sourceIndex))
      })
    })
  }

  visitHTMLOpenTagNode(node) {
    for (const attribute of getAttributes(node)) {
      if (getAttributeName(attribute) !== "style") continue

      const text = (attribute.value?.children || []).map((child) => (isLiteralNode(child) ? child.content : "")).join("")
      const match = text.match(/var\((--(?:space|text-)[a-z0-9-]*)/)
      if (match) this.addOffense(MESSAGE(`${match[1]}…`), attribute.location)
    }

    super.visitHTMLOpenTagNode(node)
  }
}

export default class StyleNoPrimitiveTokensRule extends ParserRule {
  static ruleName = "style-no-primitive-tokens"

  check(result, context) {
    const visitor = new StyleNoPrimitiveTokensVisitor(this.ruleName, context)
    visitor.visit(result.value)
    return visitor.offenses
  }
}
