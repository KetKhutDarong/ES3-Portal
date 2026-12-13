#!/usr/bin/env node

/**
 * One-time Class Monitor Bootstrap CLI Script
 * Usage: node src/scripts/bootstrap-monitor.js <name> <email> <password> <studentId>
 */

import bcrypt from 'bcryptjs';
import { db } from '../config/db.js';
import { ROLES } from '../constants/roles.js';

const [,, name, email, password, studentId] = process.argv;

if (!name || !email || !password) {
  console.error('Usage: node src/scripts/bootstrap-monitor.js <Full Name> <Email> <Password> [StudentId]');
  process.exit(1);
}

const users = db.getUsers();
const monitorExists = users.some((u) => u.role === ROLES.CLASS_MONITOR);

if (monitorExists) {
  console.error('[Error] Class Monitor has already been initialized in the system.');
  process.exit(1);
}

const monitor = {
  id: `usr-cm-${Date.now()}`,
  name: name.trim(),
  studentId: studentId?.trim() || 'CM-2026-01',
  email: email.trim().toLowerCase(),
  phone: '+855 12 000 000',
  passwordHash: bcrypt.hashSync(password, 10),
  role: ROLES.CLASS_MONITOR,
  createdAt: new Date().toISOString(),
};

db.addUser(monitor);
db.setBootstrapInitialized(true);

console.log(`[Success] Class Monitor initialized: ${monitor.name} (${monitor.email})`);
process.exit(0);
