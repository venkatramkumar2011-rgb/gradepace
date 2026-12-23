"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cardAlt, cardSignature, type ClassCardData } from "@/lib/classCards";
import { prefs } from "@/lib/prefs";
import FlexCarousel from "./FlexCarousel";
import { drawClassCards } from "./scene/cards";
import { useDark } from "./SkyTheme";
import { IconButton } from "./ui";

type Mode = "glass" | "plain";

const CARD_HEIGHT = 0.66;
/** How far the middle card swells forward (see FlexCarousel's depth). */
const DEPTH = 1;
const POP = 1 - DEPTH * 0.16 + DEPTH * 0.34;
const REACH = 0.42;
const CARD_ASPECT = 240 / 312;

type Glass = {
  cardHeight: number; gap: number; radius: number; depth: number; fade: number;
  lensWidth: number; lensHeight: number; bend: number; reach: number; dispersion: number;
};

const WIDE_GLASS: Glass = {
  cardHeight: CARD_HEIGHT, gap: 20, radius: 26, depth: DEPTH, fade: 0.5,
  lensWidth: 1.6, lensHeight: 1.6, bend: 0.62, reach: REACH, dispersion: 1,
};

/**
 * Phones get React Bits' own "liquid" look: cards all one size, an even gap, and
 * the whole row bending as one sheet. The lens is the preset's too, only turned
 * upright so the middle card stays flat enough to read.
 */
const PHONE_GLASS: Omit<Glass, "cardHeight"> = {
  gap: 12, radius: 18, depth: 0, fade: 0,
  lensWidth: 0.84, lensHeight: 1.22, bend: 0.38, reach: 0.37, dispersion: 0.6,
};
const PHONE_CARD_WIDTH = 0.36;
/** Too narrow for the big middle card with a whole card on each side. */
const isPhone = (width: number) => width < 700;

/** Fits the cards and the glass lens to the strip's real size. */
function fitGlass(width: number, height: number): Glass {
  // A short strip can't spare the space above and below the cards.
  const share = height < 340 ? 0.76 : CARD_HEIGHT;
  if (isPhone(width) && height >= 340) {
    return { ...PHONE_GLASS, cardHeight: Math.min(0.62, (width * PHONE_CARD_WIDTH) / CARD_ASPECT / height) };
  }
  // The middle card sits just inside the lens's sharp zone, so the bend and
  // rainbow edges start right past it.
  const cardH = share * height;
  const halfDiag = 0.5 * POP * Math.hypot(cardH * CARD_ASPECT, cardH);
  const lens = Math.min(1.8, Math.max(0.9, (2 * (halfDiag + 12)) / (1 - REACH) / width));
  return { ...WIDE_GLASS, cardHeight: share, lensWidth: lens, lensHeight: lens };
}

/** The last set of card pictures, kept so coming back to this screen doesn't redraw them. */
let drawn: { signature: string; urls: Promise<string[]> } | null = null;

function cardPictures(signature: string, cards: ClassCardData[], dark: boolean): Promise<string[]> {
  if (drawn?.signature === signature) return drawn.urls;
  const old = drawn?.urls;
  drawn = { signature, urls: drawClassCards(cards, { dark, hidden: Boolean(prefs().hideGrades) }) };
  // The old pictures stay up until the new ones are on screen.
  void drawn.urls.then(() => old?.then((u) => window.setTimeout(() => u.forEach((x) => URL.revokeObjectURL(x)), 4000)));
  return drawn.urls;
}

/** The glass needs WebGL2; people who asked for less motion get the plain strip. */
function pickMode(count: number): Mode {
  if (count < 2) return "plain";
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return "plain";
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return gl ? "glass" : "plain";
  } catch {
    return "plain";
  }
}

/**
 * Every class as a card you swipe through. The middle card bends through a
 * liquid glass lens (FlexCarousel); swiping changes which class the screen shows.
 */
