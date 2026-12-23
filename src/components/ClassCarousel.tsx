"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cardAlt, cardSignature, type ClassCardData } from "@/lib/classCards";
import { prefs } from "@/lib/prefs";
import FlexCarousel, { warmFlexCarousel } from "./FlexCarousel";
import { CARD, paintCards, readyCards } from "./scene/cards";
import { lessMotion } from "./scene/useLive";
import { useDark } from "./SkyTheme";
import { IconButton } from "./ui";

type Mode = "glass" | "plain";

const CARD_HEIGHT = 0.66;
/** How far the middle card swells forward (see FlexCarousel's depth). */
const DEPTH = 1;
const POP = 1 - DEPTH * 0.16 + DEPTH * 0.34;
const REACH = 0.42;
const CARD_ASPECT = CARD.w / CARD.h;

type Glass = {
  cardHeight: number; gap: number; radius: number; depth: number; fade: number;
  lensWidth: number; lensHeight: number; bend: number; reach: number; dispersion: number;
};

const WIDE_GLASS: Glass = {
  cardHeight: CARD_HEIGHT, gap: 20, radius: 26, depth: DEPTH, fade: 0,
  lensWidth: 1.6, lensHeight: 1.6, bend: 0.62, reach: REACH, dispersion: 1,
};

/**
 * Phones get React Bits' own "liquid" look: cards all one size, an even gap, and
 * the whole row bending as one sheet. The lens is the preset's too, only turned
 * upright so the middle card stays flat enough to read.
 */
const PHONE_GLASS: Omit<Glass, "cardHeight"> = {
  gap: 11, radius: 17, depth: 0, fade: 0,
  lensWidth: 0.84, lensHeight: 1.22, bend: 0.38, reach: 0.37, dispersion: 0.6,
};
/** A phone shows three whole cards, this far from the edges of the screen. */
const PHONE_EDGE = 7;
/**
 * Too narrow for the big middle card with a whole card on each side. A strip that's wide for
 * its height isn't one, however small: its row would run on to a card that's cut off flat.
 */
const isPhone = (width: number, height: number) => width < Math.min(700, height * 1.4);

/** Fits the cards and the glass lens to the strip's real size. */
function fitGlass(width: number, height: number): Glass {
  // A short strip can't spare the space above and below the cards. A narrow one makes them smaller, so both neighbors still show whole.
  const roomy = (width / 2 - WIDE_GLASS.gap - 14) / (1 + (1 - DEPTH * 0.16) / 2);
  const share = Math.min(height < 340 ? 0.76 : CARD_HEIGHT, roomy / CARD_ASPECT / height);
  if (isPhone(width, height) && height >= 340) {
    return { ...PHONE_GLASS, cardHeight: Math.min(0.62, (width - 2 * (PHONE_GLASS.gap + PHONE_EDGE)) / 3 / CARD_ASPECT / height) };
  }
  // The middle card sits just inside the lens's sharp zone, so the bend and
  // rainbow edges start right past it.
  const cardH = share * height;
  const halfDiag = 0.5 * POP * Math.hypot(cardH * CARD_ASPECT, cardH);
  const lens = Math.min(1.8, Math.max(0.9, (2 * (halfDiag + 12)) / (1 - REACH) / width));
  return { ...WIDE_GLASS, cardHeight: share, lensWidth: lens, lensHeight: lens };
}

/** Whether this browser can do the glass at all. Finding out is slow, so it's asked once. */
let canGlass: boolean | null = null;
function glassWorks(): boolean {
  if (canGlass === null) {
    try {
      const gl = document.createElement("canvas").getContext("webgl2");
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
      canGlass = Boolean(gl);
    } catch {
      canGlass = false;
    }
  }
  return canGlass;
}

/** One card needs no carousel, and people who asked for less motion get the plain strip. */
const pickMode = (count: number): Mode => (count < 2 || lessMotion() || !glassWorks() ? "plain" : "glass");

