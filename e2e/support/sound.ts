import type { Page } from "@playwright/test";

/**
 * Listens to what the page sends to the speakers. Every node wired to an audio output is also wired to a
 * meter, and `loudest` reads the meter for a while, the way a level needle would be watched.
 */
export async function listenToSpeakers(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const meters = new Map<BaseAudioContext, AnalyserNode>();
    const connect = AudioNode.prototype.connect as (this: AudioNode, ...args: unknown[]) => unknown;
    AudioNode.prototype.connect = function (this: AudioNode, ...args: unknown[]) {
      const target = args[0];
      if (target instanceof AudioDestinationNode && !meters.has(this.context)) {
        const meter = this.context.createAnalyser();
        meter.fftSize = 2048;
        meters.set(this.context, meter);
        connect.call(this, meter);
      }
      return connect.apply(this, args);
    } as typeof AudioNode.prototype.connect;
    (window as unknown as { soundLevel: () => number }).soundLevel = () => {
      let peak = 0;
      for (const meter of meters.values()) {
        const samples = new Float32Array(meter.fftSize);
        meter.getFloatTimeDomainData(samples);
        for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
      }
      return peak;
    };
  });
}

/** The loudest level heard in each 100ms step over `seconds`, 0 (silence) to 1 (full scale). */
export async function hear(page: Page, seconds: number): Promise<readonly number[]> {
  const levels: number[] = [];
  for (let step = 0; step < seconds * 10; step += 1) {
    levels.push(await page.evaluate(() => (window as unknown as { soundLevel: () => number }).soundLevel()));
    await page.waitForTimeout(100);
  }
  return levels;
}
