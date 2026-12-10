import {
  calculateHouseGameReservePreviewRows,
  calculateHouseGameReserveRows,
} from '@/lib/house-game-reserve';
import {
  HOUSE_GAME_LABELS,
} from '@/lib/house-game-rules';

type HouseGameReserveMatrixProps = {
  asset: 'SUI' | 'JASON';
  maxBetMist: bigint;
  proposedMaxBetMist?: bigint | null;
  housePayoutCapBps: bigint;
  vaultMist: bigint;
  lockedReserveMist: bigint;
  formatAmount: (amount: bigint) => string;
};

export function HouseGameReserveMatrix({
  asset,
  maxBetMist,
  proposedMaxBetMist = null,
  housePayoutCapBps,
  vaultMist,
  lockedReserveMist,
  formatAmount,
}: HouseGameReserveMatrixProps) {
  const rows = calculateHouseGameReserveRows({
    asset,
    maxBetMist,
    housePayoutCapBps,
    vaultMist,
    lockedReserveMist,
  });
  const freeVaultMist = rows[0]?.freeVaultMist ?? 0n;
  const lockedReserveExceedsVault = rows.some((row) => row.lockedReserveExceedsVault);
  const proposedPreviewRows = proposedMaxBetMist !== null
    && proposedMaxBetMist > 0n
    && proposedMaxBetMist !== maxBetMist
    ? calculateHouseGameReservePreviewRows({
      asset,
      currentMaxBetMist: maxBetMist,
      proposedMaxBetMist,
      housePayoutCapBps,
      vaultMist,
      lockedReserveMist,
    })
    : null;

  return (
    <section
      className="mt-5 border border-white/10 bg-[#050817]/70 p-4 sm:p-5"
      data-testid="house-game-reserve-matrix"
      aria-labelledby={`house-game-reserve-title-${asset.toLowerCase()}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
        <div>
          <p className="mono text-[8px] text-[#67c7ff]">LIVE HOUSE EXPOSURE</p>
          <h3
            id={`house-game-reserve-title-${asset.toLowerCase()}`}
            className="display mt-2 text-3xl text-[#f5efd9]"
          >
            NEW-GAME RESERVE CHECK
          </h3>
        </div>
        <span className="mono border border-white/15 px-2 py-1 text-[8px] text-[#a8b2d0]">
          {asset} · MAINNET
        </span>
      </div>

      <div className="mt-4 grid gap-2 text-[10px] text-[#a8b2d0] sm:grid-cols-2 xl:grid-cols-4">
        <p className="border border-white/10 bg-black/20 p-3">
          Total vault <strong className="mt-1 block text-xs text-[#f5efd9]">{formatAmount(vaultMist)}</strong>
        </p>
        <p className="border border-white/10 bg-black/20 p-3">
          Locked liabilities <strong className="mt-1 block text-xs text-[#f5efd9]">{formatAmount(lockedReserveMist)}</strong>
        </p>
        <p className="border border-white/10 bg-black/20 p-3">
          Free reserve <strong className={`mt-1 block text-xs ${lockedReserveExceedsVault ? 'text-[#ffb6a8]' : 'text-[#67c7ff]'}`}>
            {formatAmount(freeVaultMist)}
          </strong>
        </p>
        <p className="border border-white/10 bg-black/20 p-3">
          Live max bet <strong className="mt-1 block text-xs text-[#f5efd9]">{formatAmount(maxBetMist)}</strong>
        </p>
      </div>

      <div
        className="mt-3 border border-[#67c7ff]/25 bg-[#67c7ff]/[.04] p-3 sm:p-4"
        data-testid={`house-game-reserve-proposal-${asset.toLowerCase()}`}
      >
        <p className="mono text-[8px] text-[#67c7ff]">PROPOSED MAX PREVIEW · READ ONLY</p>
        {proposedPreviewRows ? (
          <>
            <p className="mt-2 text-[10px] leading-relaxed text-[#c5d7dc]">
              Current live maximum: <strong className="text-[#f5efd9]">{formatAmount(maxBetMist)}</strong>
              {' · '}
              Proposed maximum: <strong className="text-[#67c7ff]">{formatAmount(proposedMaxBetMist ?? maxBetMist)}</strong>
            </p>
            <p className="mt-1 text-[9px] leading-relaxed text-[#73878b]">
              Proposed payout and reserve figures use the current House payout cap, vault, and locked liabilities. Bingo is JASON-only and reserves all 100 fixed-price cards. This preview does not update limits or create a transaction.
            </p>
          </>
        ) : proposedMaxBetMist === maxBetMist ? (
          <p className="mt-2 text-[10px] leading-relaxed text-[#a8b2d0]">
            The entered maximum matches the live maximum. No change is proposed.
          </p>
        ) : (
          <p className="mt-2 text-[10px] leading-relaxed text-[#a8b2d0]">
            Enter a valid maximum in the control below to see proposed per-game payout and reserve requirements. Live values above remain unchanged.
          </p>
        )}
      </div>

      {lockedReserveExceedsVault && (
        <p
          className="mt-3 border-l-2 border-[#ff6955] bg-[#ff6955]/[.06] p-3 text-[10px] leading-relaxed text-[#ffb6a8]"
          role="alert"
          data-testid={`house-game-reserve-inconsistent-${asset.toLowerCase()}`}
        >
          Locked liabilities exceed the reported vault. The reserve check is invalid; do not use this House.
        </p>
      )}

      <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map((row) => {
          const ready = row.capSufficient && row.reserveCovered;
          const status = row.lockedReserveExceedsVault
            ? 'INVALID VAULT DATA'
            : !row.capSufficient && !row.reserveCovered
              ? 'CAP + RESERVE SHORT'
              : !row.capSufficient
                ? 'PAYOUT CAP TOO LOW'
                : row.reserveCovered
                  ? 'MAX BET COVERED'
                  : 'RESERVE SHORT';
          const proposedPreview = proposedPreviewRows?.find((candidate) => candidate.game === row.game);
          const proposed = proposedPreview?.proposed;
          const proposedStatus = proposed?.lockedReserveExceedsVault
            ? 'INVALID VAULT DATA'
            : proposed && !proposed.capSufficient && !proposed.reserveCovered
              ? 'CAP + RESERVE SHORT'
              : proposed && !proposed.capSufficient
                ? 'PAYOUT CAP TOO LOW'
                : proposed?.reserveCovered
                  ? 'MAX BET COVERED'
                  : 'RESERVE SHORT';
          const proposedStatusReady = Boolean(proposed?.capSufficient && proposed.reserveCovered);
          const reserveChange = proposedPreview?.reserveChangeMist ?? 0n;
          const reserveChangeLabel = reserveChange === 0n
            ? 'No change'
            : `${reserveChange > 0n ? '+' : '−'}${formatAmount(reserveChange > 0n ? reserveChange : -reserveChange)}`;

          return (
            <article
              key={row.game}
              className="border border-white/10 bg-[#0b1230]/55 p-3"
              data-testid={`house-game-reserve-${asset.toLowerCase()}-${row.game}`}
            >
              <div className="flex items-start justify-between gap-2">
                <h4 className="text-xs font-semibold text-[#f5efd9]">{HOUSE_GAME_LABELS[row.game]}</h4>
                <span className={`mono text-[7px] font-bold ${ready ? 'text-[#ddff3f]' : 'text-[#ffb6a8]'}`}>
                  {status}
                </span>
              </div>
              <dl className="mt-3 space-y-1 text-[9px] leading-relaxed text-[#9eadaf]">
                <div className="flex justify-between gap-3">
                  <dt>Required payout cap</dt>
                  <dd className={row.capSufficient ? 'text-[#f5efd9]' : 'text-[#ffb6a8]'}>
                    {(Number(row.requiredPayoutCapBps) / 100).toFixed(2)}x
                    {row.capSufficient ? '' : ` · House ${(Number(housePayoutCapBps) / 100).toFixed(2)}x`}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt>Max payout liability</dt>
                  <dd className="text-[#f5efd9]">{formatAmount(row.maxPayoutMist)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt>2.5% fee reserve</dt>
                  <dd className="text-[#f5efd9]">{formatAmount(row.feeReserveMist)}</dd>
                </div>
                <div className="flex justify-between gap-3 border-t border-white/10 pt-1">
                  <dt>Required for max bet</dt>
                  <dd className="font-semibold text-[#f5efd9]">{formatAmount(row.requiredReserveMist)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt>Available above liabilities</dt>
                  <dd className="text-[#67c7ff]">{formatAmount(row.freeVaultMist)}</dd>
                </div>
                {!row.reserveCovered && !row.lockedReserveExceedsVault && (
                  <div className="flex justify-between gap-3 text-[#ffb6a8]">
                    <dt>Reserve shortfall</dt>
                    <dd>{formatAmount(row.shortfallMist)}</dd>
                  </div>
                )}
              </dl>
              {proposedPreview && proposed && (
                <div
                  className="mt-3 border-t border-[#67c7ff]/20 pt-3"
                  data-testid={`house-game-reserve-proposed-${asset.toLowerCase()}-${row.game}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="mono text-[7px] text-[#67c7ff]">
                      PROPOSED · {formatAmount(proposedMaxBetMist ?? maxBetMist)}
                    </p>
                    <span className={`mono text-[7px] font-bold ${proposedStatusReady ? 'text-[#ddff3f]' : 'text-[#ffb6a8]'}`}>
                      {proposedStatus}
                    </span>
                  </div>
                  <dl className="mt-2 space-y-1 text-[9px] leading-relaxed text-[#9eadaf]">
                    <div className="flex justify-between gap-3">
                      <dt>Proposed max payout</dt>
                      <dd className="text-[#f5efd9]">{formatAmount(proposed.maxPayoutMist)}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt>Proposed 2.5% fee</dt>
                      <dd className="text-[#f5efd9]">{formatAmount(proposed.feeReserveMist)}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt>Proposed required reserve</dt>
                      <dd className="font-semibold text-[#67c7ff]">{formatAmount(proposed.requiredReserveMist)}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt>Change from live reserve</dt>
                      <dd className="text-[#f5efd9]">{reserveChangeLabel}</dd>
                    </div>
                    {!proposed.reserveCovered && !proposed.lockedReserveExceedsVault && (
                      <div className="flex justify-between gap-3 text-[#ffb6a8]">
                        <dt>Proposed reserve shortfall</dt>
                        <dd>{formatAmount(proposed.shortfallMist)}</dd>
                      </div>
                    )}
                  </dl>
                </div>
              )}
            </article>
          );
        })}
      </div>

      <p className="mt-3 text-[9px] leading-relaxed text-[#73878b]">
        Current rows show live exposure. Proposed rows are read-only estimates based on the entered maximum and current House state. Each game’s estimate is individual; all games share this vault and existing locked liabilities reduce headroom. Nothing here changes limits, deposits, pause state, or wagering availability.
      </p>
    </section>
  );
}
