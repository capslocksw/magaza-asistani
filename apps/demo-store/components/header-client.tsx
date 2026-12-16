"use client";

import { formatTRY } from "@magaza/contracts";
import { ChevronRight, Menu, Search, ShoppingCart } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useState, type KeyboardEvent, type MouseEvent } from "react";
import { brandConfig } from "@/lib/brand";
import { suggestProducts } from "@/lib/search";
import type { Category, ProductSummary } from "@/lib/types";
import { cn, normalizeTr } from "@/lib/utils";
import { useCart } from "./cart-provider";
import { Sheet, SheetContent } from "./ui/sheet";

let indexPromise: Promise<ProductSummary[]> | null = null;

/** Loads the static search index once per page and shares it between the desktop and mobile boxes. */
function loadSearchIndex(): Promise<ProductSummary[]> {
  indexPromise ??= fetch("/search-index.json")
    .then((r) => r.json() as Promise<ProductSummary[]>)
    .catch(() => {
      indexPromise = null;
      return [];
    });
  return indexPromise;
}

/** Bolds the words of `text` that the query matched, using the same Turkish folding as the search. */
function Highlight({ text, query }: { text: string; query: string }) {
  const stems = normalizeTr(query)
    .split(" ")
    .filter((t) => t.length > 1)
    .map((t) => (t.length > 5 ? t.slice(0, t.length - 2) : t));
  return (
    <>
      {text.split(/(\s+)/).map((part, i) => {
        const word = normalizeTr(part);
        return word && stems.some((s) => word.startsWith(s)) ? (
          <strong key={i} className="font-semibold text-ink">
            {part}
          </strong>
        ) : (
          <span key={i}>{part}</span>
        );
      })}
    </>
  );
}

const MIN_QUERY = 2;

export function SearchBox() {
  const router = useRouter();
  const uid = useId();
  const inputId = `site-search-${uid}`;
  const listId = `site-search-list-${uid}`;
  const [value, setValue] = useState("");
  const [index, setIndex] = useState<ProductSummary[] | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q");
    if (q && window.location.pathname.startsWith("/ara")) setValue(q);
  }, []);

  const query = value.trim();
  const suggestions = useMemo(
    () => (index && query.length >= MIN_QUERY ? suggestProducts(index, query) : null),
    [index, query],
  );
  const allHref = `/ara/?q=${encodeURIComponent(query)}`;
  const options = useMemo(() => {
    if (!suggestions) return [];
    return [
      ...suggestions.categories.map((c) => ({ id: `c-${c.slug}`, href: `/kategori/${c.slug}/` })),
      ...suggestions.products.map((p) => ({ id: `p-${p.sku}`, href: p.url })),
      ...(suggestions.total ? [{ id: "all", href: allHref }] : []),
    ];
  }, [suggestions, allHref]);
  const expanded = open && suggestions !== null;
  const optionId = (key: string) => `${listId}-${key}`;

  const ensureIndex = () => {
    if (!index) void loadSearchIndex().then(setIndex);
  };

  const go = (href: string) => {
    setOpen(false);
    setActive(-1);
    router.push(href);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      setOpen(false);
      setActive(-1);
      return;
    }
    if (!options.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      const step = e.key === "ArrowDown" ? 1 : -1;
      // Positions cycle through -1 (the input itself) and every option.
      const slots = options.length + 1;
      setActive((i) => ((((i + 1 + step) % slots) + slots) % slots) - 1);
    } else if (e.key === "Enter" && expanded && active >= 0 && active < options.length) {
      e.preventDefault();
      go(options[active]!.href);
    }
  };

  const optionProps = (key: string, href: string, className: string) => {
    const i = options.findIndex((o) => o.id === key);
    return {
      id: optionId(key),
      role: "option" as const,
      "aria-selected": i === active,
      onMouseDown: (e: MouseEvent) => e.preventDefault(),
      onMouseEnter: () => setActive(i),
      onClick: () => go(href),
      className: cn("cursor-pointer", className, i === active && "bg-brand-soft"),
    };
  };

  return (
    <form
      action="/ara/"
      method="get"
      role="search"
      className="relative"
      onSubmit={() => setOpen(false)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <label htmlFor={inputId} className="sr-only">
        Ürün ara
      </label>
      <input
        id={inputId}
        name="q"
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setOpen(true);
          setActive(-1);
          ensureIndex();
        }}
        onFocus={() => {
          ensureIndex();
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={listId}
        aria-activedescendant={expanded && active >= 0 && options[active] ? optionId(options[active]!.id) : undefined}
        placeholder={brandConfig.b2b ? "Koli ölçüsü, bant, streç film ara…" : "Ürün, marka veya kategori ara (ör. silikon, korniş)"}
        className="h-11 w-full rounded-lg border-2 border-brand-strong/80 bg-white pl-4 pr-12 text-sm placeholder:text-gray-500 focus:border-brand-strong focus:outline-none"
        autoComplete="off"
        data-testid="search-input"
      />
      <button
        type="submit"
        className="absolute right-1 top-1 grid h-9 w-10 place-items-center rounded-md bg-brand-strong text-white"
        aria-label="Ara"
      >
        <Search className="size-4" />
      </button>
      <div
        id={listId}
        role="listbox"
        aria-label="Arama önerileri"
        hidden={!expanded}
        className="absolute left-0 right-0 top-full z-50 mt-1.5 max-h-[70vh] md:right-auto md:w-full md:min-w-[30rem] overflow-y-auto rounded-xl border border-line bg-white py-2 text-sm shadow-xl"
        data-testid="search-suggestions"
      >
        {suggestions && !suggestions.total ? (
          <p className="px-4 py-3 text-muted" role="presentation">
            “{query}” için öneri bulunamadı. Enter ile tüm katalogda arayın.
          </p>
        ) : null}
        {suggestions?.categories.length ? (
          <div role="group" aria-label="Kategoriler" className="border-b border-line px-2 pb-2">
            <p className="px-2 pb-1 pt-1 text-[11px] font-bold uppercase tracking-wide text-muted" aria-hidden="true">
              Kategoriler
            </p>
            {suggestions.categories.map((c) => (
              <div key={c.slug} {...optionProps(`c-${c.slug}`, `/kategori/${c.slug}/`, "flex items-center justify-between rounded-lg px-2 py-1.5")}>
                <span className="flex items-center gap-2 text-ink">
                  <img src={`/images/cat-${c.slug}.svg`} alt="" className="size-6" />
                  <span>
                    <Highlight text={c.name} query={query} />
                  </span>
                </span>
                <span className="text-xs text-muted">{c.count} ürün</span>
              </div>
            ))}
          </div>
        ) : null}
        {suggestions?.products.length ? (
          <div role="group" aria-label="Ürünler" className="px-2 pt-2">
            <p className="px-2 pb-1 text-[11px] font-bold uppercase tracking-wide text-muted" aria-hidden="true">
              Ürünler
            </p>
            {suggestions.products.map((p) => (
              <div
                key={p.sku}
                {...optionProps(`p-${p.sku}`, p.url, "flex items-center gap-3 rounded-lg px-2 py-1.5")}
                data-testid="search-suggestion"
                data-sku={p.sku}
              >
                <img src={p.image_url ?? ""} alt="" className="size-11 shrink-0 rounded-md border border-line bg-surface object-cover" />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 leading-5 text-gray-700">
                    <Highlight text={p.title} query={query} />
                  </span>
                  <span className="text-xs text-muted">{p.stock > 0 ? p.category_name : "Stokta yok"}</span>
                </span>
                <span className={cn("shrink-0 font-bold", p.list_price && p.list_price > p.price ? "text-deal" : "text-ink")}>
                  {formatTRY(p.price)}
                </span>
              </div>
            ))}
          </div>
        ) : null}
        {suggestions?.total ? (
          <div
            {...optionProps("all", allHref, "mx-2 mt-1 rounded-lg px-2 py-2 font-semibold text-brand-strong")}
          >
            “{query}” için tüm sonuçları gör ({suggestions.total})
          </div>
        ) : null}
      </div>
    </form>
  );
}

