'use client';
import { useEffect, useRef, useState } from 'react';
import { wFetch, wDel } from '../_api';

const MAX_SIDE = 1600;

/** Réduit l'image (côté long 1600 px, JPEG) : quelques centaines de Ko au lieu de plusieurs Mo. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    .catch(() => { throw new Error("Image illisible : utilisez une photo JPEG ou PNG"); });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error("Image illisible"))), 'image/jpeg', 0.8));
}

interface Props {
  orderId: string;
  /** Date de la photo enregistrée, null s'il n'y en a pas. */
  updatedAt: string | null;
  onChange: () => Promise<void> | void;
}

export default function PaperPhoto({ orderId, updatedAt, onChange }: Props) {
  const [url, setUrl] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!updatedAt) return;
    let objectUrl: string | null = null;
    let cancelled = false;
    wFetch(`/api/orders/${orderId}/photo`)
      .then(res => { if (!res.ok) throw new Error(); return res.blob(); })
      .then(blob => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => { if (!cancelled) setError('Impossible de charger la photo'); });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      setUrl(null);
    };
  }, [orderId, updatedAt]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await action(); await onChange(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Erreur'); }
    finally { setBusy(false); }
  };

  const upload = (file: File) => run(async () => {
    const res = await wFetch(`/api/orders/${orderId}/photo`, {
      method: 'PUT', body: await shrink(file), headers: { 'Content-Type': 'image/jpeg' },
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `Erreur ${res.status}`);
  });

  const choose = () => {
    if (updatedAt && !confirm('Remplacer la photo actuelle ?')) return;
    fileInput.current?.click();
  };

  const remove = () => {
    if (!confirm('Supprimer la photo du papier ? Elle ne pourra pas être récupérée.')) return;
    run(() => wDel(`/api/orders/${orderId}/photo`));
  };

  return (
    <div>
      <label style={{ fontSize: '0.75rem', color: '#64748b', display: 'block', marginBottom: '0.25rem' }}>Papier d&apos;expédition</label>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        {updatedAt && url && (
          <button type="button" onClick={() => setOpen(true)} aria-label="Voir la photo du papier en grand"
            style={{ padding: 0, background: 'none', border: '1px solid #2a3045', borderRadius: '0.5rem', overflow: 'hidden', cursor: 'zoom-in', lineHeight: 0 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="Papier d'expédition" style={{ width: '4.5rem', height: '6rem', objectFit: 'cover' }} />
          </button>
        )}
        <button type="button" onClick={choose} disabled={busy} className="btn-ghost" style={{ fontSize: '0.8125rem' }}>
          {busy ? 'Un instant…' : updatedAt ? 'Remplacer la photo' : 'Ajouter une photo'}
        </button>
        {updatedAt && (
          <button type="button" onClick={remove} disabled={busy} className="btn-danger" style={{ fontSize: '0.8125rem' }}>Supprimer la photo</button>
        )}
        <input ref={fileInput} type="file" accept="image/*" hidden
          onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) upload(f); }} />
      </div>
      {error && <p style={{ margin: '0.375rem 0 0', fontSize: '0.8125rem', color: '#ef4444' }}>{error}</p>}

      {open && url && (
        <div role="dialog" aria-label="Papier d'expédition" onClick={() => setOpen(false)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.5rem', cursor: 'zoom-out' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt="Papier d'expédition" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
          <button type="button" className="btn-ghost" style={{ position: 'absolute', top: '1rem', right: '1rem' }}>Fermer</button>
        </div>
      )}
    </div>
  );
}
