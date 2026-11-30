import { roles, type Permissions, type Role } from '../../../shared/contracts.js';

const teamRoles: Role[] = ['editor', 'viewer'];

export function permissions(role: Role): Permissions {
  const editAccount = role === 'owner';
  const write = role !== 'viewer';
  return {
    editAccount,
    readProduct: true,
    createProduct: write,
    editProduct: write,
    inviteRoles: editAccount ? roles.filter(role => role !== 'owner') : role === 'team_manager' ? teamRoles : [],
    manageRoles: editAccount ? [...roles] : role === 'team_manager' ? teamRoles : [],
  };
}
