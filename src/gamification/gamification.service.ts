import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User, UserDocument } from '../schemas/user.schema';
import { OnEvent } from '@nestjs/event-emitter';

@Injectable()
export class GamificationService {
    constructor(
        @InjectModel(User.name) private userModel: Model<UserDocument>,
    ) { }

    private EPIC_AND_LEGENDARY = [
      'economy_master','impeccable','emergency_fund','battler','self_control',
      'ten_k','fortress','pass_master','invincible','pioneer'
    ];

    private MYTHIC_THRESHOLDS = {
      living_legend_xp: 10000, 
    };

    private ensureStats(user: UserDocument) {
      if (!user.profile) user.profile = { inventory: [], stats: {} } as any;
      if (!user.profile.stats) user.profile.stats = {};
      const s: any = user.profile.stats;
      s.depositsCount = s.depositsCount || 0;
      s.lastDepositMonth = s.lastDepositMonth || null;
      s.depositMonthsStreak = s.depositMonthsStreak || 0;
      s.depositWeeksSeen = s.depositWeeksSeen || [];
      s.paymentsOnTime = s.paymentsOnTime || 0;
      s.battlePass = s.battlePass || { level: 0, rewardsUnlocked: 0, seasons: 0 };
      s.lastWithdrawalDate = s.lastWithdrawalDate || null;
      s.lastNegativeDate = s.lastNegativeDate || null;
      s.seasonsParticipated = s.seasonsParticipated || 0;
      s.pageVisits = s.pageVisits || {}; 
      return s;
    }

    private monthKey(date: Date) {
      return `${date.getFullYear()}-${date.getMonth()+1}`; 
    }

    private weekKey(date: Date) {
      const firstJan = new Date(date.getFullYear(),0,1);
      const days = Math.floor((+date - +firstJan) / (24*60*60*1000));
      const week = Math.ceil(( days + firstJan.getDay() + 1) / 7);
      return `${date.getFullYear()}-W${week}`;
    }

    private async setAchievement(user: UserDocument, id: string) {
      user.achievements = user.achievements || [];
      if (!user.achievements.includes(id)) {
        user.achievements.push(id);
      }
    }

    async getProfile(userId: string) {
        const user = await this.userModel.findById(userId);
        if (!user) throw new NotFoundException('Usuário não encontrado');

        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

        let lastLogin: Date | null = null; 

        if (user.lastLoginDate) {
            const d = new Date(user.lastLoginDate);
            lastLogin = new Date(d.getFullYear(), d.getMonth(), d.getDate());
        }

        if (!lastLogin || lastLogin.getTime() < today.getTime()) {
            const oneDay = 1000 * 60 * 60 * 24;

            if (lastLogin && (today.getTime() - lastLogin.getTime() === oneDay)) {
                user.loginStreak = (user.loginStreak || 0) + 1;
            } else {
                user.loginStreak = 1;
            }

            user.lastLoginDate = now;
            
            await this.checkLoginAchievements(user);

            const stats = this.ensureStats(user);
            if (stats.lastWithdrawalDate) {
              const lastW = new Date(stats.lastWithdrawalDate);
              const daysNoWithdraw = Math.floor((+now - +new Date(lastW.getFullYear(), lastW.getMonth(), lastW.getDate()))/(1000*60*60*24));
              if (daysNoWithdraw >= 5) await this.setAchievement(user, 'tight_fist');
            } else {
              await this.setAchievement(user, 'tight_fist');
            }

            if (stats.lastNegativeDate) {
              const lastNeg = new Date(stats.lastNegativeDate);
              const daysNoNeg = Math.floor((+now - +new Date(lastNeg.getFullYear(), lastNeg.getMonth(), lastNeg.getDate()))/(1000*60*60*24));
              if (daysNoNeg >= 60) await this.setAchievement(user, 'invincible');
            } else {
              await this.setAchievement(user, 'invincible');
            }

            await user.save();
        }

        return user;
    }


