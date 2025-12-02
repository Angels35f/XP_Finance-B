import { Controller, Get, Param, Post, Body, NotFoundException } from '@nestjs/common';
import { GamificationService } from './gamification.service';

@Controller('gamification')
export class GamificationController {
  constructor(private readonly gamificationService: GamificationService) {}

  @Get('profile/:userId')
  async getProfile(@Param('userId') userId: string) {
    const profile = await this.gamificationService.getProfile(userId);
    if (!profile) throw new NotFoundException('Profile not found');
    return profile;
  }

  @Post('visit')
  async visit(@Body() body: { userId: string; section: string }) {
    const { userId, section } = body;
    if (!userId || !section) return { ok: false, message: 'userId and section required' };
    await this.gamificationService.recordSectionVisit(userId, section);
    return { ok: true };
  }

  @Post('recompute')
  async recompute(@Body() body: { userId: string }) {
    const { userId } = body;
    if (!userId) return { ok: false, message: 'userId required' };
    await this.gamificationService.recomputeAchievements(userId);
    return { ok: true };
  }
}
