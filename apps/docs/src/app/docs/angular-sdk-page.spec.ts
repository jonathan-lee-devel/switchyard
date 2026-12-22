import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { version as sdkVersion } from '../../../../../packages/angular/package.json';
import {
  AngularSdkPage,
  CONFIG_OPTIONS,
  DOC_GROUPS,
  SWITCHYARD_MEMBERS,
  sectionNumber,
} from './angular-sdk-page';

/** An element's text with runs of whitespace collapsed. */
function text(el: Element | null | undefined): string | undefined {
  return el?.textContent?.replace(/\s+/g, ' ').trim();
}

describe('AngularSdkPage', () => {
  let fixture: ComponentFixture<AngularSdkPage>;
  let host: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(AngularSdkPage);
    host = fixture.nativeElement;
    await fixture.whenStable();
  });

  // The footer's API status asks for the API's health.
  afterEach(() => TestBed.inject(HttpTestingController).match(() => true));

  const sections = DOC_GROUPS.flatMap((group) => group.sections);

  it('titles the page', () => {
    expect(text(host.querySelector('h1'))).toBe('ANGULAR SDK');
  });

  it("shows the SDK's version in the sidebar", () => {
    expect(text(host.querySelector('.sidebar__sdk-meta'))).toBe(`v${sdkVersion}`);
  });

  it('links each sidebar entry to its section, numbered in page order', () => {
    const links = [...host.querySelectorAll<HTMLAnchorElement>('.sidebar__link')];

    expect(links.map((link) => link.getAttribute('href')?.split('#')[1])).toEqual(
      sections.map((section) => section.id),
    );
    const numbers = [...host.querySelectorAll('section[id]')].map((section) => [
      section.id,
      text(section.querySelector('.section__number')),
    ]);
    expect(numbers).toEqual(
      sections.map((section, i) => [section.id, String(i + 1).padStart(2, '0')]),
    );
  });

  it('marks the first section as the one being read until the reader scrolls', () => {
    const current = host.querySelector('.sidebar__link--current');

    expect(text(current)).toBe('Install');
    expect(current?.getAttribute('aria-current')).toBe('location');
  });

  it('shows the install command and highlighted samples', () => {
    expect(text(host.querySelector('.terminal__command'))).toBe(
      '$ npm install @jdevel/switchyard-angular-client-sdk',
    );
    expect(host.querySelector('.terminal button')?.getAttribute('aria-label')).toBe(
      'Copy the install command',
    );
    const quickStart = host.querySelector('#quick-start');
    const files = [...(quickStart?.querySelectorAll('.code-panel__file') ?? [])].map((el) =>
      text(el),
    );
    expect(files).toEqual(['app.config.ts', 'checkout.ts']);
    expect(text(quickStart?.querySelector('.tok--call'))).toBe('provideSwitchyard');
  });

  it("lists provideSwitchyard()'s options and Switchyard's members", () => {
    const options = [...host.querySelectorAll('#provide-switchyard .table__name')].map((el) =>
      text(el),
    );
    const members = [...host.querySelectorAll('#switchyard .table__member')].map((el) => text(el));

    expect(options).toEqual(['OPTION', ...CONFIG_OPTIONS.map((option) => option.name)]);
    expect(members).toEqual(['MEMBER', ...SWITCHYARD_MEMBERS.map((member) => member.name)]);
  });

  it('ends with a way to fix the page and a next step', () => {
    expect(host.querySelector('.pager__edit a')?.getAttribute('href')).toContain(
      'apps/docs/src/app/docs/angular-sdk-page.html',
    );
    expect(host.querySelector('.pager__next')?.getAttribute('href')).toBe('/#self-host');
  });
});

describe('sectionNumber', () => {
  it('numbers sections from 01', () => {
    expect(sectionNumber('install')).toBe('01');
    expect(sectionNumber('how-it-works')).toBe('10');
  });
});