    @OnEvent('bank.deposit')
    async handleDeposit(payload: { userId: string; amount: number }) {
        const user = await this.userModel.findById(payload.userId);
        if (!user) return;

        const xpEarned = Math.floor(payload.amount / 10);
        if (xpEarned > 0) {
            user.xp = (user.xp || 0) + xpEarned;
            const newLevel = 1 + Math.floor(Math.sqrt(user.xp / 100));
            if (newLevel > (user.level || 1)) user.level = newLevel;
        }

        await this.updateDepositStats(user, payload.amount, new Date());

        await this.checkFinancialAchievements(user);
        await user.save();
    }

    async updateDepositStats(user: UserDocument, amount: number, date: Date) {
      const stats: any = this.ensureStats(user);
      stats.depositsCount = (stats.depositsCount || 0) + 1;

      if (stats.depositsCount === 1) {
        await this.setAchievement(user, 'first_deposit');
      }

      if (date.getDate() <= 3) {
        await this.setAchievement(user, 'early_bird');
      }

      const mKey = this.monthKey(date);
      if (stats.lastDepositMonth === mKey) {
      } else {
        if (stats.lastDepositMonth) {
          const [yPrev, mPrev] = String(stats.lastDepositMonth).split('-').map(Number);
          const [yCurr, mCurr] = [date.getFullYear(), date.getMonth()+1];
          const prevDate = new Date(yPrev, mPrev-1, 1);
          const currDate = new Date(yCurr, mCurr-1, 1);
          const monthsDiff = (currDate.getFullYear() - prevDate.getFullYear())*12 + (currDate.getMonth() - prevDate.getMonth());
          if (monthsDiff === 1) {
            stats.depositMonthsStreak = (stats.depositMonthsStreak || 0) + 1;
          } else {
            stats.depositMonthsStreak = 1;
          }
        } else {
          stats.depositMonthsStreak = 1;
        }
        stats.lastDepositMonth = mKey;
      }

      if (stats.depositMonthsStreak >= 3) {
        await this.setAchievement(user, 'consistent_saver');
      }

      const wKey = this.weekKey(date);
      if (!stats.depositWeeksSeen.includes(wKey)) {
        stats.depositWeeksSeen.push(wKey);
      }
      if ((stats.depositWeeksSeen || []).length >= 26) {
        await this.setAchievement(user, 'impeccable');
      }

      if ((user.balance || 0) < 0) {
        stats.lastNegativeDate = stats.lastNegativeDate || new Date();
      } else {
      }

      user.profile = user.profile || { inventory: [], stats: {} } as any;
      user.profile.stats = stats;
    }

    @OnEvent('bank.transfer')
    async handleTransfer(payload: { fromUserId: string; toUserId: string; amount: number }) {
        const user = await this.userModel.findById(payload.fromUserId);
        if (!user) return;

        user.xp = (user.xp || 0) + 5; 
        await this.setAchievement(user, 'first_payment'); 
        await user.save();
    }


    async checkLoginAchievements(user: UserDocument) {
        user.achievements = user.achievements || [];

        if (user.loginStreak >= 365 && !user.achievements.includes('dedication')) {
            user.achievements.push('dedication');
        }
        if (user.loginStreak >= 7 && !user.achievements.includes('positive_week')) {
             user.achievements.push('positive_week');
        }
    }

    private async checkFinancialAchievements(user: UserDocument) {
        user.achievements = user.achievements || [];
        const stats: any = this.ensureStats(user);


        if (user.balance >= 1000 && !user.achievements.includes('thousandaire')) {
            user.achievements.push('thousandaire');
        }
        if (user.balance >= 5000 && !user.achievements.includes('economy_master')) {
            user.achievements.push('economy_master');
        }
        if (user.balance >= 100000 && !user.achievements.includes('yacht_time')) {
            user.achievements.push('yacht_time');
        }


        if (stats.battlePass && stats.battlePass.rewardsUnlocked >= 5 && !user.achievements.includes('collector')) {
          user.achievements.push('collector');
        }

        if ((user.xp || 0) >= this.MYTHIC_THRESHOLDS.living_legend_xp && !user.achievements.includes('living_legend')) {
          user.achievements.push('living_legend');
        }

        const hasAllEpicLegendary = this.EPIC_AND_LEGENDARY.every(id => user.achievements.includes(id));
        if (hasAllEpicLegendary && !user.achievements.includes('mythic_coll')) {
          user.achievements.push('mythic_coll');
        }
    }


