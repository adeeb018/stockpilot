import * as React from "react";
import { cn } from "@/utils/cn";

export interface TableContainerProps extends React.HTMLAttributes<HTMLDivElement> {
  label: string;
}

export function TableContainer({ label, className, children, ...props }: TableContainerProps) {
  return (
    <div
      tabIndex={0}
      role="region"
      aria-label={label}
      className={cn("sp-table-wrapper rounded-xl border border-slate-200/80 bg-white shadow-2xs", className)}
      {...props}
    >
      {children}
    </div>
  );
}

export function Table({ className, ...props }: React.TableHTMLAttributes<HTMLTableElement>) {
  return <table className={cn("sp-table text-left text-sm", className)} {...props} />;
}

export function TableHeader({ className, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className={cn("border-b border-slate-200 bg-slate-50/80", className)} {...props} />;
}

export function TableBody({ className, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={cn("divide-y divide-slate-100 bg-white", className)} {...props} />;
}

export function TableRow({ className, ...props }: React.HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr
      className={cn("transition-colors hover:bg-slate-50/70", className)}
      {...props}
    />
  );
}

export function TableHead({ className, ...props }: React.ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      scope="col"
      className={cn(
        "border-b border-slate-200 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap",
        className,
      )}
      {...props}
    />
  );
}

export function TableCell({ className, ...props }: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td
      className={cn("px-4 py-3 text-sm text-slate-700 align-middle", className)}
      {...props}
    />
  );
}

