import { Test, TestingModule } from '@nestjs/testing';
import { CronJobController } from './cron_job.controller.js';
import { CronJobService } from './cron_job.service.js';

describe('CronJobController', () => {
  let controller: CronJobController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [CronJobController],
      providers: [CronJobService],
    }).compile();

    controller = module.get<CronJobController>(CronJobController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
