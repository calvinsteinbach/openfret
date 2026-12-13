import { describe, expect, it } from "vitest";
import { createMicPool } from "../../src/audio/Tuner";

const fakeStream = () => {
  const track = {
    readyState: "live",
    stop: () => (track.readyState = "ended"),
  };
  return { getTracks: () => [track], track } as unknown as MediaStream & {
    track: { readyState: string };
  };
};

describe("Gemeinsames Mikrofon der Stimmgeräte", () => {
  it("Umschalten innerhalb der Nachlaufzeit fragt das Mikrofon nicht neu an", async () => {
    let asks = 0;
    const timers: (() => void)[] = [];
    const pool = createMicPool(
      async () => (asks++, fakeStream()),
      (fn) => timers.push(fn),
    );
    const a = await pool.acquire({ audio: true });
    let closed = 0;
    pool.release(a, () => closed++);
    const b = await pool.acquire({ audio: true }); // anderes Stimmgerät übernimmt sofort
    timers.forEach((t) => t());
    expect(b).toBe(a);
    expect(asks).toBe(1);
    expect(closed).toBe(0);
    expect((a as ReturnType<typeof fakeStream>).track.readyState).toBe("live");
  });
  it("schließt nach der Nachlaufzeit, wenn niemand mehr zuhört, und öffnet danach neu", async () => {
    let asks = 0;
    const timers: (() => void)[] = [];
    const pool = createMicPool(
      async () => (asks++, fakeStream()),
      (fn) => timers.push(fn),
    );
    const a = await pool.acquire({ audio: true });
    let closed = 0;
    pool.release(a, () => closed++);
    timers.forEach((t) => t());
    expect(closed).toBe(1);
    expect((a as ReturnType<typeof fakeStream>).track.readyState).toBe("ended");
    const b = await pool.acquire({ audio: true });
    expect(b).not.toBe(a);
    expect(asks).toBe(2);
  });
  it("abgelehnte Freigabe zählt nicht als Benutzer", async () => {
    const timers: (() => void)[] = [];
    let fail = true;
    const pool = createMicPool(
      async () => {
        if (fail) throw new Error("verweigert");
        return fakeStream();
      },
      (fn) => timers.push(fn),
    );
    await expect(pool.acquire({ audio: true })).rejects.toThrow();
    fail = false;
    const s = await pool.acquire({ audio: true });
    let closed = 0;
    pool.release(s, () => closed++);
    timers.forEach((t) => t());
    expect(closed).toBe(1);
  });
});