export function CartButton() {
  const { count, setOpen, toast } = useCart();
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="relative flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold hover:bg-surface"
        aria-label={`Sepetim, ${count} ürün`}
        data-testid="cart-button"
      >
        <span className="relative">
          <ShoppingCart className="size-5" aria-hidden="true" />
          <span
            className="absolute -right-2.5 -top-2.5 grid min-w-5 place-items-center rounded-full bg-brand-strong px-1 text-[11px] font-bold leading-5 text-white ring-2 ring-white"
            data-testid="cart-count"
          >
            {count}
          </span>
        </span>
        <span className="hidden sm:inline">Sepetim</span>
      </button>
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-20 z-[60] flex justify-center px-4">
        {toast ? (
          <p className="rounded-full bg-chrome px-4 py-2 text-sm font-medium text-white shadow-lg" data-testid="cart-toast">
            {toast}
          </p>
        ) : null}
      </div>
    </>
  );
}

export function MobileMenu({ categories }: { categories: Category[] }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <button type="button" className="rounded-md p-2 hover:bg-surface md:hidden" aria-label="Menüyü aç" onClick={() => setOpen(true)}>
        <Menu className="size-6" />
      </button>
      <SheetContent title="Kategoriler" className="left-0 right-auto">
        <ul className="divide-y divide-line overflow-y-auto">
          {categories.map((c) => (
            <li key={c.slug}>
              <Link
                href={`/kategori/${c.slug}/`}
                onClick={() => setOpen(false)}
                className="flex items-center justify-between px-5 py-3.5 font-medium"
              >
                <span className="flex items-center gap-3">
                  <img src={`/images/cat-${c.slug}.svg`} alt="" className="size-8" />
                  {c.name}
                </span>
                <ChevronRight className="size-4 text-muted" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </SheetContent>
    </Sheet>
  );
}
