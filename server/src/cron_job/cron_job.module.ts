import { Module } from '@nestjs/common';
import { CronJobService } from './cron_job.service.js';
import { CronJobController } from './cron_job.controller.js';
import { MongooseModule } from '@nestjs/mongoose';
import { News, NewsSchema } from '../database/mongodb/schemas/news.schema.js';
import { LatestNewsModule } from '../latest-news/latest_news.module.js';


@Module({
  imports: [
    MongooseModule.forFeature([{ name: News.name, schema: NewsSchema }]),
    LatestNewsModule,
  ],
  controllers: [CronJobController],
  providers: [CronJobService],
})
export class CronJobModule {}
