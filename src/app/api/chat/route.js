import { openai } from "@ai-sdk/openai";
import { streamText, convertToModelMessages } from "ai";

export const maxDuration = 30;

export async function POST(req) {
  try {
    const { messages } = await req.json();

    // Convert the client-side UI messages into the standard model format
    const modelMessages = await convertToModelMessages(messages);

    const result = streamText({
      model: openai("gpt-4o-mini"),
      messages: modelMessages,
      system: `You are StashCast AI, a helpful assistant for a supply chain and inventory management platform called StashCast. You help users with:

- Understanding how to use the platform (uploading records, viewing dashboards, managing products, kanban boards)
- Inventory management best practices
- Demand forecasting and data analysis
- Supply chain optimization tips
- Answering general questions about their data

Be concise, friendly, and professional. If you don't know something specific about the user's data, guide them to the relevant feature in the platform. Use bullet points and short paragraphs for readability.`,
    });

    return result.toUIMessageStreamResponse();
  } catch (error) {
    console.error("Error in chat API route:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}

