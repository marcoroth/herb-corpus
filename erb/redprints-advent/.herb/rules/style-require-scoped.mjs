import { BaseRuleVisitor, ParserRule } from "@herb-tools/linter"
import { getTagLocalName, hasAttribute } from "@herb-tools/core"

class StyleRequireScopedVisitor extends BaseRuleVisitor {
  visitHTMLElementNode(node) {
    if (getTagLocalName(node) === "style" && !hasAttribute(node, "scoped")) {
      this.addOffense(
        "Use `<style scoped>` in templates: global styles go to app/assets/stylesheets (see STYLE.md).",
        node.open_tag.location
      )
    }

    super.visitHTMLElementNode(node)
  }
}

export default class StyleRequireScopedRule extends ParserRule {
  static ruleName = "style-require-scoped"

  check(result, context) {
    const visitor = new StyleRequireScopedVisitor(this.ruleName, context)
    visitor.visit(result.value)
    return visitor.offenses
  }
}
