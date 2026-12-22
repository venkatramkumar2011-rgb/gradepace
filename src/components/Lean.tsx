import { Children, Fragment, cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";

/**
 * Britney leans about 24°; the P in the GradePace mark was straightened to about 12°.
 * This sets Britney text at the mark's angle by skewing each word back on its own
 * (a per-word skew keeps multi-line headlines flush left, unlike skewing the block).
 * It only transforms how the text is drawn; the font file itself is untouched, as its
 * license requires. Server-safe: no hooks.
 */
export function Lean({ children }: { children: ReactNode }): ReactNode {
  return Children.map(children, (child) => {
    if (typeof child === "string") {
      return child.split(/(\s+)/).map((part, i) =>
        part.trim() === "" ? part : (
          <span key={i} className="lean">
            {part}
          </span>
        ),
      );
    }
    if (typeof child === "number") return <span className="lean">{child}</span>;
    if (!isValidElement(child)) return child;
    const el = child as ReactElement<{ children?: ReactNode; className?: string }>;
    // Text set in another face (a plain-sans date next to a headline) stays as it is.
    if (/\bfont-sans\b/.test(el.props.className ?? "")) return el;
    // <>...</> is only grouping: lean its words one by one, not the whole group as a block.
    if (el.type === Fragment) return <Lean>{el.props.children}</Lean>;
    // Plain HTML wrappers (an emphasised word): straighten what's inside them.
    if (typeof el.type === "string" && el.props.children !== undefined) {
      return cloneElement(el, undefined, <Lean>{el.props.children}</Lean>);
    }
    // Components (rolling numbers and the like) lean as one piece.
    return <span className="lean">{el}</span>;
  });
}
