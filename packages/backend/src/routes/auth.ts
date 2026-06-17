import express, { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { query } from '../database/connection';
import { logger } from '../utils/logger';
import { authenticateToken, AuthenticatedRequest } from '../middleware/auth';

const router: Router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'jep-fallback-secret-key-12345';

// User Registration
router.post('/register', async (req: Request, res: Response) => {
  try {
    const { name, email, password, role } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required' });
    }

    // Check if email already exists
    const checkEmail = await query('SELECT * FROM users WHERE email = $1', [email]);
    if (checkEmail.rows.length > 0) {
      return res.status(400).json({ error: 'Email already registered' });
    }

    const userId = uuidv4();
    const passwordHash = bcrypt.hashSync(password, 10);
    
    // Validate role if provided, otherwise default to USER
    let userRole = 'USER';
    if (role) {
      const upperRole = role.toUpperCase();
      if (['USER', 'ADMIN', 'WORKER'].includes(upperRole)) {
        userRole = upperRole;
      } else {
        return res.status(400).json({ error: 'Invalid role. Must be USER, ADMIN, or WORKER' });
      }
    }

    await query(
      `INSERT INTO users (id, name, email, password, role)
       VALUES ($1, $2, $3, $4, $5)`,
      [userId, name, email, passwordHash, userRole]
    );

    // Create a corresponding worker node with status 'pending' if registering as WORKER user
    if (userRole === 'WORKER') {
      try {
        const WorkerModel = require('../models/Worker');
        await WorkerModel.registerWorker(name, 1);
        logger.info(`Automatically created worker node for registered user: ${name}`);
      } catch (err) {
        logger.error('Failed to automatically create worker node on user registration:', err);
      }
    }

    // Generate token
    const token = jwt.sign(
      { id: userId, email, role: userRole, name },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    logger.info(`User registered successfully: ${email}`);
    res.status(201).json({
      token,
      user: { id: userId, name, email, role: userRole }
    });
  } catch (error) {
    logger.error('Error during registration:', error);
    res.status(500).json({ error: 'Registration failed' });
  }
});

// Login (Users & Admins)
router.post('/login', async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const result = await query('SELECT * FROM users WHERE email = $1', [email]);
    const user = result.rows[0] as any;

    if (!user || !bcrypt.compareSync(password, user.password)) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // Generate token
    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role, name: user.name },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    logger.info(`User logged in: ${email}`);
    res.json({
      token,
      user: { id: user.id, name: user.name, email: user.email, role: user.role }
    });
  } catch (error) {
    logger.error('Error during login:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

// Get current user session info
router.get('/me', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'Not authenticated' });
    }
    res.json({ user: req.user });
  } catch (error) {
    logger.error('Error fetching current session:', error);
    res.status(500).json({ error: 'Failed to fetch session info' });
  }
});

export default router;
