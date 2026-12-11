// Moods a place offers when the live map check fails or is incomplete: its known type still counts.
import { describe, expect, it } from "vitest";
import { withPlaceHints } from "../src/lib/moods";

describe("withPlaceHints", () => {
  it("keeps Beach for a coastal town when the map check found nothing", () => {
    expect(withPlaceHints("Gokarna", null)).toContain("beach");
    expect(withPlaceHints("Varkala", ["slow-food", "sights", "shopping"])).toContain("beach");
  });
  it("gives Hills to a hill station and no Beach", () => {
    const m = withPlaceHints("Munnar Hills", null);
    expect(m).toContain("hills");
    expect(m).not.toContain("beach");
  });
  it("adds what the map check found", () => {
    expect(withPlaceHints("Somewhere", ["slow-food", "sights", "shopping", "beach"])).toContain("beach");
    expect(withPlaceHints("Somewhere", null)).toEqual(["slow-food", "sights", "shopping"]);
  });
  it("ignores a misleading map count for places whose type is known", () => {
    const all = ["slow-food", "sights", "shopping", "beach", "hills", "heritage", "nightlife"] as const;
    expect(withPlaceHints("London", [...all])).not.toContain("beach");
    expect(withPlaceHints("Kyoto", [...all])).not.toContain("beach");
    expect(withPlaceHints("Rishikesh", [...all])).not.toContain("beach");
    expect(withPlaceHints("Bangkok", [...all])).not.toContain("hills");
    expect(withPlaceHints("Udaipur", null)).toContain("heritage");
    expect(withPlaceHints("Udaipur", null)).not.toContain("beach");
  });
  it("a plain city still gets forts and hills the map check finds", () => {
    expect(withPlaceHints("Pune", ["slow-food", "sights", "shopping", "heritage", "hills"])).toEqual(expect.arrayContaining(["heritage", "hills", "nightlife"]));
  });
});

