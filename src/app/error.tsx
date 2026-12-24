"use client";

import { useEffect } from "react";
import Link from "next/link";

import { Button, buttonVariants } from "@/components/ui/button";

export default function CatalogError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Не логируем детали ошибки с потенциальными данными пользователя.
  }, [error]);

  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-2xl items-center justify-center px-4 py-16 text-center">
      <div className="flex w-full flex-col items-center gap-4 rounded-2xl border border-border bg-card px-6 py-12 shadow-xs sm:px-10">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
          Что-то пошло не так
        </h1>
        <p className="max-w-md text-sm text-muted-foreground">
          Не удалось открыть страницу. Попробуйте ещё раз.
        </p>
        <div className="mt-1 flex flex-wrap justify-center gap-2">
          <Button
            type="button"
            onClick={reset}
            className="min-h-11 rounded-xl px-5"
          >
            Попробовать снова
          </Button>
          <Link
            href="/catalog"
            className={buttonVariants({
              variant: "outline",
              className: "min-h-11 rounded-xl px-5",
            })}
          >
            В каталог
          </Link>
        </div>
      </div>
    </main>
  );
}
