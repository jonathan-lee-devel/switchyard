import { Module } from '@nestjs/common';
import { EnvironmentsModule } from '../environments/environments.module.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { FlagEvents } from './flag-events.js';
import { FlagStream } from './flag-stream.js';
import { FlagsController } from './flags.controller.js';
import { FlagsService } from './flags.service.js';

@Module({
  imports: [ProjectsModule, EnvironmentsModule],
  controllers: [FlagsController],
  providers: [FlagsService, FlagEvents, FlagStream],
  // Apps read flags through the SDK routes, which stream them with FlagStream.
  exports: [FlagsService, FlagStream],
})
export class FlagsModule {}
