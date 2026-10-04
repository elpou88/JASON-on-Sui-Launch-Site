import { ArrowLeft } from "lucide-react";
import type { CSSProperties } from "react";
import "./_group.css";
import "./Neon.css";

const slotRooms = [
  { id: "afterburn", title: "Neon Afterburn", subtitle: "01 / IGNITION", feature: "Expanding-wild free spins", tagline: "BURN BRIGHT", accent: "#ff5b8d" },
  { id: "tidal-vault", title: "Tidal Vault", subtitle: "02 / DEEP CURRENT", feature: "Three protocol-random treasure reveals", tagline: "DIVE DEEP", accent: "#63d9dc" },
  { id: "sunforge", title: "Sunforge Reels", subtitle: "03 / SOLAR FLARE", feature: "Expanded-reel bonus spins", tagline: "FORGE YOUR FATE", accent: "#ffc66b" },
  { id: "chronodrift", title: "Chronodrift", subtitle: "04 / TIME SLIP", feature: "Three multiplier-step free spins", tagline: "BEND THE MOMENT", accent: "#a99aff" },
  { id: "jadefire-fortune", title: "Jadefire Fortune", subtitle: "05 / GREEN EMBER", feature: "Free-spin chain with retriggers", tagline: "FOLLOW THE EMBER", accent: "#b5db79" },
] as const;

export function Neon() {
  return (
    <main className="neon-selector">
      <section
        id="slot-rooms"
        className="neon-selector__collection"
        aria-labelledby="neon-selector-title"
      >
        <div className="neon-selector__inner">
          <div className="neon-selector__heading">
            <div className="neon-selector__title-block">
              <span className="neon-selector__eyebrow">JASON ORIGINALS / FIVE REEL WORLDS</span>
              <h2 id="neon-selector-title">
                Choose your
                <br />
                <em>slot room.</em>
              </h2>
            </div>
            <p>Five distinct worlds, one verified spin at a time. Select a room to open its reels.</p>
          </div>

          <div className="neon-selector__rule" aria-hidden="true">
            <span />
          </div>

          <div className="neon-selector__grid">
            {slotRooms.map((room) => (
              <a
                key={room.id}
                href={`/casino/slots?game=${room.id}`}
                className="neon-selector__room"
                style={{ "--room-accent": room.accent } as CSSProperties}
                aria-label={`${room.title}: ${room.feature}. Open slot room.`}
              >
                <span className="neon-selector__room-top">
                  <small>{room.subtitle}</small>
                  <span className="neon-selector__arrow" aria-hidden="true">
                    <ArrowLeft size={13} className="neon-selector__arrow-icon" />
                  </span>
                </span>
                <span className="neon-selector__art" aria-hidden="true">
                  <span className="neon-selector__art-orbit" />
                  <span className="neon-selector__art-slice" />
                  <span className="neon-selector__art-index">{room.subtitle.slice(0, 2)}</span>
                </span>
                <span className="neon-selector__room-title">{room.title}</span>
                <span className="neon-selector__feature">{room.feature}</span>
                <span className="neon-selector__tagline">{room.tagline}</span>
              </a>
            ))}
          </div>

          <div className="neon-selector__footer" aria-hidden="true">
            <span>SELECT YOUR ROOM</span>
            <span className="neon-selector__footer-mark" />
            <span>JASON / SUI</span>
          </div>
        </div>
      </section>
    </main>
  );
}