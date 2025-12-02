import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type UserDocument = User & Document;

@Schema()
export class UserProfile {
  @Prop({ type: [{ id: String, owned: Boolean, acquiredAt: Date }], default: [] })
  inventory: any[];

  @Prop({ type: Object, default: { avatar: null, frame: null, accessory: null } })
  equipped: { avatar?: string | null; frame?: string | null; accessory?: string | null };

  @Prop({ default: 0 })
  balance: number;

  @Prop({ type: Object, default: {} })
  passes: Record<string, any>;

  @Prop({ type: Object, default: {} })
  stats: any;

  @Prop({ default: [] })
  history: string[];

  @Prop({ type: String, default: null })
  avatarUrl: string | null;
}

@Schema()
export class User {
    @Prop({ required: true, unique: true })
    email: string;

    @Prop()
    name: string;

    @Prop({ default: '' })
    passwordHash: string;

    @Prop({ default: ['user'] })
    roles: string[];

    @Prop({ default: 0 })
    balance: number;

    @Prop({ default: 0 })
    xp: number;

    @Prop({ default: 1 })
    level: number;

    @Prop({ default: [] })
    achievements: string[];

    @Prop({ default: 0 })
    loginStreak: number;

    @Prop()
    lastLoginDate: Date;

    @Prop({ type: UserProfile, default: {} })
    profile: UserProfile;
}

export const UserSchema = SchemaFactory.createForClass(User);