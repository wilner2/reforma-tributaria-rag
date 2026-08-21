import { config } from '../config.js';

interface OllamaChatResponse {
  message: { role: string; content: string };
}

export async function chat(prompt: string, formato?: 'json'): Promise<string> {
  const response = await fetch(`${config.ollamaUrl}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model: config.ollamaChatModel,
      messages: [{ role: 'user', content: prompt }],
      stream: false,
      format: formato,
    }),
  });

  if (!response.ok) {
    throw new Error(`ollama respondeu ${response.status}: ${await response.text()}`);
  }

  const body = (await response.json()) as OllamaChatResponse;
  return body.message.content;
}
