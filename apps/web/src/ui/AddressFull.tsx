import { CopyButton } from "./Hash";

/** Groups an address in fours so people can compare it with what QoreX shows. */
export function groupAddress(address: string): string {
  return (address.match(/.{1,4}/g) ?? [address]).join(" ");
}

/** A full address in groups of four characters, with copy. */
export function AddressFull({ address }: { address: string }) {
  return (
    <span className="inline-flex max-w-full items-start gap-1">
      <code className="address font-mono text-[13px] leading-6 break-all" title={address}>
        {groupAddress(address)}
      </code>
      <CopyButton text={address} label="Copy address" />
    </span>
  );
}
