// Herb rule for email.css (spec: app/views/mailers/email.css.spec.md), on the mailer layout:
// email-safe CSS, values equal to the design tokens, colors from tokens, no unused classes.
import { BaseRuleVisitor, ParserRule } from "@herb-tools/linter";
import { EMAIL_CSS, MAILER_LAYOUT, stylesheetProblems } from "../lib/email_css.mjs";

export default class EmailCssStylesheetRule extends ParserRule {
  static ruleName = "email-css-stylesheet";

  get defaultConfig() {
    return { enabled: true, severity: "error" };
  }

  isEnabled(_result, context) {
    return (context?.fileName || "").endsWith(MAILER_LAYOUT);
  }

  check(result, context) {
    const visitor = new BaseRuleVisitor(this.ruleName, context);

    // Herb does not lint CSS files, so the mailer layout carries the offenses of email.css
    for (const { line, message } of stylesheetProblems()) {
      visitor.addOffense(`${EMAIL_CSS}:${line}: ${message}`, result.value.location);
    }
    return visitor.offenses;
  }
}
