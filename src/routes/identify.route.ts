import { Router } from 'express';
import { ContactRepository } from '../repositories/contact.repository';
import { IdentityService } from '../services/identity.service';

const router = Router();
const contactRepository = new ContactRepository();
const identityService = new IdentityService(contactRepository);

router.post('/identify', async (req, res, next) => {
  try {
    const { email, phoneNumber } = req.body;

    // Validate that at least one of email or phoneNumber is present
    if (!email && !phoneNumber) {
      return res.status(400).json({
        error: 'Either email or phoneNumber must be provided'
      });
    }

    // Ensure they are either string or null/undefined
    const emailVal = typeof email === 'string' ? email.trim() : null;
    const phoneVal = typeof phoneNumber === 'string' ? phoneNumber.trim() : null;

    if (email !== undefined && email !== null && typeof email !== 'string') {
      return res.status(400).json({ error: 'Email must be a string' });
    }
    if (phoneNumber !== undefined && phoneNumber !== null && typeof phoneNumber !== 'string') {
      return res.status(400).json({ error: 'PhoneNumber must be a string' });
    }

    if (!emailVal && !phoneVal) {
      return res.status(400).json({
        error: 'Either email or phoneNumber must be a non-empty string'
      });
    }

    const result = await identityService.identify(emailVal, phoneVal);
    return res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});

export default router;
