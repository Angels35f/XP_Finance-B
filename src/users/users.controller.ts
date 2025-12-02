import { Controller, Post, Param, UploadedFile, UseInterceptors, BadRequestException, Get, Body, Req } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname, join } from 'path';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { UserDocument, User } from '../schemas/user.schema';
import * as fs from 'fs';
import sharp from 'sharp';
import { UsersService } from './users.service';

const UPLOAD_DIR = join(process.cwd(), 'public', 'uploads');
const MAX_FILE_SIZE = 2 * 1024 * 1024; 
const MIN_DIM = 200;

@Controller('user')
export class UserActionsController {
  constructor(private readonly usersService: UsersService) {}

  @Post('purchase')
  async purchase(@Req() req: any, @Body() body: { itemId: string; userId?: string; price?: number }) {
    const userId = req.user?.sub || body.userId;
    if (!userId || !body?.itemId) throw new BadRequestException('userId and itemId required');
    const price = body.price ?? 100;
    return this.usersService.purchaseItem(userId, body.itemId, price); 
  }

  @Post('equip')
  async equip(@Req() req: any, @Body() body: { type: string; itemId: string | null; userId?: string }) {
    const userId = req.user?.sub || body.userId;
    if (!userId || !body?.type) throw new BadRequestException('userId and type required');
    return this.usersService.equipItem(userId, body.type, body.itemId ?? null);
  }

  @Post('buy-pass')
  async buyPass(@Req() req: any, @Body() body: { passName: string; price?: number; userId?: string }) {
    const userId = req.user?.sub || body.userId;
    if (!userId || !body?.passName) throw new BadRequestException('userId and passName required');
    return this.usersService.buyPass(userId, body.passName, body.price ?? 55);
  }

  @Post('claim-pass')
  async claimPass(@Req() req: any, @Body() body: { passName: string; level: number; userId?: string }) {
    const userId = req.user?.sub || body.userId;
    if (!userId || !body?.passName || body.level == null) throw new BadRequestException('userId, passName and level required');
    return this.usersService.claimPass(userId, body.passName, Number(body.level));
  }
}

@Controller('users')
export class UsersController {
  constructor(
    @InjectModel(User.name) private userModel: Model<UserDocument>,
  ) {
    if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  }

  @Post(':id/avatar')
  @UseInterceptors(FileInterceptor('file', {
    storage: diskStorage({
      destination: UPLOAD_DIR,
      filename: (req, file, cb) => {
        const name = `${Date.now()}-${Math.round(Math.random() * 1e9)}${extname(file.originalname)}`;
        cb(null, name);
      },
    }),
    limits: { fileSize: MAX_FILE_SIZE },
    fileFilter: (req, file, cb) => {
      if (!/^image\/(png|jpe?g|webp)$/i.test(file.mimetype)) {
        return cb(new BadRequestException('Sólo imágenes (png, jpg, webp)'), false);
      }
      cb(null, true);
    },
  }))
  async uploadAvatar(@Param('id') id: string, @UploadedFile() file: any) {
    if (!file) throw new BadRequestException('File is required');

    const filePath = join(UPLOAD_DIR, file.filename);
    try {
      const meta = await sharp(filePath).metadata();
      if ((meta.width || 0) < MIN_DIM || (meta.height || 0) < MIN_DIM) {
        fs.unlinkSync(filePath);
        throw new BadRequestException(`La imagen debe ser al menos ${MIN_DIM}x${MIN_DIM}px`);
      }

      const avatarUrl = `/uploads/${file.filename}`;

      console.log('[uploadAvatar] userId=', id, ' avatarUrl=', avatarUrl);
      const updated = await this.userModel.findByIdAndUpdate(
        id,
        {
          $set: { 'profile.avatarUrl': avatarUrl },
          $push: { 'profile.history': { $each: [avatarUrl], $position: 0, $slice: 5 } }
        },
        { new: true }
      ).lean().exec();

      if (!updated) {
        fs.unlinkSync(filePath);
        throw new BadRequestException('Usuario no encontrado');
      }
      console.log('[uploadAvatar] updated user saved:', updated._id);
      return { avatarUrl, user: updated };
    } catch (err) {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      throw err;
    }
  }

  @Get('ping')
  ping() {
    return { ok: true };
  }
}