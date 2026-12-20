import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { FLAGS_API } from '../flags/flags-api';
import { CurrentProject } from './current-project';

/** The page a project opens on. */
export function projectHome(key: string): string {
  return `/projects/${encodeURIComponent(key)}/overview`;
}

/**
 * Opens the project in the URL, so the stores load its environments, flags and SDK keys.
 * A project that doesn't exist, or no longer does, sends you to the list of projects.
 */
export const openProject: CanActivateFn = async (route) => {
  const key = route.paramMap.get('project') ?? '';
  const api = inject(FLAGS_API);
  const currentProject = inject(CurrentProject);
  const router = inject(Router);
  try {
    await firstValueFrom(api.getProject(key));
  } catch {
    currentProject.forget(key);
    return router.parseUrl('/projects');
  }
  currentProject.open(key);
  return true;
};

/**
 * The admin's front door: the project opened last, or else the first one, or the list
 * of projects when there are none yet.
 */
export const openLastProject: CanActivateFn = async () => {
  const api = inject(FLAGS_API);
  const currentProject = inject(CurrentProject);
  const router = inject(Router);
  let projects;
  try {
    projects = await firstValueFrom(api.listProjects());
  } catch {
    return router.parseUrl('/projects');
  }
  const remembered = currentProject.key() ?? currentProject.remembered();
  const target = projects.find((project) => project.key === remembered) ?? projects[0];
  return router.parseUrl(target ? projectHome(target.key) : '/projects');
};
