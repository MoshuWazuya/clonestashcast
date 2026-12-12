import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport } from 'ai';
import { useState, useRef, useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import {
  MessageCircle,
  X,
  Send,
  Bot,
  User,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import { CHAT_COPY } from '@/config/stashcast-config';

const LANDING_ROUTES = new Set(['/', '/landing-page1']);

function renderInlineBold(text) {
  const segments = String(text || '').split(/(\*\*[^*]+\*\*)/g);
  return segments.map((seg, idx) => {
    if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
      return (
        <strong key={idx} className="font-semibold">
          {seg.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{seg}</span>;
  });
}

function FormattedMessage({ text }) {
  const lines = String(text || '').split(/\r?\n/);

  return (
    <div className="space-y-1.5">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) {
          return <div key={idx} className="h-1" />;
        }

        const bulletMatch = line.match(/^[-*•]\s+(.*)$/);
        if (bulletMatch) {
          return (
            <div key={idx} className="flex items-start gap-1.5 pl-1">
              <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-current opacity-60 shrink-0" />
              <span>{renderInlineBold(bulletMatch[1])}</span>
            </div>
          );
        }

        const orderedMatch = line.match(/^(\d+[.)])\s+(.*)$/);
        if (orderedMatch) {
          return (
            <div key={idx} className="flex items-start gap-1.5 pl-1">
              <span className="font-semibold opacity-80 shrink-0">
                {orderedMatch[1]}
              </span>
              <span>{renderInlineBold(orderedMatch[2])}</span>
            </div>
          );
        }

        const headingMatch = line.match(/^#{1,3}\s+(.*)$/);
        if (headingMatch) {
          return (
            <div key={idx} className="font-semibold pt-0.5">
              {renderInlineBold(headingMatch[1])}
            </div>
          );
        }

        return <p key={idx}>{renderInlineBold(line)}</p>;
      })}
    </div>
  );
}

export default function AIChatBubble() {
  const { pathname } = useLocation();
  if (LANDING_ROUTES.has(pathname)) {
    return null;
  }
  return <AIChatBubblePanel />;
}

