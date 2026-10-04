import { ArrowLeft } from "lucide-react";
import "./_group.css";

const slotRooms = [
  { id: "afterburn", title: "Neon Afterburn", subtitle: "01 / IGNITION", feature: "Expanding-wild free spins", tagline: "BURN BRIGHT", accent: "#ff5b8d" },
  { id: "tidal-vault", title: "Tidal Vault", subtitle: "02 / DEEP CURRENT", feature: "Three protocol-random treasure reveals", tagline: "DIVE DEEP", accent: "#63d9dc" },
  { id: "sunforge", title: "Sunforge Reels", subtitle: "03 / SOLAR FLARE", feature: "Expanded-reel bonus spins", tagline: "FORGE YOUR FATE", accent: "#ffc66b" },
  { id: "chronodrift", title: "Chronodrift", subtitle: "04 / TIME SLIP", feature: "Three multiplier-step free spins", tagline: "BEND THE MOMENT", accent: "#a99aff" },
  { id: "jadefire-fortune", title: "Jadefire Fortune", subtitle: "05 / GREEN EMBER", feature: "Free-spin chain with retriggers", tagline: "FOLLOW THE EMBER", accent: "#b5db79" },
] as const;

export function Current() {
  return (
    <main className="casino-modern-page">
      <section
        id="slot-rooms"
        className="casino-slot-collection"
        aria-labelledby="casino-slot-collection-title"
      >
        <div className="casino-slot-collection-heading">
          <div>
            <span className="modern-eyebrow">JASON ORIGINALS / FIVE REEL WORLDS</span>
            <h2 id="casino-slot-collection-title">
              Choose your
              <br />
              <em>slot room.</em>
            </h2>
          </div>
          <p>Five distinct worlds, one verified spin at a time. Select a room to open its reels.</p>
        </div>
        <div className="casino-slot-room-grid">
          {slotRooms.map((room) => (
            <a
              key={room.id}
              href={`/casino/slots?game=${room.id}`}
              className="casino-slot-room"
              style={{ "--slot-room-accent": room.accent } as React.CSSProperties}
              aria-label={`${room.title}: ${room.feature}. Open slot room.`}
            >
              <span className="casino-slot-room-top">
                <small>{room.subtitle}</small>
                <span aria-hidden="true">
                  <ArrowLeft size={13} className="rotate-180" />
                </span>
              </span>
              <span className="casino-slot-room-title">{room.title}</span>
              <span className="casino-slot-room-feature">{room.feature}</span>
              <span className="casino-slot-room-tagline">{room.tagline}</span>
            </a>
          ))}
        </div>
      </section>
    </main>
  );
}