import { Param } from '@nestjs/common';
import {
  type CreateProjectDto,
  PROJECT_KEY_PATTERN,
  type UpdateProjectDto,
} from '@jdevel/switchyard-common';
import { z } from 'zod';

// Request schemas for the projects endpoints, kept in step with the DTOs in
// @jdevel/switchyard-common by `satisfies`.

/** An existing project's key, as a path names it. */
export const projectKeySchema = z.string().trim().min(1).max(64);

/** The `:project` path parameter that every route under a project takes. */
export const ProjectKey = (): ParameterDecorator => Param('project', { schema: projectKeySchema });

const projectNameSchema = z.string().trim().min(1).max(100);

export const createProjectSchema = z.strictObject({
  key: z
    .string()
    .max(64)
    .regex(
      PROJECT_KEY_PATTERN,
      'Keys use lowercase letters, digits and dashes, starting with a letter.',
    ),
  name: projectNameSchema,
}) satisfies z.ZodType<CreateProjectDto>;

export const updateProjectSchema = z.strictObject({
  name: projectNameSchema,
}) satisfies z.ZodType<UpdateProjectDto>;
