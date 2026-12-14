import { Prisma } from "@prisma/client";

export function emUtc(data: Date): Prisma.Sql {
  return Prisma.sql`CAST(${data.toISOString()} AS timestamp)`;
}

export const AGORA_UTC = Prisma.sql`(now() AT TIME ZONE 'UTC')`;
