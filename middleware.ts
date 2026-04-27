import { NextRequest, NextResponse } from 'next/server';

const username = process.env.DASHBOARD_USER;
const password = process.env.DASHBOARD_PASSWORD;

export function middleware(request: NextRequest) {
  if (!username || !password) {
    return NextResponse.next();
  }

  const authHeader = request.headers.get('authorization');

  if (authHeader?.startsWith('Basic ')) {
    const encodedCredentials = authHeader.slice('Basic '.length);
    const [providedUser, providedPassword] = atob(encodedCredentials).split(':');

    if (providedUser === username && providedPassword === password) {
      return NextResponse.next();
    }
  }

  return new NextResponse('Authentication required', {
    status: 401,
    headers: {
      'WWW-Authenticate': 'Basic realm="WireGuard Dashboard"',
    },
  });
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
