import fs from "node:fs"
import path from "node:path"
import { ParserRule, getAttributeName, getAttributes } from "@herb-tools/linter"
import { isLiteralNode } from "@herb-tools/core"
import { parse } from "yaml"
import { ScopedStyleVisitor, eachDeclarationValue, valueParser } from "../lib/scoped_style.mjs"
import { ROOT } from "../lib/email_css.mjs"

// The palette colors: the tokens of the groups with `palette: true` in config/design_system.yml
function paletteColors() {
  const config = parse(fs.readFileSync(path.join(ROOT, "config/design_system.yml"), "utf8"))
  return new Set(Object.values(config.colors.groups).filter((group) => group.palette).flatMap((group) => Object.keys(group.tokens)))
}

class StyleNoPaletteColorsVisitor extends ScopedStyleVisitor {
  constructor(...args) {
    super(...args)
    this.palette = paletteColors()
  }

  checkStylesheet(stylesheet) {
    eachDeclarationValue(stylesheet, (_declaration, value, locationAt) => this.check(value, locationAt))
  }

  visitHTMLOpenTagNode(node) {
    for (const attribute of getAttributes(node)) {
      if (getAttributeName(attribute) !== "style") continue

      const text = (attribute.value?.children || []).map((child) => (isLiteralNode(child) ? child.content : " ")).join("")
      this.check(valueParser(text), () => attribute.location)
    }

    super.visitHTMLOpenTagNode(node)
  }

  check(value, locationAt) {
    value.walk((node) => {
      if (node.type !== "function" || node.value.toLowerCase() !== "var") return

      const name = node.nodes.find((child) => child.type === "word")?.value || ""
      if (this.palette.has(name)) {
        this.addOffense(
          `Use a semantic color instead of the palette color \`${name}\` (see the Colors page of the Design System in Lookbook, and STYLE.md). Add a semantic color to tokens.css when none fits.`,
          locationAt(node.sourceIndex)
        )
      }
    })
  }
}

export default class StyleNoPaletteColorsRule extends ParserRule {
  static ruleName = "style-no-palette-colors"

  check(result, context) {
    const visitor = new StyleNoPaletteColorsVisitor(this.ruleName, context)
    visitor.visit(result.value)
    return visitor.offenses
  }
}
