import type { ReactElement, ReactNode } from "react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { names, origin, type Id } from "./detectors";

export function ModelDetails({ id, trigger, description, children }: {
  id: Id;
  trigger: ReactElement;
  description: string;
  children: ReactNode;
}) {
  return (
    <Sheet>
      <SheetTrigger asChild>{trigger}</SheetTrigger>
      <SheetContent className="details w-full gap-0 sm:max-w-xl">
        <SheetHeader className="border-b p-5 sm:p-7">
          <span className="origin" data-origin={origin(id)}>{origin(id)}</span>
          <SheetTitle className="text-2xl tracking-tight">{names[id]}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-6 overflow-y-auto p-5 sm:p-7">
          {children}
        </div>
      </SheetContent>
    </Sheet>
  );
}
