import { cn } from "cn";

/**
 * Знак AsiaFlat: два дома с окнами и солнце над ними.
 * Дома наследуют цвет от currentColor, солнце — брендовый жёлтый.
 * Окна вырезаны через evenodd, поэтому виден фон страницы.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 292 338"
      fill="none"
      aria-hidden="true"
      className={cn("h-8 w-auto shrink-0", className)}
    >
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M0 338V124l140-71v285H0Zm42-207 37-12v50l-37 12v-50Zm0 71 37-12v50l-37 12v-50Zm0 71 37-12v50l-37 12v-50Z"
      />
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M157 338V174l125 34v130H157Zm45-132 37 10v48l-37-10v-48Zm0 66 37 10v48l-37-10v-48Z"
      />
      <path fill="var(--brand-yellow)" d="M150 58a72 72 0 1 1 37 80V58h-37Z" />
    </svg>
  );
}
