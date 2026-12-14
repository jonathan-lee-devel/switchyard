import { Module } from '@nestjs/common';
import { EnvironmentsModule } from '../environments/environments.module.js';
import { FlagEvents } from './flag-events.js';
import { FlagStreamController } from './flag-stream.controller.js';
import { FlagsController } from './flags.controller.js';
import { FlagsService } from './flags.service.js';

@Module({
  imports: [EnvironmentsModule],
  controllers: [FlagsController, FlagStreamController],
  providers: [FlagsService, FlagEvents],
})
export class FlagsModule {}
