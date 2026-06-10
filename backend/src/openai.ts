import OpenAI from "openai";
import { config } from "./config";

export const openai = new OpenAI({ apiKey: config.openaiApiKey });

export async function embed(text: string): Promise<number[]> {
  const r = await openai.embeddings.create({
    model: config.embedModel,
    input: text.slice(0, 8000),
  });
  return r.data[0].embedding;
}
