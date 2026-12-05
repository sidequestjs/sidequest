import { describe, expect, it } from "vitest";
import { formatDate } from "./format-date";

describe("formatDate", () => {
  const now = new Date("2026-12-05T12:00:00Z");

  it.each([
    [-10_000, "Just now"],
    [-60_000, "1 minute ago"],
    [-300_000, "5 minutes ago"],
    [-3_600_000, "1 hour ago"],
    [-7_200_000, "2 hours ago"],
    [10_000, "In less than a minute"],
    [60_000, "in 1 minute"],
    [1_800_000, "in 30 minutes"],
    [7_200_000, "in 2 hours"],
    [0, "Just now"],
  ])("formats an offset of %s milliseconds", (offset, expected) => {
    const date = new Date(now.getTime() + offset);

    expect(formatDate(date, now)).toBe(expected);
  });

  it("formats older dates as absolute timestamps", () => {
    const date = new Date("2026-12-01T10:30:00Z");

    expect(formatDate(date, now)).toBe("Dec 1, 2026, 10:30 AM UTC");
  });

  it("formats distant future dates as absolute timestamps", () => {
    const date = new Date("2026-12-10T10:30:00Z");

    expect(formatDate(date, now)).toBe("Dec 10, 2026, 10:30 AM UTC");
  });

  it.each([null, undefined, new Date(NaN)])("handles unavailable or invalid dates", (date) => {
    expect(formatDate(date, now)).toBe("-");
  });
});
