import { BaseRuleVisitor, ParserRule, getAttributeName, getAttributes } from "@herb-tools/linter"
import { isLiteralNode } from "@herb-tools/core"

const DYNAMIC = "\u0000"

class StyleAttributeCustomPropertiesOnlyVisitor extends BaseRuleVisitor {
  visitHTMLOpenTagNode(node) {
    for (const attribute of getAttributes(node)) {
      if (getAttributeName(attribute) !== "style") continue

      const text = (attribute.value?.children || [])
        .map((child) => (isLiteralNode(child) ? child.content : DYNAMIC))
        .join("")

      const properties = text.split(";").map((declaration) => declaration.split(":")[0].trim()).filter(Boolean)

      if (properties.some((property) => !property.startsWith("--") || property.includes(DYNAMIC))) {
        this.addOffense(
          "Set only custom properties in `style` (for example, `--avatar-size: var(--avatar-sm)`) and use them in `<style scoped>` (see STYLE.md).",
          attribute.location
        )
      }
    }

    super.visitHTMLOpenTagNode(node)
  }
}

export default class StyleAttributeCustomPropertiesOnlyRule extends ParserRule {
  static ruleName = "style-attribute-custom-properties-only"

  check(result, context) {
    const visitor = new StyleAttributeCustomPropertiesOnlyVisitor(this.ruleName, context)
    visitor.visit(result.value)
    return visitor.offenses
  }
}
