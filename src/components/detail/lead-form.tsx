"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { cn } from "cn";
import { CheckCircle2, Loader2, MessageCircle, Send } from "lucide-react";

import { Button, buttonVariants } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  ResponsiveSheet,
  ResponsiveSheetBody,
  ResponsiveSheetContent,
  ResponsiveSheetDescription,
  ResponsiveSheetFooter,
  ResponsiveSheetHeader,
  ResponsiveSheetTitle,
  ResponsiveSheetTrigger,
} from "@/components/ui/responsive-sheet";
import {
  DATES_HINT,
  LEAD_CTA_LABEL,
  LEAD_MAX_LABEL,
  LEAD_MESSENGERS_OR_LABEL,
  LEAD_TELEGRAM_LABEL,
} from "@/content/labels";
import { shouldTrackOnce } from "@/lib/analytics/dedupe";
import { track, trackUiClick } from "@/lib/analytics/client";
import { formatDateRange } from "@/lib/dates";
import { formatMonthlyPrice } from "@/lib/format";
import { buildManagerTelegramUrl } from "@/lib/telegram";
import type { SearchFiltersPayload } from "@/lib/search-params";
import {
  leadFormSchema,
  type LeadFormValues,
  type LeadFormParsed,
} from "@/lib/validation/lead";

interface LeadFormProps {
  unitId: number;
  listingTitle: string;
  monthlyPrice: number;
  submissionKey: string;
  checkIn?: string;
  checkOut?: string;
  filters?: SearchFiltersPayload;
}

interface Receipt {
  id: number;
  listing_title: string | null;
  monthly_price: number | null;
  address: string | null;
}

interface LeadResponse {
  ok: boolean;
  receipt?: Receipt;
  next_submission_key?: string;
  error?: { code?: string; message?: string };
}

