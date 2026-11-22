import { ArrowLeft, CarFront, Radio } from 'lucide-react';

export default function NotFound() {
  return (
    <main className="not-found-page jason-page min-h-[100dvh] px-5 py-8 text-[#f7f8ff] sm:px-8">
      <div className="section-wrap flex min-h-[calc(100dvh-4rem)] items-center justify-center">
        <section className="not-found-card w-full max-w-xl border border-[#67c7ff]/35 bg-[#0b1230]/90 p-7 sm:p-10">
          <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-5">
            <a href={import.meta.env.BASE_URL} className="flex items-center gap-3" aria-label="Back to JASON City">
              <span className="grid h-9 w-9 place-items-center rounded-full border border-[#ddff3f] text-[#ddff3f]">
                <CarFront size={18} strokeWidth={2.5} />
              </span>
              <span className="display text-2xl tracking-wide text-[#f5efd9]">SuiBets Royale</span>
            </a>
            <span className="mono text-[9px] text-[#67c7ff]">CITY / SIGNAL LOST</span>
          </div>
          <Radio className="mt-12 text-[#ff2dbd]" size={28} />
          <p className="mono mt-6 text-[10px] text-[#ff2dbd]">ERROR 404 / WRONG TURN</p>
          <h1 className="display mt-3 text-7xl leading-[.8] text-[#f5efd9] sm:text-9xl">THIS ROAD<br /><span className="text-[#67c7ff]">GOES NOWHERE.</span></h1>
          <p className="mt-7 max-w-md text-sm leading-relaxed text-[#a8b2d0]">
            The page you requested is not on the current route map. Head back to Jason City and pick another district.
          </p>
          <a href={import.meta.env.BASE_URL} className="lime-button mt-8 inline-flex items-center gap-2 px-5 py-3.5 text-xs font-bold uppercase tracking-[.12em]">
            <ArrowLeft size={15} /> Back to Jason City
          </a>
        </section>
      </div>
    </main>
  );
}
