import { createAuthedSupabaseClient } from '@/integrations/supabase/client';

export interface TuffyChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface TuffyChatReply {
  reply: string;
  source: string;
  marketUpdatedAt: string;
}

export async function sendTuffyMessage(
  messages: TuffyChatMessage[],
  getValidToken: () => Promise<string | null>,
): Promise<TuffyChatReply> {
  const token = await getValidToken();
  if (!token) throw new Error('Votre session a expiré. Reconnectez-vous puis réessayez.');

  const client = createAuthedSupabaseClient(token);
  const { data, error } = await client.functions.invoke<TuffyChatReply>('tuffy-chat', {
    body: { messages },
  });

  if (error) {
    const context = (error as { context?: unknown }).context;
    if (context instanceof Response) {
      const payload = await context.json().catch(() => null);
      if (payload?.error) throw new Error(payload.error);
    }
    if (error.message.includes('Failed to send a request to the Edge Function')) {
      throw new Error('Tuffy AI is not deployed yet. Follow the setup steps in supabase/functions/README.md.');
    }
    throw new Error(error.message || 'Impossible de joindre Tuffy AI.');
  }

  if (!data?.reply) throw new Error('Tuffy AI a renvoyé une réponse vide. Réessayez.');
  return data;
}
