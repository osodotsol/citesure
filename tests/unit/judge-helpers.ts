import { ModelHealth, type GeminiContext } from "@/lib/gemini";

export type SentRequest = { model: string; system: string; input: string };

/** A fake Gemini: `replies` are used in order; a number is an HTTP error status. */
export function fakeGemini(replies: (unknown | number)[]) {
  const sent: SentRequest[] = [];
  const context: GeminiContext = {
    env: { GEMINI_API_KEY: "test-key", GEMINI_MODELS: "gemini-a" },
    busyBackoffMs: [],
    health: new ModelHealth(),
    fetchImpl: async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      sent.push({ model: body.model, system: body.system_instruction, input: body.input });
      const reply = replies[sent.length - 1];
      if (reply === undefined) throw new Error("unexpected request");
      if (typeof reply === "number") return new Response("{}", { status: reply });
      const text = typeof reply === "string" ? reply : JSON.stringify(reply);
      return Response.json({
        status: "completed",
        steps: [{ type: "model_output", content: [{ type: "text", text }] }],
      });
    },
  };
  return { sent, context };
}
