// Where Coach may send a model request. A public server (several people's profiles on one host) must not let a
// profile's base URL, or a base URL a profile sets in its own environment, reach the host's loopback or private
// network. So by default every model request goes over https to a public address only, checked when the connection is
// made (a name that resolves to a public address when checked and a private one when connected is refused too), and a
// redirect is not followed. A local install (Ollama, vLLM, a fixture server) turns this off with
// OLL_ALLOW_LOCAL_LESSON_ENDPOINTS=1 in the service's own environment; Octos does not let a profile set it.
//
// A proxy's fake-IP DNS (Clash, Surge: 198.18.0.0/15, fc00::/7) answers every name with such an address, the providers'
// own included. Those two ranges are accepted only for the official https origins of the providers Coach serves
// (OFFICIAL_PROVIDER_HOSTS), whose names a profile cannot point elsewhere; any other name, and any other non-public
// address, is refused as before. Coach sees only the resolved base URL, so a typed https://api.openai.com/v1 counts
// the same as the provider's default. The address a refused name resolved to goes to the service's stderr only.
import { lookup as dnsLookup, type LookupAddress, type LookupOptions } from "node:dns";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { BlockList, isIP } from "node:net";
import { Readable } from "node:stream";

export const LOCAL_ENDPOINTS_SWITCH = "OLL_ALLOW_LOCAL_LESSON_ENDPOINTS";

export function localEndpointsAllowed(env: NodeJS.ProcessEnv = process.env): boolean {
  return env[LOCAL_ENDPOINTS_SWITCH]?.trim() === "1";
}

/** Loopback, private, link-local, shared (CGNAT), unspecified, multicast and reserved ranges, and their IPv6 forms. */
const NOT_PUBLIC = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) NOT_PUBLIC.addSubnet(network, prefix, "ipv4");
for (const [network, prefix] of [
  ["::", 128], ["::1", 128], ["64:ff9b::", 96], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8],
] as const) NOT_PUBLIC.addSubnet(network, prefix, "ipv6");

/** A proxy's fake-IP ranges (inside NOT_PUBLIC): accepted for an official provider origin only. */
const PROXY_FAKE_IP = new BlockList();
PROXY_FAKE_IP.addSubnet("198.18.0.0", 15, "ipv4");
PROXY_FAKE_IP.addSubnet("fc00::", 7, "ipv6");

/** Whether an address is in a list; an IPv4-mapped IPv6 address is read as its IPv4 address; not an address: `notAnAddress`. */
function inList(list: BlockList, address: string, notAnAddress: boolean): boolean {
  const family = isIP(address);
  if (family === 4) return list.check(address, "ipv4");
  if (family !== 6) return notAnAddress;
  const mapped = /^::ffff:(?:0:)?(\d+\.\d+\.\d+\.\d+)$/iu.exec(address)?.[1]
    ?? /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/iu.exec(address)?.slice(1, 3)
      .map((hex) => parseInt(hex, 16)).flatMap((word) => [word >> 8, word & 255]).join(".");
  return mapped ? list.check(mapped, "ipv4") : list.check(address, "ipv6");
}

/** An address Coach may not connect to. An IPv4-mapped IPv6 address is read as its IPv4 address. */
export function isNotPublicAddress(address: string): boolean {
  return inList(NOT_PUBLIC, address, true);
}

/**
 * The providers' official API hosts: the defaults of the families Octos Learn offers for lessons (Octos's registry
 * and Learn's settings) and the hosts the owner named (2026-12-15). Every name under googleapis.com is Google's own
 * (Gemini, Vertex's regional hosts, the token server).
 */
export const OFFICIAL_PROVIDER_HOSTS: ReadonlySet<string> = new Set([
  "api.openai.com",
  "openrouter.ai",
  "api.deepseek.com",
  "dashscope.aliyuncs.com", "dashscope-intl.aliyuncs.com",
  "ark.cn-beijing.volces.com",
  "api.groq.com",
  "integrate.api.nvidia.com",
  "api.minimax.io", "api.minimaxi.com",
  "open.bigmodel.cn",
  "api.z.ai",
  "api.moonshot.ai", "api.moonshot.cn",
]);

/** An official provider's https origin: https, the default port, and a listed host or one under googleapis.com. */
export function isOfficialProviderOrigin(url: string): boolean {
  let parsed: URL;
  try { parsed = new URL(url); } catch { return false; }
  if (parsed.protocol !== "https:" || parsed.port || parsed.username || parsed.password) return false;
  const host = parsed.hostname.replace(/\.$/u, "").toLowerCase();
  return OFFICIAL_PROVIDER_HOSTS.has(host) || (host.endsWith(".googleapis.com") && /^[a-z0-9.-]+$/u.test(host));
}

/** Why a URL may not be requested at all (its scheme, credentials or host), before any name is resolved. */
export function endpointRefusal(url: string): string | undefined {
  let parsed: URL;
  try { parsed = new URL(url); } catch { return "it is not a URL"; }
  if (parsed.protocol !== "https:") return "it is not https";
  if (parsed.username || parsed.password) return "it carries a user name or password";
  const host = parsed.hostname.replace(/^\[|\]$/gu, "").replace(/\.$/u, "").toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost")) return "its host is this machine";
  if (isIP(host) && isNotPublicAddress(host)) return "its host is not a public address";
  return undefined;
}

type Resolve = (hostname: string, callback: (error: NodeJS.ErrnoException | null, addresses: LookupAddress[]) => void) => void;
const resolveAll: Resolve = (hostname, callback) => dnsLookup(hostname, { all: true }, callback);

export class EndpointRefusedError extends Error {
  readonly code = "LESSON_ENDPOINT_NOT_ALLOWED";
  /** For a name refused at lookup: why, without the address. */
  constructor(message: string, readonly reason?: string) {
    super(message);
  }
}

