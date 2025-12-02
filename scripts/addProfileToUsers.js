const mongoose = require('mongoose');

async function run() {
  const uri = process.env.MONGO_URI || 'mongodb://localhost:27017/gamified-bank';
  await mongoose.connect(uri);
  const User = mongoose.model('User', new mongoose.Schema({}, { strict: false }), 'user');

  const defaultProfile = {
    avatarUrl: null,
    inventory: [],
    stats: {},
    equipped: { avatar: null, frame: null, accessory: null },
  };

  const res = await User.updateMany(
    { profile: { $exists: false } },
    { $set: { profile: defaultProfile } }
  );

  console.log('Matched:', res.matchedCount, 'Modified:', res.modifiedCount);
  await mongoose.disconnect();
}

run().catch(err => { console.error(err); process.exit(1); });