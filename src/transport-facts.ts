// Sanitized facts about a failed model request's transport, for the model-transport trace line (2026-12-20).
// Only names, codes, counters and a coarse class of the peer address are kept: never an address, a port, a URL, a
// header, a request or reply body, or an error message (messages can carry addresses).
// Socket byte counters are totals over the socket's whole life: on a reused keep-alive connection they include the
// earlier requests' bytes, so they say whether anything was ever read on that connection, not what this request read.

export type PeerClass = "loopback" | "private" | "link_local" | "benchmark_or_fake_ip" | "shared_cgnat" | "public" | "unknown";

const SAFE_TOKEN = /^[A-Za-z0-9_.:-]{1,64}$/u;

function safeToken(value: unknown): string | undefined {
  return typeof value === "string" && SAFE_TOKEN.test(value) ? value : undefined;
}

function count(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : undefined;
}

function ipv4Class(address: string): PeerClass {
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return "unknown";
  const [a, b] = parts as [number, number, number, number];
  if (a === 127) return "loopback";
  if (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) return "private";
  if (a === 169 && b === 254) return "link_local";
  if (a === 100 && b >= 64 && b <= 127) return "shared_cgnat";
  // 198.18.0.0/15: benchmarking range, also the usual fake-IP range of local TUN proxies.
  if (a === 198 && (b === 18 || b === 19)) return "benchmark_or_fake_ip";
  if (a === 0) return "unknown";
  return "public";
}

export function peerClass(address: unknown): PeerClass {
  if (typeof address !== "string" || !address) return "unknown";
  const value = address.toLowerCase();
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/u.exec(value);
  if (mapped) return ipv4Class(mapped[1]!);
  if (/^\d+\.\d+\.\d+\.\d+$/u.test(value)) return ipv4Class(value);
  if (value === "::1") return "loopback";
  if (/^f[cd][0-9a-f]{2}:/u.test(value)) return "private";
  if (/^fe[89ab][0-9a-f]:/u.test(value)) return "link_local";
  if (value.includes(":")) return "public";
  return "unknown";
}

// The fields added to a model-transport trace line for a request that threw before or while reading its reply.
export function transportFacts(error: unknown): Record<string, unknown> {
  if (!(error instanceof Error)) return { error_name: "non_error" };
  const cause = error.cause && typeof error.cause === "object" ? error.cause as Record<string, unknown> : undefined;
  const socket = cause?.socket && typeof cause.socket === "object" ? cause.socket as Record<string, unknown> : undefined;
  const facts: Record<string, unknown> = { error_name: safeToken(error.name) ?? "Error" };
  const causeName = safeToken(cause?.name);
  if (causeName) facts.cause_name = causeName;
  const causeCode = safeToken(cause?.code);
  if (causeCode) facts.cause_code = causeCode;
  if (socket) {
    const written = count(socket.bytesWritten);
    const read = count(socket.bytesRead);
    if (written !== undefined) facts.socket_bytes_written_total = written;
    if (read !== undefined) facts.socket_bytes_read_total = read;
    facts.peer_class = peerClass(socket.remoteAddress);
    const family = safeToken(socket.remoteFamily);
    if (family) facts.peer_family = family;
  }
  return facts;
}