/** A refused name and the address it resolved to: the service's stderr only, never a result, a trace or a history record. */
export type RefusalLog = (entry: { host: string; resolved: string | null }) => void;
const refusalToStderr: RefusalLog = ({ host, resolved }) => {
  process.stderr.write(`learning-coach: ${JSON.stringify({ stage: "model-endpoint", status: "refused", host, resolved })}\n`);
};

/**
 * A connection's name lookup that refuses a name with any non-public address. With `allowProxyFakeIp` (an official
 * provider origin), a proxy's fake-IP addresses are accepted; every other non-public address still refuses the name.
 */
export function publicOnlyLookup(resolve: Resolve = resolveAll, options: { allowProxyFakeIp?: boolean; log?: RefusalLog } = {}) {
  const { allowProxyFakeIp = false, log = refusalToStderr } = options;
  const refusedAddress = (address: string) => isNotPublicAddress(address) && !(allowProxyFakeIp && inList(PROXY_FAKE_IP, address, false));
  return (hostname: string, lookupOptions: LookupOptions, callback: (...args: unknown[]) => void): void => {
    resolve(hostname, (error, addresses) => {
      if (error) return callback(error);
      const refused = addresses.find((each) => refusedAddress(each.address));
      if (refused || !addresses.length) {
        log({ host: hostname, resolved: refused?.address ?? null });
        const reason = refused ? "resolves to an address that is not public" : "resolves to no address";
        return callback(new EndpointRefusedError(`${hostname} ${reason}`, reason));
      }
      if (lookupOptions.all) callback(null, addresses);
      else callback(null, addresses[0].address, addresses[0].family);
    });
  };
}

/** Before the first request: the URL, and the addresses its host has now (a clear error for a mistaken setting). */
export async function checkEndpoint(url: string, resolve: Resolve = resolveAll, log?: RefusalLog): Promise<string | undefined> {
  const refusal = endpointRefusal(url);
  if (refusal) return refusal;
  const host = new URL(url).hostname.replace(/^\[|\]$/gu, "");
  if (isIP(host)) return undefined;
  const lookup = publicOnlyLookup(resolve, { allowProxyFakeIp: isOfficialProviderOrigin(url), log });
  return new Promise((done) => lookup(host, { all: true }, (error: unknown) => {
    done(error instanceof EndpointRefusedError ? `its host ${error.reason}` : undefined);
  }));
}

export interface ModelRequestInit {
  method: string;
  headers: Record<string, string>;
  body?: string | URLSearchParams;
  signal?: AbortSignal;
}

/**
 * One https request, its address checked when connecting, no redirect followed (a 3xx is the response), returned as
 * a fetch `Response` so the readers of a reply do not change. `ca` is for tests with their own certificate.
 */
export function publicOnlyRequest(url: string, init: ModelRequestInit, options: { resolve?: Resolve; lookup?: unknown; ca?: string; log?: RefusalLog } = {}): Promise<Response> {
  const refusal = endpointRefusal(url);
  if (refusal) return Promise.reject(new EndpointRefusedError(`The model endpoint is refused: ${refusal}`));
  const lookup = options.lookup ?? publicOnlyLookup(options.resolve, { allowProxyFakeIp: isOfficialProviderOrigin(url), log: options.log });
  return nodeRequest(url, init, { ca: options.ca, lookup });
}

/**
 * One request over Node's http or https, returned as a fetch `Response`; no redirect is followed. An abort ends the
 * request, or the reply's body mid-stream, with the signal's own reason (a `TimeoutError` for a timeout, an
 * `AbortError` for a cancel), as `fetch` does, so the callers' timeout and retry rules read it the same way.
 */
export function nodeRequest(url: string, init: ModelRequestInit, options: { lookup?: unknown; ca?: string } = {}): Promise<Response> {
  const body = init.body === undefined ? undefined : String(init.body);
  const send = new URL(url).protocol === "http:" ? httpRequest : httpsRequest;
  const signal = init.signal;
  if (signal?.aborted) return Promise.reject(signal.reason);
  return new Promise((resolveResponse, reject) => {
    const request = send(url, {
      method: init.method,
      headers: { ...init.headers, ...(body === undefined ? {} : { "content-length": String(Buffer.byteLength(body)) }) },
      ...(options.lookup ? { lookup: options.lookup as never } : {}),
      ...(options.ca ? { ca: options.ca } : {}),
    }, (response) => {
      const headers = new Headers();
      for (const [name, value] of Object.entries(response.headers)) {
        for (const each of [value].flat()) if (each !== undefined) headers.append(name, each);
      }
      const status = response.statusCode ?? 502;
      const noBody = status === 204 || status === 205 || status === 304;
      if (noBody) response.resume();
      const stop = () => response.destroy(signal?.reason);
      signal?.addEventListener("abort", stop, { once: true });
      response.once("close", () => signal?.removeEventListener("abort", stop));
      resolveResponse(new Response(noBody ? null : Readable.toWeb(response) as ReadableStream, { status, statusText: response.statusMessage, headers }));
    });
    const abort = () => request.destroy(signal?.reason);
    signal?.addEventListener("abort", abort, { once: true });
    request.once("close", () => signal?.removeEventListener("abort", abort));
    request.on("error", reject);
    request.end(body);
  });
}

/**
 * Every model request (and Vertex's token request) goes through here, over one transport: with local endpoints
 * allowed only the address check is left out.
 */
export function modelFetch(url: string, init: ModelRequestInit): Promise<Response> {
  return localEndpointsAllowed() ? nodeRequest(url, init) : publicOnlyRequest(url, init);
}