export function ClassCarousel({
  cards, selectedId, onSelect, action,
}: {
  cards: ClassCardData[];
  selectedId: string;
  onSelect: (id: string) => void;
  /** Sits at the end of the row under the cards. */
  action?: ReactNode;
}) {
  const index = Math.max(0, cards.findIndex((c) => c.id === selectedId));
  const [mode, setMode] = useState<Mode | null>(null);
  const [srcs, setSrcs] = useState<string[] | null>(null);
  const dark = useDark();
  const signature = `${cardSignature(cards)}|${dark}`;

  // eslint-disable-next-line react-hooks/set-state-in-effect -- the browser check can only run after mount
  useEffect(() => setMode(pickMode(cards.length)), [cards.length]);

  useEffect(() => {
    let live = true;
    cardPictures(signature, cards, dark).then((u) => { if (live) setSrcs(u); });
    return () => {
      live = false;
    };
    // Redraw only when something drawn on a card changes, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  const stripRef = useRef<HTMLDivElement>(null);
  const [glass, setGlass] = useState<Glass>(WIDE_GLASS);
  useEffect(() => {
    const el = stripRef.current;
    if (!el) return;
    const fit = () => {
      const width = Math.max(1, el.clientWidth);
      setGlass(fitGlass(width, el.clientHeight));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const step = (d: number) => onSelect(cards[(index + d + cards.length) % cards.length].id);
  const ready = mode && srcs && srcs.length === cards.length;

  return (
    <div>
      <div ref={stripRef} className="class-strip relative -mx-4 h-[360px] max-w-3xl sm:mx-[calc((100%-min(768px,100%+80px))/2)] sm:h-[460px] short:mx-auto short:h-(--strip) short:max-w-[calc(var(--strip)*1.75)]">
        {/* Under the middle card: a soft shadow that settles in each time a class lands. */}
        {ready && mode === "glass" && (
          <div key={selectedId} aria-hidden className="class-glow pointer-events-none absolute inset-0">
            <div className="absolute bottom-[19%] left-1/2 h-[6%] w-[min(36%,220px)] -translate-x-1/2 rounded-[50%] bg-[#2a0a3a]/40 blur-xl sm:bottom-[9%]" />
          </div>
        )}
        {!ready ? (
          <div className="absolute inset-y-[11%] left-1/2 aspect-[240/312] -translate-x-1/2 animate-pulse rounded-[26px] bg-card/60" />
        ) : mode === "glass" ? (
          <FlexCarousel
            items={cards.map((c, i) => ({ src: srcs[i], alt: cardAlt(c), title: c.name }))}
            index={index}
            onChange={(i) => { if (cards[i] && cards[i].id !== selectedId) onSelect(cards[i].id); }}
            preset="liquid"
            intro="fade"
            {...glass}
            tilt={0}
            liquid={1}
            squeeze={0.3}
            captions={false}
            captureWheel={false}
            focusOnClick
            ariaLabel="Your classes. Use the arrow keys to switch."
          />
        ) : (
          <PlainStrip srcs={srcs} cards={cards} index={index} onSelect={onSelect} />
        )}
      </div>

      <div className="relative -mt-11 flex min-h-11 items-center justify-center gap-3 sm:mt-0">
        {cards.length > 1 && (
          <>
          <IconButton label="Previous class" className="on-disc !text-ink" onClick={() => step(-1)}>
            <ChevronLeft className="size-4" />
          </IconButton>
          <span className="on-disc tabular min-w-14 text-center text-sm font-semibold text-ink" aria-live="polite">
            {index + 1} of {cards.length}
          </span>
          <IconButton label="Next class" className="on-disc !text-ink" onClick={() => step(1)}>
            <ChevronRight className="size-4" />
          </IconButton>
          </>
        )}
        {action && <div className="absolute right-0 z-20">{action}</div>}
      </div>
    </div>
  );
}

/** No glass: a plain sideways scroll that snaps to each card. */
function PlainStrip({
  srcs, cards, index, onSelect,
}: {
  srcs: string[];
  cards: ClassCardData[];
  index: number;
  onSelect: (id: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const settle = useRef<number | undefined>(undefined);

  useEffect(() => {
    const el = ref.current?.children[index] as HTMLElement | undefined;
    el?.scrollIntoView({ inline: "center", block: "nearest", behavior: "instant" });
  }, [index]);

  const onScroll = () => {
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      const box = ref.current;
      if (!box) return;
      const mid = box.scrollLeft + box.clientWidth / 2;
      let best = 0;
      [...box.children].forEach((ch, i) => {
        const c = ch as HTMLElement;
        const best0 = box.children[best] as HTMLElement;
        if (Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid) < Math.abs(best0.offsetLeft + best0.offsetWidth / 2 - mid)) best = i;
      });
      if (best !== index) onSelect(cards[best].id);
    }, 120);
  };

  return (
    <div
      ref={ref}
      onScroll={onScroll}
      className="flex h-full snap-x snap-mandatory gap-4 overflow-x-auto px-[calc(50%-133px)] py-[2%] [scrollbar-width:none] sm:px-[calc(50%-170px)]"
    >
      {cards.map((c, i) => (
        // eslint-disable-next-line @next/next/no-img-element -- generated object URLs, not optimisable
        <img
          key={c.id}
          src={srcs[i]}
          alt={cardAlt(c)}
          className="h-full w-auto shrink-0 snap-center rounded-[26px]"
          draggable={false}
        />
      ))}
    </div>
  );
}
