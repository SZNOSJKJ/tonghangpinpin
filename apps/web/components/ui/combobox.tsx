"use client";

import * as React from "react";
import { cn } from "@core/utils";

export interface ComboboxOption {
  value: string;
  label: string;
  // 额外参与搜索的关键词（如国家代码、简称）
  keywords?: string;
}

interface ComboboxProps {
  value: string;
  options: ComboboxOption[];
  onChange: (value: string) => void;
  // 空值选项文案，传 null 表示不提供「全部」
  emptyLabel?: string | null;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  id?: string;
}

// 可输入筛选的下拉：支持键盘上下选择、回车确认、Esc 关闭、点击外部收起
export function Combobox({
  value,
  options,
  onChange,
  emptyLabel = "全部",
  placeholder = "输入关键字筛选",
  className,
  disabled,
  id,
}: ComboboxProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState(0);
  const rootRef = React.useRef<HTMLDivElement>(null);

  const allOptions = React.useMemo(
    () => (emptyLabel === null ? options : [{ value: "", label: emptyLabel }, ...options]),
    [emptyLabel, options],
  );
  const selected = allOptions.find((option) => option.value === value);

  const filtered = React.useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return allOptions;
    return allOptions.filter((option) =>
      `${option.label} ${option.keywords ?? ""}`.toLowerCase().includes(keyword),
    );
  }, [allOptions, query]);

  React.useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  function openPanel() {
    setQuery("");
    setActiveIndex(0);
    setOpen(true);
  }

  function commit(option: ComboboxOption) {
    onChange(option.value);
    setOpen(false);
    setQuery("");
  }

  return (
    <div ref={rootRef} className="relative">
      <div className="relative">
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          autoComplete="off"
          disabled={disabled}
          className={cn(
            "flex h-11 w-full rounded-lg border border-input bg-card px-3.5 py-2 pr-9 text-sm shadow-[0_1px_1px_rgba(74,44,20,0.03)] transition-colors placeholder:text-muted-foreground hover:border-muted-foreground/30 focus-visible:border-primary/40 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/10 disabled:cursor-not-allowed disabled:opacity-50",
            className,
          )}
          value={open ? query : (selected?.label ?? "")}
          placeholder={open ? "输入关键字筛选" : (selected?.label ?? placeholder)}
          onFocus={openPanel}
          onClick={() => (open ? undefined : openPanel())}
          onChange={(event) => {
            if (!open) setOpen(true);
            setQuery(event.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              if (!open) {
                openPanel();
                return;
              }
              setActiveIndex((prev) => Math.min(prev + 1, filtered.length - 1));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActiveIndex((prev) => Math.max(prev - 1, 0));
            } else if (event.key === "Enter") {
              event.preventDefault();
              const option = filtered[activeIndex];
              if (option) commit(option);
            } else if (event.key === "Escape") {
              setOpen(false);
            }
          }}
        />
        <button
          type="button"
          tabIndex={-1}
          aria-label={value ? "清除选择" : "展开选项"}
          disabled={disabled}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
          onClick={() => {
            if (value) {
              onChange("");
              setOpen(false);
              setQuery("");
            } else if (open) {
              setOpen(false);
            } else {
              openPanel();
            }
          }}
        >
          {value ? (
            <span className="text-xs">×</span>
          ) : (
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          )}
        </button>
      </div>
      {open ? (
        <div className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border bg-card py-1 shadow-lg">
          {filtered.length === 0 ? (
            <p className="px-3 py-2 text-xs text-muted-foreground">没有匹配的选项，换个关键字试试</p>
          ) : (
            filtered.slice(0, 100).map((option, index) => (
              <button
                type="button"
                key={option.value || "__empty"}
                className={cn(
                  "flex w-full items-center justify-between px-3 py-1.5 text-left text-sm transition-colors hover:bg-muted",
                  index === activeIndex && "bg-muted",
                  option.value === value && "font-medium text-primary",
                )}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => commit(option)}
              >
                <span className="truncate">{option.label}</span>
                {option.value === value ? <span className="text-xs">✓</span> : null}
              </button>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
