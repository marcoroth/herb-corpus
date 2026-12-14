import { ParserRule } from "@herb-tools/linter"
import { ScopedStyleVisitor } from "../lib/scoped_style.mjs"

class StyleRequireLayerVisitor extends ScopedStyleVisitor {
  checkStylesheet(stylesheet) {
    for (const node of stylesheet.root.nodes) {
      if (node.type === "comment") continue
      if (node.type === "atrule" && node.name.toLowerCase() === "layer" && node.nodes) continue

      this.addOffense(
        "Put the rules of a `<style scoped>` block in `@layer components { ... }`: rules outside a layer win over all layers (see STYLE.md).",
        stylesheet.locationAt(node.source.start.offset)
      )
    }
  }
}

export default class StyleRequireLayerRule extends ParserRule {
  static ruleName = "style-require-layer"

  check(result, context) {
    const visitor = new StyleRequireLayerVisitor(this.ruleName, context)
    visitor.visit(result.value)
    return visitor.offenses
  }
}
