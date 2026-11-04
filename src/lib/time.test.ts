import { describe, expect, it } from "vitest";
import { madridDay, madridDayStartIso, madridMonth, madridMonthsBack } from "./time";

describe("hora de Madrid", () => {
  it("el día y el mes cambian a medianoche de Madrid, no de UTC", () => {
    // 31 dic 23:30 UTC = 1 ene 00:30 en Madrid.
    expect(madridDay(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
    expect(madridMonth(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01");
    expect(madridMonth("2026-10-31T22:30:00Z")).toBe("2026-10");
  });
  it("las 00:00 de Madrid en invierno y en verano", () => {
    expect(madridDayStartIso("2026-11-01")).toBe("2026-10-31T23:00:00.000Z");
    expect(madridDayStartIso("2026-07-01")).toBe("2026-06-30T22:00:00.000Z");
  });
  it("los últimos meses", () => {
    const ms = madridMonthsBack(3, new Date("2027-01-01T00:30:00+01:00"));
    expect(ms.map((x) => x.key)).toEqual(["2026-11", "2026-12", "2027-01"]);
  });
});
