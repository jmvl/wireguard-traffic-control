'use client';

import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ArrowDownToLine,
  ArrowUpFromLine,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Gauge,
  Plus,
  QrCode,
  RadioTower,
  RefreshCcw,
  ShieldCheck,
  Trash2,
  UserRound,
  Wifi,
} from 'lucide-react';

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ThemeToggle } from '@/components/theme-toggle';

interface BandwidthEntry {
  timestamp: string;
  clientName: string;
  rxMB: number;
  txMB: number;
  totalMB: number;
}

interface ClientStats {
  name: string;
  download: number;
  upload: number;
  total: number;
}

interface WireGuardUser {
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

type AnalysisMode = 'last24' | 'day' | 'range';
type TimelineChartMode = 'area' | 'bars' | 'line' | 'histogram';

const chartPalette = ['#0891b2', '#059669', '#d97706', '#7c3aed', '#dc2626'];
const numberFormatter = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 2,
});

const statCards = [
  {
    key: 'download',
    label: 'Download',
    Icon: ArrowDownToLine,
    tone: 'text-cyan-600 dark:text-cyan-300',
  },
  {
    key: 'upload',
    label: 'Upload',
    Icon: ArrowUpFromLine,
    tone: 'text-emerald-600 dark:text-emerald-300',
  },
  {
    key: 'total',
    label: 'Total traffic',
    Icon: Activity,
    tone: 'text-amber-600 dark:text-amber-300',
  },
] as const;

const timelineChartMargin = { top: 8, right: 18, bottom: 20, left: 34 };
const clientChartMargin = { top: 8, right: 16, bottom: 12, left: 34 };
const trafficAxisLabel = {
  value: 'Traffic',
  angle: -90,
  position: 'insideLeft' as const,
  dx: -28,
};

function formatBandwidth(value: number) {
  if (value >= 1024) {
    return `${numberFormatter.format(value / 1024)} GB`;
  }

  return `${numberFormatter.format(value)} MB`;
}

function formatAxisBandwidth(value: number) {
  if (value >= 1024) {
    return `${numberFormatter.format(value / 1024)} GB`;
  }

  return `${numberFormatter.format(value)} MB`;
}

function formatTooltipValue(value: number | string, name: number | string) {
  const label = String(name);

  return [formatBandwidth(Number(value)), label === 'total' ? 'Total traffic' : label];
}

