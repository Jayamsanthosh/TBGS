"use client";

import * as React from "react";
import { Check, ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/* Drop-in replacement for the shadcn <Select> that adds a search box to the
   dropdown.  It keeps the familiar API — <Select value onValueChange><SelectTrigger>
   <SelectValue placeholder/>...</SelectTrigger><SelectContent><SelectItem/></SelectContent>
   </Select> — and reads the available options from the SelectItem children, so
   existing screens only need to swap the import and every list becomes
   type-to-search. */

interface Option {
  value: string;
  label: string;
  disabled?: boolean;
}

interface ParseMeta {
  placeholder?: string;
  triggerClassName?: string;
  triggerId?: string;
}

const textContent = (node: React.ReactNode): string => {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textContent).join("");
  if (React.isValidElement(node)) {
    return textContent((node.props as { children?: React.ReactNode }).children);
  }
  return "";
};

const collectOptions = (children: React.ReactNode, options: Option[], meta: ParseMeta) => {
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    const type = child.type as any;
    const props = child.props as any;

    if (type === SelectItem) {
      const value = props.value === null || props.value === undefined ? "" : String(props.value);
      options.push({
        value,
        label: textContent(props.children).replace(/\s+/g, " ").trim() || value,
        disabled: Boolean(props.disabled),
      });
      return;
    }

    if (type === SelectTrigger) {
      if (props.className) meta.triggerClassName = props.className;
      if (props.id) meta.triggerId = String(props.id);
      collectOptions(props.children, options, meta);
      return;
    }

    if (type === SelectValue) {
      if (props.placeholder) {
        meta.placeholder =
          typeof props.placeholder === "string" ? props.placeholder : undefined;
      }
      return;
    }

    if (props?.children !== undefined) collectOptions(props.children, options, meta);
  });
};

export interface SearchableSelectProps {
  value?: string | number | null;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
  children?: React.ReactNode;
  className?: string;
  placeholder?: string;
}

export function SearchableSelect({
  value,
  onValueChange,
  disabled,
  children,
  className,
  placeholder,
}: SearchableSelectProps) {
  const [open, setOpen] = React.useState(false);

  const options: Option[] = [];
  const meta: ParseMeta = {};
  collectOptions(children, options, meta);

  const currentValue = value === null || value === undefined ? "" : String(value);
  const selected = options.find((option) => option.value === currentValue);
  const triggerLabel = selected?.label || meta.placeholder || placeholder || "Select...";
  const searchHint = (meta.placeholder || placeholder || "")
    .replace(/^(select|choose)\s+/i, "")
    .replace(/\.\.\.$/, "")
    .trim();
  const searchPlaceholder = searchHint ? `Search ${searchHint.toLowerCase()}...` : "Search...";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          id={meta.triggerId}
          className={cn(
            "flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
            open && "ring-2 ring-ring ring-offset-2",
            meta.triggerClassName,
            className
          )}
        >
          <span
            className={cn(
              "line-clamp-1 truncate text-left",
              !selected && "text-muted-foreground"
            )}
          >
            {triggerLabel}
          </span>
          <ChevronDown
            className={cn(
              "h-4 w-4 shrink-0 opacity-50 transition-transform",
              open && "rotate-180"
            )}
          />
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="z-[60] w-[var(--radix-popover-trigger-width)] min-w-[10rem] p-0"
        align="start"
      >
        <Command
          filter={(itemValue, search) =>
            itemValue.toLowerCase().includes(search.trim().toLowerCase()) ? 1 : 0
          }
        >
          <CommandInput
            placeholder={searchPlaceholder}
            className="h-9 text-xs"
          />
          <CommandList className="max-h-72">
            <CommandEmpty className="py-4 text-center text-xs">No matches found.</CommandEmpty>
            <CommandGroup className="p-1">
              {options.map((option, index) => {
                const isSelected = option.value === currentValue;
                return (
                  <CommandItem
                    key={`${option.value}-${index}`}
                    value={`${option.label} ${option.value}`}
                    disabled={option.disabled}
                    onSelect={() => {
                      onValueChange?.(option.value);
                      setOpen(false);
                    }}
                    className={cn(
                      "cursor-pointer text-xs",
                      isSelected && "bg-primary/10 font-medium text-primary"
                    )}
                  >
                    <Check
                      className={cn(
                        "mr-2 h-3.5 w-3.5 shrink-0",
                        isSelected ? "opacity-100" : "opacity-0"
                      )}
                    />
                    <span className="truncate">{option.label}</span>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export const Select = SearchableSelect;
export default SearchableSelect;
