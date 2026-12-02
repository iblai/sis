import { describe, expect, it } from "vitest";
import { isEnrollmentStatus, isSeedSlug, RESIDENCE } from "../lib/sis/seed";

describe("the seed's guards", () => {
  it("knows the slugs the app seeds, country of residence included", () => {
    expect(isSeedSlug("grade_level")).toBe(true);
    expect(isSeedSlug(RESIDENCE)).toBe(true);
    expect(isSeedSlug("favourite_colour")).toBe(false);
  });

  it("knows the enrollment statuses", () => {
    expect(isEnrollmentStatus("graduated")).toBe(true);
    expect(isEnrollmentStatus("expelled")).toBe(false);
  });
});
