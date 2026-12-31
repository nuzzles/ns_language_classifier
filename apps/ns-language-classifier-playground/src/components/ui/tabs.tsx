import type { ComponentProps } from "react";
import { Tabs as Primitive } from "radix-ui";
import { cn } from "@/lib/utils";

export function Tabs({ className, ...props }: ComponentProps<typeof Primitive.Root>) {
  return <Primitive.Root className={cn("flex flex-col", className)} {...props} />;
}

export function TabsList(props: ComponentProps<typeof Primitive.List>) {
  return <Primitive.List className="inline-flex w-fit items-center justify-center gap-1 p-[3px] text-muted-foreground" {...props} />;
}

export function TabsTrigger(props: ComponentProps<typeof Primitive.Trigger>) {
  return (
    <Primitive.Trigger
      className={cn(
        "relative inline-flex h-[calc(100%-1px)] flex-1 items-center justify-center gap-1.5 rounded-md border border-transparent px-2 py-1 text-sm font-medium whitespace-nowrap text-muted-foreground transition-all outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 [&_svg]:size-4",
        "after:absolute after:inset-x-0 after:h-0.5 after:opacity-0 after:transition-opacity data-[state=active]:after:opacity-100",
      )}
      {...props}
    />
  );
}

export function TabsContent(props: ComponentProps<typeof Primitive.Content>) {
  return <Primitive.Content className="flex-1 outline-none" {...props} />;
}
