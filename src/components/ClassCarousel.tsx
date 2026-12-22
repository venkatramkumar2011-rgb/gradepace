"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cardAlt, cardSignature, drawClassCards, type ClassCardData } from "@/lib/classCards";
import FlexCarousel from "./FlexCarousel";
import { IconButton } from "./ui";

type Mode = "glass" | "plain";

const CARD_HEIGHT = 0.66;
/** How far the middle card swells forward (see FlexCarousel's depth). */
const DEPTH = 1;
const POP = 1 - DEPTH * 0.16 + DEPTH * 0.34;
const REACH = 0.42;
const CARD_ASPECT = 240 / 312;

type Glass = {
  cardHeight: number; gap: number; lensWidth: number; lensHeight: number;
  roundness: number; bend: number; reach: number; fade: number;
};

const WIDE_GLASS: Glass = {
  cardHeight: CARD_HEIGHT, gap: 20, lensWidth: 1.6, lensHeight: 1.6,
  roundness: 1, bend: 0.62, reach: REACH, fade: 0.5,
};

/**
 * Fits the cards and the glass lens to the strip, so the middle card sits just
 * inside the lens's sharp zone and the bend starts right past it.
 */
function fitGlass(width: number, height: number): Glass {
  if (width >= 640) {
    const cardH = CARD_HEIGHT * height;
    const halfDiag = 0.5 * POP * Math.hypot(cardH * CARD_ASPECT, cardH);
    const lens = Math.min(1.8, Math.max(0.9, (2 * (halfDiag + 12)) / (1 - REACH) / width));
    return { ...WIDE_GLASS, lensWidth: lens, lensHeight: lens };
  }
  // Phones: a round lens would only start bending off the screen. Here the lens
  // follows the card's own shape, the whole bend fits in the space beside it,
  // and the side cards tuck in behind the middle one so most of each shows.
  const cardH = Math.min(CARD_HEIGHT * height, (width * 0.5) / (CARD_ASPECT * POP));
  const cardW = cardH * CARD_ASPECT;
  const halfW = (cardW * POP) / 2;
  const halfH = (cardH * POP) / 2;
  const sideW = cardW * (1 - DEPTH * 0.16);
  const spacing = Math.min(cardW + 20, width / 2 - sideW / 2 + 10);
  const inner = (width / 2 - halfW) * 0.5;
  const lensW = halfW + 4 + inner;
  const lensH = halfH + 18 + inner; // the middle card also floats 14px up
  return {
    cardHeight: cardH / height,
    gap: spacing - cardW,
    lensWidth: (2 * lensW) / width,
    lensHeight: (2 * lensH) / width,
    roundness: 0.35,
    bend: (height * 0.22) / ((lensW + lensH) * 0.45),
    reach: (2 * inner) / (lensW + lensH),
    fade: 0, // they overlap here, so see-through cards would show each other's text
  };
}

/** The last set of card pictures, kept so coming back to this screen doesn't redraw them. */
let drawn: { signature: string; urls: Promise<string[]> } | null = null;

function cardPictures(signature: string, cards: ClassCardData[]): Promise<string[]> {
  if (drawn?.signature === signature) return drawn.urls;
  const old = drawn?.urls;
  drawn = { signature, urls: drawClassCards(cards) };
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
  cards, selectedId, onSelect,
}: {
  cards: ClassCardData[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  const index = Math.max(0, cards.findIndex((c) => c.id === selectedId));
  const [mode, setMode] = useState<Mode | null>(null);
  const [srcs, setSrcs] = useState<string[] | null>(null);
  const signature = cardSignature(cards);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- the browser check can only run after mount
  useEffect(() => setMode(pickMode(cards.length)), [cards.length]);

  useEffect(() => {
    let live = true;
    cardPictures(signature, cards).then((u) => { if (live) setSrcs(u); });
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
    const fit = () => setGlass(fitGlass(Math.max(1, el.clientWidth), el.clientHeight));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const step = (d: number) => onSelect(cards[(index + d + cards.length) % cards.length].id);
  const ready = mode && srcs && srcs.length === cards.length;

  return (
    <div>
      <div ref={stripRef} className="relative -mx-4 h-[360px] max-w-3xl sm:mx-auto sm:h-[460px] sm:[mask-image:linear-gradient(to_right,transparent,black_4%,black_96%,transparent)]">
        {/* Under the middle card: a soft shadow and a glow in the class color.
            Keyed by class so it blooms again each time a new class lands. */}
        {ready && mode === "glass" && (
          <div key={selectedId} aria-hidden className="class-glow pointer-events-none absolute inset-0 [mask-image:linear-gradient(to_bottom,black_82%,transparent)]">
            <div
              className="absolute left-1/2 top-[58%] h-[42%] w-[min(52%,300px)] -translate-x-1/2 rounded-full blur-3xl"
              style={{ background: `hsl(${cards[index]?.hue ?? 152} 75% 50% / 0.55)` }}
            />
            <div className="absolute bottom-[9%] left-1/2 h-[7%] w-[min(40%,220px)] -translate-x-1/2 rounded-[50%] bg-black/45 blur-xl" />
          </div>
        )}
        {!ready ? (
          <div className="absolute inset-y-[11%] left-1/2 aspect-[240/312] -translate-x-1/2 animate-pulse rounded-[26px] bg-line-soft" />
        ) : mode === "glass" ? (
          <FlexCarousel
            items={cards.map((c, i) => ({ src: srcs[i], alt: cardAlt(c), title: c.name }))}
            index={index}
            onChange={(i) => { if (cards[i] && cards[i].id !== selectedId) onSelect(cards[i].id); }}
            preset="liquid"
            intro="fade"
            {...glass}
            tilt={0}
            dispersion={1}
            liquid={1}
            radius={26}
            squeeze={0.3}
            depth={DEPTH}
            captions={false}
            captureWheel={false}
            focusOnClick
            ariaLabel="Your classes. Use the arrow keys to switch."
          />
        ) : (
          <PlainStrip srcs={srcs} cards={cards} index={index} onSelect={onSelect} />
        )}
      </div>

      {cards.length > 1 && (
        <div className="mt-3 flex items-center justify-center gap-3">
          <IconButton label="Previous class" onClick={() => step(-1)}>
            <ChevronLeft className="size-4" />
          </IconButton>
          <span className="tabular min-w-14 text-center text-sm text-ink-faint" aria-live="polite">
            {index + 1} of {cards.length}
          </span>
          <IconButton label="Next class" onClick={() => step(1)}>
            <ChevronRight className="size-4" />
          </IconButton>
        </div>
      )}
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
