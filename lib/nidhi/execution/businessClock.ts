import type { Prisma } from '@prisma/client';
import { formatBusinessDate } from '@/lib/businessTime';
import prisma from '@/lib/db';
import { NIDHI_APP_TYPE } from '../edition';
import type { NidhiPolicyActor } from '../policyStore';
import type { BusinessClock, ClockAdvancePreset } from './types';

function daysInUtcMonth(year: number, monthIndexZero: number): number {
  return new Date(Date.UTC(year, monthIndexZero + 1, 0)).getUTCDate();
}

export function advanceDateBySpec(
  currentIso: string,
  input: { preset: ClockAdvancePreset; customDate?: string },
): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(currentIso)) {
    throw new Error('NIDHI_CLOCK_INVALID_DATE');
  }
  const [yStr, mStr, dStr] = currentIso.split('-');
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  const day = Number(dStr);
  const base = new Date(Date.UTC(year, monthIdx, day));
  if (base.toISOString().slice(0, 10) !== currentIso) {
    throw new Error('NIDHI_CLOCK_INVALID_DATE');
  }

  let nextIso: string;
  switch (input.preset) {
    case 'DAY': {
      base.setUTCDate(base.getUTCDate() + 1);
      nextIso = base.toISOString().slice(0, 10);
      break;
    }
    case 'WEEK': {
      base.setUTCDate(base.getUTCDate() + 7);
      nextIso = base.toISOString().slice(0, 10);
      break;
    }
    case 'MONTH': {
      const targetMonth = monthIdx + 1;
      const targetYear = year + Math.floor(targetMonth / 12);
      const normMonth = targetMonth % 12;
      const clampedDay = Math.min(day, daysInUtcMonth(targetYear, normMonth));
      nextIso = new Date(Date.UTC(targetYear, normMonth, clampedDay)).toISOString().slice(0, 10);
      break;
    }
    case 'MONTH_END': {
      const lastDay = daysInUtcMonth(year, monthIdx);
      if (day < lastDay) {
        nextIso = new Date(Date.UTC(year, monthIdx, lastDay)).toISOString().slice(0, 10);
      } else {
        const nextMonth = (monthIdx + 1) % 12;
        const nextYear = monthIdx === 11 ? year + 1 : year;
        const endDay = daysInUtcMonth(nextYear, nextMonth);
        nextIso = new Date(Date.UTC(nextYear, nextMonth, endDay)).toISOString().slice(0, 10);
      }
      break;
    }
    case 'FY_END': {
      // Indian Financial Year closes on 31 March.
      const fyYear = monthIdx > 2 || (monthIdx === 2 && day >= 31) ? year + 1 : year;
      nextIso = `${fyYear}-03-31`;
      break;
    }
    case 'NEXT_WEEKEND': {
      const dow = base.getUTCDay();
      const daysUntilSaturday = dow === 6 ? 7 : (6 - dow);
      base.setUTCDate(base.getUTCDate() + daysUntilSaturday);
      nextIso = base.toISOString().slice(0, 10);
      break;
    }
    case 'CUSTOM': {
      if (!input.customDate || !/^\d{4}-\d{2}-\d{2}$/.test(input.customDate)) {
        throw new Error('NIDHI_CLOCK_INVALID_DATE');
      }
      const parsed = new Date(`${input.customDate}T00:00:00.000Z`);
      if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== input.customDate) {
        throw new Error('NIDHI_CLOCK_INVALID_DATE');
      }
      nextIso = input.customDate;
      break;
    }
  }

  if (nextIso < currentIso) {
    throw new Error('NIDHI_CLOCK_BACKWARD_FORBIDDEN');
  }
  return nextIso;
}

export function createSandboxBusinessClock(env: NodeJS.ProcessEnv = process.env): BusinessClock {
  const ensureSandboxOnly = () => {
    if (env.NIDHI_PRODUCTION_FINANCIAL_EXECUTION === 'true') {
      throw new Error('NIDHI_CLOCK_MANIPULATION_BLOCKED_IN_PROD');
    }
  };

  return {
    adapterKind: 'SANDBOX',
    isMutationAllowed() {
      return env.NIDHI_PRODUCTION_FINANCIAL_EXECUTION !== 'true';
    },
    async getCurrentBusinessDate(actor: NidhiPolicyActor, tx?: Prisma.TransactionClient) {
      const db = tx ?? prisma;
      const row = await db.nidhiSandboxClockState.findUnique({
        where: {
          tenantId_appType_branchId: {
            tenantId: actor.tenantId,
            appType: NIDHI_APP_TYPE,
            branchId: actor.branchId,
          },
        },
        select: { currentBusinessDate: true },
      });
      return row ? row.currentBusinessDate.toISOString().slice(0, 10) : formatBusinessDate(new Date());
    },
    async advanceBusinessDate(
      actor: NidhiPolicyActor,
      input: { preset: ClockAdvancePreset; customDate?: string; reason: string },
      tx?: Prisma.TransactionClient,
    ) {
      ensureSandboxOnly();
      if (!input.reason || input.reason.trim().length < 3) {
        throw new Error('NIDHI_CLOCK_REASON_REQUIRED');
      }
      const run = async (client: Prisma.TransactionClient | typeof prisma) => {
        const existing = await client.nidhiSandboxClockState.findUnique({
          where: {
            tenantId_appType_branchId: {
              tenantId: actor.tenantId,
              appType: NIDHI_APP_TYPE,
              branchId: actor.branchId,
            },
          },
        });
        const previousDate = existing
          ? existing.currentBusinessDate.toISOString().slice(0, 10)
          : formatBusinessDate(new Date());
        const currentDate = advanceDateBySpec(previousDate, {
          preset: input.preset,
          customDate: input.customDate,
        });
        const history = Array.isArray(existing?.historyJson)
          ? ([...(existing!.historyJson as Array<Record<string, unknown>>)] as Array<Record<string, unknown>>)
          : [];
        history.push({
          previousDate,
          currentDate,
          preset: input.preset,
          reason: input.reason.trim(),
          actorId: actor.userId,
          recordedAt: new Date().toISOString(),
        });
        await client.nidhiSandboxClockState.upsert({
          where: {
            tenantId_appType_branchId: {
              tenantId: actor.tenantId,
              appType: NIDHI_APP_TYPE,
              branchId: actor.branchId,
            },
          },
          create: {
            tenantId: actor.tenantId,
            appType: NIDHI_APP_TYPE,
            branchId: actor.branchId,
            currentBusinessDate: new Date(`${currentDate}T00:00:00.000Z`),
            lastAdvancedById: actor.userId,
            lastReason: input.reason.trim().slice(0, 255),
            historyJson: history as Prisma.InputJsonValue,
          },
          update: {
            currentBusinessDate: new Date(`${currentDate}T00:00:00.000Z`),
            lastAdvancedById: actor.userId,
            lastReason: input.reason.trim().slice(0, 255),
            historyJson: history as Prisma.InputJsonValue,
          },
        });
        return { previousDate, currentDate, stepCount: history.length };
      };
      return run(tx ?? prisma);
    },
  };
}

export function createProductionBusinessClock(): BusinessClock {
  return {
    adapterKind: 'PRODUCTION',
    isMutationAllowed() {
      return false;
    },
    async getCurrentBusinessDate() {
      return formatBusinessDate(new Date());
    },
    async advanceBusinessDate() {
      throw new Error('NIDHI_CLOCK_MANIPULATION_BLOCKED_IN_PROD');
    },
  };
}
