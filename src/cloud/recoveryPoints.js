const CLOUD_SOURCES = new Set(["cloud-snapshot", "encrypted-cloud-snapshot"]);

export function isCloudRecoveryPoint(point) {
  return CLOUD_SOURCES.has(point?.source);
}

/**
 * The recovery copies of both places, newest first. A place that could not be read is named in
 * `unavailable` ("cloud", "device"), so a failure never reads as «there are no copies».
 */
export async function collectRecoveryPoints(loadCloud, loadDevice) {
  const [cloud, device] = await Promise.allSettled([loadCloud(), loadDevice()]);
  return {
    points: [cloud, device]
      .flatMap((result) => (result.status === "fulfilled" ? result.value : []))
      .sort((left, right) => String(right.capturedAt).localeCompare(String(left.capturedAt))),
    unavailable: [
      ...(cloud.status === "rejected" ? ["cloud"] : []),
      ...(device.status === "rejected" ? ["device"] : []),
    ],
  };
}
