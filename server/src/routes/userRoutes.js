import { Router } from 'express';
import { deleteMe, searchUsers, updateMe } from '../controllers/userController.js';
import { requireAuth } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimiters.js';
import { validateBody, validateQuery } from '../middleware/validate.js';
import { deleteAccountSchema, updateProfileSchema, userSearchSchema } from '../validators/schemas.js';

const router = Router();

router.use(requireAuth);
router.get('/', validateQuery(userSearchSchema), searchUsers);
router.patch('/me', validateBody(updateProfileSchema), updateMe);
router.delete('/me', authLimiter, validateBody(deleteAccountSchema), deleteMe);

export default router;
