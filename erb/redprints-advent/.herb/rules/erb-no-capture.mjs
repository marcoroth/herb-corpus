import { BaseRuleVisitor, ParserRule } from "@herb-tools/linter"

const CAPTURE_CALL = /(^|[^.\w:])capture\b/

class ErbNoCaptureVisitor extends BaseRuleVisitor {
  visitERBNode(node) {
    if (CAPTURE_CALL.test(node.content?.value || "")) {
      this.addOffense("Extract reusable markup into a partial instead of `capture` (see STYLE.md).", node.location)
    }

    super.visitERBNode(node)
  }
}

export default class ErbNoCaptureRule extends ParserRule {
  static ruleName = "erb-no-capture"

  check(result, context) {
    const visitor = new ErbNoCaptureVisitor(this.ruleName, context)
    visitor.visit(result.value)
    return visitor.offenses
  }
}