/** Paints the cards and gets their glass ready ahead of time, a small step at a time, so opening Courses doesn't have to. */
export async function warmCards(cards: ClassCardData[], dark: boolean) {
  const list = await paintCards(cards, { dark, hidden: Boolean(prefs().hideGrades) });
  const breath = () => new Promise((next) => setTimeout(next, 60));
  await breath();
  if (pickMode(cards.length) !== "glass") return;
  for (const step of warmFlexCarousel(list)) {
    await breath();
    step();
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
  const dark = useDark();
  const look = { dark, hidden: Boolean(prefs().hideGrades) };
  const signature = `${cardSignature(cards)}|${dark}`;
  const [mode, setMode] = useState<Mode>(() => pickMode(cards.length));
  const [pics, setPics] = useState(() => ({ signature, list: readyCards(cards, look) }));
  /** Goes up when the phone took the glass away while the app was in the background: build it again. */
  const [round, setRound] = useState(0);

  useEffect(() => {
    const pick = () => setMode(pickMode(cards.length));
    pick();
    const mo = new MutationObserver(pick);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-reduce-motion"] });
    return () => mo.disconnect();
  }, [cards.length]);

  useEffect(() => {
    let live = true;
    paintCards(cards, look).then((list) => { if (live) setPics((p) => (p.signature === signature && p.list ? p : { signature, list })); }, () => undefined);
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
  const ready = pics.list?.length === cards.length ? pics.list : null;

  return (
    <div>
      <div ref={stripRef} className="class-strip relative mx-[max(-1rem,calc((100%-460px)/2))] h-[360px] max-w-3xl sm:mx-[calc((100%-min(768px,100%+80px))/2)] sm:h-[460px] short:mx-auto short:h-(--strip) short:max-w-[calc(var(--strip)*1.75)]">
        {/* Under the middle card: a soft shadow that settles in each time a class lands. */}
        {ready && mode === "glass" && (
          <div key={selectedId} aria-hidden className="class-glow pointer-events-none absolute inset-0">
            <div className="absolute bottom-[17%] left-1/2 h-[10%] w-[min(42%,280px)] -translate-x-1/2 sm:bottom-[6%]" />
          </div>
        )}
        {!ready ? (
          <div className="absolute inset-y-[11%] left-1/2 aspect-[240/360] -translate-x-1/2 animate-pulse rounded-[26px] bg-card/60" />
        ) : mode === "glass" ? (
          <FlexCarousel
            key={round}
            onLost={() => setRound((n) => n + 1)}
            items={cards.map((c, i) => ({ src: `${pics.signature}#${i}`, image: ready[i], alt: cardAlt(c), title: c.name }))}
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
          <PlainStrip pics={ready} cards={cards} index={index} onSelect={onSelect} />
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
  pics, cards, index, onSelect,
}: {
  pics: HTMLCanvasElement[];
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
      className="flex h-full snap-x snap-mandatory items-center gap-4 overflow-x-auto px-[calc(50%-var(--card-h)/3)] [--card-h:224px] [scrollbar-width:none] sm:[--card-h:322px] short:[--card-h:calc(var(--strip)*0.74)]"
    >
      {cards.map((c, i) => (
        <CardPicture key={c.id} picture={pics[i]} label={cardAlt(c)} current={i === index} onPick={() => onSelect(c.id)} />
      ))}
    </div>
  );
}

function CardPicture({ picture, label, current, onPick }: { picture: HTMLCanvasElement; label: string; current: boolean; onPick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const c = ref.current;
    if (!c) return;
    c.width = picture.width;
    c.height = picture.height;
    c.getContext("2d")?.drawImage(picture, 0, 0);
  }, [picture]);
  return (
    <button type="button" aria-label={label} aria-current={current || undefined} onClick={onPick} className="h-(--card-h) shrink-0 snap-center overflow-hidden rounded-[20px] sm:rounded-[26px]">
      <canvas ref={ref} aria-hidden className="block h-full w-auto" />
    </button>
  );
}
