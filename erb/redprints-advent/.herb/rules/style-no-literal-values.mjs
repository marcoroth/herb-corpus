import { ParserRule } from "@herb-tools/linter"
import { ScopedStyleVisitor, eachDeclarationValue, valueParser } from "../lib/scoped_style.mjs"

const COLOR_FUNCTIONS = new Set(["rgb", "rgba", "hsl", "hsla", "hwb", "lab", "lch", "oklab", "oklch", "color"])

const LENGTH_UNITS = new Set([
  "px", "rem", "em", "ex", "ch", "lh", "rlh", "cap", "ic",
  "vw", "vh", "vi", "vb", "vmin", "vmax",
  "svw", "svh", "lvw", "lvh", "dvw", "dvh",
  "cqw", "cqh", "cqi", "cqb", "cqmin", "cqmax",
  "cm", "mm", "q", "in", "pt", "pc"
])

const NAMED_COLORS = new Set(`
  aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown
  burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan
  darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid
  darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet
  deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro
  ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki
  lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow
  lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray
  lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine
  mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen
  mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace
  olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred
  papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue
  saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey
  snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow
  yellowgreen
`.trim().split(/\s+/))

const HEX_COLOR = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i

class StyleNoLiteralValuesVisitor extends ScopedStyleVisitor {
  checkStylesheet(stylesheet) {
    eachDeclarationValue(stylesheet, (_declaration, value, locationAt) => {
      value.walk((node) => {
        if (node.type === "function") {
          const name = node.value.toLowerCase()
          if (name === "var") return false

          if (COLOR_FUNCTIONS.has(name)) {
            const first = node.nodes.find((child) => child.type !== "space")
            const relative = first?.type === "word" && first.value.toLowerCase() === "from"

            if (!relative) {
              this.reportColor(valueParser.stringify(node), locationAt(node.sourceIndex))
              return false
            }
          }
          return
        }

        if (node.type !== "word") return

        if (HEX_COLOR.test(node.value) || NAMED_COLORS.has(node.value.toLowerCase())) {
          this.reportColor(node.value, locationAt(node.sourceIndex))
          return
        }

        const dimension = valueParser.unit(node.value)
        if (dimension && LENGTH_UNITS.has(dimension.unit.toLowerCase()) && parseFloat(dimension.number) !== 0) {
          this.addOffense(
            `Use a size token instead of the literal \`${node.value}\`: component CSS has no absolute values (see STYLE.md).`,
            locationAt(node.sourceIndex)
          )
        }
      })
    })
  }

  reportColor(literal, location) {
    this.addOffense(
      `Use a color token instead of the literal \`${literal}\`: component CSS has no absolute values (see STYLE.md).`,
      location
    )
  }
}

export default class StyleNoLiteralValuesRule extends ParserRule {
  static ruleName = "style-no-literal-values"

  check(result, context) {
    const visitor = new StyleNoLiteralValuesVisitor(this.ruleName, context)
    visitor.visit(result.value)
    return visitor.offenses
  }
}
