import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { logAction } from '@/lib/audit';

export const dynamic = 'force-dynamic';

const MAX_BYTES = 5 * 1024 * 1024;

type Ctx = { params: Promise<{ id: string }> };

/** Type réel d'après les premiers octets : l'en-tête envoyé par le client n'est pas fiable. */
function detectImageType(b: Buffer): string | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.length >= 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

async function currentUser(req: NextRequest) {
  try {
    const id = await requireAuth(req);
    return await prisma.user.findUnique({ where: { id }, select: { id: true, email: true } });
  } catch { return null; }
}

const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

export async function GET(req: NextRequest, { params }: Ctx) {
  if (!await currentUser(req)) return unauthorized();
  const { id } = await params;
  const photo = await prisma.orderPhoto.findUnique({ where: { orderId: id } });
  if (!photo) return NextResponse.json({ error: 'Aucune photo' }, { status: 404 });
  return new NextResponse(new Uint8Array(photo.data), {
    headers: {
      'Content-Type': photo.mimeType,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

// PUT : corps = octets de l'image. Remplace la photo existante.
export async function PUT(req: NextRequest, { params }: Ctx) {
  const user = await currentUser(req);
  if (!user) return unauthorized();
  const { id } = await params;

  const tooBig = () => NextResponse.json({ error: 'Photo trop lourde (5 Mo maximum)' }, { status: 413 });
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BYTES) return tooBig();
  const data = Buffer.from(await req.arrayBuffer());
  if (data.length > MAX_BYTES) return tooBig();
  const mimeType = detectImageType(data);
  if (!mimeType) return NextResponse.json({ error: "Ce fichier n'est pas une image JPEG, PNG ou WebP" }, { status: 400 });

  const order = await prisma.order.findUnique({ where: { id }, select: { id: true } });
  if (!order) return NextResponse.json({ error: 'Commande introuvable' }, { status: 404 });

  const photo = await prisma.orderPhoto.upsert({
    where: { orderId: id },
    update: { data, mimeType },
    create: { orderId: id, data, mimeType },
    select: { updatedAt: true },
  });
  await logAction(user.id, user.email, 'order.photo', `Commande ${id.slice(0, 8)}`);
  return NextResponse.json(photo);
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const user = await currentUser(req);
  if (!user) return unauthorized();
  const { id } = await params;
  const { count } = await prisma.orderPhoto.deleteMany({ where: { orderId: id } });
  if (count > 0) await logAction(user.id, user.email, 'order.photo.delete', `Commande ${id.slice(0, 8)}`);
  return NextResponse.json({ ok: true });
}
