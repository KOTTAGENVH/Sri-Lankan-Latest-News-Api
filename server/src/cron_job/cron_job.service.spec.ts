import { Test, TestingModule } from '@nestjs/testing';
import { CronJobService } from './cron_job.service.js';

describe('CronJobService', () => {
  let service: CronJobService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [CronJobService],
    }).compile();

    service = module.get<CronJobService>(CronJobService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
