import { useEffect, useRef, useState } from 'react';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { CapacitorPluginMlKitTextRecognition as TextRecognition } from '@pantrist/capacitor-plugin-ml-kit-text-recognition';
import { api, type Order } from '../api';
import { extractTrackingNumbers, isValidTrackingNumber } from '../trackingNumber';
import ConfirmModal from './ConfirmModal';

const MAX_SIDE = 1600;

/** Renvoie la photo en base64 (sans préfixe), ou null si l'utilisateur annule. */
async function takePhoto(source: CameraSource): Promise<{ base64: string; format: string } | null> {
  try {
    // 2400 px : largement assez pour lire le texte, sans saturer la mémoire du téléphone.
    const photo = await Camera.getPhoto({ source, resultType: CameraResultType.Base64, quality: 90, width: 2400, height: 2400, correctOrientation: true, saveToGallery: false });
    return photo.base64String ? { base64: photo.base64String, format: photo.format } : null;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/cancel|no image picked/i.test(msg)) return null;
    if (/denied|permission/i.test(msg)) throw new Error("Accès à l'appareil photo refusé. Autorisez-le dans les réglages Android de Stockr.");
    throw new Error(`Photo impossible : ${msg}`);
  }
}

/** Image réduite (côté long 1600 px, JPEG) pour l'enregistrement. */
async function shrink(base64: string, format: string): Promise<Blob> {
  const img = new Image();
  img.src = `data:image/${format};base64,${base64}`;
  await img.decode();
  const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.naturalWidth * scale);
  canvas.height = Math.round(img.naturalHeight * scale);
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Image illisible'))), 'image/jpeg', 0.8));
}

interface Props {
  order: Order;
  /** Une photo a été enregistrée ou un numéro modifié. */
  onOrderChange: (order: Order) => void;
  /** Numéro lu sur le papier, à mettre dans le champ de saisie (commande pas encore expédiée). */
  onNumber: (value: string) => void;
}

