type LiveAvatarProps = {
  accent?: 'pink' | 'blue' | 'gold' | 'white';
  active?: boolean;
  role?: 'player' | 'dealer';
};

export function LiveAvatar({ accent = 'blue', active = false, role = 'player' }: LiveAvatarProps) {
  return (
    <span
      className={`live-avatar live-avatar-${accent} live-avatar-${role} ${active ? 'is-active' : ''}`}
      aria-hidden="true"
    >
      <span className="live-avatar-signal" />
      <span className="live-avatar-hair" />
      <span className="live-avatar-head" />
      <span className="live-avatar-neck" />
      <span className="live-avatar-body" />
      <span className="live-avatar-arm live-avatar-arm-left" />
      <span className="live-avatar-arm live-avatar-arm-right" />
      <span className="live-avatar-card" />
    </span>
  );
}

export default LiveAvatar;