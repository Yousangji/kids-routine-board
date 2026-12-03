import { describe, expect, it, vi } from "vitest";
import { CHEER_AFTER_S, createBoardSounds, STAMP_LANDS_AFTER_S } from "./boardSounds";

const NOW = 10;

/** Stands in for the browser's audio graph: it records when each sound source is told to start. */
function fakeAudio(initialState: "running" | "suspended" | "interrupted" = "running") {
  const starts: number[] = [];
  const ignore = () => undefined;
  const param = () => ({ value: 0, setValueAtTime: ignore, linearRampToValueAtTime: ignore, exponentialRampToValueAtTime: ignore });
  const node = () => ({
    connect: <T>(next: T) => next,
    start: (when = 0) => void starts.push(when),
    stop: ignore,
    frequency: param(),
    gain: param(),
    Q: param(),
    pan: param(),
    type: "",
    buffer: null,
  });
  const context = {
    currentTime: NOW,
    sampleRate: 8000,
    state: initialState as string,
    destination: node(),
    resume: vi.fn(async () => {
      context.state = "running";
    }),
    createOscillator: node,
    createGain: node,
    createBiquadFilter: node,
    createBufferSource: node,
    createDynamicsCompressor: node,
    createBuffer: (channels: number, length: number) => {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { getChannelData: (channel: number) => data[channel] };
    },
  };
  const create = vi.fn(() => context as unknown as AudioContext);
  return { context, create, starts };
}

describe("board sounds", () => {
  it("opens the audio output at the first sound, not before, and keeps using it", () => {
    const audio = fakeAudio();
    const sut = createBoardSounds(audio.create);
    expect(audio.create).not.toHaveBeenCalled();

    sut.play("stamp");
    sut.play("stamp");

    expect(audio.create).toHaveBeenCalledTimes(1);
  });

  it("wakes an audio output the browser has put to sleep", () => {
    const audio = fakeAudio("suspended");
    const sut = createBoardSounds(audio.create);

    sut.play("stamp");

    expect(audio.context.resume).toHaveBeenCalledTimes(1);
  });

  it("wakes an audio output that iOS interrupted while the board was in the background", () => {
    const audio = fakeAudio("interrupted");
    const sut = createBoardSounds(audio.create);

    sut.play("stamp");

    expect(audio.context.resume).toHaveBeenCalledTimes(1);
  });

  it("makes the clapping once and plays the same clapping again the next time", () => {
    const audio = fakeAudio();
    const createBuffer = vi.spyOn(audio.context, "createBuffer");
    const sut = createBoardSounds(audio.create);

    sut.play("cheer");
    sut.play("cheer");

    expect(createBuffer).toHaveBeenCalledTimes(1);
  });

  it("stays quiet and reports when a sound cannot be built, instead of failing the press", () => {
    const audio = fakeAudio();
    audio.context.createOscillator = () => {
      throw new Error("audio session gone");
    };
    const report = vi.fn();
    const sut = createBoardSounds(audio.create, report);

    expect(() => sut.play("stamp")).not.toThrow();
    expect(report).toHaveBeenCalledTimes(1);
  });

  it("sounds the thump when the stamp lands on the card, not when the finger does", () => {
    const audio = fakeAudio();
    const sut = createBoardSounds(audio.create);

    sut.play("stamp");

    expect(audio.starts.length).toBeGreaterThan(0);
    expect(Math.min(...audio.starts)).toBeCloseTo(NOW + STAMP_LANDS_AFTER_S);
  });

  it("starts the clapping and cheering after the thump", () => {
    const audio = fakeAudio();
    const sut = createBoardSounds(audio.create);

    sut.play("cheer");

    expect(audio.starts.length).toBeGreaterThan(0);
    expect(Math.min(...audio.starts)).toBeCloseTo(NOW + CHEER_AFTER_S);
    expect(CHEER_AFTER_S).toBeGreaterThan(STAMP_LANDS_AFTER_S);
  });

  it("stays quiet and reports once when the device cannot make sound", () => {
    const report = vi.fn();
    const sut = createBoardSounds(() => {
      throw new Error("no audio here");
    }, report);

    expect(() => {
      sut.play("stamp");
      sut.play("cheer");
    }).not.toThrow();
    expect(report).toHaveBeenCalledTimes(1);
  });
});
