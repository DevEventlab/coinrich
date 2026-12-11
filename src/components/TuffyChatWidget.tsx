import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bot, Loader2, MessageCircle, Send, Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { sendTuffyMessage, type TuffyChatMessage } from '@/services/tuffyChatService';

type WidgetMessage = TuffyChatMessage & {
  id: string;
  source?: string;
  isError?: boolean;
};

const suggestedQuestions = ['Bitcoin outlook', 'How is the market today?'];

const TuffyChatWidget = () => {
  const location = useLocation();
  const { user, loading: authLoading, refreshToken } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<WidgetMessage[]>([]);
  const [isSending, setIsSending] = useState(false);
  const messageListRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const list = messageListRef.current;
    if (list) list.scrollTo({ top: list.scrollHeight, behavior: 'smooth' });
  }, [messages, isSending, isOpen]);

  if (location.pathname === '/auth') return null;

  const sendMessage = async (rawMessage = input) => {
    const content = rawMessage.trim();
    if (!content || isSending || !user) return;

    const userMessage: WidgetMessage = { id: crypto.randomUUID(), role: 'user', content };
    const conversation = [...messages, userMessage];
    setMessages(conversation);
    setInput('');
    setIsSending(true);

    try {
      const response = await sendTuffyMessage(
        conversation.slice(-12).map(({ role, content: messageContent }) => ({ role, content: messageContent })),
        refreshToken,
      );
      setMessages((current) => [...current, {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: response.reply,
        source: `${response.source} · ${new Date(response.marketUpdatedAt).toLocaleTimeString()}`,
      }]);
    } catch (error) {
      setMessages((current) => [...current, {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: error instanceof Error ? error.message : 'Tuffy AI is temporarily unavailable. Please try again.',
        isError: true,
      }]);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-[60] flex flex-col items-end gap-3">
      {isOpen && (
        <section role="dialog" aria-label="Chat with Tuffy AI" className="flex h-[min(70vh,36rem)] w-[calc(100vw-2.5rem)] flex-col overflow-hidden rounded-2xl border border-red-500/25 bg-[#0b0c10] shadow-2xl shadow-black/60 sm:w-96">
          <header className="flex items-center gap-3 border-b border-white/10 bg-gradient-to-r from-red-950/70 to-gray-900/90 p-4">
            <div className="rounded-xl bg-red-500/15 p-2 text-red-300"><Bot className="h-5 w-5" /></div>
            <div className="min-w-0 flex-1">
              <h2 className="font-semibold text-white">Tuffy AI</h2>
              <p className="flex items-center gap-1.5 text-xs text-gray-400"><Sparkles className="h-3 w-3 text-emerald-400" />Live CoinGecko market context</p>
            </div>
            <Button type="button" variant="ghost" size="icon" aria-label="Close Tuffy chat" onClick={() => setIsOpen(false)} className="h-8 w-8 text-gray-400 hover:text-white"><X className="h-4 w-4" /></Button>
          </header>

          <div ref={messageListRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
            {!messages.length && <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3 text-sm leading-6 text-gray-300">Ask Tuffy about crypto markets. Answers use live market data and are generated when you send a question.</div>}
            {!authLoading && !user && <div className="rounded-xl border border-amber-400/20 bg-amber-950/20 p-3 text-sm text-amber-100">Sign in to chat with Tuffy AI.<Link to="/auth" className="ml-2 font-semibold text-amber-300 underline underline-offset-2">Sign in</Link></div>}

            {messages.map((message) => (
              <div key={message.id} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-5 ${message.role === 'user' ? 'bg-red-600 text-white' : message.isError ? 'border border-red-400/20 bg-red-950/40 text-red-100' : 'border border-white/10 bg-white/[0.06] text-gray-100'}`}>
                  <p className="whitespace-pre-wrap break-words">{message.content}</p>
                  {message.source && <p className="mt-2 text-[10px] text-gray-400">Live source: {message.source}</p>}
                </div>
              </div>
            ))}
            {isSending && <div className="flex items-center gap-2 text-sm text-gray-400"><Loader2 className="h-4 w-4 animate-spin" />Tuffy is checking live market data…</div>}
          </div>

          {!messages.length && user && <div className="flex flex-wrap gap-2 px-4 pb-3">{suggestedQuestions.map((question) => <button key={question} type="button" disabled={isSending} onClick={() => void sendMessage(question)} className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-gray-300 transition hover:border-red-400/40 hover:text-white disabled:opacity-50">{question}</button>)}</div>}

          <form onSubmit={(event) => { event.preventDefault(); void sendMessage(); }} className="flex gap-2 border-t border-white/10 p-3">
            <Input value={input} onChange={(event) => setInput(event.target.value)} maxLength={2000} placeholder={user ? 'Ask about crypto…' : 'Sign in to ask Tuffy'} disabled={!user || authLoading || isSending} className="min-w-0 border-white/10 bg-white/5 text-white placeholder:text-gray-500" />
            <Button type="submit" aria-label="Send message to Tuffy" disabled={!user || authLoading || !input.trim() || isSending} className="shrink-0 bg-red-600 text-white hover:bg-red-500"><Send className="h-4 w-4" /></Button>
          </form>
        </section>
      )}

      <Button type="button" onClick={() => setIsOpen((open) => !open)} aria-label={isOpen ? 'Close Tuffy AI chat' : 'Open Tuffy AI chat'} aria-expanded={isOpen} className="h-14 rounded-full bg-gradient-to-r from-red-600 to-orange-600 px-5 text-white shadow-lg shadow-red-950/50 hover:from-red-500 hover:to-orange-500">
        {isOpen ? <X className="mr-2 h-5 w-5" /> : <MessageCircle className="mr-2 h-5 w-5" />}
        <span>{isOpen ? 'Close chat' : 'Ask Tuffy'}</span>
      </Button>
    </div>
  );
};

export default TuffyChatWidget;
