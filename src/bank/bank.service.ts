import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { User, UserDocument } from '../schemas/user.schema'; 
import { Transaction, TransactionDocument, TransactionType } from '../schemas/transaction.schema';
import { EventEmitter2 } from '@nestjs/event-emitter';

@Injectable()
export class BankService {
  constructor(
    @InjectModel(User.name) private userModel: Model<UserDocument>,
    @InjectModel(Transaction.name) private transactionModel: Model<TransactionDocument>,
    private eventEmitter: EventEmitter2,
  ) { }

  // Auxiliar para achar usuário
  async getUser(userId: string): Promise<UserDocument> {
    const user = await this.userModel.findById(userId);
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async getBalance(userId: string) {
    return this.getUser(userId);
  }

  async deposit(userId: string, amount: number) {
    const user = await this.getUser(userId);
    
    // Atualiza saldo
    user.balance = (user.balance || 0) + amount;
    await user.save();

    const tx = await this.transactionModel.create({
      fromAccountId: null,
      toAccountId: user._id, 
      amount,
      type: TransactionType.DEPOSIT,
      timestamp: new Date(),
    });

    await this.eventEmitter.emitAsync('bank.deposit', { userId, amount });

    return { balance: user.balance, transaction: tx };
  }

  async withdraw(userId: string, amount: number) {
    if (amount <= 0) throw new BadRequestException('Amount must be positive');
    const user = await this.getUser(userId);
    
    if ((user.balance || 0) < amount) throw new BadRequestException('Insufficient funds');

    user.balance -= amount;
    await user.save();

    const transaction = new this.transactionModel({
      fromAccountId: user._id,
      amount,
      type: TransactionType.WITHDRAW,
      timestamp: new Date(),
    });
    await transaction.save();

    return user;
  }

  async transfer(fromUserId: string, toUserId: string, amount: number) {
    if (amount <= 0) throw new BadRequestException('Amount must be positive');
    if (fromUserId === toUserId) throw new BadRequestException('Cannot transfer to self');

    const fromUser = await this.getUser(fromUserId);
    const toUser = await this.getUser(toUserId);

    if ((fromUser.balance || 0) < amount) throw new BadRequestException('Insufficient funds');

    fromUser.balance -= amount;
    toUser.balance = (toUser.balance || 0) + amount;

    await fromUser.save();
    await toUser.save();

    const transaction = new this.transactionModel({
      fromAccountId: fromUser._id,
      toAccountId: toUser._id,
      amount,
      type: TransactionType.TRANSFER,
      timestamp: new Date(),
    });
    await transaction.save();

   await this.eventEmitter.emitAsync('bank.transfer', { fromUserId, toUserId, amount });
    return transaction;
  }

  async getStatement(userId: string) {
    const txs = await this.transactionModel
      .find({
        $or: [{ fromAccountId: new Types.ObjectId(userId) }, { toAccountId: new Types.ObjectId(userId) }],
      })
      .sort({ timestamp: -1 })
      .limit(100)
      .lean()
      .exec();

    return txs.map(t => ({
      _id: t._id,
      type: t.type,
      amount: t.amount,
      timestamp: t.timestamp,
      fromAccountId: t.fromAccountId,
      toAccountId: t.toAccountId,
      description: t.type === TransactionType.DEPOSIT ? 'Depósito' : (t.type === TransactionType.WITHDRAW ? 'Saque' : 'Transferência'),
    }));
  }
}