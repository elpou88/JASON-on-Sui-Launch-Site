import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MessageCircle, Radio, Send, ShieldCheck } from 'lucide-react';
import { displayTokenSymbol } from '@/lib/brand';

type LiveCasinoChatProps = {
  network: string;
  asset: 'SUI' | 'JASON';
  walletAddress?: string;
};

type LiveChatMessage = {
  id: string;
  walletAddress: string | null;
  displayName: string;
  message: string;
  createdAt: string;
};

const chatPollMs = 5_000;

function compactAddress(address?: string | null) {
  if (!address) return 'Guest signal';
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

function defaultCallsign(walletAddress?: string) {
  return walletAddress ? `PLAYER-${walletAddress.slice(-4).toUpperCase()}` : 'GUEST';
}

function formatChatTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'JUST NOW';
  return new Intl.DateTimeFormat('en', { hour: '2-digit', minute: '2-digit' }).format(date);
}

export function LiveCasinoChat({ network, asset, walletAddress }: LiveCasinoChatProps) {
  const [messages, setMessages] = useState<LiveChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [callsign, setCallsign] = useState(() => {
    if (typeof window === 'undefined') return '';
    return window.localStorage.getItem('jason-casino-chat-callsign') || '';
  });
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const streamRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const activeCallsign = callsign.trim() || defaultCallsign(walletAddress);
  const scopeLabel = `${network.toUpperCase()} / ${displayTokenSymbol(asset)}`;
  const statusLabel = lastSyncedAt ? `LIVE · SYNCED ${formatChatTime(new Date(lastSyncedAt).toISOString())}` : 'CONNECTING TO LIVE ROOM';
  const canSend = Boolean(draft.trim() && activeCallsign.length >= 2 && !sending);

  const refreshMessages = useCallback(async () => {
    if (!network) return;
    try {
      const response = await fetch(
        `${import.meta.env.BASE_URL}api/casino/chat?network=${encodeURIComponent(network)}&asset=${encodeURIComponent(asset)}`,
        { cache: 'no-store' },
      );
      const payload = await response.json() as { messages?: LiveChatMessage[]; error?: string };
      if (!response.ok || !Array.isArray(payload.messages)) {
        throw new Error(payload.error || 'The live room is unavailable.');
      }
      setMessages(payload.messages);
      setLastSyncedAt(Date.now());
      setError(null);
    } catch (refreshError) {
      setError(refreshError instanceof Error ? refreshError.message : 'The live room is unavailable.');
    } finally {
      setLoading(false);
    }
  }, [asset, network]);

  useEffect(() => {
    void refreshMessages();
    const interval = window.setInterval(() => void refreshMessages(), chatPollMs);
    return () => window.clearInterval(interval);
  }, [refreshMessages]);

  useEffect(() => {
    if (typeof window !== 'undefined' && callsign.trim()) {
      window.localStorage.setItem('jason-casino-chat-callsign', callsign.trim());
    }
  }, [callsign]);

  useEffect(() => {
    const stream = streamRef.current;
    if (!stream) return;
    const distanceFromBottom = stream.scrollHeight - stream.scrollTop - stream.clientHeight;
    // Never call scrollIntoView here: on a short/non-overflowing stream it can
    // move the document itself while the user is reading another lobby section.
    if (distanceFromBottom <= 48) {
      stream.scrollTop = stream.scrollHeight;
    }
  }, [messages]);

  const roomHint = useMemo(
    () => walletAddress ? `Posting as ${compactAddress(walletAddress)}` : 'Connect a wallet to attach your signal',
    [walletAddress],
  );

  const submitMessage = async () => {
    const message = draft.trim();
    const name = activeCallsign.trim();
    if (!message || !name || sending) return;
    setSending(true);
    setError(null);
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}api/casino/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          network,
          asset,
          walletAddress: walletAddress || '',
          displayName: name,
          message,
        }),
      });
      const payload = await response.json() as { message?: LiveChatMessage; error?: string };
      if (!response.ok || !payload.message) {
        throw new Error(payload.error || 'The message could not be sent.');
      }
      setMessages((current) => [...current.filter((entry) => entry.id !== payload.message?.id), payload.message as LiveChatMessage].slice(-60));
      setDraft('');
      setLastSyncedAt(Date.now());
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : 'The message could not be sent.');
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="casino-live-chat" aria-label="Live casino chat">
      <div className="casino-live-chat-header">
        <div className="casino-live-chat-title">
          <span className="casino-live-chat-icon" aria-hidden="true"><MessageCircle size={17} /></span>
          <div>
            <span className="mono casino-live-chat-kicker">THE FLOOR / LIVE CHAT</span>
            <h4 className="display">TALK YOUR PLAY</h4>
          </div>
        </div>
        <div className="casino-live-chat-status mono">
          <span className="casino-live-chat-pulse" aria-hidden="true" />
          <span>{statusLabel}</span>
        </div>
      </div>

      <div className="casino-live-chat-meta">
        <span className="mono"><Radio size={12} /> ROOM / {scopeLabel}</span>
        <span className="mono"><ShieldCheck size={12} /> PUBLIC SIGNAL</span>
      </div>

       <div ref={streamRef} className="casino-live-chat-stream" aria-live="polite" aria-busy={loading}>
        {loading && !messages.length && <p className="casino-live-chat-empty mono">TUNING INTO THE FLOOR…</p>}
        {!loading && !messages.length && <div className="casino-live-chat-empty"><strong>NO SIGNALS YET</strong><span>Drop the first message and set the room tone.</span></div>}
        {messages.map((entry) => {
          const mine = Boolean(walletAddress && entry.walletAddress && entry.walletAddress.toLowerCase() === walletAddress.toLowerCase());
          return (
            <article className={`casino-live-chat-message ${mine ? 'is-mine' : ''}`} key={entry.id}>
              <div className="casino-live-chat-message-top">
                <strong>{entry.displayName}</strong>
                <span className="mono">{formatChatTime(entry.createdAt)}</span>
              </div>
              <p>{entry.message}</p>
              <small className="mono">{entry.walletAddress ? compactAddress(entry.walletAddress) : 'GUEST SIGNAL'}</small>
            </article>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {error && <p className="casino-live-chat-error" role="status">{error}</p>}

      <div className="casino-live-chat-compose">
        <div className="casino-live-chat-compose-top">
          <label>
            <span className="mono">CALLSIGN</span>
            <input
              value={callsign}
              maxLength={24}
              onChange={(event) => setCallsign(event.target.value.replace(/[^a-zA-Z0-9 _.-]/g, '').slice(0, 24))}
              placeholder={defaultCallsign(walletAddress)}
              aria-label="Chat callsign"
            />
          </label>
          <span className="mono casino-live-chat-identity">{roomHint}</span>
        </div>
        <div className="casino-live-chat-input-row">
          <textarea
            value={draft}
            maxLength={280}
            rows={2}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                void submitMessage();
              }
            }}
            placeholder="Say something to the floor…"
            aria-label="Chat message"
          />
          <button type="button" onClick={() => void submitMessage()} disabled={!canSend} aria-label="Send chat message">
            <Send size={16} />
            <span className="mono">SEND</span>
          </button>
        </div>
        <div className="casino-live-chat-compose-footer mono">
          <span>ENTER TO SEND · SHIFT + ENTER FOR A NEW LINE</span>
          <span>{draft.length}/280</span>
        </div>
      </div>
    </section>
  );
}