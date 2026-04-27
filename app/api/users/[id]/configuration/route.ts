import { getSafeErrorResponse, getUserConfiguration } from '@/lib/wg-easy';

export const dynamic = 'force-dynamic';

interface RouteContext {
  params: {
    id: string;
  };
}

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const configuration = await getUserConfiguration(params.id);

    return new Response(configuration, {
      headers: {
        'Cache-Control': 'no-store',
        'Content-Disposition': `attachment; filename="${params.id}.conf"`,
        'Content-Type': 'text/plain',
      },
    });
  } catch (error) {
    return getSafeErrorResponse(error);
  }
}
