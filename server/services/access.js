import Membership from '../models/Membership.js';

// Always checks the database, so removed access stops at once
export function membershipsFor(userId, propertyId) {
  return Membership.find({ userId, propertyId, active: true });
}

export async function isManager(userId, propertyId) {
  return Boolean(await Membership.exists({ userId, propertyId, role: 'manager', active: true }));
}
