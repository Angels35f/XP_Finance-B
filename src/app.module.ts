import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ShopController } from './shop/shop.controller';
import { UsersModule } from './users/users.module';
import { AuthModule } from './auth/auth.module';
import { BankModule } from './bank/bank.module';
import { GamificationModule } from './gamification/gamification.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    EventEmitterModule.forRoot(), 
    MongooseModule.forRoot(process.env.MONGO_URI || 'mongodb://localhost:27017/gamified-bank'),
    UsersModule,
    AuthModule,
    BankModule,
    GamificationModule,
  ],
  controllers: [AppController, ShopController],
  providers: [AppService],
})
export class AppModule {}
