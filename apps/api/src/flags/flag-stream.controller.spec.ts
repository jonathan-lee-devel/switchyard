import { type MessageEvent, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { of } from 'rxjs';
import { EnvironmentsService } from '../environments/environments.service.js';
import { FlagStream } from './flag-stream.js';
import { FlagStreamController } from './flag-stream.controller.js';

describe('FlagStreamController', () => {
  const events = of<MessageEvent>({ comment: 'from FlagStream' });
  const forEnvironment = vi.fn<FlagStream['forEnvironment']>(() => events);
  let controller: FlagStreamController;

  beforeEach(async () => {
    forEnvironment.mockClear();
    const moduleRef = await Test.createTestingModule({
      controllers: [FlagStreamController],
      providers: [
        { provide: FlagStream, useValue: { forEnvironment } satisfies Partial<FlagStream> },
        {
          provide: EnvironmentsService,
          useValue: {
            exists: (key: string) => Promise.resolve(key === 'production'),
          } satisfies Pick<EnvironmentsService, 'exists'>,
        },
      ],
    }).compile();
    controller = moduleRef.get(FlagStreamController);
  });

  it("streams the environment's flags", async () => {
    expect(await controller.stream('production')).toBe(events);
    expect(forEnvironment).toHaveBeenCalledWith('production');
  });

  it('refuses an unknown environment before streaming', async () => {
    await expect(controller.stream('qa')).rejects.toThrow(NotFoundException);
    expect(forEnvironment).not.toHaveBeenCalled();
  });
});
