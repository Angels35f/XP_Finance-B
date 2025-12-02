import { Controller, Get, Post, Body, Param, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { BankService } from './bank.service';
import { User, UserDocument } from '../schemas/user.schema';

@Controller('bank')
export class BankController {
    constructor(
        private readonly bankService: BankService,
        @InjectModel(User.name) private userModel: Model<UserDocument>,
    ) { }

    @Get('balance/:userId')
    async getBalance(@Param('userId') userId: string) {
        return this.bankService.getBalance(userId);
    }

    @Post('deposit')
    async deposit(@Body() body: { userId: string; amount: any }) {
        const amount = Number(body.amount);
        if (isNaN(amount) || amount <= 0) throw new BadRequestException('Monto inválido');
        return this.bankService.deposit(body.userId, amount);
    }

    @Post('withdraw')
    async withdraw(@Body() body: { userId: string; amount: any }) {
        const amount = Number(body.amount);
        if (isNaN(amount) || amount <= 0) throw new BadRequestException('Monto inválido');
        return this.bankService.withdraw(body.userId, amount);
    }

    @Post('transfer')
    async transfer(@Body() body: { fromUserId: string; toIdentifier: string; amount: any }) {
        const { fromUserId, toIdentifier, amount } = body;
        const amountNumber = Number(amount);

        if (isNaN(amountNumber) || amountNumber <= 0) throw new BadRequestException('Monto inválido');

        const recipient = await this.userModel
          .findOne({
            $or: [{ email: toIdentifier }, { name: toIdentifier }],
          })
          .select('_id')
          .lean()
          .exec();

        if (!recipient) throw new NotFoundException('Recipient not found');

        const recipientId = (recipient as any)._id?.toString();
        if (!recipientId) throw new NotFoundException('Recipient id not available');

        return this.bankService.transfer(fromUserId, recipientId, amountNumber);
    }

    @Get('statement/:userId')
    async getStatement(@Param('userId') userId: string) {
        return this.bankService.getStatement(userId);
    }
}