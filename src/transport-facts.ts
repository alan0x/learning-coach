// Sanitized facts about a failed model request's transport, for the model-transport trace line (2026-12-20).
// Only names, codes, counters and a coarse class of the peer address are kept: never an address, a port, a URL, a
// header, a request or reply body, or an error message (messages can carry addresses).
// Socket byte counters are totals over the socket's whole life: on a reused keep-alive connection they include the
// earlier requests' bytes, so they say whether anything was ever read on that connection, not what this request read.

import { isIP } from "node:net";

export type PeerClass = "loopback" | "private" | "link_local" | "benchmark_or_fake_ip" | "shared_cgnat" | "public" | "unknown";

// Names are identifiers (TypeError, SocketError); codes are upper-case words (UND_ERR_SOCKET, ECONNREFUSED). Neither
// may hold a dot or a colon, so an address or host:port can never pass as a name or a code.
const SAFE_NAME = /^[A-Za-z][A-Za-z0-9_]{0,63}$/u;
const SAFE_CODE = /^[A-Z][A-Z0-9_]{0,63}$/u;

function safeName(value: unknown): string | undefined {
  return typeof value === "string" && SAFE_NAME.test(value) ? value : undefined;
}

/** `value` when it is a well-formed error code (upper-case word: ECONNREFUSED, UND_ERR_SOCKET), otherwise undefined.
 * Every code Coach writes to a trace line or puts in an error message passes through this. */
export function safeCode(value: unknown): string | undefined {
  return typeof value === "string" && SAFE_CODE.test(value) ? value : undefined;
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
  const facts: Record<string, unknown> = { error_name: safeName(error.name) ?? "Error" };
  const causeName = safeName(cause?.name);
  if (causeName) facts.cause_name = causeName;
  const causeCode = safeCode(cause?.code);
  if (causeCode) facts.cause_code = causeCode;
  if (socket) {
    const written = count(socket.bytesWritten);
    const read = count(socket.bytesRead);
    if (written !== undefined) facts.socket_bytes_written_total = written;
    if (read !== undefined) facts.socket_bytes_read_total = read;
    facts.peer_class = peerClass(socket.remoteAddress);
    if (socket.remoteFamily === "IPv4" || socket.remoteFamily === "IPv6") facts.peer_family = socket.remoteFamily;
  }
  return facts;
}

// Network details in error text (2026-12-20). Connection errors from Node and undici name the peer ("connect
// ECONNREFUSED 10.0.0.1:443", "getaddrinfo ENOTFOUND proxy.internal"), and a proxy or URL error can carry a URL with
// credentials. `withoutNetworkDetails` replaces addresses (IPv4, IPv6, with or without a port) by their coarse class,
// host names (dotted, after a DNS lookup's code, or localhost) by [host], every URL by scheme://[url], and credentials by [redacted];
// the rest of the text (error class, code, what failed) stays. `isNetworkError` says which errors it applies to, so a
// validation or model-output message that happens to quote something address-like is left as it was.

const NETWORK_CODE = /^(?:E[A-Z]{2,}|EAI_[A-Z]+|UND_ERR_[A-Z_]+|ERR_(?:TLS|SSL|SOCKET|HTTP2|PROXY)_[A-Z0-9_]+|ERR_INVALID_URL|CERT_[A-Z_]+|UNABLE_TO_[A-Z_]+|DEPTH_ZERO_SELF_SIGNED_CERT|SELF_SIGNED_CERT_IN_CHAIN|HPE_[A-Z_]+)$/u;
const NETWORK_NAME = /^(?:SocketError|ConnectTimeoutError|HeadersTimeoutError|BodyTimeoutError|ClientDestroyedError|ClientClosedError|InformationalError|RequestAbortedError|ResponseError|SecureProxyConnectionError)$/u;
const FETCH_MESSAGE = /^(?:fetch failed|terminated|other side closed|socket hang up)$/u;

/** Whether `error`, or an error it was caused by (up to 4 deep, AggregateError members included), is a connection,
 * DNS, TLS, proxy or socket error. */
