import { Module } from '@nestjs/common';
import { UserAttributesController } from './user-attributes.controller.js';
import { UserAttributesService } from './user-attributes.service.js';

@Module({
  controllers: [UserAttributesController],
  providers: [UserAttributesService],
})
export class UserAttributesModule {}
