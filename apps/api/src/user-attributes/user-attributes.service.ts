import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import {
  type CreateUserAttributeDto,
  type UpdateUserAttributeDto,
  type UserAttributeDto,
  strategyAttributes,
} from '@jdevel/switchyard-common';
import { and, asc, eq } from 'drizzle-orm';
import type { Database, Executor } from '../database/database.js';
import { isForeignKeyViolation, isUniqueViolation } from '../database/errors.js';
import { flagStates, userAttributes } from '../database/schema.js';
import { noProject, requireProject } from '../projects/project-lookup.js';

function toDto({
  name,
  description,
  values,
}: typeof userAttributes.$inferSelect): UserAttributeDto {
  return { name, description, values };
}

/** Matches one attribute of one project. */
function named(project: string, name: string) {
  return and(eq(userAttributes.projectKey, project), eq(userAttributes.name, name));
}

/** The user attributes a project's flags can target and bucket by. */
@Injectable()
export class UserAttributesService {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  /** The project's attributes, oldest first. */
  async list(project: string): Promise<UserAttributeDto[]> {
    await requireProject(this.db, project);
    const rows = await this.db
      .select()
      .from(userAttributes)
      .where(eq(userAttributes.projectKey, project))
      .orderBy(asc(userAttributes.createdAt), asc(userAttributes.name));
    return rows.map(toDto);
  }

  async create(project: string, body: CreateUserAttributeDto): Promise<UserAttributeDto> {
    try {
      const [row] = await this.db
        .insert(userAttributes)
        .values({ projectKey: project, ...body })
        .returning();
      return toDto(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(`The project already has a user attribute "${body.name}".`);
      }
      throw isForeignKeyViolation(error) ? noProject(project) : error;
    }
  }

  /** Changes an attribute's description and known values. Its name never changes. */
  async update(
    project: string,
    name: string,
    body: UpdateUserAttributeDto,
  ): Promise<UserAttributeDto> {
    const [row] = await this.db
      .update(userAttributes)
      .set({ description: body.description, values: body.values })
      .where(named(project, name))
      .returning();
    if (!row) {
      throw await notFound(this.db, project, name);
    }
    return toDto(row);
  }

  /** Deletes an attribute, unless a flag still uses it in some environment. */
  async remove(project: string, name: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      // Deleting first locks the row, so a flag being saved with the attribute either
      // finishes first, and is seen below, or finds it gone. Throwing puts it back.
      const deleted = await tx
        .delete(userAttributes)
        .where(named(project, name))
        .returning({ name: userAttributes.name });
      if (deleted.length === 0) {
        throw await notFound(tx, project, name);
      }
      const users = await flagsUsing(tx, project, name);
      if (users.length > 0) {
        throw new ConflictException(
          `Flags still use "${name}": ${users.join(', ')}. Take it out of them first.`,
        );
      }
    });
  }
}

/** Keys of the project's flags that use the attribute in any environment, on or off. */
async function flagsUsing(db: Executor, project: string, name: string): Promise<string[]> {
  const states = await db
    .select({ flag: flagStates.flagKey, strategy: flagStates.strategy })
    .from(flagStates)
    .where(eq(flagStates.projectKey, project))
    .orderBy(asc(flagStates.flagKey));
  return [
    ...new Set(
      states
        .filter(({ strategy }) => strategyAttributes(strategy).includes(name))
        .map(({ flag }) => flag),
    ),
  ];
}

/** The error for an attribute the project lacks, naming the project if that is missing. */
async function notFound(db: Executor, project: string, name: string): Promise<NotFoundException> {
  await requireProject(db, project);
  return new NotFoundException(`The project has no user attribute "${name}".`);
}
