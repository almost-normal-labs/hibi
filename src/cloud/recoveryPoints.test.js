import { describe, expect, it } from "vitest";
import { collectRecoveryPoints, isCloudRecoveryPoint } from "./recoveryPoints.js";

const cloudPoint = { id: "cloud", source: "encrypted-cloud-snapshot", capturedAt: "2026-10-20T10:00:00.000Z" };
const devicePoint = { id: "device", source: "automatic-local", capturedAt: "2026-10-21T10:00:00.000Z" };
const fail = async () => {
  throw new Error("offline");
};

describe("recovery points", () => {
  it("lists the copies of both places, newest first", async () => {
    await expect(
      collectRecoveryPoints(
        async () => [cloudPoint],
        async () => [devicePoint],
      ),
    ).resolves.toEqual({ points: [devicePoint, cloudPoint], unavailable: [] });
  });

  it("names the place that failed and keeps the copies of the other", async () => {
    await expect(collectRecoveryPoints(fail, async () => [devicePoint])).resolves.toEqual({
      points: [devicePoint],
      unavailable: ["cloud"],
    });
    await expect(collectRecoveryPoints(async () => [cloudPoint], fail)).resolves.toEqual({
      points: [cloudPoint],
      unavailable: ["device"],
    });
    await expect(collectRecoveryPoints(fail, fail)).resolves.toEqual({
      points: [],
      unavailable: ["cloud", "device"],
    });
  });

  it("tells cloud copies from the ones on this device", () => {
    expect(isCloudRecoveryPoint(cloudPoint)).toBe(true);
    expect(isCloudRecoveryPoint({ source: "cloud-snapshot" })).toBe(true);
    expect(isCloudRecoveryPoint(devicePoint)).toBe(false);
  });
});
