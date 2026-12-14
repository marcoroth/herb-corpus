import { ParserRule } from "@herb-tools/linter"
import { ScopedStyleVisitor, eachDeclarationValue } from "../lib/scoped_style.mjs"

const PROPERTIES = new Set(["font-size", "line-height", "font-weight"])
// A primitive text size is for tokens.css only; a role token, an icon size, or a component variable is fine
const PRIMITIVE = /^--text-/
const KEYWORDS = new Set(["inherit", "1"])

class StyleTypographyRolesVisitor extends ScopedStyleVisitor {
  checkStylesheet(stylesheet) {
    eachDeclarationValue(stylesheet, (declaration, value, locationAt) => {
      if (!PROPERTIES.has(declaration.prop)) return
      if (KEYWORDS.has(declaration.value.trim())) return

      const vars = []
      value.walk((node) => {
        if (node.type === "function" && node.value.toLowerCase() === "var") {
          vars.push(node.nodes.find((child) => child.type === "word")?.value || "")
        }
      })

      if (vars.length === 0 || vars.some((name) => PRIMITIVE.test(name))) {
        this.addOffense(
          `Set \`${declaration.prop}\` with a typography role token (\`var(--font-<role>-size)\`, \`var(--font-weight-medium)\`) or use a \`.text-*\` class (see STYLE.md, Typography).`,
          locationAt(0)
        )
      }
    })
  }
}

export default class StyleTypographyRolesRule extends ParserRule {
  static ruleName = "style-typography-roles"

  check(result, context) {
    const visitor = new StyleTypographyRolesVisitor(this.ruleName, context)
    visitor.visit(result.value)
    return visitor.offenses
  }
}
