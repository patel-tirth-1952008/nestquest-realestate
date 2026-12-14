import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import config from '../config.js';
import { User } from '../models/User.js';
import { signToken } from '../middleware/auth.js';
import { validate, z } from '../middleware/validate.js';
import { authLimiter, emailLimiter } from '../middleware/rateLimiters.js';
import { badRequest, conflict, unauthorized } from '../lib/httpError.js';
import { queueMail } from '../lib/mailer.js';
import { resetPasswordEmail } from '../lib/emails.js';

const router = Router();

export const emailSchema = z.email('Enter a valid email address.').trim().toLowerCase().max(254);
export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .max(72, 'Password must be at most 72 characters.')
  .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), 'Password must contain at least one letter and one number.');
export const phoneSchema = z
  .string()
  .trim()
  .max(20)
  .refine((p) => p === '' || /^(\+91[\s-]?)?[6-9]\d{9}$/.test(p.replace(/[\s-]/g, '')), 'Enter a valid 10-digit Indian mobile number.')
  .optional()
  .default('');
const nameSchema = z.string().trim().min(2, 'Name must be at least 2 characters.').max(80);

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
// Used when the email is unknown, so a failed login takes as long as a real one (no user enumeration by timing).
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser-not-a-password', config.bcryptRounds);

router.post(
  '/register',
  authLimiter,
  validate({ body: z.object({ name: nameSchema, email: emailSchema, password: passwordSchema, phone: phoneSchema }) }),
  async (req, res) => {
    const { name, email, password, phone } = req.body;
    if (await User.exists({ email })) throw conflict('An account with this email already exists. Try logging in.');
    const user = new User({ name, email, phone });
    await user.setPassword(password);
    try {
      await user.save();
    } catch (err) {
      if (err.code === 11000) throw conflict('An account with this email already exists. Try logging in.');
      throw err;
    }
    res.status(201).json({ token: signToken(user), user: user.toPublic() });
  },
);

router.post(
  '/login',
  authLimiter,
  validate({ body: z.object({ email: emailSchema, password: z.string().min(1, 'Enter your password.').max(200) }) }),
  async (req, res) => {
    const { email, password } = req.body;
    const user = await User.findOne({ email }).select('+passwordHash');
    const ok = user ? await user.checkPassword(password) : await bcrypt.compare(password, DUMMY_HASH).then(() => false);
    if (!user || !ok) throw unauthorized('Incorrect email or password.');
    res.json({ token: signToken(user), user: user.toPublic() });
  },
);

router.post('/forgot-password', emailLimiter, validate({ body: z.object({ email: emailSchema }) }), async (req, res) => {
  const user = await User.findOne({ email: req.body.email });
  if (user) {
    const token = crypto.randomBytes(32).toString('base64url');
    user.resetTokenHash = sha256(token);
    user.resetTokenExpires = new Date(Date.now() + config.resetTokenTtlMinutes * 60_000);
    await user.save();
    queueMail(resetPasswordEmail(user, `${config.siteUrl}/reset-password?token=${token}`));
  }
  // Same answer whether or not the account exists, so this can't be used to discover emails.
  res.json({ message: 'If an account exists for that email, a reset link is on its way. Check your inbox (and spam folder).' });
});

router.post(
  '/reset-password',
  authLimiter,
  validate({ body: z.object({ token: z.string().min(20).max(200), password: passwordSchema }) }),
  async (req, res) => {
    // Atomically consume the token so it can only ever be used once, even under concurrent requests.
    const user = await User.findOneAndUpdate(
      { resetTokenHash: sha256(req.body.token), resetTokenExpires: { $gt: new Date() } },
      { $unset: { resetTokenHash: 1, resetTokenExpires: 1 } },
      { returnDocument: 'after' },
    );
    if (!user) throw badRequest('This reset link is invalid or has expired. Please request a new one.');
    await user.setPassword(req.body.password);
    user.tokenVersion += 1; // log out every other session
    await user.save();
    res.json({ message: 'Password updated. You are now logged in.', token: signToken(user), user: user.toPublic() });
  },
);

export default router;
