export interface ChatProvider {
  chat(prompt: string, formato?: 'json'): Promise<string>;
}
