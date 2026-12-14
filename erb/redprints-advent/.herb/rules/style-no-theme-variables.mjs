import { ParserRule } from "@herb-tools/linter"
import { ScopedStyleVisitor, eachDeclarationValue } from "../lib/scoped_style.mjs"

class StyleNoThemeVariablesVisitor extends ScopedStyleVisitor {
  checkStylesheet(stylesheet) {
    eachDeclarationValue(stylesheet, (_declaration, value, locationAt) => {
      value.walk((node) => {
        if (node.type !== "function" || node.value.toLowerCase() !== "var") return

        const name = node.nodes.find((child) => child.type === "word")?.value || ""
        if (name.startsWith("--theme-")) {
          this.addOffense(
            `Use a token from tokens.css instead of \`${name}\`: \`--theme-*\` values are for tokens.css only (see STYLE.md).`,
            locationAt(node.sourceIndex)
          )
        }
      })
    })
  }
}

export default class StyleNoThemeVariablesRule extends ParserRule {
  static ruleName = "style-no-theme-variables"

  check(result, context) {
    const visitor = new StyleNoThemeVariablesVisitor(this.ruleName, context)
    visitor.visit(result.value)
    return visitor.offenses
  }
}