    async recordPayment(userId: string, amount: number, type: string, onTime = true) {
      const user = await this.userModel.findById(userId);
      if (!user) return;
      const stats: any = this.ensureStats(user);

      if (type === 'boleto') {
        await this.setAchievement(user, 'first_payment');
      }

      if (onTime) {
        stats.paymentsOnTime = (stats.paymentsOnTime || 0) + 1;
        if (stats.paymentsOnTime >= 3) await this.setAchievement(user, 'bills_on_time');
      }

      user.profile.stats = stats;
      await user.save();
    }

    async recordBattlePassProgress(userId: string, levelDelta = 0, rewardsUnlockedDelta = 0, seasonComplete = false) {
      const user = await this.userModel.findById(userId);
      if (!user) return;
      const stats: any = this.ensureStats(user);
      stats.battlePass = stats.battlePass || { level:0, rewardsUnlocked:0, seasons:0 };
      stats.battlePass.level += levelDelta;
      stats.battlePass.rewardsUnlocked += rewardsUnlockedDelta;
      if (seasonComplete) stats.battlePass.seasons += 1;

      if (stats.battlePass.level >= 1) await this.setAchievement(user, 'battle_pass_1');
      if (stats.battlePass.rewardsUnlocked >= 5) await this.setAchievement(user, 'collector');
      if (seasonComplete && stats.battlePass.seasons >= 1) await this.setAchievement(user, 'pass_master');
      if (seasonComplete && stats.battlePass.seasons >= 3) await this.setAchievement(user, 'veteran');

      user.profile.stats = stats;
      await user.save();
    }

    async recordSectionVisit(userId: string, section: string) {
      const pagePath = `profile.stats.pageVisits.${section}`;
      const update: any = { $set: {}, $addToSet: {} };
      update.$set[pagePath] = true;
      if (section === 'achievements' || section === 'battle_pass') {
        update.$addToSet.achievements = 'first_look';
      }

      await this.userModel.findByIdAndUpdate(userId, update, { new: true }).exec();
    }

    async recordWithdrawal(userId: string, amount: number, timestamp = new Date()) {
      const user = await this.userModel.findById(userId);
      if (!user) return;
      const stats: any = this.ensureStats(user);
      stats.lastWithdrawalDate = timestamp;
      if ((user.balance || 0) < 0) {
        stats.lastNegativeDate = stats.lastNegativeDate || timestamp;
      }
      user.profile.stats = stats;
      await user.save();
    }

    private async deriveBattlePassFromProfile(user: UserDocument) {
      const passes = user.profile?.passes || {};
      let totalClaimed = 0;
      let completedSeasonCount = 0;
      let anyClaimedLevelOne = false;
      let hasCompletedAnyPass = false;

      for (const passKey of Object.keys(passes)) {
        const p: any = passes[passKey] || {};
        const claimedArr = Array.isArray(p.claimedLevels) ? p.claimedLevels.map(Number) : [];
        const claimedSet = new Set(claimedArr);
        const claimed = claimedSet.size;
        totalClaimed += claimed;

        if (claimedSet.has(1)) anyClaimedLevelOne = true;

        const totalLevels = Number(p.totalLevels) || 10;

        if (p.purchased && claimed >= totalLevels) {
          completedSeasonCount++;
          hasCompletedAnyPass = true;
        } else if (p.purchased && claimed > 0 && claimedSet.has(totalLevels)) {
          hasCompletedAnyPass = true;
        }
      }

      const stats: any = this.ensureStats(user);
      stats.battlePass = stats.battlePass || { level: 0, rewardsUnlocked: 0, seasons: 0 };

      if ((stats.battlePass.rewardsUnlocked || 0) < totalClaimed) {
        stats.battlePass.rewardsUnlocked = totalClaimed;
      }
      if ((stats.battlePass.seasons || 0) < completedSeasonCount) {
        stats.battlePass.seasons = completedSeasonCount;
      }

      user.profile.stats = stats;

      if (anyClaimedLevelOne) await this.setAchievement(user, 'battle_pass_1');

      if (totalClaimed >= 5) await this.setAchievement(user, 'collector');

      if (totalClaimed >= 8) await this.setAchievement(user, 'battler');

      if (hasCompletedAnyPass) await this.setAchievement(user, 'pass_master');

      if (completedSeasonCount >= 3) await this.setAchievement(user, 'veteran');
    }