function AIChatBubblePanel() {
  const [isOpen, setIsOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [mlStatus, setMlStatus] = useState('checking'); // 'checking' | 'online' | 'offline'
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  const transport = useMemo(
    () => new DefaultChatTransport({ api: '/api/chat' }),
    [],
  );

  const { messages, sendMessage, status, error, setMessages } = useChat({
    transport,
  });

  const isLoading = status === 'submitted' || status === 'streaming';

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages]);

  // Focus input & check ML service health when chat opens
  useEffect(() => {
    if (!isOpen) return;
    if (inputRef.current) {
      inputRef.current.focus();
    }

    const controller = new AbortController();
    setMlStatus('checking');
    fetch('/api/ml/health', { signal: controller.signal })
      .then((res) => setMlStatus(res.ok ? 'online' : 'offline'))
      .catch((err) => {
        if (err.name !== 'AbortError') setMlStatus('offline');
      });

    return () => controller.abort();
  }, [isOpen]);

  const handleSend = async (rawText) => {
    const trimmed = String(rawText || '').trim();
    if (!trimmed || isLoading) return;
    setChatInput('');
    await sendMessage({ text: trimmed });
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    handleSend(chatInput);
  };

  const lastMessage = messages[messages.length - 1];
  const hasAssistantText =
    lastMessage?.role === 'assistant' &&
    lastMessage.parts?.some((p) => p.type === 'text' && p.text?.trim());

  return (
    <>
      {/* Floating Chat Window */}
      <div
        className={`fixed bottom-24 right-6 z-50 transition-all duration-300 ease-in-out ${
          isOpen
            ? 'opacity-100 scale-100 translate-y-0'
            : 'opacity-0 scale-95 translate-y-4 pointer-events-none'
        }`}
      >
        <div className="w-[380px] max-w-[calc(100vw-3rem)] h-[520px] max-h-[calc(100vh-8rem)] bg-card border border-border rounded-2xl shadow-2xl flex flex-col overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4 bg-black text-primary-foreground">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-sm">{CHAT_COPY.title}</h3>
                {mlStatus !== 'checking' && (
                  <span
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] bg-white/10"
                    title={
                      mlStatus === 'online'
                        ? 'Python ML forecasting engine connected'
                        : 'Python ML engine offline (start with pnpm dev)'
                    }
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        mlStatus === 'online' ? 'bg-emerald-400' : 'bg-amber-400'
                      }`}
                    />
                    {mlStatus === 'online' ? 'ML Online' : 'ML Offline'}
                  </span>
                )}
              </div>
              <p className="text-xs opacity-80">{CHAT_COPY.subtitle}</p>
            </div>
            <div className="flex items-center gap-1">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMessages([])}
                  disabled={isLoading}
                  className="w-8 h-8 rounded-full hover:bg-primary-foreground/20 flex items-center justify-center transition-colors disabled:opacity-40"
                  aria-label="Clear conversation"
                  title="Clear conversation"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-primary-foreground/20 flex items-center justify-center transition-colors"
                aria-label="Close chat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages Area */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 bg-background">
            {messages.length === 0 && (
              <div className="flex flex-col items-center justify-center h-full text-center space-y-3 px-4">
                <h4 className="font-semibold text-foreground text-sm">
                  {CHAT_COPY.greetingTitle}
                </h4>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {CHAT_COPY.greetingSubtitle}
                </p>
                <div className="grid grid-cols-1 gap-2 w-full mt-2">
                  {CHAT_COPY.quickPrompts.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      disabled={isLoading}
                      onClick={() => handleSend(suggestion)}
                      className="text-xs text-left px-3 py-2 rounded-lg border border-border hover:bg-accent hover:text-accent-foreground transition-colors text-muted-foreground disabled:opacity-50"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((message) => {
              const textParts =
                message.parts?.filter((part) => part.type === 'text') || [];
              const pendingToolParts =
                message.parts?.filter(
                  (part) =>
                    part.type?.startsWith('tool-') &&
                    part.state !== 'output-available',
                ) || [];

              if (
                message.role === 'assistant' &&
                textParts.length === 0 &&
                pendingToolParts.length === 0 &&
                !message.content
              ) {
                return null;
              }

              return (
                <div
                  key={message.id}
                  className={`flex gap-2.5 ${
                    message.role === 'user' ? 'justify-end' : 'justify-start'
                  }`}
                >
                  {message.role === 'assistant' && (
                    <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
                      <Bot className="w-4 h-4 text-primary" />
                    </div>
                  )}
                  <div
                    className={`max-w-[78%] px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed ${
                      message.role === 'user'
                        ? 'bg-black text-primary-foreground rounded-br-md'
                        : 'bg-muted text-foreground rounded-bl-md'
                    }`}
                  >
                    {pendingToolParts.length > 0 && (
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>Running ML product forecast...</span>
                      </div>
                    )}
                    {textParts.length > 0 ? (
                      textParts.map((part, i) =>
                        message.role === 'assistant' ? (
                          <FormattedMessage key={i} text={part.text} />
                        ) : (
                          <span key={i}>{part.text}</span>
                        ),
                      )
                    ) : message.content ? (
                      message.role === 'assistant' ? (
                        <FormattedMessage text={message.content} />
                      ) : (
                        <span>{message.content}</span>
                      )
                    ) : null}
                  </div>
                  {message.role === 'user' && (
                    <div className="w-7 h-7 rounded-full bg-secondary flex items-center justify-center shrink-0 mt-0.5">
                      <User className="w-4 h-4 text-secondary-foreground" />
                    </div>
                  )}
                </div>
              );
            })}

            {isLoading && !hasAssistantText && (
              <div className="flex gap-2.5 justify-start">
                <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4 text-primary" />
                </div>
                <div className="bg-muted px-4 py-2.5 rounded-2xl rounded-bl-md">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Checking live ML forecasts...</span>
                  </div>
                </div>
              </div>
            )}

            {error && (
              <div className="mx-2 px-3 py-2 bg-destructive/10 text-destructive text-xs rounded-lg">
                {error.message || 'Something went wrong. Please try again.'}
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input Area */}
          <form
            onSubmit={handleFormSubmit}
            className="px-4 py-3 border-t border-border bg-card flex items-center gap-2"
          >
            <input
              ref={inputRef}
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={CHAT_COPY.inputPlaceholder}
              disabled={isLoading}
              className="flex-1 bg-muted text-foreground text-sm px-4 py-2.5 rounded-xl border-none outline-none focus:ring-2 focus:ring-primary/30 placeholder:text-muted-foreground disabled:opacity-50 transition"
            />
            <button
              type="submit"
              disabled={isLoading || !chatInput.trim()}
              className="w-9 h-9 rounded-xl bg-black text-primary-foreground flex items-center justify-center hover:bg-primary/90 disabled:opacity-40 transition-colors shrink-0"
              aria-label="Send message"
            >
              {isLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </button>
          </form>
        </div>
      </div>

      {/* Floating Action Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full shadow-lg flex items-center justify-center transition-all duration-300 hover:scale-110 active:scale-95 ${
          isOpen
            ? 'bg-muted text-muted-foreground rotate-0'
            : 'bg-black text-primary-foreground rotate-0'
        }`}
        aria-label={isOpen ? 'Close AI chat' : 'Open AI chat'}
      >
        {isOpen ? (
          <X className="w-6 h-6" />
        ) : (
          <MessageCircle className="w-6 h-6" />
        )}
      </button>
    </>
  );
}
