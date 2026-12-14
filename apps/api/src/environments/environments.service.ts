import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import type { EnvironmentDto } from '@switchyard/common';
import { asc, eq } from 'drizzle-orm';
import type { Database } from '../database/database.js';
import { environments } from '../database/schema.js';

@Injectable()
export class EnvironmentsService {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  /** Every environment, in display order. */
  async list(): Promise<EnvironmentDto[]> {
    const rows = await this.db.select().from(environments).orderBy(asc(environments.position));
    return rows.map(({ key, name, production }) => ({ key, name, production }));
  }

  async exists(key: string): Promise<boolean> {
    const [row] = await this.db
      .select({ key: environments.key })
      .from(environments)
      .where(eq(environments.key, key));
    return row !== undefined;
  }
}
