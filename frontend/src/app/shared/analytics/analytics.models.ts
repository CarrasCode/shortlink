export type AnalyticsView = {
  lifetimeTotal: number;
  daily: { date: string; count: number }[];
  countries?: Record<string, number>;
  botTotals: Record<string, number>;
  retentionStart?: string;
  dataAsOf?: string;
  stale?: boolean;
};

export function botBreakdown(totals: Record<string, number>): {
  normal: number;
  automated: number;
} {
  return {
    normal: totals['NOT_IDENTIFIED_AS_BOT'] ?? 0,
    automated: totals['BOT_IDENTIFIED'] ?? 0,
  };
}
