import postcss from "postcss"
import valueParser from "postcss-value-parser"
import { getStaticBodyText, getTagLocalName, hasAttribute, isHTMLTextNode, isLiteralNode } from "@herb-tools/core"
import { BaseRuleVisitor, locationFromContentOffset } from "@herb-tools/linter"

export { valueParser }

export class ScopedStyleVisitor extends BaseRuleVisitor {
  visitHTMLElementNode(node) {
    if (getTagLocalName(node) === "style" && hasAttribute(node, "scoped")) {
      const stylesheet = parseStylesheet(node)
      if (stylesheet) this.checkStylesheet(stylesheet)
    }

    super.visitHTMLElementNode(node)
  }

  checkStylesheet(_stylesheet) {}
}

export function eachDeclarationValue(stylesheet, callback) {
  stylesheet.root.walkDecls((declaration) => {
    const valueOffset = declaration.source.start.offset + declaration.prop.length + (declaration.raws.between || "").length

    callback(declaration, valueParser(declaration.value), (sourceIndex = 0) => stylesheet.locationAt(valueOffset + sourceIndex))
  })
}

function parseStylesheet(node) {
  const body = node.body || []
  const only = body[0]
  if (body.length !== 1 || !only || !(isLiteralNode(only) || isHTMLTextNode(only))) return null

  const css = getStaticBodyText(body)
  const base = node.open_tag.location.end

  let root
  try {
    root = postcss.parse(css)
  } catch {
    return null
  }

  return {
    root,
    location: node.open_tag.location,
    locationAt: (offset) => locationFromContentOffset(base.line, base.column, css, offset)
  }
}