export function LeadForm({
  unitId,
  listingTitle,
  monthlyPrice,
  submissionKey: initialKey,
  checkIn,
  checkOut,
  filters,
}: LeadFormProps) {
  const [open, setOpen] = useState(false);
  const [submissionKey, setSubmissionKey] = useState(initialKey);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<LeadFormValues, unknown, LeadFormParsed>({
    resolver: zodResolver(leadFormSchema),
    defaultValues: { name: "", phone: "", telegram_contact: "", website: "" },
  });

  useEffect(() => {
    if (!open) return;
    if (!shouldTrackOnce(`contact_manager:${unitId}`, 1000)) return;
    track({ event_type: "contact_manager", unit_id: unitId });
  }, [open, unitId]);

  const onSubmit = async (values: LeadFormParsed) => {
    if (submitting) return;
    setSubmitting(true);
    setServerError(null);
    try {
      const body: Record<string, unknown> = {
        name: values.name,
        phone: values.phone,
        unit_id: unitId,
        submission_key: submissionKey,
      };
      if (values.telegram_contact) {
        body.telegram_contact = values.telegram_contact;
      }
      if (values.website) body.website = values.website;
      if (checkIn && checkOut) {
        body.check_in = checkIn;
        body.check_out = checkOut;
      }
      if (filters) body.filters = filters;

      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(body),
      });
      let payload: LeadResponse | null = null;
      try {
        payload = (await response.json()) as LeadResponse;
      } catch {
        payload = null;
      }
      if (!response.ok || !payload?.ok || !payload.receipt) {
        setServerError(
          payload?.error?.message ||
            "Не удалось отправить заявку. Проверьте связь и попробуйте ещё раз.",
        );
        return;
      }
      setReceipt(payload.receipt);
      if (payload.next_submission_key) {
        setSubmissionKey(payload.next_submission_key);
      }
      track({
        event_type: "request_submitted",
        unit_id: unitId,
        request_id: payload.receipt.id,
      });
      reset({ name: "", phone: "", telegram_contact: "", website: "" });
    } catch {
      setServerError(
        "Не удалось отправить заявку. Проверьте связь и попробуйте ещё раз.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen && receipt) {
      setReceipt(null);
      setServerError(null);
    }
  };

  const telegramMessage = `Здравствуйте! Интересует «${listingTitle}», ${formatMonthlyPrice(monthlyPrice)}.${
    checkIn && checkOut ? ` Даты: ${formatDateRange(checkIn, checkOut)}.` : ""
  } Подскажите, пожалуйста, доступность.`;
  const telegramUrl = buildManagerTelegramUrl(telegramMessage);

  return (
    <ResponsiveSheet open={open} onOpenChange={handleOpenChange}>
      <ResponsiveSheetTrigger
        render={
          <Button
            type="button"
            size="lg"
            className="min-h-12 w-full rounded-xl text-base font-bold"
          />
        }
      >
        {LEAD_CTA_LABEL}
      </ResponsiveSheetTrigger>
      <ResponsiveSheetContent variant="dialog">
        <ResponsiveSheetHeader>
          <ResponsiveSheetTitle>
            {receipt ? "Заявка принята" : "Уточнить доступность"}
          </ResponsiveSheetTitle>
          <ResponsiveSheetDescription>
            {receipt
              ? listingTitle
              : "Оставьте имя и телефон — менеджер свяжется с вами."}
          </ResponsiveSheetDescription>
        </ResponsiveSheetHeader>

        <ResponsiveSheetBody>
          {receipt ? (
            <div
              role="status"
              className="flex flex-col items-center gap-3 py-4 text-center"
            >
              <span className="flex size-14 items-center justify-center rounded-full bg-accent">
                <CheckCircle2
                  className="size-8 text-foreground"
                  aria-hidden="true"
                />
              </span>
              <p className="text-base font-semibold">
                Заявка принята, менеджер свяжется с вами.
              </p>
              <p className="text-sm text-muted-foreground">
                {receipt.listing_title ?? listingTitle}
                {receipt.monthly_price !== null
                  ? ` · ${formatMonthlyPrice(receipt.monthly_price)}`
                  : ""}
              </p>
            </div>
          ) : (
            <form
              id="lead-form"
              onSubmit={handleSubmit(onSubmit)}
              noValidate
              className="space-y-4"
            >
              <div className="rounded-xl border border-border bg-background/70 p-3.5 text-sm">
                <p className="font-semibold text-foreground">{listingTitle}</p>
                <p className="text-muted-foreground">
                  {formatMonthlyPrice(monthlyPrice)}
                </p>
                {checkIn && checkOut ? (
                  <p className="mt-1 text-muted-foreground">
                    Даты: {formatDateRange(checkIn, checkOut)} · {DATES_HINT}.
                  </p>
                ) : null}
              </div>

              <div className="space-y-3">
                <div className="grid gap-2.5">
                  <a
                    href={telegramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() =>
                      trackUiClick("messenger_telegram", undefined, unitId)
                    }
                    className={cn(
                      buttonVariants({ variant: "telegram", size: "lg" }),
                      "h-12 w-full rounded-xl text-base font-bold",
                    )}
                  >
                    <Send className="size-4" aria-hidden="true" />
                    {LEAD_TELEGRAM_LABEL}
                  </a>
                  <Button
                    type="button"
                    variant="max"
                    size="lg"
                    className="h-12 w-full rounded-xl text-base font-bold"
                    onClick={() =>
                      trackUiClick("messenger_max", undefined, unitId)
                    }
                  >
                    <MessageCircle className="size-4" aria-hidden="true" />
                    {LEAD_MAX_LABEL}
                  </Button>
                </div>
                <div className="flex items-center gap-3">
                  <span className="h-px flex-1 bg-border" aria-hidden="true" />
                  <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    {LEAD_MESSENGERS_OR_LABEL}
                  </span>
                  <span className="h-px flex-1 bg-border" aria-hidden="true" />
                </div>
              </div>

              {serverError ? (
                <p
                  role="alert"
                  className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                >
                  {serverError}
                </p>
              ) : null}

              <FieldGroup className="gap-4">
                <Field data-invalid={Boolean(errors.name)}>
                  <FieldLabel htmlFor="lead-name">Имя</FieldLabel>
                  <Input
                    id="lead-name"
                    autoComplete="given-name"
                    className="h-11"
                    aria-invalid={Boolean(errors.name)}
                    placeholder="Как к вам обращаться"
                    {...register("name")}
                  />
                  <FieldError errors={[errors.name]} />
                </Field>

                <Field data-invalid={Boolean(errors.phone)}>
                  <FieldLabel htmlFor="lead-phone">Телефон</FieldLabel>
                  <Input
                    id="lead-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    className="h-11"
                    aria-invalid={Boolean(errors.phone)}
                    placeholder="+7 999 000-00-00"
                    {...register("phone")}
                  />
                  <FieldDescription>
                    Формат: цифры и возможный «+» в начале.
                  </FieldDescription>
                  <FieldError errors={[errors.phone]} />
                </Field>

                <Field data-invalid={Boolean(errors.telegram_contact)}>
                  <FieldLabel htmlFor="lead-telegram">
                    Telegram (необязательно)
                  </FieldLabel>
                  <Input
                    id="lead-telegram"
                    type="text"
                    autoComplete="off"
                    className="h-11"
                    aria-invalid={Boolean(errors.telegram_contact)}
                    placeholder="@username или ссылка t.me/..."
                    {...register("telegram_contact")}
                  />
                  <FieldDescription>
                    Например, @ivan или https://t.me/ivan
                  </FieldDescription>
                  <FieldError errors={[errors.telegram_contact]} />
                </Field>

                <div className="hidden" aria-hidden="true">
                  <label htmlFor="lead-website">Сайт</label>
                  <input
                    id="lead-website"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    {...register("website")}
                  />
                </div>
              </FieldGroup>
            </form>
          )}
        </ResponsiveSheetBody>

        <ResponsiveSheetFooter className="flex-col-reverse">
          {receipt ? (
            <Button
              type="button"
              className="min-h-11 sm:min-h-9"
              onClick={() => setOpen(false)}
            >
              Готово
            </Button>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                className="min-h-11 sm:min-h-9"
                onClick={() => setOpen(false)}
                disabled={submitting}
              >
                Отмена
              </Button>
              <Button
                type="submit"
                form="lead-form"
                className="min-h-11 sm:min-h-9"
                disabled={submitting}
              >
                {submitting ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : null}
                {submitting ? "Отправляем…" : "Отправить заявку"}
              </Button>
            </>
          )}
        </ResponsiveSheetFooter>
      </ResponsiveSheetContent>
    </ResponsiveSheet>
  );
}
