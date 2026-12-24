"use client";

import * as React from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { XIcon } from "lucide-react";
import { cn } from "cn";

import { Button } from "@/components/ui/button";

function ResponsiveSheet({ ...props }: DialogPrimitive.Root.Props) {
  return <DialogPrimitive.Root data-slot="responsive-sheet" {...props} />;
}

function ResponsiveSheetTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return (
    <DialogPrimitive.Trigger data-slot="responsive-sheet-trigger" {...props} />
  );
}

function ResponsiveSheetClose({ ...props }: DialogPrimitive.Close.Props) {
  return (
    <DialogPrimitive.Close data-slot="responsive-sheet-close" {...props} />
  );
}

function ResponsiveSheetContent({
  className,
  children,
  variant = "side",
  showCloseButton = true,
  ...props
}: DialogPrimitive.Popup.Props & {
  variant?: "side" | "dialog";
  showCloseButton?: boolean;
}) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Backdrop
        data-slot="responsive-sheet-overlay"
        className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0"
      />
      <DialogPrimitive.Popup
        data-slot="responsive-sheet-content"
        data-variant={variant}
        className={cn(
          "fixed z-50 flex flex-col overflow-hidden bg-card text-card-foreground shadow-2xl outline-none transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0",
          "inset-x-0 bottom-0 max-h-[88dvh] rounded-t-2xl border-t border-border",
          variant === "side"
            ? "md:inset-x-auto md:inset-y-0 md:right-0 md:bottom-auto md:h-full md:max-h-none md:w-[440px] md:max-w-[92vw] md:rounded-none md:border-t-0 md:border-l"
            : "md:inset-x-0 md:inset-y-0 md:m-auto md:h-fit md:max-h-[88dvh] md:w-[calc(100%-2rem)] md:max-w-md md:rounded-2xl md:border",
          className,
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            render={
              <Button
                variant="ghost"
                size="icon"
                className="absolute top-3 right-3 size-11 md:size-9"
                aria-label="Закрыть"
              />
            }
          >
            <XIcon />
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  );
}

function ResponsiveSheetHeader({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="responsive-sheet-header"
      className={cn(
        "flex flex-col gap-1 border-b border-border/60 p-4 pr-14",
        className,
      )}
      {...props}
    />
  );
}

function ResponsiveSheetBody({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="responsive-sheet-body"
      className={cn("min-h-0 flex-1 overflow-y-auto p-4", className)}
      {...props}
    />
  );
}

function ResponsiveSheetFooter({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="responsive-sheet-footer"
      className={cn(
        "mt-auto flex flex-col gap-2 border-t border-border/60 p-4 sm:flex-row sm:justify-end",
        className,
      )}
      {...props}
    />
  );
}

function ResponsiveSheetTitle({
  className,
  ...props
}: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      data-slot="responsive-sheet-title"
      className={cn("text-lg font-semibold text-foreground", className)}
      {...props}
    />
  );
}

function ResponsiveSheetDescription({
  className,
  ...props
}: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="responsive-sheet-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

export {
  ResponsiveSheet,
  ResponsiveSheetTrigger,
  ResponsiveSheetClose,
  ResponsiveSheetContent,
  ResponsiveSheetHeader,
  ResponsiveSheetBody,
  ResponsiveSheetFooter,
  ResponsiveSheetTitle,
  ResponsiveSheetDescription,
};
