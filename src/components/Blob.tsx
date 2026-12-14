import { cx } from "./ui";

/** The fluid gradient shape that glows behind Welcome and This week. Decorative. */
export function Blob({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cx("blob", className)}>
      <span />
      <span />
      <span />
    </div>
  );
}
