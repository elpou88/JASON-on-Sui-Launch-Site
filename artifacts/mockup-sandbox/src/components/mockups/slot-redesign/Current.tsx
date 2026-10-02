import { useState } from "react";
import { SlotArcadeView, type SlotGameId, type SlotToken } from "./View";
import "./_group.css";

export function Current() {
  const [gameId, setGameId] = useState<SlotGameId>("afterburn");
  const [token, setToken] = useState<SlotToken>("SUI");
  const [stake, setStake] = useState("0.10");

  return (
    <SlotArcadeView
      gameId={gameId}
      token={token}
      stake={stake}
      balance={null}
      walletAddress={null}
      network={null}
      enabled
      housePaused={false}
      isBusy={false}
      busyLabel={null}
      statusMessage={null}
      errorMessage={null}
      lastResult={null}
      claim={null}
      claimBusy={false}
      pendingRound={null}
      networkReady
      walletActionBusy={false}
      actionLockReason={null}
      walletStateError={false}
      onSelectGame={setGameId}
      onSelectToken={setToken}
      onStakeChange={setStake}
      onSpin={() => {}}
      onClaim={() => {}}
      onClearResult={() => {}}
    />
  );
}