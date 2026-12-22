import { BaseRuleVisitor, ParserRule } from "@herb-tools/linter"

const DIRECTIVE = /^\s*(locals:|herb:)/

const MESSAGE = "Say it in markup: a partial name, a strict local, a class name. The why goes in the commit message or STYLE.md (.claude/skills/self-documenting-code)."

class ErbNoCommentsVisitor extends BaseRuleVisitor {
  visitERBCommentNode(node) {
    if (!DIRECTIVE.test(node.content?.value || "")) this.addOffense(MESSAGE, node.location)
    super.visitERBCommentNode(node)
  }

  visitHTMLCommentNode(node) {
    this.addOffense(MESSAGE, node.location)
    super.visitHTMLCommentNode(node)
  }
}

export default class ErbNoCommentsRule extends ParserRule {
  static ruleName = "erb-no-comments"

  check(result, context) {
    const visitor = new ErbNoCommentsVisitor(this.ruleName, context)
    visitor.visit(result.value)
    return visitor.offenses
  }
}
