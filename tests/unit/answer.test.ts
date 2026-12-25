import { describe, expect, it } from "vitest";
import { answerTones } from "@/components/answer";
import { getSample } from "@/lib/samples";

const { checks } = getSample("transformer");
const tonesOf = (id: string) => Object.values(answerTones(checks.find((check) => check.id === id)!));

describe("answerTones", () => {
  it.each([
    ["chk_1", ["good", "good", "good"]],
    ["chk_2", ["problem", "neutral", "neutral"]],
    ["chk_4", ["good", "good", "problem"]],
    ["chk_5", ["good", "good", "problem"]],
    ["chk_6", ["good", "good", "neutral"]],
    ["chk_8", ["good", "good", "neutral"]],
    ["chk_9", ["neutral", "neutral", "neutral"]],
    ["chk_10", ["neutral", "neutral", "neutral"]],
  ])("%s", (id, tones) => expect(tonesOf(id)).toEqual(tones));
  it("a differing field is a problem", () => expect(tonesOf("chk_3")[1]).toBe("problem"));
});