function formatUpdatedAt(date: Date | null) {
  if (!date) {
    return 'Waiting for first sample';
  }

  return date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getDateInputValue(date: Date) {
  return date.toISOString().slice(0, 10);
}

function getStartOfPreviousDay() {
  const date = new Date();
  date.setDate(date.getDate() - 1);

  return getDateInputValue(date);
}

function formatDateLabel(value: string) {
  return new Date(`${value}T00:00:00.000Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function formatDateTime(value: string | null) {
  if (!value) {
    return 'Never';
  }

  return new Date(value).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDateInput(value: string | null) {
  if (!value) {
    return '';
  }

  return new Date(value).toISOString().slice(0, 10);
}

export default function Dashboard() {
  const [data, setData] = useState<BandwidthEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeView, setActiveView] = useState('timeline');
  const [analysisMode, setAnalysisMode] = useState<AnalysisMode>('last24');
  const [timelineChartMode, setTimelineChartMode] = useState<TimelineChartMode>('area');
  const [selectedDate, setSelectedDate] = useState(getDateInputValue(new Date()));
  const [fromDate, setFromDate] = useState(getStartOfPreviousDay());
  const [toDate, setToDate] = useState(getDateInputValue(new Date()));
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 60000);

    return () => clearInterval(interval);
  }, [analysisMode, selectedDate, fromDate, toDate]);

  const fetchData = async () => {
    try {
      setLoading(true);
      const response = await fetch(`/api/bandwidth?${getAnalysisQuery()}`);
      const json = await response.json();

      setData(json);
      setLastUpdated(new Date());
    } catch (error) {
      console.error('Failed to fetch bandwidth data:', error);
    } finally {
      setLoading(false);
    }
  };

  const getAnalysisQuery = () => {
    const params = new URLSearchParams();

    if (analysisMode === 'day') {
      params.set('date', selectedDate);
    } else if (analysisMode === 'range') {
      params.set('from', fromDate);
      params.set('to', toDate);
    } else {
      params.set('period', 'today');
    }

    return params.toString();
  };

  const analysisLabel =
    analysisMode === 'day'
      ? formatDateLabel(selectedDate)
      : analysisMode === 'range'
        ? `${formatDateLabel(fromDate)} - ${formatDateLabel(toDate)}`
        : 'Last 24 hours';

  const timelineWindowHours = useMemo(() => {
    if (data.length < 2) {
      return 24;
    }

    const first = new Date(data[0].timestamp).getTime();
    const last = new Date(data[data.length - 1].timestamp).getTime();

    return Math.max(1, (last - first) / (1000 * 60 * 60));
  }, [data]);

  const hourlyData = useMemo(() => {
    return data
      .reduce((acc: Array<Record<string, number | string>>, entry) => {
        const entryDate = new Date(entry.timestamp);
        const hour =
          timelineWindowHours > 72
            ? entryDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
            : entryDate.toLocaleTimeString('en-US', {
                hour: '2-digit',
                minute: '2-digit',
              });

        const existing = acc.find((item) => item.time === hour);

        if (existing) {
          existing[entry.clientName] = Number(existing[entry.clientName] ?? 0) + entry.totalMB;
          existing.total = Number(existing.total ?? 0) + entry.totalMB;
        } else {
          acc.push({
            time: hour,
            [entry.clientName]: entry.totalMB,
            total: entry.totalMB,
          });
        }

        return acc;
      }, [])
      .slice(timelineWindowHours > 72 ? -45 : -72);
  }, [data, timelineWindowHours]);

  const clientStats = useMemo<ClientStats[]>(() => {
    return Array.from(
      data
        .reduce((acc, entry) => {
          if (!acc.has(entry.clientName)) {
            acc.set(entry.clientName, {
              name: entry.clientName,
              download: 0,
              upload: 0,
              total: 0,
            });
          }

          const stats = acc.get(entry.clientName)!;
          stats.download += entry.rxMB;
          stats.upload += entry.txMB;
          stats.total += entry.totalMB;

          return acc;
        }, new Map<string, ClientStats>())
        .values(),
    ).sort((a, b) => b.total - a.total);
  }, [data]);

  const totalDownload = clientStats.reduce((sum, client) => sum + client.download, 0);
  const totalUpload = clientStats.reduce((sum, client) => sum + client.upload, 0);
  const totalBandwidth = totalDownload + totalUpload;
  const topClient = clientStats[0]?.name ?? 'No active client';

  const statValues = {
    download: totalDownload,
    upload: totalUpload,
    total: totalBandwidth,
  };

  const activeClients = clientStats.filter((client) => client.total > 0).length;

  return (
    <main className="min-h-screen bg-stone-50 text-stone-950 dark:bg-neutral-950 dark:text-stone-50">
      <section className="border-b border-stone-200 bg-white/80 backdrop-blur dark:border-white/10 dark:bg-neutral-950/80">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-5 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="flex items-center gap-4"
            >
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-cyan-950 text-cyan-100 shadow-sm dark:bg-cyan-300 dark:text-cyan-950">
                <Wifi className="h-6 w-6" />
              </div>
              <div>
                <p className="text-sm font-medium text-cyan-700 dark:text-cyan-300">
                  wg.accelior.com
                </p>
                <h1 className="text-2xl font-semibold sm:text-3xl">
                  WireGuard Traffic Control
                </h1>
              </div>
            </motion.div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={fetchData}
                className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-stone-200 bg-white text-stone-700 shadow-sm transition hover:bg-stone-100 focus:outline-none focus:ring-2 focus:ring-cyan-500 dark:border-white/10 dark:bg-white/5 dark:text-stone-100 dark:hover:bg-white/10"
                aria-label="Refresh bandwidth data"
                title="Refresh bandwidth data"
              >
                <RefreshCcw className="h-4 w-4" />
              </button>
              <ThemeToggle />
            </div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1, duration: 0.4 }}
            className="grid gap-3 md:grid-cols-4"
          >
            <StatusPill Icon={ShieldCheck} label="Gateway" value="Protected" />
            <StatusPill Icon={RadioTower} label="Clients" value={`${activeClients} active`} />
            <StatusPill Icon={Gauge} label="Top client" value={topClient} />
            <StatusPill Icon={Clock3} label="Updated" value={formatUpdatedAt(lastUpdated)} />
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.16, duration: 0.4 }}
            className="rounded-md border border-stone-200 bg-stone-50 p-3 dark:border-white/10 dark:bg-white/[0.04]"
          >
            <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <div className="flex items-center gap-2 text-sm font-medium text-stone-700 dark:text-stone-200">
                  <CalendarDays className="h-4 w-4 text-cyan-700 dark:text-cyan-300" />
                  Traffic analysis window
                </div>
                <p className="mt-1 text-sm text-stone-500 dark:text-stone-400">{analysisLabel}</p>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
                <div className="grid grid-cols-3 rounded-md bg-white p-1 shadow-sm dark:bg-neutral-900">
                  <button
                    type="button"
                    onClick={() => setAnalysisMode('last24')}
                    className={`rounded-sm px-3 py-2 text-sm font-medium transition ${
                      analysisMode === 'last24'
                        ? 'bg-cyan-950 text-white dark:bg-cyan-300 dark:text-cyan-950'
                        : 'text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-white/10'
                    }`}
                  >
                    24h
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnalysisMode('day')}
                    className={`rounded-sm px-3 py-2 text-sm font-medium transition ${
                      analysisMode === 'day'
                        ? 'bg-cyan-950 text-white dark:bg-cyan-300 dark:text-cyan-950'
                        : 'text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-white/10'
                    }`}
                  >
                    Day
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnalysisMode('range')}
                    className={`rounded-sm px-3 py-2 text-sm font-medium transition ${
                      analysisMode === 'range'
                        ? 'bg-cyan-950 text-white dark:bg-cyan-300 dark:text-cyan-950'
                        : 'text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-white/10'
                    }`}
                  >
                    Range
                  </button>
                </div>

                {analysisMode === 'day' ? (
                  <label className="flex flex-col gap-1 text-xs font-medium uppercase text-stone-500 dark:text-stone-400">
                    Date
                    <input
                      type="date"
                      value={selectedDate}
                      max={getDateInputValue(new Date())}
                      onChange={(event) => setSelectedDate(event.target.value)}
                      className="h-10 rounded-md border border-stone-200 bg-white px-3 text-sm normal-case text-stone-900 shadow-sm dark:border-white/10 dark:bg-neutral-900 dark:text-stone-50"
                    />
                  </label>
                ) : null}

                {analysisMode === 'range' ? (
                  <>
                    <label className="flex flex-col gap-1 text-xs font-medium uppercase text-stone-500 dark:text-stone-400">
                      From
                      <input
                        type="date"
                        value={fromDate}
                        max={toDate}
                        onChange={(event) => setFromDate(event.target.value)}
                        className="h-10 rounded-md border border-stone-200 bg-white px-3 text-sm normal-case text-stone-900 shadow-sm dark:border-white/10 dark:bg-neutral-900 dark:text-stone-50"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-xs font-medium uppercase text-stone-500 dark:text-stone-400">
                      To
                      <input
                        type="date"
                        value={toDate}
                        min={fromDate}
                        max={getDateInputValue(new Date())}
                        onChange={(event) => setToDate(event.target.value)}
                        className="h-10 rounded-md border border-stone-200 bg-white px-3 text-sm normal-case text-stone-900 shadow-sm dark:border-white/10 dark:bg-neutral-900 dark:text-stone-50"
                      />
                    </label>
                  </>
                ) : null}
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12, duration: 0.45 }}
          className="grid grid-cols-1 gap-4 md:grid-cols-3"
        >
          {statCards.map(({ key, label, Icon, tone }, index) => (
            <Card
              key={key}
              className="overflow-hidden border-stone-200 bg-white shadow-sm dark:border-white/10 dark:bg-white/[0.04]"
            >
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
                <CardTitle className="text-sm font-medium text-stone-600 dark:text-stone-300">
                  {label}
                </CardTitle>
                <div className="rounded-md bg-stone-100 p-2 dark:bg-white/10">
                  <Icon className={`h-4 w-4 ${tone}`} />
                </div>
              </CardHeader>
              <CardContent>
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.18 + index * 0.06, duration: 0.35 }}
                  className="text-3xl font-semibold"
                >
                  {formatBandwidth(statValues[key])}
                </motion.div>
                <div className="mt-4 h-2 overflow-hidden rounded-sm bg-stone-100 dark:bg-white/10">
                  <div
                    className="h-full rounded-sm bg-cyan-600 dark:bg-cyan-300"
                    style={{
                      width: `${Math.min(
                        100,
                        totalBandwidth ? (statValues[key] / totalBandwidth) * 100 : 0,
                      )}%`,
                    }}
                  />
                </div>
              </CardContent>
            </Card>
          ))}
        </motion.div>

        <Tabs value={activeView} onValueChange={setActiveView} className="mt-6 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <TabsList className="grid w-full grid-cols-3 sm:w-[390px]">
              <TabsTrigger value="timeline">Timeline</TabsTrigger>
              <TabsTrigger value="clients">Clients</TabsTrigger>
              <TabsTrigger value="users">Users</TabsTrigger>
            </TabsList>
            <p className="text-sm text-stone-500 dark:text-stone-400">
              Auto-refreshes every minute · {analysisLabel}
            </p>
          </div>

          <TabsContent value="timeline" className="space-y-4">
            <ChartCard
              title="Bandwidth Usage Over Time"
              description="VPN traffic volume across the selected analysis window."
            >
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-stone-500 dark:text-stone-400">
                  {timelineChartMode === 'histogram'
                    ? 'Total traffic per time bucket'
                    : 'Client traffic per time bucket'}
                </p>
                <div className="grid grid-cols-4 rounded-md bg-stone-100 p-1 dark:bg-white/10">
                  <button
                    type="button"
                    onClick={() => setTimelineChartMode('area')}
                    className={`rounded-sm px-3 py-2 text-sm font-medium transition ${
                      timelineChartMode === 'area'
                        ? 'bg-white text-stone-950 shadow-sm dark:bg-neutral-950 dark:text-stone-50'
                        : 'text-stone-600 hover:bg-white/60 dark:text-stone-300 dark:hover:bg-white/10'
                    }`}
                  >
                    Area
                  </button>
                  <button
                    type="button"
                    onClick={() => setTimelineChartMode('bars')}
                    className={`rounded-sm px-3 py-2 text-sm font-medium transition ${
                      timelineChartMode === 'bars'
                        ? 'bg-white text-stone-950 shadow-sm dark:bg-neutral-950 dark:text-stone-50'
                        : 'text-stone-600 hover:bg-white/60 dark:text-stone-300 dark:hover:bg-white/10'
                    }`}
                  >
                    Bars
                  </button>
                  <button
                    type="button"
                    onClick={() => setTimelineChartMode('histogram')}
                    className={`rounded-sm px-3 py-2 text-sm font-medium transition ${
                      timelineChartMode === 'histogram'
                        ? 'bg-white text-stone-950 shadow-sm dark:bg-neutral-950 dark:text-stone-50'
                        : 'text-stone-600 hover:bg-white/60 dark:text-stone-300 dark:hover:bg-white/10'
                    }`}
                  >
                    Histogram
                  </button>
                  <button
                    type="button"
                    onClick={() => setTimelineChartMode('line')}
                    className={`rounded-sm px-3 py-2 text-sm font-medium transition ${
                      timelineChartMode === 'line'
                        ? 'bg-white text-stone-950 shadow-sm dark:bg-neutral-950 dark:text-stone-50'
                        : 'text-stone-600 hover:bg-white/60 dark:text-stone-300 dark:hover:bg-white/10'
                    }`}
                  >
                    Line
                  </button>
                </div>
              </div>

              {loading ? (
                <LoadingPanel />
              ) : hourlyData.length ? (
                <ResponsiveContainer width="100%" height={420}>
                  {timelineChartMode === 'area' ? (
                    <AreaChart data={hourlyData} margin={timelineChartMargin}>
                      <defs>
                        {clientStats.map((client, index) => (
                          <linearGradient
                            key={client.name}
                            id={`client-${index}`}
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="1"
                          >
                            <stop
                              offset="5%"
                              stopColor={chartPalette[index % chartPalette.length]}
                              stopOpacity={0.45}
                            />
                            <stop
                              offset="95%"
                              stopColor={chartPalette[index % chartPalette.length]}
                              stopOpacity={0.05}
                            />
                          </linearGradient>
                        ))}
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(120,113,108,0.24)" />
                      <XAxis
                        dataKey="time"
                        tickLine={false}
                        axisLine={false}
                        label={{ value: timelineWindowHours > 72 ? 'Date' : 'Time', position: 'insideBottom', offset: -4 }}
                      />
                      <YAxis
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(value) => formatAxisBandwidth(Number(value))}
                        tickMargin={12}
                        width={104}
                        label={trafficAxisLabel}
                      />
                      <Tooltip formatter={formatTooltipValue} />
                      <Legend />
                      {clientStats.map((client, index) => (
                        <Area
                          key={client.name}
                          type="monotone"
                          dataKey={client.name}
                          stackId="1"
                          stroke={chartPalette[index % chartPalette.length]}
                          fill={`url(#client-${index})`}
                        />
                      ))}
                    </AreaChart>
                  ) : timelineChartMode === 'bars' ? (
                    <BarChart data={hourlyData} margin={timelineChartMargin}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(120,113,108,0.24)" />
                      <XAxis
                        dataKey="time"
                        tickLine={false}
                        axisLine={false}
                        label={{ value: timelineWindowHours > 72 ? 'Date' : 'Time', position: 'insideBottom', offset: -4 }}
                      />
                      <YAxis
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(value) => formatAxisBandwidth(Number(value))}
                        tickMargin={12}
                        width={104}
                        label={trafficAxisLabel}
                      />
                      <Tooltip formatter={formatTooltipValue} />
                      <Legend />
                      {clientStats.map((client, index) => (
                        <Bar
                          key={client.name}
                          dataKey={client.name}
                          stackId="traffic"
                          fill={chartPalette[index % chartPalette.length]}
                          radius={index === clientStats.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]}
                        />
                      ))}
                    </BarChart>
                  ) : timelineChartMode === 'histogram' ? (
                    <BarChart data={hourlyData} margin={timelineChartMargin}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(120,113,108,0.24)" />
                      <XAxis
                        dataKey="time"
                        tickLine={false}
                        axisLine={false}
                        label={{ value: timelineWindowHours > 72 ? 'Date' : 'Time', position: 'insideBottom', offset: -4 }}
                      />
                      <YAxis
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(value) => formatAxisBandwidth(Number(value))}
                        tickMargin={12}
                        width={104}
                        label={trafficAxisLabel}
                      />
                      <Tooltip formatter={formatTooltipValue} />
                      <Legend />
                      <Bar dataKey="total" fill="#d97706" name="Total traffic" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  ) : (
                    <LineChart data={hourlyData} margin={timelineChartMargin}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(120,113,108,0.24)" />
                      <XAxis
                        dataKey="time"
                        tickLine={false}
                        axisLine={false}
                        label={{ value: timelineWindowHours > 72 ? 'Date' : 'Time', position: 'insideBottom', offset: -4 }}
                      />
                      <YAxis
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(value) => formatAxisBandwidth(Number(value))}
                        tickMargin={12}
                        width={104}
                        label={trafficAxisLabel}
                      />
                      <Tooltip formatter={formatTooltipValue} />
                      <Legend />
                      {clientStats.map((client, index) => (
                        <Line
                          key={client.name}
                          type="monotone"
                          dataKey={client.name}
                          stroke={chartPalette[index % chartPalette.length]}
                          strokeWidth={2}
                          dot={false}
                        />
                      ))}
                    </LineChart>
                  )}
                </ResponsiveContainer>
              ) : (
                <EmptyPanel />
              )}
            </ChartCard>
          </TabsContent>

          <TabsContent value="clients" className="space-y-4">
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(360px,0.8fr)]">
              <ChartCard
                title="Bandwidth by Client"
                description="Download and upload volume per VPN peer."
              >
                {loading ? (
                  <LoadingPanel />
                ) : clientStats.length ? (
                  <ResponsiveContainer width="100%" height={420}>
                    <BarChart data={clientStats} margin={clientChartMargin}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(120,113,108,0.24)" />
                      <XAxis dataKey="name" tickLine={false} axisLine={false} />
                      <YAxis
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(value) => formatAxisBandwidth(Number(value))}
                        tickMargin={12}
                        width={104}
                        label={trafficAxisLabel}
                      />
                      <Tooltip formatter={formatTooltipValue} />
                      <Legend />
                      <Bar dataKey="download" fill="#0891b2" name="Download" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="upload" fill="#059669" name="Upload" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyPanel />
                )}
              </ChartCard>

              <Card className="border-stone-200 bg-white shadow-sm dark:border-white/10 dark:bg-white/[0.04]">
                <CardHeader>
                  <CardTitle className="text-lg">Client Details</CardTitle>
                  <CardDescription>Ranked by total transfer volume.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {clientStats.length ? (
                    clientStats.map((client, index) => (
                      <motion.div
                        key={client.name}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: index * 0.04, duration: 0.28 }}
                        className="rounded-md border border-stone-200 p-4 dark:border-white/10"
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <p className="font-medium">{client.name}</p>
                            <p className="mt-1 text-sm text-stone-500 dark:text-stone-400">
                              Down {formatBandwidth(client.download)} · Up {formatBandwidth(client.upload)}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-semibold">{formatBandwidth(client.total)}</p>
                            <p className="text-xs text-stone-500 dark:text-stone-400">total</p>
                          </div>
                        </div>
                        <div className="mt-4 h-2 overflow-hidden rounded-sm bg-stone-100 dark:bg-white/10">
                          <div
                            className="h-full rounded-sm bg-emerald-600 dark:bg-emerald-300"
                            style={{
                              width: `${Math.min(
                                100,
                                totalBandwidth ? (client.total / totalBandwidth) * 100 : 0,
                              )}%`,
                            }}
                          />
                        </div>
                      </motion.div>
                    ))
                  ) : (
                    <EmptyPanel compact />
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="users" className="space-y-4">
            <UsersPanel />
          </TabsContent>
        </Tabs>
      </div>
    </main>
  );
}