/** À monter avec key={order.id} : une lecture en cours ne doit jamais toucher une autre commande. */
export default function PaperPhoto({ order, onOrderChange, onNumber }: Props) {
  const [url, setUrl] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [choices, setChoices] = useState<string[]>([]);
  const [replaceWith, setReplaceWith] = useState<CameraSource | null>(null);
  const [newNumber, setNewNumber] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const version = order.photo?.updatedAt ?? null;
  const shipped = order.status === 'shipped';

  useEffect(() => {
    if (!version) return;
    let objectUrl: string | null = null;
    let cancelled = false;
    api.orders.photo(order.id)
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
  }, [order.id, version]);

  const useNumber = (value: string) => {
    setChoices([]);
    if (shipped) {
      if (order.trackingRef === value) setMessage({ text: `Numéro lu : ${value}, identique à celui de la commande.`, ok: true });
      else setNewNumber(value);
      return;
    }
    onNumber(value);
    setMessage(isValidTrackingNumber(value)
      ? { text: `Numéro lu : ${value}. Vérifiez-le avant d'expédier.`, ok: true }
      : { text: `Numéro lu : ${value}, mais un caractère semble faux. Comparez-le avec le papier.`, ok: false });
  };

  const save = async (base64: string, format: string) => {
    try {
      await api.orders.uploadPhoto(order.id, await shrink(base64, format));
      const fresh = await api.orders.get(order.id);
      if (alive.current) onOrderChange(fresh);
    } catch (e) {
      if (alive.current) setError(`Photo non enregistrée : ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const read = async (base64: string) => {
    let numbers: string[];
    try {
      const { text } = await TextRecognition.detectText({ base64Image: base64 });
      numbers = extractTrackingNumbers(text);
    } catch (e) {
      console.warn('[papier] lecture impossible :', e);
      if (alive.current) setMessage({ text: 'Lecture indisponible (au premier usage, Android télécharge le module : réessayez dans une minute). Saisissez le numéro à la main.', ok: false });
      return;
    }
    if (!alive.current) return;
    if (numbers.length === 0) setMessage({ text: 'Aucun numéro trouvé sur la photo. Saisissez-le à la main ou reprenez la photo de plus près.', ok: false });
    else if (numbers.length === 1) useNumber(numbers[0]);
    else setChoices(numbers);
  };

  const capture = async (source: CameraSource) => {
    setError(''); setMessage(null); setChoices([]);
    setBusy(true);
    try {
      const photo = await takePhoto(source);
      if (!photo) return;
      // En parallèle : un échec d'envoi n'empêche pas la lecture, et inversement.
      await Promise.all([save(photo.base64, photo.format), read(photo.base64)]);
    } catch (e) {
      if (alive.current) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  const start = (source: CameraSource) => (version ? setReplaceWith(source) : capture(source));

  const saveNumber = async (value: string) => {
    setNewNumber(null);
    try {
      const updated = await api.orders.updateTracking(order.id, value);
      if (!alive.current) return;
      onOrderChange(updated);
      setMessage({ text: `Numéro enregistré : ${value}`, ok: true });
    } catch (e) {
      if (alive.current) setError(`Numéro non enregistré : ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const button = { padding: '0.75rem', background: 'rgba(43,140,238,0.12)', border: '1px solid rgba(43,140,238,0.4)', borderRadius: '0.75rem', color: '#2b8cee', fontSize: '0.9375rem', fontWeight: 600, cursor: 'pointer' };

  return (
    <div style={{ background: '#141824', border: '1px solid #2a3045', borderRadius: '0.75rem', padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
      <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Papier d'expédition</span>
      <div style={{ display: 'flex', gap: '0.625rem', alignItems: 'stretch' }}>
        {version && url && (
          <button onClick={() => setOpen(true)} aria-label="Voir la photo du papier en grand"
            style={{ padding: 0, background: 'none', border: '1px solid #2a3045', borderRadius: '0.5rem', overflow: 'hidden', lineHeight: 0, flexShrink: 0 }}>
            <img src={url} alt="Papier d'expédition" style={{ width: '4rem', height: '5.5rem', objectFit: 'cover' }} />
          </button>
        )}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <button onClick={() => start(CameraSource.Camera)} disabled={busy} style={button}>
            {busy ? 'Lecture en cours…' : version ? 'Reprendre la photo' : 'Photographier le papier'}
          </button>
          <button onClick={() => start(CameraSource.Photos)} disabled={busy}
            style={{ ...button, padding: '0.5rem', background: 'none', border: '1px solid #2a3045', color: '#94a3b8', fontSize: '0.8125rem' }}>
            Choisir dans la galerie
          </button>
        </div>
      </div>

      {choices.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <span style={{ fontSize: '0.8125rem', color: '#94a3b8' }}>Plusieurs numéros trouvés, lequel est le bon ?</span>
          {choices.map(c => <button key={c} onClick={() => useNumber(c)} style={button}>{c}</button>)}
        </div>
      )}
      {message && <p style={{ margin: 0, fontSize: '0.8125rem', color: message.ok ? '#22c55e' : '#f59e0b' }}>{message.text}</p>}
      {error && <p style={{ margin: 0, fontSize: '0.8125rem', color: '#ef4444' }}>{error}</p>}

      {replaceWith && (
        <ConfirmModal message="Remplacer la photo actuelle ?"
          onConfirm={() => { const s = replaceWith; setReplaceWith(null); capture(s); }}
          onCancel={() => setReplaceWith(null)} />
      )}
      {newNumber && (
        <ConfirmModal
          message={`${order.trackingRef ? `Remplacer le numéro ${order.trackingRef} par ${newNumber} ?` : `Enregistrer le numéro ${newNumber} sur cette commande ?`}${isValidTrackingNumber(newNumber) ? '' : ' Attention, un caractère semble faux.'}`}
          onConfirm={() => saveNumber(newNumber)}
          onCancel={() => setNewNumber(null)} />
      )}
      {open && url && (
        <div role="dialog" aria-label="Papier d'expédition" onClick={() => setOpen(false)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.92)', zIndex: 100, overflow: 'auto' }}>
          <img src={url} alt="Papier d'expédition" style={{ width: '100%', minHeight: '100%', objectFit: 'contain' }} />
          <button aria-label="Fermer la photo" style={{ position: 'fixed', top: 'calc(1rem + env(safe-area-inset-top))', right: '1rem', padding: '0.5rem 1rem', background: '#1e2535', border: '1px solid #2a3045', borderRadius: '0.5rem', color: '#e2e8f0', fontSize: '0.875rem' }}>Fermer</button>
        </div>
      )}
    </div>
  );
}