    async recomputeAchievements(userId: string) {
      const user = await this.userModel.findById(userId).lean();
      if (!user) return;

      const currentAchievements: string[] = user.achievements || [];
      const profile = user.profile || {};
      const stats: any = profile.stats || {};
      const passes = profile.passes || {};

      const toAdd: string[] = [];

      if ((user.loginStreak || 0) >= 365 && !currentAchievements.includes('dedication')) toAdd.push('dedication');
      if ((user.loginStreak || 0) >= 7 && !currentAchievements.includes('positive_week')) toAdd.push('positive_week');

      if ((user.balance || 0) >= 1000 && !currentAchievements.includes('thousandaire')) toAdd.push('thousandaire');
      if ((user.balance || 0) >= 5000 && !currentAchievements.includes('economy_master')) toAdd.push('economy_master');
      if ((user.balance || 0) >= 100000 && !currentAchievements.includes('yacht_time')) toAdd.push('yacht_time');

      if ((user.xp || 0) >= this.MYTHIC_THRESHOLDS.living_legend_xp && !currentAchievements.includes('living_legend')) {
        toAdd.push('living_legend');
      }

      let totalClaimed = 0;
      let completedSeasonCount = 0;
      let anyClaimedLevelOne = false;
      let hasCompletedAnyPass = false;

      for (const passKey of Object.keys(passes)) {
        const p: any = passes[passKey] || {};
        const claimedArr = Array.isArray(p.claimedLevels) ? p.claimedLevels.map(Number) : [];
        const claimedSet = new Set(claimedArr);
        const claimed = claimedSet.size;
        totalClaimed += claimed;

        if (claimedSet.has(1)) anyClaimedLevelOne = true;

        const totalLevels = Number(p.totalLevels) || 10;
        if (p.purchased && claimed >= totalLevels) {
          completedSeasonCount++;
          hasCompletedAnyPass = true;
        } else if (p.purchased && claimedSet.has(totalLevels)) {
          hasCompletedAnyPass = true;
        }
      }

      if (anyClaimedLevelOne && !currentAchievements.includes('battle_pass_1')) toAdd.push('battle_pass_1');
      if (totalClaimed >= 5 && !currentAchievements.includes('collector')) toAdd.push('collector');
      if (totalClaimed >= 8 && !currentAchievements.includes('battler')) toAdd.push('battler');
      if (hasCompletedAnyPass && !currentAchievements.includes('pass_master')) toAdd.push('pass_master');
      if (completedSeasonCount >= 3 && !currentAchievements.includes('veteran')) toAdd.push('veteran');

      const combined = new Set([...(currentAchievements || []), ...toAdd]);
      const hasAllEpicLegendary = this.EPIC_AND_LEGENDARY.every(id => combined.has(id));
      if (hasAllEpicLegendary && !currentAchievements.includes('mythic_coll')) toAdd.push('mythic_coll');

      const update: any = { $set: {}, $addToSet: {} };
      update.$set['profile.stats'] = {
        ...(stats || {}),
        battlePass: {
          level: Math.max((stats?.battlePass?.level || 0), 0),
          rewardsUnlocked: Math.max((stats?.battlePass?.rewardsUnlocked || 0), totalClaimed),
          seasons: Math.max((stats?.battlePass?.seasons || 0), completedSeasonCount),
        },
      };

      if (toAdd.length > 0) {
        update.$addToSet.achievements = { $each: Array.from(new Set(toAdd)) };
      } else {
        delete update.$addToSet;
      }

      await this.userModel.findByIdAndUpdate(userId, update, { new: true }).exec();
    }
}