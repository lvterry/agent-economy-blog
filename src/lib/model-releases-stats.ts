import { labOrder, modelReleases, type ModelRelease } from '../data/model-releases';

export const TIMELINE_START = '2024-01-01';
export const TIMELINE_END = '2026-12-31';

const DAY_MS = 86_400_000;

export function parseDateMs(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export const START_MS = parseDateMs(TIMELINE_START);
export const END_MS = parseDateMs(TIMELINE_END);
export const SPAN_MS = END_MS - START_MS;

export function dateToRatio(date: string): number {
  const ms = parseDateMs(date);
  return Math.max(0, Math.min(1, (ms - START_MS) / SPAN_MS));
}

export function daysBetween(a: string, b: string): number {
  return Math.round((parseDateMs(b) - parseDateMs(a)) / DAY_MS);
}

export type LabId = (typeof labOrder)[number];

export const LAB_META: Record<
  LabId,
  {
    slug: string;
    cssVar: string;
    shortDesc: string;
  }
> = {
  OpenAI: { slug: 'openai', cssVar: 'var(--lab-openai)', shortDesc: 'GPT & o-series' },
  Anthropic: { slug: 'anthropic', cssVar: 'var(--lab-anthropic)', shortDesc: 'Claude 系列' },
  Google: { slug: 'google', cssVar: 'var(--lab-google)', shortDesc: 'Gemini 系列' },
  xAI: { slug: 'xai', cssVar: 'var(--lab-xai)', shortDesc: 'Grok 系列' },
  Meta: { slug: 'meta', cssVar: 'var(--lab-meta)', shortDesc: 'Llama → Muse' },
  GLM: { slug: 'glm', cssVar: 'var(--lab-glm)', shortDesc: 'GLM 系列' },
  Kimi: { slug: 'kimi', cssVar: 'var(--lab-kimi)', shortDesc: 'Kimi K 系列' },
  DeepSeek: { slug: 'deepseek', cssVar: 'var(--lab-deepseek)', shortDesc: 'V / R 系列' },
};

export interface EnrichedRelease extends ModelRelease {
  id: string;
  lab: LabId;
  labIndex: number;
  year: number;
  month: number;
  day: number;
  ym: string;
  quarterKey: string;
  quarterIndex: number; // 0 = 2024 Q1, 11 = 2026 Q4
  monthIndex: number; // 0 = 2024-01, 35 = 2026-12
  ratio: number; // 0..1 across 2024-01-01..2026-12-31
  shortDate: string; // e.g. "12/21"
  compactDate: string; // e.g. "26.12.21"
  daysSincePrev: number | null;
  cumIndex: number; // 1-based cumulative release index for this lab
  shortName: string;
  limited: boolean;
}

export interface QuarterInfo {
  index: number;
  year: number;
  quarter: number;
  key: string; // "2024 Q1"
  shortLabel: string; // "Q1"
  startRatio: number;
  endRatio: number;
  total: number;
  byLab: Record<LabId, EnrichedRelease[]>;
}

export interface MonthInfo {
  index: number;
  year: number;
  month: number;
  key: string; // "2024-01"
  label: string; // "2024年1月"
  shortMonth: string; // "Jan"
  total: number;
  byLabCount: Record<LabId, number>;
  releases: EnrichedRelease[];
}

export interface LabSummary {
  lab: LabId;
  index: number;
  slug: string;
  cssVar: string;
  shortDesc: string;
  releases: EnrichedRelease[]; // chronological (oldest -> newest)
  releasesDesc: EnrichedRelease[]; // newest -> oldest
  total: number;
  countsByYear: { 2024: number; 2025: number; 2026: number };
  avgGapEarly: number | null; // avg gap (days) for releases in 2024-2025
  avgGap2026: number | null; // avg gap (days) for releases in 2026
  latestGap: number | null;
  quarterlyCounts: number[]; // length 12
  rolling90: Array<{ ratio: number; count: number }>; // sampled every ~15 days
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function buildShortName(models: string): string {
  return models
    .replace(/（有限访问）/g, '')
    .replace(/（Research Preview）/g, ' Preview')
    .replace(/（ChatGPT 全面推广）/g, ' GA')
    .replace(/（Preview）/g, ' Preview')
    .replace(/（Experimental）/g, ' Exp')
    .replace(/（开放权重）/g, ' Open')
    .replace(/（更新版）/g, ' v2')
    .replace(/（初步开放）/g, ' Preview')
    .replace(/（公开 Beta）/g, ' Beta')
    .replace(/（GA）/g, '')
    .trim();
}

export interface ModelReleaseAnalytics {
  labs: LabSummary[];
  allReleases: EnrichedRelease[]; // chronological
  allReleasesDesc: EnrichedRelease[]; // newest first
  quartersAsc: QuarterInfo[];
  quartersDesc: QuarterInfo[];
  monthsAsc: MonthInfo[];
  monthsDesc: MonthInfo[];
  maxQuarterlyPerLab: number;
  maxQuarterTotal: number;
  maxMonthTotal: number;
  maxRolling90: number;
  maxLabTotal: number;
  yearBoundaries: Array<{ year: number; ratio: number; labelRatio: number }>;
  totalsByYear: { 2024: number; 2025: number; 2026: number };
}

export function buildModelReleaseAnalytics(): ModelReleaseAnalytics {
  const byLabRaw = new Map<LabId, ModelRelease[]>(labOrder.map((lab) => [lab, []]));
  for (const r of modelReleases) {
    const bucket = byLabRaw.get(r.lab as LabId);
    if (!bucket) throw new Error(`Unknown lab: ${r.lab}`);
    bucket.push(r);
  }

  const allReleases: EnrichedRelease[] = [];
  const labs: LabSummary[] = [];

  // Sample grid for rolling 90-day cadence curve (every 15 days across 3 years -> 74 samples)
  const sampleMs: number[] = [];
  for (let ms = START_MS; ms <= END_MS; ms += 15 * DAY_MS) {
    sampleMs.push(ms);
  }
  if (sampleMs[sampleMs.length - 1] < END_MS) sampleMs.push(END_MS);

  const windowMs = 90 * DAY_MS;

  for (let labIndex = 0; labIndex < labOrder.length; labIndex++) {
    const lab = labOrder[labIndex];
    const sorted = [...(byLabRaw.get(lab) ?? [])].sort((a, b) => a.date.localeCompare(b.date));
    const enriched: EnrichedRelease[] = [];

    let prevDate: string | null = null;
    for (let i = 0; i < sorted.length; i++) {
      const r = sorted[i];
      const [year, month, day] = r.date.split('-').map(Number);
      const quarter = Math.floor((month - 1) / 3) + 1;
      const quarterIndex = (year - 2024) * 4 + (quarter - 1);
      const monthIndex = (year - 2024) * 12 + (month - 1);
      const gap = prevDate ? daysBetween(prevDate, r.date) : null;
      prevDate = r.date;

      const item: EnrichedRelease = {
        ...r,
        id: `${LAB_META[lab].slug}-${r.date}`,
        lab,
        labIndex,
        year,
        month,
        day,
        ym: r.date.slice(0, 7),
        quarterKey: `${year} Q${quarter}`,
        quarterIndex,
        monthIndex,
        ratio: dateToRatio(r.date),
        shortDate: `${String(month).padStart(2, '0')}/${String(day).padStart(2, '0')}`,
        compactDate: `${String(year).slice(2)}.${String(month).padStart(2, '0')}.${String(day).padStart(2, '0')}`,
        daysSincePrev: gap,
        cumIndex: i + 1,
        shortName: buildShortName(r.models),
        limited: r.limited === true,
      };
      enriched.push(item);
      allReleases.push(item);
    }

    const countsByYear = { 2024: 0, 2025: 0, 2026: 0 };
    const quarterlyCounts = new Array<number>(12).fill(0);
    const earlyGaps: number[] = [];
    const gaps2026: number[] = [];

    for (const item of enriched) {
      if (item.year === 2024) countsByYear[2024]++;
      else if (item.year === 2025) countsByYear[2025]++;
      else if (item.year === 2026) countsByYear[2026]++;
      if (item.quarterIndex >= 0 && item.quarterIndex < 12) {
        quarterlyCounts[item.quarterIndex]++;
      }
      if (item.daysSincePrev !== null) {
        if (item.year < 2026) earlyGaps.push(item.daysSincePrev);
        else gaps2026.push(item.daysSincePrev);
      }
    }

    // For labs like Meta with a 369-day gap before 2026-04-09, exclude the cross-year drought from 2026 sprint avg if there are >=2 intra-2026 gaps
    const intra2026Gaps = enriched
      .filter((item, idx) => item.year === 2026 && idx > 0 && enriched[idx - 1].year === 2026 && item.daysSincePrev !== null)
      .map((item) => item.daysSincePrev as number);

    const effective2026Gaps = intra2026Gaps.length > 0 ? intra2026Gaps : gaps2026;

    const avg = (arr: number[]) =>
      arr.length ? Math.round(arr.reduce((sum, v) => sum + v, 0) / arr.length) : null;

    const releaseTimes = enriched.map((r) => parseDateMs(r.date));
    const rolling90 = sampleMs.map((tMs) => {
      // Triangular kernel over ±45 days (90-day window) for smooth readable cadence density
      let weight = 0;
      for (const rMs of releaseTimes) {
        const dist = Math.abs(tMs - rMs);
        if (dist <= windowMs * 0.75) {
          weight += 1 - dist / (windowMs * 0.75);
        }
      }
      return {
        ratio: (tMs - START_MS) / SPAN_MS,
        count: Number(weight.toFixed(2)),
      };
    });

    labs.push({
      lab,
      index: labIndex,
      slug: LAB_META[lab].slug,
      cssVar: LAB_META[lab].cssVar,
      shortDesc: LAB_META[lab].shortDesc,
      releases: enriched,
      releasesDesc: [...enriched].reverse(),
      total: enriched.length,
      countsByYear,
      avgGapEarly: avg(earlyGaps),
      avgGap2026: avg(effective2026Gaps),
      latestGap: enriched.length > 1 ? enriched[enriched.length - 1].daysSincePrev : null,
      quarterlyCounts,
      rolling90,
    });
  }

  allReleases.sort((a, b) => a.date.localeCompare(b.date) || a.labIndex - b.labIndex);
  const allReleasesDesc = [...allReleases].reverse();

  const quartersAsc: QuarterInfo[] = [];
  for (let y = 2024; y <= 2026; y++) {
    for (let q = 1; q <= 4; q++) {
      const idx = (y - 2024) * 4 + (q - 1);
      const startMonth = (q - 1) * 3 + 1;
      const endMonth = q * 3;
      const lastDay = new Date(Date.UTC(y, endMonth, 0)).getUTCDate();
      const startStr = `${y}-${String(startMonth).padStart(2, '0')}-01`;
      const endStr = `${y}-${String(endMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
      const byLab = Object.fromEntries(labOrder.map((lab) => [lab, [] as EnrichedRelease[]])) as Record<
        LabId,
        EnrichedRelease[]
      >;
      let total = 0;
      for (const r of allReleases) {
        if (r.quarterIndex === idx) {
          byLab[r.lab].push(r);
          total++;
        }
      }
      // Inside each quarter cell, newest on top for quick scanning
      for (const lab of labOrder) {
        byLab[lab].sort((a, b) => b.date.localeCompare(a.date));
      }
      quartersAsc.push({
        index: idx,
        year: y,
        quarter: q,
        key: `${y} Q${q}`,
        shortLabel: `Q${q}`,
        startRatio: dateToRatio(startStr),
        endRatio: dateToRatio(endStr),
        total,
        byLab,
      });
    }
  }
  const quartersDesc = [...quartersAsc].reverse();

  const monthsAsc: MonthInfo[] = [];
  for (let y = 2024; y <= 2026; y++) {
    for (let m = 1; m <= 12; m++) {
      const idx = (y - 2024) * 12 + (m - 1);
      const key = `${y}-${String(m).padStart(2, '0')}`;
      const byLabCount = Object.fromEntries(labOrder.map((lab) => [lab, 0])) as Record<LabId, number>;
      const releases = allReleases.filter((r) => r.ym === key).sort((a, b) => b.date.localeCompare(a.date));
      for (const r of releases) byLabCount[r.lab]++;
      monthsAsc.push({
        index: idx,
        year: y,
        month: m,
        key,
        label: `${y} 年 ${m} 月`,
        shortMonth: MONTH_SHORT[m - 1],
        total: releases.length,
        byLabCount,
        releases,
      });
    }
  }
  const monthsDesc = [...monthsAsc].reverse();

  const maxQuarterlyPerLab = Math.max(1, ...labs.flatMap((l) => l.quarterlyCounts));
  const maxQuarterTotal = Math.max(1, ...quartersAsc.map((q) => q.total));
  const maxMonthTotal = Math.max(1, ...monthsAsc.map((m) => m.total));
  const maxRolling90 = Math.max(1, ...labs.flatMap((l) => l.rolling90.map((p) => p.count)));
  const maxLabTotal = Math.max(1, ...labs.map((l) => l.total));

  const yearBoundaries = [2024, 2025, 2026].map((year) => {
    const startR = dateToRatio(`${year}-01-01`);
    const endR = dateToRatio(`${year}-12-31`);
    return {
      year,
      ratio: startR,
      labelRatio: (startR + endR) / 2,
    };
  });

  const totalsByYear = {
    2024: allReleases.filter((r) => r.year === 2024).length,
    2025: allReleases.filter((r) => r.year === 2025).length,
    2026: allReleases.filter((r) => r.year === 2026).length,
  };

  return {
    labs,
    allReleases,
    allReleasesDesc,
    quartersAsc,
    quartersDesc,
    monthsAsc,
    monthsDesc,
    maxQuarterlyPerLab,
    maxQuarterTotal,
    maxMonthTotal,
    maxRolling90,
    maxLabTotal,
    yearBoundaries,
    totalsByYear,
  };
}
