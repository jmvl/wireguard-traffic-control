export interface WgEasyUser {
  id: string;
  name: string;
  enabled: boolean;
  address: string;
  publicKey: string;
  createdAt: string | null;
  updatedAt: string | null;
  expiredAt: string | null;
  latestHandshakeAt: string | null;
  transferRx: number | null;
  transferTx: number | null;
  endpoint: string | null;
  downloadableConfig: boolean;
}

export interface CreateWgEasyUserInput {
  name: string;
  expiredDate?: string | null;
}

export interface UpdateWgEasyUserInput {
  name?: string;
  address?: string;
  expireDate?: string | null;
  enabled?: boolean;
}

export class WgEasyConfigError extends Error {
  constructor() {
    super('WireGuard user management is not configured.');
    this.name = 'WgEasyConfigError';
  }
}

export class WgEasyApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'WgEasyApiError';
    this.status = status;
  }
}

function getConfig() {
  const apiUrl = process.env.WG_EASY_API_URL?.replace(/\/+$/, '');
  const password = process.env.WG_EASY_API_PASSWORD;

  if (!apiUrl || !password) {
    throw new WgEasyConfigError();
  }

  return { apiUrl, password };
}

async function request(path: string, init: RequestInit = {}) {
  const { apiUrl, password } = getConfig();
  const headers = new Headers(init.headers);

  headers.set('Authorization', password);

  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${apiUrl}/api${path}`, {
    ...init,
    headers,
    cache: 'no-store',
  });

  if (!response.ok) {
    let message = `wg-easy request failed with status ${response.status}`;

    try {
      const body = await response.json();
      if (body?.error || body?.message) {
        message = String(body.error || body.message);
      }
    } catch {
      // Keep the generic message if wg-easy did not return JSON.
    }

    throw new WgEasyApiError(message, response.status);
  }

  return response;
}

export async function listUsers(): Promise<WgEasyUser[]> {
  const response = await request('/wireguard/client');
  return response.json();
}

export async function createUser(input: CreateWgEasyUserInput) {
  await request('/wireguard/client', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateUser(clientId: string, input: UpdateWgEasyUserInput) {
  if (input.name !== undefined) {
    await request(`/wireguard/client/${encodeURIComponent(clientId)}/name`, {
      method: 'PUT',
      body: JSON.stringify({ name: input.name }),
    });
  }

  if (input.address !== undefined) {
    await request(`/wireguard/client/${encodeURIComponent(clientId)}/address`, {
      method: 'PUT',
      body: JSON.stringify({ address: input.address }),
    });
  }

  if (input.expireDate !== undefined) {
    await request(`/wireguard/client/${encodeURIComponent(clientId)}/expireDate`, {
      method: 'PUT',
      body: JSON.stringify({ expireDate: input.expireDate }),
    });
  }

  if (input.enabled !== undefined) {
    await request(
      `/wireguard/client/${encodeURIComponent(clientId)}/${input.enabled ? 'enable' : 'disable'}`,
      { method: 'POST' },
    );
  }
}

export async function deleteUser(clientId: string) {
  await request(`/wireguard/client/${encodeURIComponent(clientId)}`, {
    method: 'DELETE',
  });
}

export async function getUserQrCode(clientId: string) {
  const response = await request(`/wireguard/client/${encodeURIComponent(clientId)}/qrcode.svg`);
  return response.text();
}

export async function getUserConfiguration(clientId: string) {
  const response = await request(`/wireguard/client/${encodeURIComponent(clientId)}/configuration`);
  return response.text();
}

export function getSafeErrorResponse(error: unknown) {
  if (error instanceof WgEasyConfigError) {
    return Response.json(
      {
        configured: false,
        message: 'WireGuard user management is not configured.',
      },
      {
        status: 503,
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  }

  if (error instanceof WgEasyApiError) {
    console.error('wg-easy API error:', error.message);

    return Response.json(
      {
        configured: true,
        message: 'WireGuard user management request failed.',
      },
      {
        status: error.status >= 400 && error.status < 600 ? error.status : 502,
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  }

  console.error('Unexpected WireGuard user management error:', error);

  return Response.json(
    {
      configured: true,
      message: 'WireGuard user management is temporarily unavailable.',
    },
    {
      status: 502,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}