export function isNetworkError(error: unknown, depth = 0): boolean {
  if (depth > 4 || !error || typeof error !== "object") return false;
  const value = error as Record<string, unknown>;
  if (typeof value.code === "string" && NETWORK_CODE.test(value.code)) return true;
  if (typeof value.syscall === "string") return true;
  if (typeof value.name === "string" && NETWORK_NAME.test(value.name)) return true;
  if (error instanceof TypeError && FETCH_MESSAGE.test(error.message)) return true;
  if (Array.isArray(value.errors) && value.errors.some((inner) => isNetworkError(inner, depth + 1))) return true;
  return isNetworkError(value.cause, depth + 1);
}

function addressLabel(address: string): string {
  return `[${peerClass(address)} address]`;
}

function ipv6Label(token: string): string | undefined {
  // "::1:443" and "2001:db8::7:50443" are how Node prints an IPv6 peer and its port (a zone may sit before the port).
  const port = /^(.*?)(?:%[\w.-]+)?:(\d{1,5})$/u.exec(token);
  const withoutPort = port ? port[1]! : undefined;
  const bare = token.replace(/%[\w.-]+$/u, "");
  if (isIP(bare) !== 6) {
    // Not an address as a whole: an address followed by a port (a five-digit port, or a ninth group).
    return withoutPort && isIP(withoutPort) === 6 ? addressLabel(withoutPort) : undefined;
  }
  // Valid as a whole: class the address without a trailing port when that reads as a narrower class.
  const narrower = withoutPort && isIP(withoutPort) === 6 && peerClass(withoutPort) !== "public" ? withoutPort : bare;
  return addressLabel(narrower);
}

/** `text` with network addresses, host names, URLs and credentials replaced. */
export function withoutNetworkDetails(text: string): string {
  return text
    // URLs first (they may hold user:password@, a host, a port and ?key=): keep only the scheme.
    .replace(/\b([a-z][a-z0-9+.-]{1,15}):\/\/[^\s"'<>`]+/giu, (_whole, scheme: string) => `${scheme}://[url]`)
    // Credentials outside a URL: key=value and auth-scheme tokens, then the user (and password) before an @; the
    // host after the @ is then replaced like any other host or address below.
    .replace(/\b((?:x-goog-)?api[_-]?key|key|token|access_token|password|passwd|pwd|secret|auth|authorization|proxy-authorization)(\s*[=:]\s*)("?)(?:(?:Bearer|Basic|Digest)\s+)?[^\s&"',;]+\3/giu, "$1$2[redacted]")
    .replace(/\b(Bearer|Basic|Digest)\s+[A-Za-z0-9._~+/=-]{4,}/gu, "$1 [redacted]")
    .replace(/(^|[\s(=,;'"])[^\s@/()=,;'"]+@(?=[\w[])/gu, "$1[credentials]@")
    // Bracketed IPv6, with or without a port: [fe80::1%en0]:7890.
    .replace(/\[([0-9A-Fa-f:.]+(?:%[\w.-]+)?)\](?::\d{1,5})?/gu, (whole, inner: string) => ipv6Label(inner) ?? whole)
    // IPv4, with or without a port; IPv4-mapped IPv6 (::ffff:10.0.0.1) first so the mapped part is not left behind.
    .replace(/(?<![\w.:])(?:::ffff:)?(\d{1,3}(?:\.\d{1,3}){3})(?::\d{1,5})?(?!\.?\w)/giu, (whole, address: string) => isIP(address) === 4 ? addressLabel(address) : whole)
    // Bare IPv6 (a port, if Node appended one, goes with it).
    .replace(/(?<![\w:.])(?:[0-9A-Fa-f]{0,4}:){2,8}[0-9A-Fa-f]{0,4}(?:%[\w.-]+)?(?::\d{1,5})?(?![\w:])/gu, (whole) => ipv6Label(whole) ?? whole)
    // Host names: after a DNS lookup's code, next to a port, in a TLS name check, and localhost.
    .replace(/\b(getaddrinfo|getnameinfo|query[A-Za-z]*|lookup)(\s+E[A-Z_]+)\s+[^\s,;)]+/gu, "$1$2 [host]")
    // Any dotted host name, with or without a port: in a network error's text these are peers, proxies or the names
    // a TLS certificate was checked against (this runs only on network errors; see isNetworkError).
    .replace(/(?<![\w.*-])(?:\*\.)?(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}\.?(?::\d{1,5})?(?![\w-])/gu, "[host]")
    .replace(/\blocalhost(?::\d{1,5})?\b/giu, "[loopback address]");
}
