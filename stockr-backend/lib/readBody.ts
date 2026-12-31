/**
 * Lit le corps d'une requête sans jamais garder plus de `maxBytes` en mémoire.
 * Renvoie null dès que la limite est dépassée, même sans en-tête Content-Length.
 */
export async function readBodyLimited(req: Request, maxBytes: number): Promise<Buffer | null> {
  if (Number(req.headers.get('content-length') ?? 0) > maxBytes) return null;
  if (!req.body) return Buffer.alloc(0);
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(chunks);
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
}
