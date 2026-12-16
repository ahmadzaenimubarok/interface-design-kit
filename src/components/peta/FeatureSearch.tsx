import { Search, X } from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { indexFeatures, searchFeatures } from "@/lib/peta/feature-search";
import { usePeta } from "./context";

export function FeatureSearch({ busy }: { busy: boolean }) {
  const { state, connection, focusFeature } = usePeta();
  const disabled = busy || connection !== null;
  const uid = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLInputElement>(null);
  const entry = useRef<HTMLLabelElement>(null);
  const field = useRef<HTMLLabelElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const restoring = useRef(false);
  const motion = useRef<Animation | null>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const index = useMemo(
    () => indexFeatures(state.features, state.pages),
    [state.features, state.pages],
  );
  const { hits, total } = useMemo(() => searchFeatures(index, query), [index, query]);
  const activeIndex = Math.min(active, hits.length - 1);
  const optionId = (i: number) => `${uid}-hit-${i}`;

  const openSearch = useCallback(() => {
    const modal = dialog.current;
    if (!modal || modal.open || disabled || restoring.current) return;
    const from = entry.current?.getBoundingClientRect();
    setQuery("");
    setActive(0);
    modal.showModal();
    input.current?.focus({ preventScroll: true });
    setOpen(true);
    const box = field.current;
    if (!from || !box?.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    const to = box.getBoundingClientRect();
    if (!to.width) return;
    modal.setAttribute("data-entering", "");
    motion.current = box.animate(
      [
        {
          transformOrigin: "top left",
          transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scaleX(${from.width / to.width})`,
        },
        { transformOrigin: "top left", transform: "none" },
      ],
      { duration: 260, easing: "cubic-bezier(.2,.75,.2,1)" },
    );
    const animation = motion.current;
    void animation.finished
      .catch(() => {})
      .then(() => {
        if (motion.current === animation) modal.removeAttribute("data-entering");
      });
  }, [disabled]);

  useEffect(() => {
    function onFind(event: KeyboardEvent) {
      if (disabled || event.defaultPrevented || event.isComposing || !event.ctrlKey ||
          event.altKey || event.shiftKey || event.metaKey || event.key.toLowerCase() !== "f") return;
      const modal = dialog.current;
      if (!modal || restoring.current) return;
      if (!modal.open && document.querySelector('dialog[open], [role="dialog"][data-state="open"], [role="alertdialog"]')) return;
      event.preventDefault();
      if (modal.open) input.current?.focus({ preventScroll: true });
      else openSearch();
    }
    window.addEventListener("keydown", onFind);
    return () => window.removeEventListener("keydown", onFind);
  }, [disabled, openSearch]);

  function closeSearch(chosen?: string) {
    const modal = dialog.current;
    if (!modal?.open) return;
    restoring.current = true;
    motion.current?.cancel();
    modal.removeAttribute("data-entering");
    modal.close();
    setOpen(false);
    if (!chosen) trigger.current?.focus({ preventScroll: true });
    restoring.current = false;
    if (chosen) focusFeature(chosen);
  }

  return (
    <>
      <label
        ref={entry}
        className="flex min-h-11 w-[clamp(10rem,22vw,15rem)] items-center gap-2 rounded-lg border border-primary/25 bg-accent/40 px-3 text-primary focus-within:ring-2 focus-within:ring-ring"
      >
        <Search aria-hidden className="size-4 shrink-0" />
        <input
          ref={trigger}
          type="text"
          readOnly
          disabled={disabled}
          aria-label="Cari fitur"
          aria-keyshortcuts="Control+F"
          aria-haspopup="dialog"
          aria-controls={`${uid}-dialog`}
          aria-expanded={open}
          placeholder="Cari fitur…"
          onFocus={openSearch}
          onClick={openSearch}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              openSearch();
            }
          }}
          className="min-h-10 w-full min-w-0 cursor-text bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
        />
      </label>
      <dialog
        id={`${uid}-dialog`}
        ref={dialog}
        aria-labelledby={`${uid}-title`}
        className="peta-search-dialog"
        onCancel={(event) => {
          event.preventDefault();
          closeSearch();
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeSearch();
        }}
      >
        <div className="grid gap-3 p-3.5 sm:p-4">
          <h2 id={`${uid}-title`} className="sr-only">
            Cari fitur
          </h2>
          <div className="flex items-center gap-2">
            <label
              ref={field}
              className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-input bg-card px-3 text-primary focus-within:ring-2 focus-within:ring-ring"
            >
              <Search aria-hidden className="size-4 shrink-0" />
              <input
                ref={input}
                type="search"
                role="combobox"
                aria-label="Cari nama atau ID fitur"
                aria-autocomplete="list"
                aria-controls={`${uid}-results`}
                aria-expanded={hits.length > 0}
                aria-activedescendant={activeIndex >= 0 ? optionId(activeIndex) : undefined}
                autoComplete="off"
                placeholder="Nama atau ID fitur"
                value={query}
                className="min-h-11 w-full min-w-0 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground"
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActive(0);
                }}
                onKeyDown={(event) => {
                  if (event.nativeEvent.isComposing) return;
                  if (event.key === "Escape") {
                    event.preventDefault();
                    closeSearch();
                    return;
                  }
                  if (!hits.length) return;
                  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                    event.preventDefault();
                    const i =
                      (activeIndex + (event.key === "ArrowDown" ? 1 : -1) + hits.length) %
                      hits.length;
                    setActive(i);
                    document.getElementById(optionId(i))?.scrollIntoView({ block: "nearest" });
                  } else if (event.key === "Enter") {
                    event.preventDefault();
                    closeSearch(hits[activeIndex]?.feature.id);
                  }
                }}
              />
            </label>
            <button
              type="button"
              aria-label="Tutup pencarian"
              onClick={() => closeSearch()}
              className="grid size-11 shrink-0 place-items-center rounded-lg border border-border hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X aria-hidden className="size-4" />
            </button>
          </div>
          <ul
            id={`${uid}-results`}
            role="listbox"
            aria-label="Saran fitur"
            hidden={!hits.length}
            className="peta-search-results space-y-1 overflow-auto p-0.5"
          >
            {hits.map(({ feature, page }, i) => (
              <li
                key={feature.id}
                id={optionId(i)}
                role="option"
                aria-selected={i === activeIndex}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => closeSearch(feature.id)}
                className="grid min-h-12 cursor-pointer content-center gap-0.5 rounded-lg border border-transparent px-2.5 py-1.5 hover:bg-accent/70 aria-selected:border-primary/20 aria-selected:bg-accent"
              >
                <strong className="wrap-anywhere text-sm font-semibold">{feature.name}</strong>
                <span className="wrap-anywhere text-xs text-muted-foreground">
                  {feature.id}
                  {page ? ` · ${page.name}` : ""}
                </span>
              </li>
            ))}
          </ul>
          <p role="status" className="text-xs text-muted-foreground">
            {!query.trim()
              ? "Ketik nama atau ID fitur di proyek ini."
              : !total
                ? "Tidak ada fitur yang cocok."
                : total > hits.length
                  ? `${total} fitur ditemukan. Persempit kata kunci untuk melihat hasil lain.`
                  : `${total} fitur ditemukan.`}
          </p>
        </div>
      </dialog>
    </>
  );
}
