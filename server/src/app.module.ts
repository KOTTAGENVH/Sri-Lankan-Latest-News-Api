import { HttpException, Module } from '@nestjs/common';
import { AppController } from './app.controller.js'
import { AppService } from './app.service.js';
import { LatestNewsModule } from './latest-news/latest_news.module.js';
import { NotFoundFilter } from './not-found-filter.js';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { HistoryModule } from './history/history.module.js';
import { CronJobModule } from './cron_job/cron_job.module.js';
import { MongooseModule } from '@nestjs/mongoose';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { GraphQLModule } from '@nestjs/graphql';
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { ThrottlerModule } from '@nestjs/throttler';
import { ApolloServerPluginLandingPageDisabled } from '@apollo/server/plugin/disabled';
import { CustomThrottlerGuard } from './throtler.guard.js';
import { CacheModule } from 	'./cache/cache.module.js';

@Module({
  imports: [
    CacheModule.forRoot({ ttl: 60_000, max: 2000 }),
    ThrottlerModule.forRoot({
      throttlers: [
        {
          ttl: 60_000,
          limit: 100,
        },
      ],
    }),
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    GraphQLModule.forRoot<ApolloDriverConfig>({
      driver: ApolloDriver,
      autoSchemaFile: true,
      playground: process.env.NODE_ENV !== 'production',
      introspection: process.env.NODE_ENV !== 'production',
      context: ({ req, res }) => ({ req, res }),
      formatError: (formattedError, error) => {
        const original = (error as any)?.originalError;
        if (!original) return formattedError;
        if (original instanceof HttpException) return formattedError;
        console.error('GraphQL error:', original);
        return {
          message: 'Internal server error',
          extensions: { code: 'INTERNAL_SERVER_ERROR' },
        };
      },
      plugins:
        process.env.NODE_ENV === 'production'
          ? [ApolloServerPluginLandingPageDisabled()]
          : [],
    }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const username = encodeURIComponent(config.get<string>('MONGODB_USER'));
        const password = encodeURIComponent(
          config.get<string>('MONGODB_PASSWORD'),
        );
        const cluster = config.get<string>('MONGODB_CLUSTER');
        const dbName = config.get<string>('MONGODB_DBNAME');

        if (!username || !password || !cluster || !dbName) {
          throw new Error('MongoDB env variables missing');
        }

        return {
          uri: `mongodb+srv://${username}:${password}@${cluster}/${dbName}?retryWrites=true&w=majority`,
          maxPoolSize: 2,
          minPoolSize: 1,
          maxIdleTimeMS: 10000,
          serverSelectionTimeoutMS: 5000,
          socketTimeoutMS: 45000,
        };
      },
    }),
    LatestNewsModule,
    HistoryModule,
    CronJobModule,
  ],
  controllers: [AppController],
  providers: [
    {
      provide: APP_FILTER,
      useClass: NotFoundFilter,
    },
    {
      provide: APP_GUARD,
      useClass: CustomThrottlerGuard,
    },
    AppService,
  ],
})
export class AppModule {}
