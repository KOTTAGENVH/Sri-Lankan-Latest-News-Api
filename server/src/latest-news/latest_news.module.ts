import { Module } from '@nestjs/common';
import { LatestNewsService } from './latest_news.service.js';
import { LatestNewsController } from './latest_news.controller.js';

@Module({
  controllers: [LatestNewsController],
  providers: [LatestNewsService],
  exports: [LatestNewsService],
})
export class LatestNewsModule {}
