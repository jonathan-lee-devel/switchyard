import { Module } from '@nestjs/common';
import { EnvironmentsModule } from '../environments/environments.module.js';
import { FlagEvents } from './flag-events.js';
import { FlagStream } from './flag-stream.js';
import { FlagStreamController } from './flag-stream.controller.js';
import { FlagsController } from './flags.controller.js';
import { FlagsService } from './flags.service.js';

@Module({
  imports: [EnvironmentsModule],
  controllers: [FlagsController, FlagStreamController],
  providers: [FlagsService, FlagEvents, FlagStream],
  // The SDK routes stream an environment's flags too.
  exports: [FlagsService, FlagStream],
})
export class FlagsModule {}
