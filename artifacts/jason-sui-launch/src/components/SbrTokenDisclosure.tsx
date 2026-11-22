import { SBR_TOKEN_DISCLOSURE } from '@/lib/brand';

export function SbrTokenDisclosure({ className = '' }: { className?: string }) {
  return (
    <p className={`mt-2 text-[10px] leading-relaxed text-[#9eadaf] ${className}`.trim()} role="note">
      {SBR_TOKEN_DISCLOSURE}
    </p>
  );
}

export default SbrTokenDisclosure;
