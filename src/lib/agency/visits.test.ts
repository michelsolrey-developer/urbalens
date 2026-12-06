import { describe, expect, it } from "vitest";
import { availableDays, DEFAULT_VISIT_SETTINGS } from "./visits-core";

// Lunes 7 de diciembre de 2026, 10:00 en Madrid (09:00 UTC).
const now = new Date("2026-12-07T09:00:00Z");
const at = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+01:00`).toISOString();

describe("visitas en jornadas", () => {
  it("ofrece días laborables, de 17 a 20 h, cada 20 minutos, en hora de Madrid", () => {
    const days = availableDays({ settings: DEFAULT_VISIT_SETTINGS, now, takenAgency: [], takenAsset: [], maxDays: 5 });
    expect(days.map((d) => d.day)).toEqual(["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11"]);
    expect(days[0].slots[0]).toBe(at("2026-12-07", "17:00"));
    expect(days[0].slots).not.toContain(at("2026-12-07", "20:00"));
  });
  it("agrupa: primero el día que ya tiene visitas a este inmueble, con los huecos pegados", () => {
    const booked = at("2026-12-10", "17:40");
    const days = availableDays({ settings: DEFAULT_VISIT_SETTINGS, now, takenAgency: [booked], takenAsset: [booked] });
    expect(days[0]).toMatchObject({ day: "2026-12-10", grouped: true });
    expect(days[0].slots).not.toContain(booked);
    expect(days[0].slots).toContain(at("2026-12-10", "17:20"));
    expect(days[0].slots).toContain(at("2026-12-10", "18:00"));
  });
  it("respeta el máximo de visitas por día, la antelación mínima y los fines de semana", () => {
    const full = ["17:00", "17:20", "17:40", "18:00", "18:20", "18:40"].map((h) => at("2026-12-08", h));
    const days = availableDays({ settings: DEFAULT_VISIT_SETTINGS, now: new Date("2026-12-07T15:30:00Z"), takenAgency: full, takenAsset: [], maxDays: 10 });
    expect(days.find((d) => d.day === "2026-12-08")).toBeUndefined();
    expect(days[0].slots[0]).toBe(at("2026-12-07", "18:40"));
    expect(days.some((d) => d.weekday >= 6)).toBe(false);
  });
});
