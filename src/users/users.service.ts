import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { UserDocument, User } from '../schemas/user.schema';

@Injectable()
export class UsersService {
  constructor(@InjectModel(User.name) private userModel: Model<UserDocument>) {}

  async purchaseItem(userId: string, itemId: string, price = 100) {
    const user = await this.userModel.findById(userId);
    if (!user) throw new NotFoundException('User not found');

    const rootBalanceRaw = (user as any).balance;
    const profileBalanceRaw = user.profile ? (user.profile as any).balance : undefined;
    const rootBalance = Number(rootBalanceRaw ?? NaN);
    const profileBalance = Number(profileBalanceRaw ?? NaN);
    const currentBalance = Number.isFinite(rootBalance) ? rootBalance : (Number.isFinite(profileBalance) ? profileBalance : 0);

    console.log('[purchaseItem] userId=', userId, 'rootBalanceRaw=', rootBalanceRaw, 'profileBalanceRaw=', profileBalanceRaw, 'currentBalance=', currentBalance, 'price=', price);

    if (currentBalance < Number(price)) throw new BadRequestException('Saldo insuficiente');

    const incUpdate: Record<string, number> = {};
    if (typeof (user as any).balance !== 'undefined') {
      incUpdate['balance'] = -Number(price);
    } else {
      incUpdate['profile.balance'] = -Number(price);
    }

    const updated = await this.userModel.findByIdAndUpdate(
      userId,
      {
        $inc: incUpdate,
        $addToSet: { 'profile.inventory': { id: itemId, owned: true, acquiredAt: new Date() } },
      },
      { new: true }
    ).lean();

    if (!updated) throw new NotFoundException('User update failed');
    return updated;
  }

  async equipItem(userId: string, type: string, itemId: string | null) {
    const setPath = `profile.equipped.${type}`;
    const update = { $set: { [setPath]: itemId } };

    const updated = await this.userModel.findByIdAndUpdate(userId, update, { new: true }).lean();
    if (!updated) throw new NotFoundException('User not found / update failed');
    return updated;
  }

  async buyPass(userId: string, passName: string, price = 55) {
    const user = await this.userModel.findById(userId);
    if (!user) throw new NotFoundException('User not found');

    const rootBalanceRaw = (user as any).balance;
    const profileBalanceRaw = user.profile ? (user.profile as any).balance : undefined;
    const rootBalance = Number(rootBalanceRaw ?? NaN);
    const profileBalance = Number(profileBalanceRaw ?? NaN);
    const currentBalance = Number.isFinite(rootBalance) ? rootBalance : (Number.isFinite(profileBalance) ? profileBalance : 0);

    console.log('[buyPass] userId=', userId, 'rootBalanceRaw=', rootBalanceRaw, 'profileBalanceRaw=', profileBalanceRaw, 'currentBalance=', currentBalance, 'price=', price);

    if (currentBalance < Number(price)) throw new BadRequestException('Saldo insuficiente');

    const incUpdate: Record<string, number> = {};
    if (typeof (user as any).balance !== 'undefined') {
      incUpdate['balance'] = -Number(price);
    } else {
      incUpdate['profile.balance'] = -Number(price);
    }

    const updated = await this.userModel.findByIdAndUpdate(
      userId,
      {
        $inc: incUpdate,
        $set: { [`profile.passes.${passName}.purchased`]: true },
      },
      { new: true }
    ).lean();

    if (!updated) throw new NotFoundException('Failed to buy pass');
    return updated;
  }

  async claimPass(userId: string, passName: string, level: number) {
    const user = await this.userModel.findById(userId);
    if (!user) throw new NotFoundException('User not found');

    const pass = (user.profile?.passes && user.profile.passes[passName]) || {};
    if (!pass.purchased) throw new BadRequestException('Pass not purchased');
    const already = (pass.claimedLevels || []).map(Number).includes(Number(level));
    if (already) throw new BadRequestException('Level already claimed');

    const framesByLevel = new Set([1,3,5,6,8,10]);

    const updates: any = {};
    const incUpdate: Record<string, number> = {};

    if (framesByLevel.has(Number(level))) {
      updates['$addToSet'] = { 'profile.inventory': { id: `frame_${level}`, owned: true, acquiredAt: new Date() } };
    } else {
      if ((user as any).balance !== undefined) {
        incUpdate['balance'] = 5;
      } else {
        incUpdate['profile.balance'] = 5;
      }
    }

    if (Object.keys(incUpdate).length) updates['$inc'] = incUpdate;

    updates['$addToSet'] = {
      ...(updates['$addToSet'] || {}),
      [`profile.passes.${passName}.claimedLevels`]: Number(level),
    };

    const updated = await this.userModel.findByIdAndUpdate(userId, updates, { new: true }).lean();
    if (!updated) throw new NotFoundException('Claim failed');
    return updated;
  }
}