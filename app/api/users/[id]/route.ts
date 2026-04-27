import { deleteUser, getSafeErrorResponse, updateUser } from '@/lib/wg-easy';

export const dynamic = 'force-dynamic';

interface RouteContext {
  params: {
    id: string;
  };
}

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const body = await request.json();

    await updateUser(params.id, {
      name: typeof body.name === 'string' ? body.name.trim() : undefined,
      address: typeof body.address === 'string' ? body.address.trim() : undefined,
      expireDate:
        typeof body.expireDate === 'string' && body.expireDate ? body.expireDate : body.expireDate,
      enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
    });

    return Response.json(
      { success: true },
      {
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    return getSafeErrorResponse(error);
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  try {
    await deleteUser(params.id);

    return Response.json(
      { success: true },
      {
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    return getSafeErrorResponse(error);
  }
}
