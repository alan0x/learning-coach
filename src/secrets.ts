// The credentials this invocation sends to a model. A provider may echo one back (an error body naming the key it
// refused, a stream's abort message), and nothing Coach writes or sends on may carry it: stderr, the generation trace,
// the tool result and the topic-analysis history are each passed through `withoutSecrets`. A text that is cut short is
// redacted whole first (`clipped`), so a key across the cut cannot leave a fragment. A value shorter than 8 characters
// is not held (a local server's placeholder such as vLLM's `EMPTY`), so ordinary words are never replaced.
const heldSecrets = new Set<string>();

export function holdSecret(value: string | undefined): void {
  const secret = value?.trim();
  if (!secret || secret.length < 8) return;
  heldSecrets.add(secret);
  // The same value inside a JSON string, where a quote or backslash in it is escaped.
  heldSecrets.add(JSON.stringify(secret).slice(1, -1));
}

/** `text` with every credential this invocation holds replaced by `[redacted]`. */
export function withoutSecrets(text: string): string {
  let out = text;
  for (const secret of heldSecrets) if (out.includes(secret)) out = out.split(secret).join("[redacted]");
  return out;
}

/** The first `length` characters of `text`, redacted before it is cut. */
export function clipped(text: string, length: number): string {
  return withoutSecrets(text).slice(0, length);
}
