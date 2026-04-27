import { getSafeErrorResponse, getUserQrCode } from '@/lib/wg-easy';

export const dynamic = 'force-dynamic';

interface RouteContext {
  params: {
    id: string;
  };
}

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const svg = await getUserQrCode(params.id);

    return new Response(svg, {
      headers: {
        'Cache-Control': 'no-store',
        'Content-Type': 'image/svg+xml',
      },
    });
  } catch (error) {
    return getSafeErrorResponse(error);
  }
}