function StatusPill({
  Icon,
  label,
  value,
}: {
  Icon: typeof ShieldCheck;
  label: string;
  value: string;
}) {
  return (
    <div className="flex min-h-16 items-center gap-3 rounded-md border border-stone-200 bg-stone-50 px-4 py-3 dark:border-white/10 dark:bg-white/[0.04]">
      <Icon className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300" />
      <div className="min-w-0">
        <p className="text-xs uppercase text-stone-500 dark:text-stone-400">{label}</p>
        <p className="truncate text-sm font-medium">{value}</p>
      </div>
    </div>
  );
}

function ChartCard({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="border-stone-200 bg-white shadow-sm dark:border-white/10 dark:bg-white/[0.04]">
      <CardHeader>
        <CardTitle className="text-lg">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function LoadingPanel() {
  return (
    <div className="flex h-[420px] items-center justify-center rounded-md border border-dashed border-stone-200 dark:border-white/10">
      <div className="flex items-center gap-3 text-sm text-stone-500 dark:text-stone-400">
        <RefreshCcw className="h-4 w-4 animate-spin" />
        Loading traffic samples
      </div>
    </div>
  );
}

function EmptyPanel({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`flex ${compact ? 'h-36' : 'h-[420px]'} items-center justify-center rounded-md border border-dashed border-stone-200 px-4 text-center text-sm text-stone-500 dark:border-white/10 dark:text-stone-400`}
    >
      No bandwidth samples are available for this view.
    </div>
  );
}

function UsersPanel() {
  const [users, setUsers] = useState<WireGuardUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [usersConfigured, setUsersConfigured] = useState(true);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<WireGuardUser | null>(null);
  const [deletingUser, setDeletingUser] = useState<WireGuardUser | null>(null);
  const [visibleQrUserId, setVisibleQrUserId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [createForm, setCreateForm] = useState({ name: '', expiredDate: '' });
  const [editForm, setEditForm] = useState({
    name: '',
    address: '',
    expireDate: '',
    enabled: true,
  });

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    try {
      setLoadingUsers(true);
      setUsersError(null);
      const response = await fetch('/api/users', { cache: 'no-store' });
      const body = await response.json();

      if (!response.ok) {
        setUsersConfigured(body.configured !== false);
        setUsersError(body.message ?? 'Unable to load WireGuard users.');
        setUsers([]);
        return;
      }

      setUsersConfigured(true);
      setUsers(body.users ?? []);
    } catch (error) {
      console.error('Failed to load WireGuard users:', error);
      setUsersError('Unable to load WireGuard users.');
    } finally {
      setLoadingUsers(false);
    }
  };

  const runUserAction = async (
    actionId: string,
    action: () => Promise<Response>,
    onSuccess?: () => void,
  ) => {
    try {
      setBusyAction(actionId);
      setUsersError(null);
      const response = await action();

      if (!response.ok) {
        let message = 'WireGuard user action failed.';
        try {
          const body = await response.json();
          message = body.message ?? message;
        } catch {
          // Keep generic message for non-JSON errors.
        }
        setUsersError(message);
        return;
      }

      onSuccess?.();
      await fetchUsers();
    } catch (error) {
      console.error('WireGuard user action failed:', error);
      setUsersError('WireGuard user action failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const openEdit = (user: WireGuardUser) => {
    setEditingUser(user);
    setEditForm({
      name: user.name,
      address: user.address,
      expireDate: formatDateInput(user.expiredAt),
      enabled: user.enabled,
    });
  };

  const createUser = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    await runUserAction(
      'create',
      () =>
        fetch('/api/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: createForm.name,
            expiredDate: createForm.expiredDate || null,
          }),
        }),
      () => {
        setCreateOpen(false);
        setCreateForm({ name: '', expiredDate: '' });
      },
    );
  };

  const updateCurrentUser = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingUser) return;

    await runUserAction(
      `edit-${editingUser.id}`,
      () =>
        fetch(`/api/users/${editingUser.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: editForm.name,
            address: editForm.address,
            expireDate: editForm.expireDate || null,
            enabled: editForm.enabled,
          }),
        }),
      () => setEditingUser(null),
    );
  };

  const deleteCurrentUser = async () => {
    if (!deletingUser) return;

    await runUserAction(
      `delete-${deletingUser.id}`,
      () => fetch(`/api/users/${deletingUser.id}`, { method: 'DELETE' }),
      () => {
        if (visibleQrUserId === deletingUser.id) {
          setVisibleQrUserId(null);
        }
        setDeletingUser(null);
      },
    );
  };

  const toggleUserEnabled = async (user: WireGuardUser) => {
    await runUserAction(`toggle-${user.id}`, () =>
      fetch(`/api/users/${user.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: !user.enabled }),
      }),
    );
  };

  return (
    <>
      <Card className="border-stone-200 bg-white shadow-sm dark:border-white/10 dark:bg-white/[0.04]">
        <CardHeader className="gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <UserRound className="h-5 w-5 text-cyan-700 dark:text-cyan-300" />
              WireGuard Users
            </CardTitle>
            <CardDescription>
              Create, edit, disable, delete, and provision VPN peers from wg-easy.
            </CardDescription>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={fetchUsers}
              className="inline-flex h-10 items-center gap-2 rounded-md border border-stone-200 bg-white px-3 text-sm font-medium text-stone-700 shadow-sm transition hover:bg-stone-100 dark:border-white/10 dark:bg-white/5 dark:text-stone-100 dark:hover:bg-white/10"
            >
              <RefreshCcw className={`h-4 w-4 ${loadingUsers ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              disabled={!usersConfigured}
              className="inline-flex h-10 items-center gap-2 rounded-md bg-cyan-950 px-3 text-sm font-medium text-white shadow-sm transition hover:bg-cyan-900 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-cyan-300 dark:text-cyan-950 dark:hover:bg-cyan-200"
            >
              <Plus className="h-4 w-4" />
              New user
            </button>
          </div>
        </CardHeader>
        <CardContent>
          {usersError ? (
            <div className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
              {usersError}
            </div>
          ) : null}

          {loadingUsers ? (
            <LoadingPanel />
          ) : users.length ? (
            <div className="overflow-hidden rounded-md border border-stone-200 dark:border-white/10">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-stone-200 text-sm dark:divide-white/10">
                  <thead className="bg-stone-50 text-left text-xs uppercase text-stone-500 dark:bg-white/[0.04] dark:text-stone-400">
                    <tr>
                      <th className="px-4 py-3 font-medium">User</th>
                      <th className="px-4 py-3 font-medium">Address</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Expiry</th>
                      <th className="px-4 py-3 font-medium">Handshake</th>
                      <th className="px-4 py-3 font-medium">Transfer</th>
                      <th className="px-4 py-3 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200 dark:divide-white/10">
                    {users.map((user) => (
                      <tr key={user.id} className="align-top">
                        <td className="px-4 py-4">
                          <p className="font-medium text-stone-950 dark:text-stone-50">{user.name}</p>
                          <p className="mt-1 max-w-[220px] truncate font-mono text-xs text-stone-500 dark:text-stone-400">
                            {user.publicKey}
                          </p>
                        </td>
                        <td className="px-4 py-4 font-mono text-sm">{user.address}</td>
                        <td className="px-4 py-4">
                          <span
                            className={`inline-flex items-center gap-1 rounded-sm px-2 py-1 text-xs font-medium ${
                              user.enabled
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
                                : 'bg-stone-100 text-stone-600 dark:bg-white/10 dark:text-stone-300'
                            }`}
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            {user.enabled ? 'Enabled' : 'Disabled'}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-stone-600 dark:text-stone-300">
                          {user.expiredAt ? formatDateTime(user.expiredAt) : 'No expiry'}
                        </td>
                        <td className="px-4 py-4 text-stone-600 dark:text-stone-300">
                          {formatDateTime(user.latestHandshakeAt)}
                        </td>
                        <td className="px-4 py-4 text-stone-600 dark:text-stone-300">
                          Down {formatBandwidth((user.transferRx ?? 0) / 1024 / 1024)}
                          <br />
                          Up {formatBandwidth((user.transferTx ?? 0) / 1024 / 1024)}
                        </td>
                        <td className="px-4 py-4">
                          <div className="flex flex-wrap justify-end gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setVisibleQrUserId(visibleQrUserId === user.id ? null : user.id)
                              }
                              disabled={!user.downloadableConfig}
                              className="inline-flex h-9 items-center gap-2 rounded-md border border-stone-200 bg-white px-3 text-xs font-medium text-stone-700 shadow-sm transition hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:bg-white/5 dark:text-stone-100 dark:hover:bg-white/10"
                              title={
                                user.downloadableConfig
                                  ? 'Show WireGuard QR code'
                                  : 'Configuration is not downloadable for this peer'
                              }
                            >
                              {visibleQrUserId === user.id ? (
                                <EyeOff className="h-3.5 w-3.5" />
                              ) : (
                                <QrCode className="h-3.5 w-3.5" />
                              )}
                              {visibleQrUserId === user.id ? 'Hide QR' : 'Show QR'}
                            </button>
                            {user.downloadableConfig ? (
                              <a
                                href={`/api/users/${user.id}/configuration`}
                                className="inline-flex h-9 items-center gap-2 rounded-md border border-stone-200 bg-white px-3 text-xs font-medium text-stone-700 shadow-sm transition hover:bg-stone-100 dark:border-white/10 dark:bg-white/5 dark:text-stone-100 dark:hover:bg-white/10"
                              >
                                <Download className="h-3.5 w-3.5" />
                                Config
                              </a>
                            ) : (
                              <span className="inline-flex h-9 items-center gap-2 rounded-md border border-stone-200 bg-stone-50 px-3 text-xs font-medium text-stone-400 dark:border-white/10 dark:bg-white/5">
                                <Download className="h-3.5 w-3.5" />
                                No config
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => openEdit(user)}
                              className="inline-flex h-9 items-center gap-2 rounded-md border border-stone-200 bg-white px-3 text-xs font-medium text-stone-700 shadow-sm transition hover:bg-stone-100 dark:border-white/10 dark:bg-white/5 dark:text-stone-100 dark:hover:bg-white/10"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleUserEnabled(user)}
                              disabled={busyAction === `toggle-${user.id}`}
                              className="inline-flex h-9 items-center rounded-md border border-stone-200 bg-white px-3 text-xs font-medium text-stone-700 shadow-sm transition hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:bg-white/5 dark:text-stone-100 dark:hover:bg-white/10"
                            >
                              {user.enabled ? 'Disable' : 'Enable'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingUser(user)}
                              className="inline-flex h-9 items-center gap-2 rounded-md border border-red-200 bg-white px-3 text-xs font-medium text-red-700 shadow-sm transition hover:bg-red-50 dark:border-red-500/30 dark:bg-white/5 dark:text-red-300 dark:hover:bg-red-500/10"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {visibleQrUserId ? (
                <div className="border-t border-stone-200 bg-stone-50 p-4 dark:border-white/10 dark:bg-white/[0.03]">
                  <div className="flex flex-col gap-4 md:flex-row md:items-start">
                    <div className="rounded-md border border-stone-200 bg-white p-3 dark:border-white/10 dark:bg-white">
                      <img
                        src={`/api/users/${visibleQrUserId}/qrcode.svg`}
                        alt="WireGuard configuration QR code"
                        className="h-64 w-64"
                      />
                    </div>
                    <div>
                      <p className="font-medium">Sensitive VPN credential</p>
                      <p className="mt-1 max-w-xl text-sm text-stone-500 dark:text-stone-400">
                        This QR code contains the full WireGuard client configuration. Hide it
                        before sharing your screen or leaving the dashboard open.
                      </p>
                      <button
                        type="button"
                        onClick={() => setVisibleQrUserId(null)}
                        className="mt-4 inline-flex h-9 items-center gap-2 rounded-md border border-stone-200 bg-white px-3 text-sm font-medium text-stone-700 shadow-sm transition hover:bg-stone-100 dark:border-white/10 dark:bg-white/5 dark:text-stone-100 dark:hover:bg-white/10"
                      >
                        <Eye className="h-4 w-4" />
                        Hide QR
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          ) : usersConfigured ? (
            <EmptyPanel compact />
          ) : (
            <div className="rounded-md border border-dashed border-stone-200 px-4 py-10 text-center text-sm text-stone-500 dark:border-white/10 dark:text-stone-400">
              Set `WG_EASY_API_URL` and `WG_EASY_API_PASSWORD` to enable user management.
            </div>
          )}
        </CardContent>
      </Card>

      {createOpen ? (
        <UserModal title="Create user" onClose={() => setCreateOpen(false)}>
          <form onSubmit={createUser} className="space-y-4">
            <UserTextInput
              label="Name"
              value={createForm.name}
              onChange={(value) => setCreateForm((current) => ({ ...current, name: value }))}
              required
            />
            <UserDateInput
              label="Expiry date"
              value={createForm.expiredDate}
              onChange={(value) => setCreateForm((current) => ({ ...current, expiredDate: value }))}
            />
            <ModalActions
              submitting={busyAction === 'create'}
              submitLabel="Create user"
              onCancel={() => setCreateOpen(false)}
            />
          </form>
        </UserModal>
      ) : null}

      {editingUser ? (
        <UserModal title={`Edit ${editingUser.name}`} onClose={() => setEditingUser(null)}>
          <form onSubmit={updateCurrentUser} className="space-y-4">
            <UserTextInput
              label="Name"
              value={editForm.name}
              onChange={(value) => setEditForm((current) => ({ ...current, name: value }))}
              required
            />
            <UserTextInput
              label="Address"
              value={editForm.address}
              onChange={(value) => setEditForm((current) => ({ ...current, address: value }))}
              required
            />
            <UserDateInput
              label="Expiry date"
              value={editForm.expireDate}
              onChange={(value) => setEditForm((current) => ({ ...current, expireDate: value }))}
            />
            <label className="flex items-center justify-between rounded-md border border-stone-200 px-3 py-2 text-sm dark:border-white/10">
              <span className="font-medium">Enabled</span>
              <input
                type="checkbox"
                checked={editForm.enabled}
                onChange={(event) =>
                  setEditForm((current) => ({ ...current, enabled: event.target.checked }))
                }
                className="h-4 w-4"
              />
            </label>
            <ModalActions
              submitting={busyAction === `edit-${editingUser.id}`}
              submitLabel="Save changes"
              onCancel={() => setEditingUser(null)}
            />
          </form>
        </UserModal>
      ) : null}

      {deletingUser ? (
        <UserModal title="Delete user" onClose={() => setDeletingUser(null)}>
          <div className="space-y-4">
            <p className="text-sm text-stone-600 dark:text-stone-300">
              Delete <span className="font-semibold">{deletingUser.name}</span>? This removes the
              peer from WireGuard and its existing configuration will stop working.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingUser(null)}
                className="inline-flex h-10 items-center rounded-md border border-stone-200 bg-white px-4 text-sm font-medium text-stone-700 shadow-sm transition hover:bg-stone-100 dark:border-white/10 dark:bg-white/5 dark:text-stone-100 dark:hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={deleteCurrentUser}
                disabled={busyAction === `delete-${deletingUser.id}`}
                className="inline-flex h-10 items-center gap-2 rounded-md bg-red-700 px-4 text-sm font-medium text-white shadow-sm transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" />
                Delete {deletingUser.name}
              </button>
            </div>
          </div>
        </UserModal>
      ) : null}
    </>
  );
}

function UserModal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 px-4">
      <div className="w-full max-w-md rounded-md border border-stone-200 bg-white p-5 shadow-xl dark:border-white/10 dark:bg-neutral-950">
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-2 py-1 text-sm text-stone-500 transition hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-white/10"
          >
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function UserTextInput({
  label,
  value,
  onChange,
  required = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
}) {
  return (
    <label className="block text-sm font-medium text-stone-700 dark:text-stone-200">
      {label}
      <input
        type="text"
        value={value}
        required={required}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 h-10 w-full rounded-md border border-stone-200 bg-white px-3 text-sm text-stone-900 shadow-sm dark:border-white/10 dark:bg-neutral-900 dark:text-stone-50"
      />
    </label>
  );
}

function UserDateInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block text-sm font-medium text-stone-700 dark:text-stone-200">
      {label}
      <input
        type="date"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 h-10 w-full rounded-md border border-stone-200 bg-white px-3 text-sm text-stone-900 shadow-sm dark:border-white/10 dark:bg-neutral-900 dark:text-stone-50"
      />
    </label>
  );
}

function ModalActions({
  submitting,
  submitLabel,
  onCancel,
}: {
  submitting: boolean;
  submitLabel: string;
  onCancel: () => void;
}) {
  return (
    <div className="flex justify-end gap-2">
      <button
        type="button"
        onClick={onCancel}
        className="inline-flex h-10 items-center rounded-md border border-stone-200 bg-white px-4 text-sm font-medium text-stone-700 shadow-sm transition hover:bg-stone-100 dark:border-white/10 dark:bg-white/5 dark:text-stone-100 dark:hover:bg-white/10"
      >
        Cancel
      </button>
      <button
        type="submit"
        disabled={submitting}
        className="inline-flex h-10 items-center rounded-md bg-cyan-950 px-4 text-sm font-medium text-white shadow-sm transition hover:bg-cyan-900 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-cyan-300 dark:text-cyan-950 dark:hover:bg-cyan-200"
      >
        {submitting ? 'Saving...' : submitLabel}
      </button>
    </div>
  );
}
