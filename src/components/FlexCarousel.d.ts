import type { CSSProperties, FC } from "react";

export interface FlexCarouselItem {
  src: string;
  /** GradePace: a picture that is already painted, used instead of loading `src`. */
  image?: HTMLCanvasElement;
  alt?: string;
  title?: string;
  subtitle?: string;
}

export interface FlexCarouselProps {
  items?: FlexCarouselItem[];
  preset?: "liquid" | "ribbon" | "vortex" | "arch";
  intro?: "rise" | "bloom" | "spin" | "deal" | "fade" | "none";
  cardHeight?: number;
  gap?: number;
  radius?: number;
  fit?: "natural" | "portrait" | "square" | "landscape";
  lensWidth?: number;
  lensHeight?: number;
  tilt?: number;
  roundness?: number;
  bend?: number;
  reach?: number;
  curl?: "twist" | "rise" | "fall";
  dispersion?: number;
  liquid?: number;
  followCursor?: boolean;
  squeeze?: number;
  /** 0–1: middle card swells forward, side cards shrink and fade back. */
  depth?: number;
  /** 0–1: how see-through the side cards get when depth is on. */
  fade?: number;
  focusOnClick?: boolean;
  autoplay?: boolean;
  interval?: number;
  captions?: boolean;
  captureWheel?: boolean;
  onChange?: (index: number, item: FlexCarouselItem) => void;
  onSelect?: (index: number, item: FlexCarouselItem) => void;
  /** GradePace: the phone took its WebGL away. */
  onLost?: () => void;
  /** Which card sits in the middle; changing it glides there. */
  index?: number;
  ariaLabel?: string;
  className?: string;
  style?: CSSProperties;
}

/** GradePace: makes the slow parts (context, shaders, textures) ahead of time, as steps to run one by one. */
export function warmFlexCarousel(images: HTMLCanvasElement[]): (() => void)[];

declare const FlexCarousel: FC<FlexCarouselProps>;
export default FlexCarousel;
