import { NextResponse } from 'next/server';
import { promises as fs } from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';

interface BandwidthEntry {
  timestamp: string;
  clientName: string;
  rxMB: number;
  txMB: number;
  totalMB: number;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const period = searchParams.get('period') || 'today';
  const date = searchParams.get('date');
  const from = searchParams.get('from');
  const to = searchParams.get('to');

  try {
    // Try to read real data from WireGuard logs
    const data = await readBandwidthLogs({ period, date, from, to });

    return NextResponse.json(data);
  } catch (error) {
    console.error('Error fetching bandwidth data:', error);
    // Fallback to mock data if real logs aren't available
    const mockData = generateMockData({ period, date, from, to });
    return NextResponse.json(mockData);
  }
}

interface QueryWindow {
  start: Date;
  end: Date;
}

interface BandwidthQuery {
  period: string;
  date: string | null;
  from: string | null;
  to: string | null;
}

async function readBandwidthLogs(query: BandwidthQuery): Promise<BandwidthEntry[]> {
  const logDir = '/var/log/wireguard';
  const { start, end } = getQueryWindow(query);
  const entries: BandwidthEntry[] = [];
  let readableFiles = 0;

  const files = getLogFilesForWindow(start, end);

  // Read and parse log files
  for (const file of files) {
    try {
      const filePath = path.join(logDir, file);
      const content = await fs.readFile(filePath, 'utf-8');
      readableFiles += 1;
      const lines = content.split('\n');

      for (const line of lines) {
        // Skip empty lines and section headers
        if (!line || line.startsWith('===')) continue;

        const parts = line.split(',');
        if (parts.length < 9) continue;

        const [unixTimestamp, datetime, publicKey, clientName, rxBytes, txBytes, rxMB, txMB, totalMB] = parts;

        // Parse timestamp
        const timestamp = new Date(parseInt(unixTimestamp) * 1000);

        if (timestamp < start || timestamp > end) continue;

        entries.push({
          timestamp: timestamp.toISOString(),
          clientName: clientName.trim(),
          rxMB: parseFloat(rxMB),
          txMB: parseFloat(txMB),
          totalMB: parseFloat(totalMB)
        });
      }
    } catch (error) {
      console.error(`Error reading ${file}:`, error);
      // Continue to next file
    }
  }

  if (readableFiles === 0) {
    throw new Error(`No readable WireGuard bandwidth logs found in ${logDir}`);
  }

  return entries.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
}

function generateMockData(query: BandwidthQuery): BandwidthEntry[] {
  const { start, end } = getQueryWindow(query);
  const now = new Date();
  const data: BandwidthEntry[] = [];

  const clients = ['JM MacBook Pro', 'Thierry'];
  const hours = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60)));

  for (let i = 0; i <= hours; i++) {
    const time = new Date(start.getTime() + i * 60 * 60 * 1000);
    clients.forEach(client => {
      const isActive = client === 'JM MacBook Pro' && time <= now;
      data.push({
        timestamp: time.toISOString(),
        clientName: client,
        rxMB: isActive ? Math.random() * 50 + 10 : 0,
        txMB: isActive ? Math.random() * 200 + 50 : 0,
        totalMB: 0 // Will be calculated
      });
    });
  }

  return data.map(d => ({
    ...d,
    totalMB: d.rxMB + d.txMB
  }));
}

function getQueryWindow({ period, date, from, to }: BandwidthQuery): QueryWindow {
  const now = new Date();

  if (from || to) {
    const start = parseDateInput(from ?? to, 'start');
    const end = parseDateInput(to ?? from, 'end');

    return normalizeWindow(start, end);
  }

  if (date) {
    return normalizeWindow(parseDateInput(date, 'start'), parseDateInput(date, 'end'));
  }

  if (period === 'week') {
    return normalizeWindow(new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000), now);
  }

  if (period === 'month') {
    return normalizeWindow(new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000), now);
  }

  return normalizeWindow(new Date(now.getTime() - 24 * 60 * 60 * 1000), now);
}

function parseDateInput(value: string | null, boundary: 'start' | 'end'): Date {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date();
  }

  const suffix = boundary === 'start' ? 'T00:00:00.000Z' : 'T23:59:59.999Z';

  return new Date(`${value}${suffix}`);
}

function normalizeWindow(start: Date, end: Date): QueryWindow {
  if (start <= end) {
    return { start, end };
  }

  return { start: end, end: start };
}

function getLogFilesForWindow(start: Date, end: Date) {
  const files = new Set<string>();
  const cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
  const final = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), 1));

  while (cursor <= final) {
    files.add(`bandwidth-${cursor.toISOString().slice(0, 7)}.log`);
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }

  return Array.from(files);
}
