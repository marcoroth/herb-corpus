import { BaseRuleVisitor, ParserRule } from "@herb-tools/linter"

const CAPTURE_CALL = /(^|[^.\w:])capture\b/
const STRING_LITERAL_TEXT = /"(?:[^"\\#]|\\.|#(?!\{))*"|'(?:[^'\\]|\\.)*'/g

class ErbNoCaptureVisitor extends BaseRuleVisitor {
  visitERBNode(node) {
    const code = (node.content?.value || "").replace(STRING_LITERAL_TEXT, "\"\"")
    if (CAPTURE_CALL.test(code)) {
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
