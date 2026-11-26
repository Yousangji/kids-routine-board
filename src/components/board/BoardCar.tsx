import { useEffect, useRef } from "react";
import { driveFrames, easeInOut, poseAt, type Pose, type Route, type Stop } from "@/lib/board/route";

type Props = {
  readonly route: Route;
  readonly stops: readonly Stop[];
  /** How many cards the car has passed: which stop it waits at. */
  readonly stop: number;
};

/** The car's picture box, in px (the picture is 120 units wide; the car itself fills 56 px of it). */
const CAR_SIZE = 64;
/** The car sits this far above the middle of its box, so the car's middle is the road's middle. */
const CAR_LIFT = 35;
/** How long a drive takes per card passed, in ms. */
const MS_PER_STOP = 750;
const MAX_DRIVE_MS = 2800;
/** A forward drive waits for the 도장 to land (the stamp takes 1050 ms; the seal is down by about 600). */
const STAMP_WAIT_MS = 700;

type Parked = { readonly route: Route; readonly stop: number; readonly s: number; readonly flip: boolean };
type Driving = Parked & {
  readonly animation: Animation;
  readonly from: number;
  readonly to: number;
  readonly delay: number;
  readonly duration: number;
};

export const carTransform = (pose: Pose): string =>
  `translate(${(pose.x - CAR_SIZE / 2).toFixed(1)}px, ${(pose.y - CAR_LIFT).toFixed(1)}px) rotate(${pose.angle.toFixed(1)}deg) scaleX(${pose.flip ? -1 : 1})`;

const clampStop = (stops: readonly Stop[], stop: number): Stop | undefined => stops[Math.max(0, Math.min(stops.length - 1, stop))];

/** Where an interrupted drive has got to (the frames are spaced by the same easing). */
function reached(driving: Driving): number {
  const time = Number(driving.animation.currentTime ?? 0) - driving.delay;
  const progress = Math.max(0, Math.min(1, time / driving.duration));
  return driving.from + (driving.to - driving.from) * easeInOut(progress);
}

const prefersReducedMotion = (): boolean => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The car. It is a picture and nothing else: no touch, hidden from assistive tech. On first sight, after a
 * resize and with reduced motion it simply stands at its stop. When the stop changes it drives along the road
 * (a Web Animations transform: only `transform`, never layout), forward after the stamp lands, back at once.
 * It rides under the cards, so it passes behind a card and never covers a card's picture or label.
 */
export function BoardCar({ route, stops, stop }: Props) {
  const ref = useRef<HTMLImageElement>(null);
  const state = useRef<Parked | Driving | null>(null);

  useEffect(() => {
    const element = ref.current;
    const target = clampStop(stops, stop);
    if (!element || !target) return;
    const before = state.current;
    const park = (s: number, flip: boolean) => {
      const pose = poseAt(route, s, flip);
      element.style.transform = carTransform(pose);
      element.style.opacity = "1";
      state.current = { route, stop, s, flip: pose.flip };
    };
    if (before && "animation" in before) before.animation.cancel();
    if (!before || before.route !== route || prefersReducedMotion()) {
      park(target.s, false);
      return;
    }
    const from = "animation" in before ? reached(before) : before.s;
    if (Math.abs(from - target.s) < 0.5) {
      park(target.s, before.flip);
      return;
    }
    const frames = driveFrames(route, from, target.s, before.flip);
    const duration = Math.min(MAX_DRIVE_MS, Math.max(1, Math.abs(stop - before.stop)) * MS_PER_STOP);
    const delay = target.s > from ? STAMP_WAIT_MS : 0;
    const animation = element.animate(
      frames.map((pose) => ({ transform: carTransform(pose) })),
      { duration, delay, easing: "linear", fill: "both" },
    );
    const last = frames.at(-1);
    state.current = { route, stop, s: target.s, flip: last?.flip ?? before.flip, animation, from, to: target.s, delay, duration };
    animation.onfinish = () => {
      park(target.s, last?.flip ?? false);
      animation.cancel();
    };
  }, [route, stops, stop]);

  useEffect(
    () => () => {
      const current = state.current;
      if (current && "animation" in current) current.animation.cancel();
    },
    [],
  );

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={ref}
      className="board__car"
      src="/pictures/car.svg"
      alt=""
      aria-hidden="true"
      width={CAR_SIZE}
      height={CAR_SIZE}
      draggable={false}
      data-testid="board-car"
      data-stop={stop}
    />
  );
}
