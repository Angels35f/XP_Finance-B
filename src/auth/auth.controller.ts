import { Controller, Post, Body, Req, Res } from '@nestjs/common';
import { AuthService } from './auth.service';
import type { Request, Response } from 'express';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User, UserDocument } from '../schemas/user.schema';

@Controller('auth')
export class AuthController {
    constructor(
      private readonly authService: AuthService,
      @InjectModel(User.name) private userModel: Model<UserDocument>,
    ) { }

    @Post('signup')
    async signUp(@Body() body: any, @Req() req: Request, @Res() res: Response) {
        const auth = this.authService.getAuth();
        try {
            const response = await auth.api.signUpEmail({
                body,
                headers: req.headers,
            });

            const email = body.email || response?.user?.email;
            const name = body.name || response?.user?.name || '';

            if (!email) return res.status(500).json({ error: 'No email returned from auth provider' });

            let appUser = await this.userModel.findOne({ email }).exec(); 
            if (!appUser) {
              const created = await this.userModel.create({
                email,
                name,
                passwordHash: '', 
                balance: 0,
                xp: 0,
                level: 1,
                achievements: [],
              });
              appUser = created;
            }

            return res.json({ auth: response, user: appUser.toObject ? appUser.toObject() : appUser });
        } catch (error) {
            return res.status(400).json({ error: error.message });
        }
    }

    @Post('signin')
    async signIn(@Body() body: any, @Req() req: Request, @Res() res: Response) {
        const auth = this.authService.getAuth();
        try {
            const response = await auth.api.signInEmail({
                body,
                headers: req.headers,
            });

            const email = body.email || response?.user?.email;
            const name = response?.user?.name || '';

            if (!email) return res.status(500).json({ error: 'No email returned from auth provider' });

            let appUser = await this.userModel.findOne({ email }).exec(); 
            if (!appUser) {
              const created = await this.userModel.create({
                email,
                name,
                passwordHash: '',
                balance: 0,
                xp: 0,
                level: 1,
                achievements: [],
              });
              appUser = created;
            }

            return res.json({ auth: response, user: appUser.toObject ? appUser.toObject() : appUser });
        } catch (error) {
            return res.status(400).json({ error: error.message });
        }
    }
}
