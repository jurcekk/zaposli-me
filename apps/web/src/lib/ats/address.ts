import { isIP } from "node:net";

/** Addresses a server-side fetch must never reach: loopback, private, link-local, carrier NAT, etc. */
export function isBlockedAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) {
    const [a, b] = address.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19))
    );
  }
  if (version === 6) {
    const ip = address.toLowerCase();
    // IPv4-mapped (::ffff:127.0.0.1, or as the URL parser writes it, ::ffff:7f00:1): check the IPv4 part
    const dotted = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (dotted) return isBlockedAddress(dotted[1]);
    const hex = ip.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (hex) {
      const [high, low] = [parseInt(hex[1], 16), parseInt(hex[2], 16)];
      return isBlockedAddress(`${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`);
    }
    // Any other ::-prefixed address (unspecified, loopback, IPv4-compatible), NAT64 (64:ff9b::/96),
    // unique local (fc00::/7), link-local (fe80::/10) and multicast (ff00::/8)
    return ip.startsWith("::") || ip.startsWith("64:ff9b:") || /^f[cd]/.test(ip) || /^fe[89ab]/.test(ip) || ip.startsWith("ff");
  }
  return true;
}
