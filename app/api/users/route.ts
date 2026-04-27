import { createUser, getSafeErrorResponse, listUsers } from '@/lib/wg-easy';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const users = await listUsers();

    return Response.json(
      {
        configured: true,
        users,
      },
      {
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    return getSafeErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const expiredDate =
      typeof body.expiredDate === 'string' && body.expiredDate ? body.expiredDate : null;

    if (!name) {
      return Response.json(
        { message: 'User name is required.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    await createUser({ name, expiredDate });

    return Response.json(
      { success: true },
      {
        status: 201,
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    return getSafeErrorResponse(error);
  }
}
