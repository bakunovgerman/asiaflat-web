import Link from "next/link";

import { BrandMark } from "@/components/brand/logo";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-2xl items-center justify-center px-4 py-16 text-center">
      <div className="flex w-full flex-col items-center gap-4 rounded-2xl border border-border bg-card px-6 py-12 shadow-xs sm:px-10">
        <BrandMark className="h-10 w-auto text-foreground" />
        <span className="inline-flex items-center rounded-full bg-accent px-4 py-1 text-sm font-bold text-foreground">
          404
        </span>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
          Страница не найдена
        </h1>
        <p className="max-w-md text-sm text-muted-foreground">
          Возможно, объявление уже недоступно или ссылка устарела.
        </p>
        <Link
          href="/catalog"
          className={buttonVariants({
            className: "mt-1 min-h-11 rounded-xl px-5",
          })}
        >
          Перейти в каталог
        </Link>
      </div>
    </main>
  );
}
