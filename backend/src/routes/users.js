import { Router } from 'express';
import { requireAuth, signToken } from '../middleware/auth.js';
import { validate, z } from '../middleware/validate.js';
import { authLimiter } from '../middleware/rateLimiters.js';
import { User } from '../models/User.js';
import { unauthorized } from '../lib/httpError.js';
import { passwordSchema, phoneSchema } from './auth.js';

const router = Router();
router.use(requireAuth);

router.get('/me', (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  res.json({ user: req.user.toPublic() });
});

router.patch(
  '/me',
  validate({ body: z.object({ name: z.string().trim().min(2).max(80).optional(), phone: phoneSchema.optional() }) }),
  async (req, res) => {
    if (req.body.name !== undefined) req.user.name = req.body.name;
    if (req.body.phone !== undefined) req.user.phone = req.body.phone;
    await req.user.save();
    res.json({ user: req.user.toPublic() });
  },
);

router.post(
  '/me/password',
  authLimiter,
  validate({ body: z.object({ currentPassword: z.string().min(1).max(200), newPassword: passwordSchema }) }),
  async (req, res) => {
    const user = await User.findById(req.user._id).select('+passwordHash');
    if (!(await user.checkPassword(req.body.currentPassword))) throw unauthorized('Your current password is incorrect.');
    await user.setPassword(req.body.newPassword);
    user.tokenVersion += 1;
    await user.save();
    res.json({ message: 'Password changed.', token: signToken(user) });
  },
);

export default router;
