import { describe, expect, it } from "vitest";
import { createGroupSchema, profileUpdateSchema, sendMessageSchema } from "../server/schemas";

describe("Nexa Chat input validation", () => {
  it("accepts a safe public profile", () => {
    const profile = profileUpdateSchema.parse({
      username: "nexa_user",
      displayName: "Nexa User",
      bio: "التواصل بوضوح واحترام.",
    });

    expect(profile.username).toBe("nexa_user");
  });

  it("rejects unsafe usernames and empty messages", () => {
    expect(() => profileUpdateSchema.parse({ username: "name with spaces" })).toThrow();
    expect(() => sendMessageSchema.parse({ conversationId: 3, content: "   " })).toThrow();
  });

  it("limits group membership in the initial release", () => {
    expect(() => createGroupSchema.parse({
      title: "فريق العمل",
      memberIds: Array.from({ length: 250 }, (_, index) => index + 1),
    })).toThrow();
  });
});
